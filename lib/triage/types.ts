/**
 * Domain types for Setu triage.
 *
 * Design rule: the protocol engine (Tier 0) is the only thing allowed to decide
 * a triage level. Language models may extract facts and explain, never classify.
 */

export type Lang = "en" | "hi";

export type Level = "emergency" | "urgent" | "soon" | "self_care" | "need_info";

export type Sex = "male" | "female" | "other";

export interface Patient {
  /** Age in months. Using months keeps neonates and toddlers in one unit. */
  ageMonths: number;
  sex: Sex;
  /** Only asked when sex is female and age >= 12 years. */
  pregnant?: boolean;
}

export type Bilingual = { en: string; hi: string };

export const SLOT_KEYS = [
  // WHO IMCI general danger signs (children under 5)
  "unableToDrink",
  "vomitsEverything",
  "convulsions",
  "lethargic",
  // respiratory
  "cough",
  "coughDays",
  "fastBreathing",
  "chestIndrawing",
  "stridor",
  "breathlessAtRest",
  "spo2",
  // fever / infection
  "fever",
  "feverDays",
  "neckStiffness",
  "severeHeadache",
  "blurredVision",
  // gastro
  "diarrhoea",
  "diarrhoeaDays",
  "bloodInStool",
  "dehydrationSigns",
  // cardiac / neuro
  "chestPain",
  "chestPainSweating",
  "strokeSigns",
  // pregnancy
  "pregnant",
  "pregnancyBleeding",
  "noFetalMovement",
  "systolicBp",
  // red flags that apply to everyone
  "severeBleeding",
  "abdominalPainSevere",
  "injuryTrauma",
  "dogBite",
  "suicideRisk",
  // intake
  "complaint",
] as const;

export type SlotKey = (typeof SLOT_KEYS)[number];

export type SlotValue = boolean | number | string;

export type Slots = Partial<Record<SlotKey, SlotValue>>;

export type SlotKind = "boolean" | "number" | "enum";

export interface SlotOption {
  value: string;
  label: Bilingual;
}

export interface SlotDef {
  key: SlotKey;
  kind: SlotKind;
  /** Lower number is asked earlier when several questions are applicable. */
  priority: number;
  prompt: Bilingual;
  /** Shown under the question as a hint / unit. */
  hint?: Bilingual;
  options?: SlotOption[];
  /** Question is only relevant for these patients. */
  appliesTo?: (patient: Patient, slots: Slots) => boolean;
}

export interface TriageRule {
  id: string;
  level: Exclude<Level, "need_info">;
  title: Bilingual;
  action: Bilingual;
  /** Clinical source for this rule, shown in the rule trace. */
  protocol: string;
  /**
   * All of these slots must be known before the rule can be evaluated.
   * This is what keeps the engine from silently clearing a red flag it never asked about.
   */
  needs: SlotKey[];
  when: (ctx: RuleContext) => boolean;
  tags?: string[];
  /**
   * Catch-all rule: only considered when no specific rule fired for this patient.
   * Prevents a generic "see a clinician" from overriding specific home-care advice.
   */
  fallback?: boolean;
}

export interface RuleContext {
  patient: Patient;
  /** true when sex is female, age >= 12y and pregnant is not false */
  pregnant: boolean;
  slots: Slots;
}

export interface RuleHit {
  id: string;
  level: Exclude<Level, "need_info">;
  title: Bilingual;
  action: Bilingual;
  protocol: string;
  tags: string[];
}

export interface TriageResult {
  level: Level;
  /** Highest-severity first. */
  hits: RuleHit[];
  redFlag: boolean;
  /** Critical questions that are still unanswered, so the level means less. */
  missingCritical: SlotKey[];
  headline: Bilingual;
  /** True while safety-critical questions are still unanswered. */
  provisional: boolean;
}

export type Tier = 0 | 1 | 2;

export interface Usage {
  inputTokens: number;
  outputTokens: number;
  costInr: number;
  model: string;
  tier: Tier;
  provider: "local" | "remote" | "template";
}

export const LEVEL_ORDER: Record<Level, number> = {
  emergency: 4,
  urgent: 3,
  soon: 2,
  self_care: 1,
  need_info: 0,
};

export const LEVEL_META: Record<
  Level,
  { label: Bilingual; timeframe: Bilingual; tone: "alert" | "warn" | "brand" | "calm" | "muted" }
> = {
  emergency: {
    label: { en: "Emergency", hi: "आपातकाल" },
    timeframe: { en: "Go now — call 108", hi: "अभी जाएँ — 108 पर कॉल करें" },
    tone: "alert",
  },
  urgent: {
    label: { en: "Urgent", hi: "तुरंत" },
    timeframe: { en: "Same day, within 6 hours", hi: "आज ही, 6 घंटे के भीतर" },
    tone: "warn",
  },
  soon: {
    label: { en: "See a clinician", hi: "डॉक्टर से मिलें" },
    timeframe: { en: "Within 24–72 hours", hi: "24–72 घंटे में" },
    tone: "brand",
  },
  self_care: {
    label: { en: "Home care", hi: "घर पर देखभाल" },
    timeframe: { en: "Watch for these warning signs", hi: "इन खतरे के संकेतों पर ध्यान दें" },
    tone: "calm",
  },
  need_info: {
    label: { en: "Needs more info", hi: "और जानकारी चाहिए" },
    timeframe: { en: "Answer a few more questions", hi: "कुछ और सवालों के जवाब दें" },
    tone: "muted",
  },
};
