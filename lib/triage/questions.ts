import { isKnown, SLOTS, slotApplies } from "./slots";
import type { Patient, SlotDef, SlotKey, Slots } from "./types";

/**
 * Hard cap on questions per case. Triage has to stay faster than the walk to
 * the PHC, so we screen the highest-yield red flags and then decide.
 */
export const MAX_QUESTIONS = 12;

/** Applicable, unanswered questions for this patient, in clinical order. */
export function candidates(patient: Patient, slots: Slots): SlotDef[] {
  return Object.values(SLOTS)
    .filter((def) => slotApplies(def, patient, slots) && !isKnown(slots, def.key))
    .sort((a, b) => a.priority - b.priority);
}

export function nextQuestion(patient: Patient, slots: Slots, asked: SlotKey[]): SlotDef | null {
  if (asked.length >= MAX_QUESTIONS) return null;
  return candidates(patient, slots).find((def) => !asked.includes(def.key)) ?? null;
}
