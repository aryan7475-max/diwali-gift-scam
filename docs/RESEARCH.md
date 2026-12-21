# Research log

What was read, what was reused, what was rejected, and why. Repository metadata was pulled from the GitHub
REST API on **2026-12-21**; star counts are therefore a snapshot.

## 1. Comparable open-source projects

| Repository | Stars | Lang / licence | What it does well | What Setu took | What Setu deliberately did not do |
|---|---|---|---|---|---|
| [infermedica/symptom-checker-chatbot-example](https://github.com/infermedica/symptom-checker-chatbot-example) | 32 | Python / MIT | Clean API-first symptom-checker integration, structured intake | Idea of a structured question flow over free text | Sending every case to a commercial triage API — no offline path, per-call cost, no Indian facility routing |
| [imonishkumar/Symptom-Checker-Chatbot](https://github.com/imonishkumar/Symptom-Checker-Chatbot) | 56 | Python | End-to-end demo with nearby-centre lookup | Facility lookup as a first-class output | Symptom→disease mapping without red-flag escalation |
| [Okes2024/AI-powered-Symptom-Checker-Chatbot](https://github.com/Okes2024/AI-powered-Symptom-Checker-Chatbot) | 61 | Python | Fast prototype on synthetic data | Nothing structural | Training on synthetic symptom data: no safety guarantee, no provenance |
| [ahmadjawad533/SLM-medical](https://github.com/ahmadjawad533/SLM-medical) | 12 | Python | Offline-first first-aid on Android/Raspberry Pi with a quantised on-device LLM | Validation that on-device inference is a plausible **Tier 1** for this audience | Shipping a 4B model as a v1 dependency: RAM budget on ₹8k phones |
| [joelalexolang/nia-child-health](https://github.com/joelalexolang/nia-child-health) | 0 | JavaScript / MIT | WHO IMCI triage + MUAC + immunisation in a pure JS engine | Confirmation that IMCI is implementable as deterministic code; MUAC/immunisation as a roadmap item | Kenya EPI schedule; Setu follows India's UIP/NTEP instead |
| [ManveerAnand/asha-didi](https://github.com/ManveerAnand/asha-didi) | 4 | Python / Apache-2.0 | Voice-first ASHA register, Hinglish/Bhojpuri, offline | Bilingual copy discipline; offline outbox pattern; ASHA as the primary user, not the patient | Incentive tracking and register management — different job |
| [somuai/Saasthi](https://github.com/somuai/Saasthi) | 2 | — | Offline-first health + MCP card for ASHAs | "Offline is the default, sync is the exception" framing | Full MCP-card digitisation, which needs government integration |
| [pranavshinde369/sahayak-health](https://github.com/pranavshinde369/sahayak-health) | 2 | — | Screening co-pilot for ASHA workers | Screening-first UX (checklist before chat) | Its risk-scoring model — no validation data available to us |
| [Navyachhoker/symptom-checker](https://github.com/Navyachhoker/symptom-checker) | 4 | Python | LangGraph + FastAPI + Postgres + Groq triage agent | Tier-1-via-API architecture as a valid production shape | Letting an LLM agent own the escalation decision |
| [health-assistant-io/health-assistant](https://github.com/health-assistant-io/health-assistant) | 42 | — | Privacy-first personal health records | Privacy-first posture, self-hosting story | Record aggregation: a different product with heavy compliance surface |
| [multica-ai/andrej-karpathy-skills](https://github.com/multica-ai/andrej-karpathy-skills) | ~241k | MIT | Four behavioural rules that reduce LLM coding failure modes | Installed at `.claude/skills/karpathy-guidelines/` and merged into `AGENTS.md` | — |

**Pattern across all eleven:** either a chatbot that lets a model reason about severity, or a form-based
screening tool with no language layer. The gap Setu fills is exactly the seam between them — deterministic
severity, probabilistic language, explicit cost accounting.

## 2. Standards and clinical references

| Reference | Used for | Note |
|---|---|---|
| [WHO IMCI chart booklet](https://cdn.who.int/media/docs/default-source/mca-documents/child/imci-integrated-management-of-childhood-illness/imci-in-service-training/imci-chart-booklet.pdf) | Under-5 danger signs, pneumonia, diarrhoea classifications | Rules mirror the chart's structure, not its full scope |
| [IMNCI training modules (NHM India)](https://nhm.gov.in/New-Update-2022-24/CH-Programmes/Pediatric_Care/IMNCI-Resource-Materails/module_5.pdf) | Fever in the young infant, fever ≥3 days | Indian adaptation of IMCI |
| WHO Pocket Book of Hospital Care for Children | Respiratory distress, hypoxia thresholds | SpO₂ <94% used as an escalation trigger |
| WHO ANC (2016) | Bleeding, pre-eclampsia, reduced fetal movements, BP ≥140 | Obstetric rules |
| MoHFW *Telemedicine Practice Guidelines* (2020) | Scope boundary: no diagnosis, no prescription | Product constraint, not decoration |
| National Rabies Control Programme / WHO rabies guidance | Animal bite first aid and same-day PEP | 15-minute wash is the highest-impact step |
| NTEP | Cough ≥14 days → sputum test | Free testing and treatment messaging |
| NVBDCP | Fever ≥3 days → malaria/dengue test | Avoid empirical antibiotics |
| PMBJP (Jan Aushadhi) price list | Generic substitution comparison | Illustrative prices in `lib/medicines.ts` |
| DPDP Act 2023 | Data minimisation, consent, retention | Production checklist in SYSTEM_DESIGN §13 |
| Tele-MANAS 14416 | Self-harm pathway | Chat must never counsel alone |

## 3. Model pricing sources

Reviewed 2026-12-21. Prices are list prices per 1M tokens; conversions at USD 1 = INR 88.

| Model class | Input | Output | Source |
|---|---|---|---|
| Gemini 3.1 Flash-Lite | $0.25 | $1.50 | Provider price round-up, Dec 2026 snapshot |
| Gemini 3.8 Flash (promo to 2026-12-31) | $0.75 | $3.75 | Same snapshot; doubles on 2027-01-01 |
| Gemini 3.1 Pro | $2.00 | $12.00 | Same snapshot |
| Qwen 3.7 Flash | $0.03 | $0.13 | Cheapest-model table, Oct 2026 |
| Groq gpt-oss-20b | $0.075 | $0.30 | Same |
| Mistral Small 4 | $0.15 | $0.60 | Same |
| DeepSeek Flash (off-peak) | $0.15 | $0.60 | Same |

These snapshots come from secondary price trackers (AICredits, Opslyft, Datasumi, AI Business Weekly) that
read provider pricing pages; treat them as indicative and re-check before committing a budget. `lib/cost.ts`
holds the only copy of these numbers in the codebase.

## 4. Engineering guidelines

The Karpathy guidelines skill was installed, unmodified, from
`multica-ai/andrej-karpathy-skills` (MIT) into
[`.claude/skills/karpathy-guidelines/SKILL.md`](../.claude/skills/karpathy-guidelines/SKILL.md). It is a
behavioural guideline, not code: no scripts, no network calls, no tool permissions. `AGENTS.md` merges it with
project-specific rules (stack, verify commands, medical-safety constraints).

How it changed this build, concretely:

1. **Assumptions were surfaced before coding** — e.g. "the LLM cannot set a level" was stated as a constraint,
   not discovered later.
2. **The smallest thing that works** — the keyword parser is ~120 lines rather than a fine-tuned classifier;
   the store is a Map + JSON rather than a database; no auth, no queues, no background workers.
3. **Surgical scope** — no EMR, no payments, no video consult, no analytics SDK, no component library.
4. **Verifiable goals** — `npm test` covers red flags, parser, cost and referral; `tsc --noEmit` and
   `next build` gate the rest. Every safety invariant in `CLINICAL_SAFETY.md` maps to a test.

## 5. Open questions worth researching next

- Does a 1–4B quantised model on a ₹10k Android phone extract Hinglish symptom slots well enough to remove
  the Tier-1 network call? (Distillation target.)
- What is the real under-triage rate of IMCI-based digital triage when a caregiver, not a trained worker,
  answers the danger-sign questions?
- How do ASHAs react to a decision they cannot argue with — and does an override button improve or erode trust?
- What is the cheapest reliable ASR for Bhojpuri-accented Hindi in a noisy room?
- Can facility capability data be kept fresh enough (beds, blood bank, specialist on duty) to make routing
  trustworthy, via ABDM/HMIS rather than manual updates?
