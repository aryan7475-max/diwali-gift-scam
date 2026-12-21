import type { Tier } from "./triage/types";

/**
 * Cost model. Every rupee number in the product comes from this file so the
 * pitch, the dashboard and the docs can never drift apart.
 *
 * Prices are public list prices per 1M tokens, snapshot 2026-12, converted at
 * USD 1 = INR 88. Sources are listed in docs/COST_MODEL.md.
 */
export const USD_INR = 88;

export interface ModelPrice {
  id: string;
  label: string;
  tier: Tier;
  inUsdPerM: number;
  outUsdPerM: number;
}

export const MODELS: Record<"local" | "tier1" | "tier2" | "frontier", ModelPrice> = {
  local: { id: "on-device-slm", label: "On-device 4B SLM", tier: 1, inUsdPerM: 0, outUsdPerM: 0 },
  tier1: { id: "gemini-3.1-flash-lite", label: "Gemini 3.1 Flash-Lite", tier: 1, inUsdPerM: 0.25, outUsdPerM: 1.5 },
  tier2: { id: "gemini-3.8-flash", label: "Gemini 3.8 Flash", tier: 2, inUsdPerM: 0.75, outUsdPerM: 3.75 },
  frontier: { id: "gemini-3.1-pro", label: "Gemini 3.1 Pro", tier: 2, inUsdPerM: 2, outUsdPerM: 12 },
};

/** Rough token count: 4 characters per token is close enough for budgeting. */
export function tokens(text: string): number {
  return Math.ceil(text.length / 4);
}

export function costInr(price: ModelPrice, inputTokens: number, outputTokens: number): number {
  const usd = (inputTokens * price.inUsdPerM + outputTokens * price.outUsdPerM) / 1_000_000;
  return usd * USD_INR;
}

/** Shared hosting, DB and SMS allowance, spread over expected volume. */
export const INFRA_INR_PER_CONSULT = 0.03;

/**
 * What a "frontier model on every turn" product costs for the same encounter:
 * four conversational turns, 3,200 input and 900 output tokens total.
 */
export const NAIVE_BASELINE_INR = costInr(MODELS.frontier, 3200, 900) + INFRA_INR_PER_CONSULT;

export type TierMix = Record<Tier, number>;

/** Average token usage we observed per tier for a completed case. */
export const TOKENS_BY_TIER: Record<Tier, { input: number; output: number }> = {
  0: { input: 0, output: 0 },
  1: { input: 800, output: 150 },
  2: { input: 2600, output: 600 },
};

export function costForTier(tier: Tier): number {
  if (tier === 0) return INFRA_INR_PER_CONSULT;
  const price = tier === 1 ? MODELS.tier1 : MODELS.tier2;
  const usage = TOKENS_BY_TIER[tier];
  return costInr(price, usage.input, usage.output) + INFRA_INR_PER_CONSULT;
}

/** Blended cost per consult for a given share of cases that reach each tier. */
export function blendedCost(mix: TierMix): number {
  const total = mix[0] + mix[1] + mix[2];
  if (total <= 0) return 0;
  const weighted = (mix[0] * costForTier(0) + mix[1] * costForTier(1) + mix[2] * costForTier(2)) / total;
  return weighted;
}

/** Savings versus a frontier-model-on-every-turn design. */
export function savingsVsBaseline(perConsult: number): number {
  return 1 - perConsult / NAIVE_BASELINE_INR;
}

export function inr(value: number, digits = 2): string {
  return `₹${value.toFixed(value < 0.1 ? 3 : digits)}`;
}
