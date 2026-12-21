import { describe, expect, it } from "vitest";
import { evaluate } from "../lib/triage/engine";
import { MAX_QUESTIONS, nextQuestion } from "../lib/triage/questions";
import { RULES } from "../lib/triage/rules";
import { SLOTS } from "../lib/triage/slots";
import type { Patient, SlotKey, Slots } from "../lib/triage/types";
import { LEVEL_ORDER } from "../lib/triage/types";

const child: Patient = { ageMonths: 24, sex: "male" };
const adult: Patient = { ageMonths: 600, sex: "male" };
const woman: Patient = { ageMonths: 300, sex: "female", pregnant: true };

const CHILD_QUIET: Slots = {
  unableToDrink: false,
  vomitsEverything: false,
  convulsions: false,
  lethargic: false,
};

const ADULT_QUIET: Slots = {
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
};

describe("protocol engine — red flags", () => {
  it("never clears a case it has not asked about", () => {
    const result = evaluate(child, {});
    expect(result.level).toBe("need_info");
    expect(result.provisional).toBe(true);
    expect(result.missingCritical).toContain("convulsions");
  });

  it("classifies any WHO IMCI general danger sign as an emergency", () => {
    for (const sign of ["unableToDrink", "vomitsEverything", "convulsions", "lethargic"] as SlotKey[]) {
      const result = evaluate(child, { ...CHILD_QUIET, [sign]: true });
      expect(result.level, `${sign} must be an emergency`).toBe("emergency");
      expect(result.redFlag).toBe(true);
    }
  });

  it("fires on one danger sign without waiting for the rest of the checklist", () => {
    // Regression: an earlier design required every danger sign to be answered first,
    // which delayed an emergency by three questions.
    expect(evaluate(child, { convulsions: true }).level).toBe("emergency");
    expect(evaluate(adult, { convulsions: true }).level).toBe("emergency");
    expect(evaluate(adult, { lethargic: true }).level).toBe("emergency");
  });

  it("treats chest indrawing or stridor with cough as severe pneumonia", () => {
    const result = evaluate(child, { ...CHILD_QUIET, cough: true, chestIndrawing: true, stridor: false });
    expect(result.level).toBe("emergency");
    expect(result.hits.map((hit) => hit.id)).toContain("imci.severe-pneumonia");
  });

  it("sends fast breathing without indrawing to a same-day visit", () => {
    const result = evaluate(child, {
      ...CHILD_QUIET,
      cough: true,
      coughDays: 2,
      fastBreathing: true,
      chestIndrawing: false,
      stridor: false,
    });
    expect(result.level).toBe("urgent");
    expect(result.hits.map((hit) => hit.id)).toContain("imci.pneumonia");
  });

  it("detects severe dehydration and dysentery separately", () => {
    const severe = evaluate(child, { ...CHILD_QUIET, diarrhoea: true, dehydrationSigns: "severe" });
    expect(severe.level).toBe("emergency");
    const dysentery = evaluate(child, { ...CHILD_QUIET, diarrhoea: true, dehydrationSigns: "none", bloodInStool: true });
    expect(dysentery.hits.map((hit) => hit.id)).toContain("imci.dysentery");
  });

  it("treats fever in a baby under 3 months as an emergency", () => {
    const result = evaluate({ ageMonths: 2, sex: "female" }, { ...CHILD_QUIET, fever: true });
    expect(result.level).toBe("emergency");
    expect(result.hits.map((hit) => hit.id)).toContain("imci.young-infant-fever");
  });

  it("detects possible heart attack, stroke, hypoxia and pre-eclampsia", () => {
    expect(evaluate(adult, { chestPain: true, chestPainSweating: true }).level).toBe("emergency");
    expect(evaluate(adult, { strokeSigns: true }).level).toBe("emergency");
    expect(evaluate(adult, { spo2: 88 }).level).toBe("emergency");
    expect(evaluate(woman, { pregnant: true, severeHeadache: true, blurredVision: false }).level).toBe("emergency");
    expect(evaluate(woman, { pregnant: true, systolicBp: 152 }).level).toBe("emergency");
  });

  it("routes any obstetric bleed to a C-section capable plan", () => {
    const result = evaluate(woman, { pregnant: true, pregnancyBleeding: true, noFetalMovement: false });
    expect(result.level).toBe("emergency");
    expect(result.hits.map((hit) => hit.id)).toContain("pregnancy.bleeding");
  });

  it("does not give home-care advice to an adult with a red flag", () => {
    const result = evaluate(adult, { ...ADULT_QUIET, fever: true, feverDays: 1, chestPain: true, chestPainSweating: false });
    expect(result.level).toBe("urgent");
    expect(result.redFlag).toBe(false);
  });

  it("routes a 3-day adult fever to testing without waiting on every follow-up", () => {
    const result = evaluate(adult, { fever: true, feverDays: 5 });
    expect(result.hits.map((hit) => hit.id)).toContain("adult.fever-3-days");
    expect(result.level).toBe("urgent");
  });

  it("prefers the most severe classification when rules disagree", () => {
    const result = evaluate(child, { ...CHILD_QUIET, cough: true, fastBreathing: true, chestIndrawing: false, stridor: false, fever: true, feverDays: 1 });
    const worst = result.hits.reduce(
      (max, hit) => (LEVEL_ORDER[hit.level] > LEVEL_ORDER[max] ? hit.level : max),
      "self_care" as (typeof result.hits)[number]["level"],
    );
    expect(result.level).toBe(worst);
    expect(result.level).toBe("urgent");
  });
});

describe("question engine", () => {
  it("screens danger signs first for a child", () => {
    expect(nextQuestion(child, {}, [])?.key).toBe("unableToDrink");
  });

  it("does not ask child-only questions to an adult", () => {
    expect(nextQuestion(adult, {}, [])?.key).toBe("convulsions");
  });

  it("stops after the question budget", () => {
    const asked = Object.keys(SLOTS).slice(0, MAX_QUESTIONS) as SlotKey[];
    expect(nextQuestion(child, {}, asked)).toBeNull();
  });

  it("finishes an ordinary adult encounter inside the question budget", () => {
    const slots: Slots = {};
    const scripted: Slots = { fever: true, feverDays: 2 };
    const asked: SlotKey[] = [];

    for (let turn = 0; turn < MAX_QUESTIONS; turn += 1) {
      const question = nextQuestion(adult, slots, asked);
      if (!question) break;
      asked.push(question.key);
      slots[question.key] = scripted[question.key] ?? false;
    }

    const result = evaluate(adult, slots);
    expect(result.provisional).toBe(false);
    expect(result.level).toBe("self_care");
    expect(asked.length).toBeLessThanOrEqual(MAX_QUESTIONS);
  });

  it("does not repeat an answered question", () => {
    const first = nextQuestion(child, {}, []);
    expect(first).not.toBeNull();
    const second = nextQuestion(child, {}, [first!.key]);
    expect(second?.key).not.toBe(first!.key);
  });
});

describe("protocol data integrity", () => {
  it("only references slots that exist", () => {
    for (const rule of RULES) {
      for (const key of rule.needs) expect(SLOTS[key], `${rule.id} needs unknown slot ${key}`).toBeDefined();
    }
  });

  it("has unique ids and a citation for every rule", () => {
    const ids = RULES.map((rule) => rule.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const rule of RULES) {
      expect(rule.protocol.length).toBeGreaterThan(10);
      expect(rule.action.en.length).toBeGreaterThan(10);
      expect(rule.action.hi.length).toBeGreaterThan(5);
    }
  });

  it("never emits a level outside the enum", () => {
    const result = evaluate(adult, {});
    expect(Object.keys(LEVEL_ORDER)).toContain(result.level);
  });
});
