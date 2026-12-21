# Setu — cost-tiered triage & referral for Tier 2/3 India

**One line:** Setu decides *how soon* and *where* a patient needs care, using a deterministic WHO/IMCI
red-flag engine that runs offline, a small model for Hinglish intake, and a frontier model only when a
case is genuinely ambiguous.

**Why it wins:** the safety-critical decision is rule-based and auditable, so a hallucination can never
clear a red flag — while the blended model cost per consultation stays at **₹0.097 instead of ₹1.544**
(≈16× cheaper), and offline consults cost **₹0**.

> Prototype for demonstration. Not a medical device and not validated for clinical use. See
> [`docs/CLINICAL_SAFETY.md`](docs/CLINICAL_SAFETY.md).

---

## The problem

In Tier 2/3 India the first contact with the health system is rarely a doctor. It is a pharmacy counter,
an ASHA worker's home visit, or a WhatsApp forward. Three failures follow:

1. **Nothing screens for danger signs.** A child with chest indrawing and a child with a cold get the same
   advice: "give syrup, see how it goes."
2. **Every case converges on the district hospital.** A viral fever an HWC can treat and a pre-eclampsia a
   PHC cannot both join the same OPD queue. Capacity dies in the wrong tier.
3. **Existing symptom checkers assume 4G, English and a card.** They are unusable exactly where the need is
   highest, and most of them let a language model decide severity.

Setu fixes the routing problem, not the knowledge problem.

## What Setu does

| Capability | Behaviour |
|---|---|
| Red-flag triage | 41 protocol rules across WHO IMCI (under-5), adult emergencies, pregnancy and newborn fever |
| Five-level output | `emergency` → `urgent` → `soon` → `self_care` (plus `need_info` while screening) |
| Adaptive intake | Asks the highest-yield unanswered question, max 12 questions, typically 7–9, stops instantly on a red flag |
| Referral routing | Matches the case's required capabilities to the **lowest capable tier**, then travel time and out-of-pocket cost |
| Generic-first costing | Shows brand vs Jan Aushadhi prices for the likely first-line medicines |
| Offline field mode | ASHA checklist screen evaluated in the browser, queued in `localStorage`, reconciled later |
| Cost observability | Live dashboard: tier waterfall, ₹/consult, savings vs frontier-only, danger-sign coverage |
| Guardrails | No diagnosis, no prescription, no model-made triage level, budget cap, output filter, full rule trace |

## Architecture in one picture

```
             ┌──────────────────────────── Tier 0 · deterministic, ₹0, offline ───────────────────────────┐
 patient ──▶ │ slot registry → protocol rules → level + rule trace + missing-critical list                 │
 (chat /     └───────────────▲──────────────────────────────────────────────────────────┬─────────────────┘
  checklist)                 │                                                          │
                             │ typed slots                                     level is FIXED here
             ┌───────────────┴────────── Tier 1 · small model ──────────┐               │
             │ Hinglish text → slots, next-question phrasing            │               ▼
             │ fallback: deterministic keyword parser (still ₹0)        │      ┌─────────────────────────┐
             └───────────────┬──────────────────────────────────────────┘      │ Referral router          │
                             │ escalation only when ambiguous                │ capability × distance × ₹│
             ┌───────────────▼────────── Tier 2 · frontier model ────────┐      └─────────────────────────┘
             │ explains the decision, never makes it. Budget-capped.     │
             └───────────────────────────────────────────────────────────┘
```

Detailed C4-style design, sequence diagrams, state machine, data model, privacy and failure modes:
[`docs/SYSTEM_DESIGN.md`](docs/SYSTEM_DESIGN.md). End-to-end workflows:
[`docs/WORKFLOW.md`](docs/WORKFLOW.md).

## Quickstart

```bash
npm install
npm run dev          # http://localhost:3000
npm test             # 36 protocol / parser / cost / referral tests
npm run lint         # tsc --noEmit
npm run build
```

No API key is needed. Without one, Setu runs Tier 0 + the deterministic parser at **₹0** and labels the
dashboard accordingly. To enable the model tiers, point it at any OpenAI-compatible endpoint:

```bash
LLM_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai   # or Groq, Ollama, vLLM…
LLM_API_KEY=...
TIER1_MODEL=gemini-3.1-flash-lite
TIER2_MODEL=gemini-3.8-flash
DAILY_BUDGET_INR=25
```

Everything still works if the endpoint, the key, the network or the budget disappears — that is a design
requirement, not a happy accident.

## Demo script (3 minutes)

1. **`/triage` → "Child · 2y · fever"** → answer *Yes* to "fits or convulsions". The interview ends
   immediately, the level is **Emergency**, and the referral router returns Sehore CHC (₹792, 62 min)
   rather than AIIMS Bhopal (₹1,468, 114 min) — the closest facility that actually covers
   `emergency_24x7 + pediatric + oxygen`.
2. **Type "3 din se bukhar aur dast hai"** in a new case. The offline parser extracts fever, 3 days and
   diarrhoea; the next question adapts to diarrhoea (dehydration signs).
3. **Open `/ops`** → tier waterfall, ₹/consult, 15× saving, danger-sign coverage, recent encounters.
4. **Open `/asha`** → tick danger signs, save two visits with the network off, then hit *Sync now*.

## Repository map

```
app/
  page.tsx                  landing: problem, architecture, cost story
  triage/                   patient chat + live result panel (EN / हिंदी)
  asha/                     offline field mode, engine evaluated in the browser
  ops/                      cost + safety dashboard
  api/cases, api/metrics    route handlers (thin: all logic lives in lib/)
  api/sync                  batch reconciliation for offline visits
lib/
  triage/types.ts           domain types, slot keys, level metadata
  triage/slots.ts           single source of truth for every collectable fact
  triage/rules.ts           41 cited protocol rules (37 + 4 generated danger-sign rules)
  triage/engine.ts          pure evaluation + critical-slot coverage
  triage/questions.ts       adaptive question selection, 8-question cap
  triage/nlu.ts             Hinglish/Devanagari/English keyword + negation parser
  llm.ts                    tiered model access, budget guard, output filter, fallbacks
  cost.ts                   the only place rupee numbers are defined
  referral.ts               capability → facility routing with cost
  facilities.ts             demo facility graph (Bhopal/Sehore/Raisen/Vidisha)
  medicines.ts              brand vs Jan Aushadhi price reference
  case.ts, store.ts, service.ts, seed.ts
tests/                      40 tests: red flags, parser, cost, referral, data integrity
docs/                       system design, workflows, cost model, clinical safety, research, pitch
.claude/skills/             karpathy-guidelines skill (installed), see AGENTS.md
```

## Safety invariants (enforced by tests)

1. **The model cannot set the level.** `evaluate()` is the only producer of a `Level`; `llm.ts` only
   receives a level that is already decided.
2. **No silent negatives.** A rule fires only when every slot it needs is known, so an unasked red-flag
   question can never be treated as "no". Unanswered critical slots keep the result `provisional`.
3. **Severity is monotonic.** When rules disagree, the most severe classification wins; `self_care` can
   never override `emergency`.
4. **One positive danger sign is enough.** Four separate IMCI danger rules fire immediately instead of
   waiting for the full checklist (regression-tested).
5. **Catch-alls are fallbacks.** A generic "see a clinician" only appears when no specific rule fired.
6. **Degrade, never block.** Missing key, network, budget or a blocked model answer → deterministic path.

## Cost at a glance

| Tier | Model | Tokens / case | ₹ / case |
|---|---|---|---|
| 0 | Protocol engine (offline) | 0 | **₹0.030** (infra only) |
| 1 | Flash-Lite class | 800 in / 150 out | **₹0.067** |
| 2 | Flash class | 2,600 in / 600 out | **₹0.400** |
| — | Frontier on every turn (baseline) | 3,200 in / 900 out | **₹1.544** |

Blended at a 10/80/10 tier mix: **₹0.097 per consult**, ₹9,700 per lakh consultations versus ₹1,54,360.
Full derivation, price sources and the levers (caching, distillation, batching):
[`docs/COST_MODEL.md`](docs/COST_MODEL.md).

## Research grounding

Protocol logic follows public WHO IMCI chart-booklet classifications and India's IMNCI material; obstetric
and adult red flags follow WHO ANC/WHO PEC guidance. Eleven comparable open-source projects were reviewed
(symptom checkers, ASHA tools, offline first-aid assistants) — what was borrowed, what was rejected and why
is in [`docs/RESEARCH.md`](docs/RESEARCH.md).

## Known limitations

- Rules cover common presentations, not rare disease; it is a triage aid, not a differential diagnosis.
- Dehydration is captured as a single `none/some/severe` judgement rather than four separate IMCI signs.
- Facility capabilities, distances and prices are a static demo graph, not a live HMIS/ABDM feed.
- No auth, no encryption at rest, no consent capture yet — all required before touching real patient data
  (DPDP Act 2023). See the privacy section of `docs/SYSTEM_DESIGN.md`.
- Chat is text-only in this build; a voice-first ASR path is designed but not shipped.

## Engineering guidelines

This repo follows the four Karpathy guidelines installed at
[`.claude/skills/karpathy-guidelines/SKILL.md`](.claude/skills/karpathy-guidelines/SKILL.md) and merged with
project-specific rules in [`AGENTS.md`](AGENTS.md): state assumptions, keep the smallest solution, make
surgical changes, and define verifiable success criteria (`npm test` + `npm run lint` + `npm run build`).
