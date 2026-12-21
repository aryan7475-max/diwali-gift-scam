import { describe, expect, it } from "vitest";
import { evaluate } from "../lib/triage/engine";
import { planReferral, requirementsFor } from "../lib/referral";
import { present } from "../lib/case";
import type { CaseRecord } from "../lib/case";

const adult = { ageMonths: 600, sex: "male" as const };

const quiet = {
  convulsions: false,
  lethargic: false,
  breathlessAtRest: false,
  severeBleeding: false,
  strokeSigns: false,
  chestPain: false,
  chestPainSweating: false,
  severeHeadache: false,
  abdominalPainSevere: false,
  injuryTrauma: false,
  dogBite: false,
  suicideRisk: false,
  neckStiffness: false,
};

describe("referral router", () => {
  it("only sends a stroke to a facility with CT", () => {
    const result = evaluate(adult, { strokeSigns: true });
    const plan = planReferral(result, adult, {});
    expect(plan.needed).toContain("ct");
    expect(plan.options.length).toBeGreaterThan(0);
    for (const option of plan.options) {
      if (option.matched.length === plan.needed.length) {
        expect(option.facility.capabilities).toContain("ct");
      }
    }
  });

  it("keeps obstetric emergencies at C-section + blood bank facilities", () => {
    const woman = { ageMonths: 300, sex: "female" as const, pregnant: true };
    const result = evaluate(woman, { pregnant: true, pregnancyBleeding: true, noFetalMovement: false });
    const plan = planReferral(result, woman, { pregnant: true });
    expect(plan.needed).toEqual(expect.arrayContaining(["csection", "emergency_24x7"]));
    const capable = plan.options.filter((option) => option.matched.length === plan.needed.length);
    expect(capable.length).toBeGreaterThan(0);
  });

  it("does not inherit capability requirements from a lower-severity finding", () => {
    const woman = { ageMonths: 300, sex: "female" as const, pregnant: true };
    // Severe headache also fires the adult headache rule, which wants a CT.
    const result = evaluate(woman, { pregnant: true, severeHeadache: true });
    expect(result.hits.map((hit) => hit.level)).toEqual(expect.arrayContaining(["urgent"]));
    const plan = planReferral(result, woman, { pregnant: true });
    expect(plan.needed).not.toContain("ct");
    expect(plan.needed).toEqual(expect.arrayContaining(["csection", "emergency_24x7"]));
  });

  it("does not route home-care cases to a hospital", () => {
    const result = evaluate(adult, { ...quiet, fever: true, feverDays: 1 });
    const plan = planReferral(result, adult, {});
    expect(result.level).toBe("self_care");
    expect(plan.teleconsultOnly).toBe(true);
    expect(plan.options).toHaveLength(0);
  });

  it("prefers a public emergency facility when travel time is within tolerance", () => {
    const woman = { ageMonths: 312, sex: "female" as const, pregnant: true };
    const result = evaluate(woman, { pregnant: true, severeHeadache: true });
    const plan = planReferral(result, woman, { pregnant: true });
    expect(plan.options[0].facility.public).toBe(true);
    expect(plan.options[0].totalInr).toBeLessThan(plan.options[plan.options.length - 1].totalInr);
  });

  it("prefers a cheaper capable public option over a private one", () => {
    const result = evaluate(adult, { ...quiet, dogBite: true });
    const plan = planReferral(result, adult, {});
    const publicOption = plan.options.find((option) => option.facility.public);
    const privateOption = plan.options.find((option) => !option.facility.public);
    if (publicOption && privateOption) {
      expect(publicOption.totalInr).toBeLessThan(privateOption.totalInr);
    }
  });

  it("derives requirements from the winning rule, not from the level alone", () => {
    const tb = evaluate(adult, { ...quiet, cough: true, coughDays: 15 });
    expect(requirementsFor(tb).must).toContain("tb_test");
  });

  it("ends the interview as soon as a red flag fires", () => {
    const record: CaseRecord = {
      id: "t1",
      createdAt: 0,
      updatedAt: 0,
      patient: adult,
      lang: "en",
      slots: { chestPain: true, chestPainSweating: true },
      asked: ["convulsions", "lethargic", "breathlessAtRest"],
      pending: "severeBleeding",
      transcript: [],
      tiers: [0],
      spendInr: 0,
      latencyMs: 0,
      offline: false,
      demo: false,
    };
    const view = present(record);
    expect(view.done).toBe(true);
    expect(view.currentQuestion).toBeNull();
    expect(view.level).toBe("emergency");
  });
});
