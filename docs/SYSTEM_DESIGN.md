# System design

> Scope: the triage and referral copilot as built in this repository, plus what changes for a real
> deployment. Companion documents: [WORKFLOW](WORKFLOW.md), [COST_MODEL](COST_MODEL.md),
> [CLINICAL_SAFETY](CLINICAL_SAFETY.md), [RESEARCH](RESEARCH.md).

## 1. Goals

| # | Goal | How it is met | How it is verified |
|---|---|---|---|
| G1 | Never miss a life-threatening presentation | Deterministic red-flag rules that fire on one positive sign | `tests/triage.test.ts` (red-flag matrix) |
| G2 | Work where the network does not | Pure-TS protocol engine, offline parser, browser-side evaluation | `/asha` with the network disabled |
| G3 | Be affordable per consultation | Tier cascade; frontier model on <10% of cases | `lib/cost.ts` + `/ops` dashboard |
| G4 | Route to the *right* tier, not the biggest hospital | Capability matching (only from the findings that set the level), then ETA, then out-of-pocket; public facilities get a 10-minute emergency preference | `tests/referral.test.ts` |
| G5 | Be explainable to a judge, a clinician and an auditor | Rule trace with protocol citation on every hit | UI "why this level" block |
| G6 | Never let a model make a clinical decision | Type-level separation: only `evaluate()` returns a `Level` | code review + `case.ts` contract |

## 2. Non-goals

- Diagnosis, differential diagnosis, prescribing, or dose calculation.
- Replacing a clinician, an ASHA, or a PHC.
- Imaging, lab integration, or EMR replacement (Setu emits a handoff, it is not the record).
- Payments, insurance claim adjudication, or teleconsultation video.
- Being a general-purpose medical chatbot. Free text is only accepted to *fill slots*.

## 3. Constraints and assumptions

| Constraint | Design consequence |
|---|---|
| 2G/no network for hours in the field | Tier 0 must be local; queue + reconcile instead of blocking |
| ₹6,000–₹12,000 Android phones, 2–3 GB RAM | No on-device 7B model in v1; deterministic parser + optional server SLM |
| Hinglish, Hindi, regional languages | Slot registry is bilingual from day one; parser handles Devanagari + romanised Hindi |
| Low literacy, high trust in ASHA | Checklist form mode alongside chat; no long consent walls |
| Public facilities are free/cheap, private is 10–20× | Referral must rank by capability first, then cost |
| MoHFW Telemedicine Practice Guidelines (2020) | No diagnosis, no prescription, no autonomous treatment advice |
| DPDP Act 2023 | Data minimisation, purpose limitation, consent, retention limits, audit |

## 4. Context (C4 level 1)

```mermaid
flowchart LR
  P[Patient / caregiver] -->|chat, Hinglish voice-to-text| S[Setu]
  A[ASHA / CHO] -->|offline checklist| S
  D[PHC doctor / ANM] -->|second opinion request| S
  S -->|level + referral + handoff summary| P
  S -->|queued visits, worklists| A
  S -->|"rule trace + explanation"| D
  S -.->|optional| L[LLM provider<br/>small / frontier]
  S -.->|read-only| F[(Facility registry<br/>HMIS / ABDM in production)]
  S -.->|read-only| G[(Drug price reference<br/>PMBJP)]
  S -->|emergency alert| E[108 / district ambulance]
```

## 5. Components

```mermaid
flowchart TB
  subgraph Edge / client
    UI[Next.js client<br/>triage · field · ops]
    LOCAL[Protocol engine + parser<br/>pure TS, runs in browser]
    OUTBOX[(localStorage outbox)]
  end
  subgraph Server
    API[Route handlers<br/>/api/cases · /api/sync · /api/metrics]
    SVC[Case service<br/>state machine + orchestration]
    ENG[Protocol engine<br/>rules → level]
    Q[Question selector<br/>priority + applicability]
    REF[Referral router<br/>capability × ETA × ₹]
    COST[Cost model<br/>tokens → ₹]
    LLM[Tier router<br/>Tier 0 / 1 / 2 + budget guard]
    STORE[(Case store<br/>in-memory + JSON)]
  end
  UI --> API --> SVC --> ENG
  SVC --> Q
  SVC --> REF
  SVC --> LLM --> COST
  SVC --> STORE
  UI --> LOCAL
  UI --> OUTBOX -->|batch sync| API
```

| Component | Responsibility | Deliberately not responsible for |
|---|---|---|
| `lib/triage/slots.ts` | Define every collectable fact, its type, applicability, priority, wording | Deciding anything |
| `lib/triage/rules.ts` | Cited protocol rules: `needs`, `when`, level, action | Asking questions, formatting, cost |
| `lib/triage/engine.ts` | Evaluate rules, pick max severity, compute missing critical slots | I/O, persistence, language model |
| `lib/triage/questions.ts` | Pick next question; enforce the 8-question cap | Clinical interpretation |
| `lib/triage/nlu.ts` | Text → slots, with clause-scoped negation; age and duration extraction | Inferring unstated symptoms |
| `lib/llm.ts` | Tier 1 extraction, Tier 2 explanation, budget, guardrails, fallbacks | Producing or altering a level |
| `lib/referral.ts` | Rule → required capabilities → ranked facilities with cost | Clinical decisions |
| `lib/cost.ts` | The only definition of token prices and per-consult cost | Measurements |
| `lib/service.ts` | Case lifecycle, transcript, spend accounting, metrics | Rendering |
| `lib/case.ts` | Pure projection of a stored record into a `CaseView` | Mutation |

**Key invariant:** `Level` is produced only inside `engine.ts`. `llm.ts` takes a level as an input string
and returns prose. The type system makes the reverse direction awkward on purpose.

## 6. Data model

### 6.1 Domain

```ts
CaseRecord {
  id, createdAt, updatedAt
  patient { ageMonths, sex, pregnant? }      // months: neonates and toddlers in one unit
  lang: "en" | "hi"
  slots: Partial<Record<SlotKey, boolean|number|string>>
  asked: SlotKey[]                            // never re-asked
  pending: SlotKey | null                     // exactly one question on screen
  transcript: Turn[]                          // audit + UX; includes tier meta
  tiers: Tier[]                               // every model tier that touched the case
  spendInr, latencyMs, offline, demo
}
```

`CaseView = CaseRecord + { level, hits[], redFlag, provisional, missingCritical[], done,
currentQuestion, referral, medicines }` — recomputed from the record by a pure function, so there is no
cache-coherence risk and the audit trail cannot drift from the displayed advice.

### 6.2 Production schema (Postgres) — not in this build

```sql
create table encounter (
  id uuid primary key,
  created_at timestamptz not null,
  patient_age_months int not null check (patient_age_months between 0 and 1200),
  patient_sex text not null,
  pregnant boolean,
  lang text not null,
  level text not null,
  protocol_version text not null,      -- which rule set produced this level
  provisional boolean not null,
  offline boolean not null default false,
  spend_inr numeric(10,4) not null default 0,
  facility_id text,
  consent_version text not null,
  deleted_at timestamptz
);
create table slot_fact (
  encounter_id uuid references encounter(id) on delete cascade,
  key text not null,
  value_json jsonb not null,
  source text not null check (source in ('user','asha','parser','model')),
  confidence numeric,
  created_at timestamptz not null,
  primary key (encounter_id, key)
);
create table rule_hit (
  encounter_id uuid references encounter(id) on delete cascade,
  rule_id text not null,
  level text not null,
  protocol text not null,
  primary key (encounter_id, rule_id)
);
create table model_call (
  id uuid primary key,
  encounter_id uuid references encounter(id) on delete cascade,
  tier smallint not null,
  model text not null,
  input_tokens int, output_tokens int, cost_inr numeric(10,6),
  blocked boolean not null default false,
  latency_ms int
);
```

`slot_fact.source` is the audit keystone: for every fact we can answer "who put this here — the patient,
the ASHA, the parser, or a model?".

## 7. Request lifecycle

```mermaid
sequenceDiagram
  actor U as Patient / ASHA
  participant UI as Client
  participant API as /api/cases
  participant S as Case service
  participant E as Protocol engine
  participant L as Tier router
  participant R as Referral router

  U->>UI: age, sex, (pregnant), complaint
  UI->>API: POST /api/cases
  API->>S: createCase()
  S->>E: evaluate(patient, {})
  E-->>S: need_info, missing critical slots
  S->>S: ask highest-priority question
  S-->>UI: CaseView (pending question, provisional)
  U->>UI: answer chip / free text
  UI->>API: POST /api/cases/:id/answer | /text
  API->>S: answerSlot() | submitText()
  opt free text and Tier 1 available
    S->>L: structureComplaint(text)
    L-->>S: typed slots + tokens + ₹
  end
  S->>E: evaluate(patient, slots)
  E-->>S: level + hits + missing
  alt red flag
    S->>R: planReferral(level, hits)
    R-->>S: ranked facilities + ₹
    S-->>UI: done, emergency card, 108
  else interview continues
    S->>S: ask next question (≤8)
    S-->>UI: CaseView
  end
  U->>UI: "Explain simply"
  UI->>API: POST /api/cases/:id/explain
  API->>L: explainCase(decided level)
  L-->>S: 3 sentences or template fallback
```

## 8. State machine

```mermaid
stateDiagram-v2
  [*] --> Intake
  Intake --> Screening: case created
  Screening --> Screening: answer / free text (no red flag, <12 questions)
  Screening --> Decided: no missing critical slot
  Screening --> Decided: question budget exhausted
  Screening --> Emergency: any emergency rule fires
  Screening --> Decided: user abandons (record stays provisional)
  Emergency --> Handoff: 108 + nearest capable facility
  Decided --> Handoff: referral plan or home-care stop rule
  Handoff --> [*]
```

Referral ranking has one deliberate bias: in an emergency, a public facility within 10 minutes of the closest
capable option is ranked first. The clinical difference is negligible at that delta; the ₹1,200 bill at a
private hospital is often the difference between a family going and not going.

`Emergency` short-circuits the interview by design: extra questions add delay, not safety. The record keeps
`provisional=true` if other signs were unasked, and the UI says so.

## 9. Tier routing and escalation

| Trigger | Tier | Cost | Notes |
|---|---|---|---|
| Every turn | 0 | ₹0 | Rules, questions, referral, cost table |
| Free-text intake | 1 | ~₹0.04 | Only if `LLM_BASE_URL` + key present and budget remains |
| No endpoint / timeout / non-2xx | 0 | ₹0 | Deterministic parser; logged as `path: local` |
| Clinician or patient asks "why" | 2 | ~₹0.40 | Explains an already-decided level |
| Case has conflicting or missing critical slots after 12 questions | 2 | ~₹0.40 | Second opinion prompt (roadmap) |
| Budget exhausted (`DAILY_BUDGET_INR`) | 0/1 | ₹0 | Hard stop before the network call |
| Model answer contains diagnosis/dose language | 0 | ₹0 | Output filter → template explanation |

The budget guard is a *product* feature: a PHC-level deployment cannot have an unbounded cost tail. A single
adversarial user must not be able to spend more than the daily cap.

## 10. Offline-first design

- The protocol engine, slot registry and question selector are pure TypeScript with no Node APIs, so the
  identical code runs in the browser (`/asha`) and in an Android WebView.
- Field mode writes to `localStorage` under `setu.outbox.v1`; each visit is `{ageMonths, sex, slots,
  createdAt}` — no identifiers beyond what is needed.
- Sync is a batch `POST /api/sync` (≤200 items). The server re-evaluates rather than trusting a client-sent
  level, so a stale or tampered client cannot inject an "emergency" or, worse, a "self_care".
- Unchecked boxes in form mode mean *asked and absent* (a human screened); the chat flow never makes that
  assumption — there, absent answers keep the case provisional. This asymmetry is deliberate and documented
  in the UI.
- Conflict policy: server-side evaluation wins; client records are append-only and idempotent per `id`
  (production: `ON CONFLICT DO NOTHING` on a client-generated UUID).

## 11. Performance budget

| Path | Target | Measured in this build |
|---|---|---|
| Engine evaluation | <10 ms p99 | ~0.1–1 ms for 41 rules |
| Answer round-trip (Tier 0 only) | <150 ms | ~15–40 ms locally |
| Answer round-trip (Tier 1) | <2.5 s | ~0.6–1.5 s depending on provider |
| First load JS | <150 kB | 106–123 kB |
| Memory per case | <8 kB | ~2–4 kB JSON |

Scaling path: stateless route handlers → Postgres for cases, Redis for the daily budget counter, LLM calls
with a per-tenant queue. Hundreds of consultations/second are a database problem, not an engine problem —
the engine is O(rules) and allocation-light.

## 12. Failure modes

| Failure | Detection | Behaviour | User-visible |
|---|---|---|---|
| LLM timeout / 5xx | `AbortSignal.timeout(12s)`, status check | Fall back to deterministic parser | Same flow, slightly literal extraction |
| Malformed JSON from Tier 1 | `JSON.parse` + shape check | Discard, use parser output | None |
| No API key | Startup flag | Tier 0 only | Dashboard badge + README |
| Budget exhausted | In-process counter | Skip Tier 1/2 | "offline · deterministic" |
| Model output unsafe | Regex guard (`diagnosis`, `mg`, `prescribe`) | Template explanation | "Tier 2" label disappears |
| Node restart | — | JSON snapshot reload (max 400 cases) | Demo continuity |
| Corrupt store file | `try/catch` on read | Empty store, then seed | Dashboard reseeds |
| Facility registry unavailable | (production) cached copy | Last-known capabilities + warning | "Capabilities may be stale" |
| Disk full | write error swallowed | In-memory only | None (documented limitation) |

## 13. Security and privacy

| Concern | v1 (this repo) | Production requirement |
|---|---|---|
| Data minimisation | No name, no phone, no address; age band, sex, slots only | Keep it that way; drop free text after slot extraction |
| Consent | Not implemented | Versioned consent + purpose notice, withdrawable (DPDP 2023) |
| Access control | None | ASHA sees own worklist; PHC sees its catchment; admin sees aggregates only |
| Encryption | HTTPS only | At rest (KMS), field-level for free text and audio |
| Retention | 400-case ring buffer in memory | Configurable TTL (e.g. 90 days), hard delete jobs, no shadow copies |
| Audit | `slot_fact.source`, transcript, rule hits | Immutable append-only audit log with protocol version |
| Model data handling | Prompts contain age/sex/typed slots; no identifiers | Zero-retention provider terms, no training on submitted data, regional processing |
| Abuse / cost attack | Daily budget cap | Per-IP + per-tenant quotas, WAF |

**Never** log raw free text with identifiers; in this build free text is stored unredacted in the JSON
snapshot purely for demo transparency — that is the first thing to change before any real data touches it.

## 14. Observability and evaluation

Product metrics: consultations/day, completion rate, median questions, tier distribution, ₹/consult,
time-to-referral, ASHA sync lag.

Safety metrics (the ones that matter in a review):
1. **Red-flag recall** on a held-out vignette set — target 100% for emergency rules.
2. **Danger-sign coverage** — share of critical slots answered per case (dashboard shows 66–100% in demo).
3. **Over-triage rate** — share of `self_care` cases a clinician would escalate; cost of false alarms.
4. **Guardrail block rate** — share of Tier 2 answers rejected by the output filter.
5. **Provisional share** — consultations that ended before screening completed (a safety debt metric).

Offline evaluation loop: a vignette file (age, sex, slots, expected level) run through `evaluate()` in CI on
every rules change, plus clinician adjudication of disagreements. This is the roadmap item that turns a
prototype into a certifiable product.

## 15. Deployment

- **v1 demo:** `next dev`/`next start`, single Node process, JSON snapshot, no external dependency.
- **Pilot:** 2× Node containers behind a regional load balancer (Mumbai), Postgres (managed, encrypted),
  Redis for budget/rate limits, object storage for audio, provider keys in a secret manager.
- **Field:** installable PWA (`/asha` already runs the engine client-side) wrapped as an Android WebView app
  with an on-device SQLite outbox; sync over Wi-Fi when the ASHA returns to the HWC.
- **Cost of the pilot:** one small VM (₹800–1,500/month) carries ~30k consultations/month at the measured
  compute profile; model spend dominates and is the number tracked in `docs/COST_MODEL.md`.

## 16. Alternatives considered and rejected

| Alternative | Why rejected |
|---|---|
| Frontier model on every turn, prompt-engineered for triage | Unbounded cost, non-deterministic safety, no offline path, impossible to audit a specific decision |
| RAG over WHO PDFs for triage | Retrieval can miss a danger sign; "grounded" is not "deterministic". Good for *explaining*, not for classifying |
| Form-only triage (no language layer) | Works, but ASHAs and caregivers type/speak natural language; rigid forms cause abandonment. Kept as fallback, not as the product |
| On-device 7B SLM in v1 | 2–4 GB RAM phones in the target segment; llama.cpp + a 4B quantised model is a roadmap option for Tier 1, not a v1 dependency |
| Full EMR / teleconsultation platform | Enormous surface area with no differentiation; Setu produces a handoff artifact an EMR can ingest |
| Rule engine with ML risk scores | No labelled Indian triage dataset available to us in a hackathon week; a wrong probability is worse than an explicit rule |

## 17. Production gaps (honest list)

1. Clinician sign-off per rule, with a named reviewer and version history.
2. Vignette-based evaluation harness + prospective validation at one HWC + one CHC.
3. Real facility registry (HMIS/ABDM) with live bed, blood-bank and specialist availability.
4. Consent, RBAC, retention, encryption, audit — the full DPDP checklist.
5. Voice: ASR for Hindi/regional languages with a confidence gate; never triage from low-confidence ASR
   without confirming red flags through chips.
6. SaMD classification opinion from CDSCO before any public claim of clinical benefit.
