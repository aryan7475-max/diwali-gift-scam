import { describe, expect, it } from "vitest";
import { NAIVE_BASELINE_INR, blendedCost, costForTier, savingsVsBaseline } from "../lib/cost";

describe("cost model", () => {
  it("keeps tiers ordered by cost", () => {
    expect(costForTier(0)).toBeLessThan(costForTier(1));
    expect(costForTier(1)).toBeLessThan(costForTier(2));
    expect(costForTier(2)).toBeLessThan(NAIVE_BASELINE_INR);
  });

  it("is much cheaper than a frontier model on every turn", () => {
    const perConsult = blendedCost({ 0: 5, 1: 85, 2: 10 });
    expect(perConsult).toBeLessThan(NAIVE_BASELINE_INR * 0.15);
    expect(savingsVsBaseline(perConsult)).toBeGreaterThan(0.8);
  });

  it("never divides by zero on an empty mix", () => {
    expect(blendedCost({ 0: 0, 1: 0, 2: 0 })).toBe(0);
  });

  it("keeps a realistic absolute cost per consult", () => {
    // Sanity band in rupees: cheap enough for a ₹1-per-consult business model.
    expect(blendedCost({ 0: 10, 1: 80, 2: 10 })).toBeLessThan(0.5);
    expect(blendedCost({ 0: 10, 1: 80, 2: 10 })).toBeGreaterThan(0.01);
  });
});
