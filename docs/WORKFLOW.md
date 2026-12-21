# Workflows

Four workflows ship in this build: caregiver chat, ASHA offline field mode, clinician second opinion, and the
referral feedback loop. Every workflow ends with a **human** action — Setu never closes a case on its own.

## 1. Personas

| Persona | Device & connectivity | What they need in 20 seconds | What Setu gives them |
|---|---|---|---|
| Caregiver (mother, 24–40) | Shared Android, 4G patchy | "Is this serious? Do I go now or in the morning?" | Level + timeframe + facility + 108 button |
| ASHA / CHO | ₹8k Android, offline for hours | A checklist that survives no signal and a worklist at the HWC | Local screening, queued visits, sync summary |
| PHC doctor / ANM | Desktop or tablet, intermittent | The facts, the rule trace, why the AI suggested this | Slot list + rule hits + protocol citations |
| District programme officer | Laptop, monthly review | Where are referrals coming from, what does it cost | `/ops`: tier mix, level mix, coverage, ₹/consult |

## 2. Workflow A — caregiver chat

```mermaid
sequenceDiagram
  actor C as Caregiver
  participant S as Setu
  participant R as Referral router
  C->>S: child, 2 years, male, Hindi
  S->>C: "क्या बच्चा दूध या पानी पी नहीं पा रहा?" (danger sign 1 of 4)
  C->>S: नहीं
  S->>C: "क्या सब कुछ उल्टी कर देता है?"
  C->>S: नहीं
  S->>C: "क्या दौरे या झटके आए हैं?"
  C->>S: हाँ
  S->>S: rule imci.danger-convulsions fires → EMERGENCY, interview ends
  S->>R: required = emergency_24x7, pediatric, oxygen
  R-->>S: Sehore CHC ₹792 / 62 min (closest capable)
  S->>C: red card + 108 button + "रास्ते में दूध/पानी जारी रखें"
  C->>S: "आसान भाषा में समझाओ" (optional)
  S->>C: 3-sentence Tier-2 explanation, or template if unavailable
```

Timing budget: first screen < 3 s, median 7–9 questions, hard stop at 12. A red flag ends the interview at the
question that revealed it — median 1–3 questions for true emergencies.

Decision table for the caregiver:

| Level | Caregiver sees | System does |
|---|---|---|
| emergency | Red card, "call 108", nearest capable facility, stop rule | Ends interview, logs red flag, ranks facilities by ETA among capable ones |
| urgent | "Same day, within 6 hours", facility + cost | Same router, cost-aware ordering |
| soon | "Within 24–72 hours", PHC/CHC | Prefers lowest tier with `opd` |
| self_care | Home-care steps + explicit return signs | No facility list; generic price comparison only |
| need_info | The next question, progress bar | Never shows a reassuring conclusion |

## 3. Workflow B — ASHA offline field visit

```mermaid
sequenceDiagram
  actor A as ASHA
  participant App as Field mode (browser / WebView)
  participant LS as localStorage outbox
  participant API as /api/sync
  participant S as Case service
  A->>App: age, sex, tick danger signs + symptoms
  App->>App: evaluate() runs on device (no network)
  App-->>A: level, e.g. URGENT, and the action text
  A->>LS: save visit (append-only)
  Note over App,LS: entire day continues offline
  A->>App: back at HWC, press "Sync now"
  App->>API: POST /api/sync [ ≤200 visits ]
  API->>S: syncOffline() — server re-evaluates, does NOT trust client level
  S-->>API: accepted, emergency count, urgent count
  API-->>App: summary; outbox cleared
  App-->>A: "3 synced · 1 emergency referred to a human"
```

Rules of the road:

1. **Client never sends a level.** The server recomputes from slots so a tampered or stale client cannot
   downgrade an emergency.
2. **Form semantics differ from chat semantics.** In form mode, an unchecked danger sign means *asked and
   absent*; in chat, unanswered means unknown. Mixing the two would either over-triage or falsely reassure.
3. **No identifiers on the wire.** Age in months, sex, slots, timestamp. Names stay in the ASHA's paper
   register.
4. **Emergency visits are not silently queued.** In the shipped UI the level is shown immediately; a
   production build adds an SMS fallback to the PHC medical officer when an emergency is recorded offline.

## 4. Workflow C — clinician second opinion

```mermaid
sequenceDiagram
  actor D as PHC doctor
  participant S as Setu
  D->>S: open case by id (scan QR from ASHA slip)
  S-->>D: slots, rule hits with protocol, level, time-to-decision
  D->>S: "Why emergency and not urgent?"
  S->>S: Tier 2 explainCase(decided level, hits, referral)
  S-->>D: 2–3 sentences + citations (or template if guardrail trips)
  D->>S: override level (roadmap: requires reason code)
  S->>S: log override, diff against rules, feed the vignette backlog
```

What the clinician sees that a plain chatbot would not give:

- the exact rule ids and protocol references that fired (`imci.danger-convulsions`, WHO IMCI chart booklet);
- which critical questions were **not** answered (`missingCritical`) — the difference between "no red flags"
  and "we never asked";
- the model tier that contributed, and how much it cost;
- the original caregiver wording, unedited.

## 5. Workflow D — referral feedback loop

```mermaid
flowchart LR
  T[Setu triage] --> H[Handoff slip<br/>age, sex, level, slot summary, rule trace]
  H --> F[Facility: HWC / PHC / CHC / DH]
  F --> O[Outcome: confirmed, downgraded, upgraded, lost to follow-up]
  O --> V[Vignette + disagreement review]
  V --> P[Protocol or question-priority change]
  P --> T
```

The loop is what turns "an AI triage app" into a quality-improvement system: every override and every
upgrade is a labelled example. The MVP ships the handoff artifact and the override reason field in the data
model; the review cadence is a process, not code.

## 6. Handoff artifact

```json
{
  "case": "7f3a91c2",
  "at": "2026-12-21T09:41:00+05:30",
  "patient": { "ageMonths": 24, "sex": "male" },
  "level": "emergency",
  "headline": "General danger sign in a child under 5",
  "ruleHits": [
    {
      "id": "imci.danger-convulsions",
      "protocol": "WHO IMCI chart booklet, check for general danger signs",
      "action": "Go to a 24×7 facility now…"
    }
  ],
  "slots": { "convulsions": true, "fever": true, "feverDays": 1, "cough": false },
  "missingCritical": ["unableToDrink", "vomitsEverything", "lethargic"],
  "referral": { "facility": "Sehore CHC", "etaMin": 62, "outOfPocketInr": 792 },
  "engine": { "protocolVersion": "2026.12.1", "tier": 0, "spendInr": 0 }
}
```

`missingCritical` is the most important field for a receiving clinician: it says what this triage did *not*
rule out.

## 7. Question priority (why the order is what it is)

| Priority | Question | Rationale |
|---|---|---|
| 1–4 | IMCI general danger signs | Highest mortality impact; four yes/no answers can end the interview |
| 5–6 | Breathless at rest, chest pain | Adult killers that a caregiver may not volunteer |
| 7–9 | Sweating with chest pain, FAST stroke signs, heavy bleeding | Converts "chest pain" into an ACS pattern |
| 10–13 | Fever and duration, cough and duration | Drives malaria/dengue/TB pathways |
| 14–16 | Fast breathing, indrawing, stridor (under 5) | Pneumonia classification per IMCI thresholds |
| 17–20 | Diarrhoea, duration, blood, dehydration | Plan A/B/C routing |
| 21–27 | Meningitis, headache, pregnancy signs, BP | Context-dependent red flags |
| 28–32 | Abdomen, trauma, animal bite, SpO₂, self-harm | Coverage without overwhelming the caregiver |

The cap is 12 because a caregiver abandons a chat after roughly that many turns; every additional question
must buy more safety than the abandonment it causes. The adult core screen is 8 red flags plus fever and
cough, so a routine encounter settles in 9–10 answers and a red flag stops it on the spot.

## 8. Edge cases and current behaviour

| Situation | Behaviour | Honest caveat |
|---|---|---|
| User skips every question | Level stays `need_info`, no reassurance, referral panel says "no facility needed **yet**" | A production build should hand off to a human after 2 skips |
| Contradictory free text ("bukhar nahi hai… 3 din se bukhar") | Clause-scoped negation; last explicit mention wins per slot | No temporal reasoning |
| Age entered as 0 | Start disabled; age must be ≥1 month | Newborn flow needs a dedicated weight/feeding screen |
| Pregnancy unknown, female 12–50 | `pregnant` is asked as a protocol question, not assumed | Emergency obstetric rules simply cannot fire until answered — that is why it is high priority |
| Free text in a third language | Parser extracts nothing; question chips continue in English/Hindi | ASR + language ID is roadmap work |
| User types a symptom while a question is pending | Pending question is treated as unanswered and replaced by the next one; the typed facts are still merged | Answering by free text is a Tier-1 feature |
| Same caregiver opens a second tab | Two independent cases; no dedupe | Production: household-level case linking |
| Model returns a diagnosis-like sentence | Output filter rejects it, template explanation shown | Filter is a denylist, not a classifier |

## 9. Ops runbook

**Rule change:** edit `lib/triage/rules.ts` → `npm test` (data-integrity tests enforce unique ids, known
slots, a citation per rule) → add a vignette → clinician review → bump `protocolVersion` → deploy.

**Cost spike:** `/ops` shows ₹/consult; if the Tier-2 share rises above the ~10% target, check the
escalation reason distribution before touching the prompt. The budget cap (`DAILY_BUDGET_INR`) is the
circuit breaker and degrades to deterministic mode rather than failing requests.

**Model outage:** no action needed. Tier 1 falls back to the parser; Tier 2 falls back to templates. Verify
with `LLM_BASE_URL` unset and confirm the dashboard shows "offline · deterministic".

**Suspected unsafe triage:** freeze the rule version, pull the rule hit + slot facts from the encounter,
replay against the vignette set, and if reproduced, add a failing test before changing the rule. The test is
the fix's proof.
