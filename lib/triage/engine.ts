import { ADULT_CORE, CHILD_DANGER, RULES } from "./rules";
import { isKnown, SLOTS, slotApplies } from "./slots";
import type { Level, Patient, RuleHit, SlotKey, Slots, TriageResult } from "./types";
import { LEVEL_ORDER } from "./types";

/**
 * Slots that must be answered before a triage level can be called "confident".
 * Deliberately short: the goal is to screen every red flag that is plausible
 * for this patient, not to complete a full clinical history.
 */
export function criticalSlots(patient: Patient, slots: Slots): SlotKey[] {
  const base: SlotKey[] =
    patient.ageMonths < 60
      ? [...CHILD_DANGER, "fever", "cough", "diarrhoea"]
      : [...ADULT_CORE, "fever", "cough"];
  const pregnancy: SlotKey[] =
    patient.sex === "female" && patient.ageMonths >= 144 && patient.ageMonths <= 600
      ? ["pregnant", "pregnancyBleeding", "noFetalMovement"]
      : [];
  const all = [...base, ...pregnancy];
  return all.filter((key) => slotApplies(SLOTS[key], patient, slots));
}

function toHit(rule: (typeof RULES)[number]): RuleHit {
  return {
    id: rule.id,
    level: rule.level,
    title: rule.title,
    action: rule.action,
    protocol: rule.protocol,
    tags: rule.tags ?? [],
  };
}

/**
 * Evaluate the protocol. Pure function: same inputs, same output, no I/O.
 *
 * Only rules whose `needs` are fully known may fire, so an unanswered red-flag
 * question can never be silently treated as a "no".
 */
export function evaluate(patient: Patient, slots: Slots): TriageResult {
  const ctx = {
    patient,
    pregnant: slots.pregnant === true || patient.pregnant === true,
    slots,
  };

  const fired = RULES.filter(
    (rule) => rule.needs.every((key) => isKnown(slots, key)) && rule.when(ctx),
  );
  const specific = fired.filter((rule) => !rule.fallback);
  const hits = (specific.length > 0 ? specific : fired)
    .map(toHit)
    .sort((a, b) => LEVEL_ORDER[b.level] - LEVEL_ORDER[a.level]);

  const missingCritical = criticalSlots(patient, slots).filter((key) => !isKnown(slots, key));
  const level: Level = hits[0]?.level ?? "need_info";

  return {
    level,
    hits,
    redFlag: hits.some((hit) => hit.level === "emergency"),
    missingCritical,
    provisional: missingCritical.length > 0,
    headline:
      hits[0]?.title ??
      ({ en: "Answer a few safety questions to get a recommendation", hi: "सुरक्षित सलाह के लिए कुछ सवालों के जवाब दें" } as const),
  };
}

/** True when no further protocol question would change the outcome. */
export function isSettled(result: TriageResult): boolean {
  return !result.provisional;
}
