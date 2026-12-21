import { evaluate } from "./triage/engine";
import { nextQuestion } from "./triage/questions";
import { SLOTS } from "./triage/slots";
import { medicinesForTags, totals, type MedicineCost } from "./medicines";
import { planReferral, type ReferralPlan } from "./referral";
import type { Lang, Patient, RuleHit, SlotDef, SlotKey, Slots, Tier, TriageResult } from "./triage/types";

export interface Turn {
  role: "user" | "setu";
  text: string;
  at: number;
  /** Set when this turn belongs to a specific protocol question. */
  slot?: SlotKey;
  meta?: string;
}

export interface CaseRecord {
  id: string;
  createdAt: number;
  updatedAt: number;
  patient: Patient;
  lang: Lang;
  slots: Slots;
  /** Questions already asked, so nothing is ever repeated. */
  asked: SlotKey[];
  /** Question currently on screen, waiting for an answer. */
  pending: SlotKey | null;
  transcript: Turn[];
  /** Every model tier that touched this case, in order. */
  tiers: Tier[];
  spendInr: number;
  latencyMs: number;
  offline: boolean;
  demo: boolean;
}

export interface CaseView extends CaseRecord {
  level: TriageResult["level"];
  hits: RuleHit[];
  redFlag: boolean;
  provisional: boolean;
  missingCritical: SlotKey[];
  headline: TriageResult["headline"];
  done: boolean;
  currentQuestion: SlotDef | null;
  referral: ReferralPlan;
  medicines: MedicineCost[];
  medicineTotals: { brandInr: number; janAushadhiInr: number; savingInr: number };
}

/**
 * Derive everything the UI shows from the stored facts.
 * Pure and cheap, so it can run on every answer without cache-coherence bugs.
 */
export function present(record: CaseRecord): CaseView {
  const result = evaluate(record.patient, record.slots);
  const next = nextQuestion(record.patient, record.slots, record.asked);
  // A red flag ends the interview immediately: more questions add delay, not safety.
  const done = result.redFlag || !result.provisional || next === null;
  const referral = planReferral(result, record.patient, record.slots);
  const medicines = medicinesForTags(result.hits.flatMap((hit) => hit.tags));

  return {
    ...record,
    level: result.level,
    hits: result.hits,
    redFlag: result.redFlag,
    provisional: result.provisional,
    missingCritical: result.missingCritical,
    headline: result.headline,
    done,
    currentQuestion: done || !record.pending ? null : SLOTS[record.pending],
    referral,
    medicines,
    medicineTotals: totals(medicines),
  };
}
