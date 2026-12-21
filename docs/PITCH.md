# Pitch

## The one line

**Setu decides how soon and where a patient needs care — with a deterministic red-flag engine that works
offline, a small model that reads Hinglish, and a frontier model only when a case is genuinely ambiguous.**

## The problem (30 seconds)

In Tier 2/3 India the first contact with the health system is a pharmacy counter, an ASHA's home visit, or a
WhatsApp forward. Two failures follow:

- **Nobody screens for danger signs.** A child with chest indrawing and a child with a cold get the same
  advice.
- **Everyone converges on the district hospital.** A viral fever an HWC can treat and a pre-eclampsia a PHC
  cannot both join the same queue.

Existing symptom checkers don't help: they assume 4G, English and a credit card, and most let a language model
decide how sick you are.

## The insight

> The hard problem is not medical knowledge. It is **routing** — and routing must be deterministic, cheap and
> offline, because that is where trust and money are decided.

So we split the job:

| Job | Who does it | Why |
|---|---|---|
| How sick is this? | 41 cited protocol rules | Reproducible, auditable, free, offline |
| What did the patient say? | Small model → typed slots, with a keyword fallback | Language is probabilistic; facts are not |
| Why? | Frontier model, on request, explaining a decision it cannot change | Expensive reasoning only where it adds value |

## Demo (3 minutes, the exact click path)

1. **0:00 — Open `/triage`.** Pick "Child · 2y · fever". Answer "No, No, Yes" to the first three safety
   questions. The interview stops. Red card: **Emergency**, call 108.
2. **0:40 — Point at the referral panel.** Sehore CHC ₹792 / 62 min, ahead of AIIMS Bhopal ₹1,468 / 114 min —
   because the router found the closest facility that actually has `emergency_24x7 + pediatric + oxygen`.
   Same care, ₹676 and 52 minutes cheaper for the family.
3. **1:05 — Show the rule trace.** `imci.danger-convulsions` → WHO IMCI chart booklet. "The model didn't
   decide this. This rule did. It has a citation, a version and a test."
4. **1:25 — New case, type in Hinglish:** `3 din se bukhar aur dast hai`. Setu extracts fever, 3 days,
   diarrhoea from the offline parser and asks the *right* follow-up: dehydration signs. No key, no network,
   ₹0.
5. **1:50 — `/ops`.** Tier waterfall, ₹0.097 blended cost per consult, 15× cheaper than frontier-only,
   danger-sign coverage, red flags caught.
6. **2:20 — `/asha`.** Tick danger signs for two visits on a phone, save with the network off, then sync.
   Server re-evaluates; the client's level is never trusted.
7. **2:45 — Close:** "The safety layer is free and offline. The intelligence is metered. That's why this can
   actually ship to a PHC."

## Why this wins on the usual axes

| Criterion | Evidence |
|---|---|
| Real problem | Routing failure in Tier 2/3 care; every design choice traces to it |
| Technical depth | Four-tier cost cascade, deterministic safety core, adaptive question selection, offline-first sync, capability-based referral routing, cost accounting per case |
| Novelty | The model is *not allowed* to triage. That inversion is the product |
| Feasibility | Runs with `npm install && npm run dev`, no key required, 40 tests, builds clean |
| Cost optimisation | ₹0.097 vs ₹1.544 per consult; ₹9,700 vs ₹1,54,360 per lakh; patient-side savings quantified per referral |
| Impact | Cheaper for the family, less load on district hospitals, earlier care for red flags |
| Safety | 10 invariants, each mapped to a test; limitations documented in public |
| Presentation | Live cost dashboard, live offline demo, honest slides |

## Numbers to quote (all reproducible from the repo)

| Claim | Where it comes from |
|---|---|
| ₹0.097 blended cost per consultation | `blendedCost({0:10,1:80,2:10})`, `docs/COST_MODEL.md` §5 |
| ₹1.544 frontier-only baseline | 3,200 in / 900 out on Gemini 3.1 Pro + infra |
| 15× cheaper | Ratio of the two |
| ₹0 offline triage | Tier 0 is local rules, no tokens |
| ₹676–1,714 and up to 52 min saved per referral | Engine output for the convulsion case vs the biggest/private option |
| ₹120–260 saved per prescription basket | Brand vs Jan Aushadhi table |
| 40 tests, 41 rules, 10 invariants | `npm test`, `docs/CLINICAL_SAFETY.md` |

## Business model (one slide)

- **Public facilities:** funded by NHM/PM-JAY as triage infrastructure — the platform cost per consult is
  ~₹0.10, so a district's entire model budget is smaller than one private OPD visit per day.
- **Private chains & insurers:** ₹1–2 per triage or a per-seat ASHA licence; the value is triage-to-right-tier
  and reduced unnecessary escalation.
- **Who pays is not the patient.** A caregiver in Berasia should never see a paywall before a red flag.

## Moat

1. A **versioned, clinician-reviewed protocol graph** localised for India — not a prompt.
2. **Outcome data**: every override, upgrade and referral outcome becomes a labelled example for triage
   quality, and eventually for distillation.
3. **Routing data**: capability + travel time + out-of-pocket per district, which generic chatbots do not have.

## Roadmap

| Phase | Scope |
|---|---|
| 0 (now) | Working prototype: 41 rules, tier cascade, referral router, offline field mode, cost dashboard |
| 1 (4 weeks) | Clinician sign-off, 300-vignette CI suite, ASR voice input, handoff PDF, override reasons |
| 2 (quarter) | Pilot at one HWC + one CHC, ABDM/HMIS facility feed, DPDP compliance, PWA + Android wrapper |
| 3 (year) | Distilled on-device Tier 1, regional languages, outcome-linked protocol review, SaMD pathway |

## Risks and honest answers

| Risk | Answer |
|---|---|
| "An AI triage app could miss a sick child." | The AI does not triage; the rules do, they are conservative, and every screen ends with explicit return signs. Validation is the roadmap, and the limitation is on the landing page, not buried. |
| "Rules don't scale to every presentation." | They scale to the presentations that kill people, which is what triage is for. Rare disease stays with clinicians. |
| "Another chatbot." | The chatbot is the interface, not the product. The product is a routing decision with a citation, a price and an offline mode. |
| "Data privacy." | No identifiers collected; the demo stores synthetic data only. The production checklist is written down. |
| "Government integration is hard." | Start where integration is not required: ASHA workflows and private clinics, with a handoff artifact any EMR can ingest. |

## Ask

A clinical reviewer for the rule set, one HWC for a two-week shadow deployment, and an ABDM sandbox
credential for the facility registry.
