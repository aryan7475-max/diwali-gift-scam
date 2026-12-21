# Cost model

Every rupee in this product comes from `lib/cost.ts`. This document explains the arithmetic so a judge, a
CFO or a programme officer can attack the assumptions directly.

## 1. What is being counted

| Cost line | In scope? | Notes |
|---|---|---|
| Model tokens (Tier 1 + Tier 2) | Yes | Measured per case from the provider's `usage` field when available, else `chars / 4` |
| Compute + hosting allowance | Yes | Flat `₹0.03` per consult (`INFRA_INR_PER_CONSULT`) — a ₹1,200/month VM at ~40k consults |
| Storage | Yes, inside the allowance | ~4 kB JSON per case, 400-case ring buffer in the demo |
| ASR / TTS (voice) | **No** | Designed but not shipped; see §8 |
| SMS fallback, support, clinician review time | **No** | Real operating costs; deliberately excluded so the model-spend claim stays honest |
| Patient out-of-pocket | Separate (§7) | Tracked per referral option, not part of platform cost |

## 2. Unit prices (snapshot 2026-12, USD → INR 88)

| Tier | Model class | Input $/1M | Output $/1M | Input ₹/1M | Output ₹/1M |
|---|---|---|---|---|---|
| 1 | Gemini 3.1 Flash-Lite | 0.25 | 1.50 | ₹22 | ₹132 |
| 2 | Gemini 3.8 Flash (promo to 2026-12-31) | 0.75 | 3.75 | ₹66 | ₹330 |
| — | Gemini 3.1 Pro (baseline "frontier") | 2.00 | 12.00 | ₹176 | ₹1,056 |

Cheaper substitutes that drop straight into `LLM_BASE_URL` (any OpenAI-compatible provider):

| Model | Input $/1M | Output $/1M | Effect on ₹/consult |
|---|---|---|---|
| Qwen 3.7 Flash | 0.03 | 0.13 | Tier 1 falls to ~₹0.02 |
| Groq gpt-oss-20b | 0.075 | 0.30 | Tier 1 ≈ ₹0.03 |
| Mistral Small 4 | 0.15 | 0.60 | Tier 1 ≈ ₹0.04 |
| DeepSeek Flash (off-peak) | 0.15 | 0.60 | Tier 2 ≈ ₹0.20 |

Sources: provider list prices as reviewed in [RESEARCH.md](RESEARCH.md#model-pricing-sources). Prices move;
the code keeps them in one constant table so updating is a one-line change. Google's 3.8 Flash promotion
doubles on **2027-01-01**, which would move Tier 2 from ₹0.40 to ₹0.76 per case — still ~3× cheaper than
frontier-only, and a good argument for a cheaper Tier-2 model before the promo ends.

## 3. Token accounting

| Tier | Input tokens | Output tokens | Why |
|---|---|---|---|
| 0 | 0 | 0 | Rules, questions, referral, prices — all local |
| 1 | 800 | 150 | System prompt + slot schema (~450) + patient text + JSON answer |
| 2 | 2,600 | 600 | Slot summary + rule trace + referral options → 3 sentences |
| Baseline | 3,200 | 900 | Four turns of a frontier model with reasoning on every turn |

## 4. Per-case arithmetic

```
Tier 1 = (800 × 22 + 150 × 132) / 1e6 + 0.03 = 0.0176 + 0.0198 + 0.03 = ₹0.0674
Tier 2 = (2600 × 66 + 600 × 330) / 1e6 + 0.03 = 0.1716 + 0.1980 + 0.03 = ₹0.3996
Tier 0 = 0 + 0.03                                                        = ₹0.0300
Frontier-only = (3200 × 176 + 900 × 1056) / 1e6 + 0.03 = 0.5632 + 0.9504 + 0.03 = ₹1.5436
```

## 5. Blended cost per consultation

| Tier mix (T0 / T1 / T2) | ₹ / consult | vs frontier-only | When this mix is realistic |
|---|---|---|---|
| 10 / 80 / 10 | **₹0.097** | **16× cheaper (93.7% saved)** | Design target used across the product |
| 5 / 85 / 10 | ₹0.099 | 15.6× | Fewer offline cases |
| 20 / 70 / 10 | ₹0.093 | 16.6× | Mature field-worker base |
| 10 / 70 / 20 | ₹0.130 | 11.9× | Tier 2 over-used; a smell to investigate |
| 50 / 45 / 5 | ₹0.065 | 23.6× | Post-distillation, on-device Tier 1 |
| 0 / 0 / 100 | ₹0.400 | 3.9× | Worst case: even *this* is 3.9× cheaper than frontier-only, because the explanation prompt is smaller than a full clinical conversation |

## 6. Scale

| Monthly consults | Setu model+infra | Frontier-only | Saved |
|---|---|---|---|
| 10,000 | ₹970 | ₹15,436 | ₹14,466 |
| 1,00,000 | ₹9,700 | ₹1,54,360 | ₹1,44,660 |
| 10,00,000 | ₹97,000 | ₹15,43,600 | ₹14,46,600 |

At 1 lakh consultations/month the entire model budget is under ₹10,000 — roughly the cost of **two** private
OPD visits in Bhopal (₹1,450 each), to put the number in the units a district officer thinks in.

## 7. Patient-side economics (the bigger number)

Platform cost is the small half of the story. The routing decision decides what the family spends.

Example from the shipped engine — 2-year-old, convulsions, `emergency_24x7 + pediatric + oxygen` required:

| Option | Transport (₹12/km × 2) | Facility | Total | ETA |
|---|---|---|---|---|
| Sehore CHC (tier 2) | ₹672 (28 km) | ₹120 | **₹792** | 62 min |
| Raisen CHC (tier 2) | ₹816 (34 km) | ₹110 | ₹926 | 75 min |
| Bhopal District Hospital | ₹1,104 (46 km) | ₹180 | ₹1,284 | 101 min |
| AIIMS Bhopal | ₹1,248 (52 km) | ₹220 | ₹1,468 | 114 min |
| Private multispeciality | ₹1,056 (44 km) | ₹1,450 | ₹2,506 | 97 min |

Routing the same clinical need to the closest *capable* tier rather than the biggest brand saves **₹676–1,714
and up to 52 minutes** per case, with identical capability coverage. Multiply by one district's referral
volume and this dwarfs the AI bill.

Generic substitution (illustrative retail vs PMBJP):

| Case pattern | Brand basket | Jan Aushadhi basket | Saving |
|---|---|---|---|
| Fever + suspected pneumonia | Paracetamol ₹42 + Amoxicillin ₹125 = ₹167 | ₹9 + ₹38 = ₹47 | **₹120 (72%)** |
| Diarrhoea | ORS ₹110 + Zinc ₹55 = ₹165 | ₹25 + ₹12 = ₹37 | **₹128 (78%)** |
| Hypertension follow-up | Amlodipine ₹98 + Atorvastatin ₹210 = ₹308 | ₹18 + ₹30 = ₹48 | **₹260 (84%)** |

Setu shows prices, never recommends a medicine: the clinician's first-line choice stays the clinician's.

## 8. Levers, in order of impact

1. **Tier routing (already shipped).** Moving one case from Tier 2 to Tier 1 saves ₹0.33. Moving it to Tier 0
   saves ₹0.37. Nothing else comes close.
2. **Prompt compression.** The slot schema is ~450 tokens of the 800. A distilled schema plus a small
   model-specific format can halve Tier-1 input → ~₹0.045/consult.
3. **Prompt caching.** Provider caching on the static system prompt cuts cached input to ~10% of list price;
   the system prompt is ~55% of Tier-1 input, so expect another ~20% off.
4. **Distillation.** Once ~5,000 cases have human-confirmed levels, a 1–4B model can learn the *extraction*
   task (not the triage task) and run on-device at ₹0 marginal cost.
5. **On-device ASR.** Voice notes currently require a paid ASR hop; a quantised regional ASR model removes it
   entirely — this is the largest remaining unit-cost item once chat is optimised.
6. **Batching.** Non-urgent explanations (Tier 2) can be batched at 50% discount if a 15-minute delay is
   acceptable; it is not acceptable for `emergency`/`urgent`, which is exactly where the price matters less.

## 9. Guardrails

- `DAILY_BUDGET_INR` (default ₹25) is a hard, in-process ceiling checked **before** every network call.
  Exhausted budget degrades to deterministic mode; requests never fail because of spend.
- Per-case spend is shown in the UI (`Cost of this case`), so a clinician can see when an explanation was
  expensive.
- Tier 2 fires only on an explicit request or a genuine ambiguity trigger, never per turn.
- The dashboard recomputes ₹/consult from real case records; if the Tier-2 share creeps, the number moves and
  the ops runbook kicks in (see [WORKFLOW.md](WORKFLOW.md#9-ops-runbook)).

## 10. What this model does not claim

- It is a **list-price** model. Negotiated enterprise rates, GST, and INR billing quirks will move the number.
- It assumes token counts from a small case set, not a clinical trial.
- It excludes clinician review time, which is the real cost of safety and should be budgeted separately
  (roughly 10–20 seconds per escalated case at a PHC doctor's hourly rate).
- It is not a pricing recommendation. A viable model is ₹1–2 per consultation for private users, free at
  public facilities funded under PM-JAY/NHM, because the platform cost is 10–20× below that price floor.
