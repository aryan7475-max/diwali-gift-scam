import type { SlotKey, Slots, Tier } from "./triage/types";

/**
 * Demo dataset. Twelve synthetic encounters shaped like a real week at a
 * Bhopal-district HWC: mostly mild, a few red flags, two synced from the field
 * with no network. No real patient data is used anywhere in this repo.
 */
export interface SeedCase {
  ageMonths: number;
  sex: "male" | "female";
  slots: Slots;
  tier: Tier;
  offline: boolean;
  hoursAgo: number;
}

const s = (entries: Partial<Record<SlotKey, Slots[SlotKey]>>) => entries as Slots;

export const SEED_CASES: SeedCase[] = [
  { ageMonths: 30, sex: "male", tier: 1, offline: false, hoursAgo: 1, slots: s({ complaint: "fever", fever: true, feverDays: 1, cough: false, diarrhoea: false, unableToDrink: false, vomitsEverything: false, convulsions: false, lethargic: false }) },
  { ageMonths: 36, sex: "female", tier: 1, offline: false, hoursAgo: 2, slots: s({ complaint: "cough", cough: true, coughDays: 3, fever: true, feverDays: 3, fastBreathing: true, chestIndrawing: false, stridor: false, unableToDrink: false, vomitsEverything: false, convulsions: false, lethargic: false }) },
  { ageMonths: 8, sex: "male", tier: 1, offline: false, hoursAgo: 3, slots: s({ complaint: "diarrhoea", diarrhoea: true, diarrhoeaDays: 3, bloodInStool: false, dehydrationSigns: "some", fever: false, cough: false, unableToDrink: false, vomitsEverything: false, convulsions: false, lethargic: false }) },
  { ageMonths: 600, sex: "male", tier: 1, offline: false, hoursAgo: 4, slots: s({ complaint: "chest_pain", chestPain: true, chestPainSweating: true, breathlessAtRest: false, severeBleeding: false, strokeSigns: false, convulsions: false, lethargic: false, severeHeadache: false, abdominalPainSevere: false, injuryTrauma: false, dogBite: false, suicideRisk: false }) },
  { ageMonths: 420, sex: "female", tier: 2, offline: false, hoursAgo: 5, slots: s({ complaint: "fever", fever: true, feverDays: 5, neckStiffness: false, lethargic: false, cough: false, diarrhoea: false, chestPain: false, chestPainSweating: false, strokeSigns: false, severeBleeding: false, severeHeadache: false, abdominalPainSevere: false, injuryTrauma: false, dogBite: false, suicideRisk: false, breathlessAtRest: false, convulsions: false }) },
  { ageMonths: 48, sex: "male", tier: 1, offline: false, hoursAgo: 6, slots: s({ complaint: "cough", cough: true, coughDays: 15, fever: false, diarrhoea: false, chestPain: false, chestPainSweating: false, strokeSigns: false, severeBleeding: false, severeHeadache: false, abdominalPainSevere: false, injuryTrauma: false, dogBite: false, suicideRisk: false, breathlessAtRest: false, convulsions: false, lethargic: false }) },
  { ageMonths: 780, sex: "male", tier: 2, offline: false, hoursAgo: 7, slots: s({ complaint: "other", strokeSigns: true, convulsions: false, lethargic: false, severeBleeding: false, chestPain: false, chestPainSweating: false, severeHeadache: false, abdominalPainSevere: false, injuryTrauma: false, dogBite: false, suicideRisk: false, breathlessAtRest: false }) },
  { ageMonths: 300, sex: "female", tier: 2, offline: false, hoursAgo: 8, slots: s({ complaint: "pregnancy", pregnant: true, pregnancyBleeding: false, noFetalMovement: false, severeHeadache: true, blurredVision: true, systolicBp: 150 }) },
  { ageMonths: 24, sex: "female", tier: 0, offline: true, hoursAgo: 10, slots: s({ complaint: "diarrhoea", diarrhoea: true, diarrhoeaDays: 2, dehydrationSigns: "severe", bloodInStool: false, unableToDrink: true, vomitsEverything: true, convulsions: false, lethargic: true }) },
  { ageMonths: 240, sex: "male", tier: 0, offline: true, hoursAgo: 12, slots: s({ complaint: "other", fever: false, cough: false, convulsions: false, lethargic: false, breathlessAtRest: false, severeBleeding: false, strokeSigns: false, chestPain: false, chestPainSweating: false, severeHeadache: false, abdominalPainSevere: false, injuryTrauma: false, dogBite: false, suicideRisk: false }) },
  { ageMonths: 18, sex: "male", tier: 1, offline: false, hoursAgo: 20, slots: s({ complaint: "fever", fever: true, feverDays: 2, convulsions: true, unableToDrink: false, vomitsEverything: false, lethargic: false, cough: false, diarrhoea: false }) },
  { ageMonths: 144, sex: "female", tier: 0, offline: false, hoursAgo: 26, slots: s({ complaint: "pregnancy", pregnant: true, pregnancyBleeding: false, noFetalMovement: false, severeHeadache: false, blurredVision: false }) },
];
