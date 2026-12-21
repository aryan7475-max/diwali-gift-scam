import { present, type CaseRecord, type CaseView, type Turn } from "./case";
import { all, get, isEmpty, put } from "./store";
import { SEED_CASES } from "./seed";
import { evaluate, criticalSlots } from "./triage/engine";
import { nextQuestion } from "./triage/questions";
import { guessComplaint } from "./triage/nlu";
import { SLOTS } from "./triage/slots";
import { LEVEL_META, type Lang, type Level, type Patient, type Sex, type SlotKey, type SlotValue, type Slots, type Tier } from "./triage/types";
import { INFRA_INR_PER_CONSULT, NAIVE_BASELINE_INR, blendedCost, costForTier } from "./cost";
import { explainCase, llmStatus, structureComplaint } from "./llm";
import { isKnown } from "./triage/slots";

const MAX_AGE_MONTHS = 1200;

function now() {
  return Date.now();
}

function clampAge(ageMonths: number): number {
  if (!Number.isFinite(ageMonths)) return 0;
  return Math.min(MAX_AGE_MONTHS, Math.max(0, Math.round(ageMonths)));
}

function coerce(key: SlotKey, raw: SlotValue): SlotValue | undefined {
  const def = SLOTS[key];
  if (def.kind === "boolean") {
    if (raw === true || raw === "yes") return true;
    if (raw === false || raw === "no") return false;
    return undefined;
  }
  if (def.kind === "number") {
    const value = Number(raw);
    return Number.isFinite(value) && value >= 0 ? value : undefined;
  }
  return typeof raw === "string" && def.options?.some((option) => option.value === raw) ? raw : undefined;
}

function answerLabel(key: SlotKey, value: SlotValue, lang: Lang): string {
  const def = SLOTS[key];
  if (def.kind === "boolean") {
    if (lang === "hi") return value === true ? "हाँ" : "नहीं";
    return value === true ? "Yes" : "No";
  }
  if (def.kind === "enum") {
    const option = def.options?.find((candidate) => candidate.value === value);
    return option ? option.label[lang] : String(value);
  }
  return String(value);
}

function ask(record: CaseRecord, key: SlotKey): void {
  const def = SLOTS[key];
  record.asked.push(key);
  record.pending = key;
  record.transcript.push({
    role: "setu",
    text: def.prompt[record.lang],
    at: now(),
    slot: key,
    meta: def.hint?.[record.lang],
  });
}

/**
 * Move the interview forward: ask the next highest-yield question, or stop.
 * This is the only place that mutates `pending`, which keeps the chat and the
 * protocol engine in exactly one state.
 */
function advance(record: CaseRecord): CaseView {
  const started = now();
  const result = evaluate(record.patient, record.slots);
  const next = nextQuestion(record.patient, record.slots, record.asked);
  const done = result.redFlag || !result.provisional || next === null;
  record.pending = null;

  if (!done && next) ask(record, next.key);

  record.latencyMs = now() - started;
  record.updatedAt = now();
  return present(record);
}

export interface CreateInput {
  ageMonths: number;
  sex: Sex;
  pregnant?: boolean;
  lang?: Lang;
}

export async function createCase(input: CreateInput): Promise<CaseView> {
  await ensureSeed();
  const lang: Lang = input.lang === "hi" ? "hi" : "en";
  const patient: Patient = {
    ageMonths: clampAge(input.ageMonths),
    sex: input.sex,
  };
  const slots: Slots = {};
  if (input.pregnant !== undefined) {
    patient.pregnant = input.pregnant;
    slots.pregnant = input.pregnant;
  }

  const record: CaseRecord = {
    id: Math.random().toString(36).slice(2, 10),
    createdAt: now(),
    updatedAt: now(),
    patient,
    lang,
    slots,
    asked: [],
    pending: null,
    transcript: [
      {
        role: "setu",
        text:
          lang === "hi"
            ? "नमस्ते। मैं सेतु हूँ। मैं इलाज नहीं बताता — मैं यह तय करने में मदद करता हूँ कि कितनी जल्दी और कहाँ इलाज मिले। पहले कुछ सुरक्षा सवाल।"
            : "Namaste, I am Setu. I do not diagnose — I help decide how soon and where care is needed. First, a few safety questions.",
        at: now(),
        meta: "greeting",
      },
    ],
    tiers: [],
    spendInr: 0,
    latencyMs: 0,
    offline: false,
    demo: false,
  };

  const view = advance(record);
  await put(record);
  return view;
}

export async function answerSlot(
  id: string,
  key: SlotKey,
  raw: SlotValue | "skip",
): Promise<CaseView | null> {
  const record = await get(id);
  if (!record || !SLOTS[key]) return null;

  if (!record.asked.includes(key)) record.asked.push(key);
  if (raw !== "skip") {
    const value = coerce(key, raw);
    if (value !== undefined) {
      record.slots[key] = value;
      record.transcript.push({ role: "user", text: answerLabel(key, value, record.lang), at: now(), slot: key });
    }
  } else {
    record.transcript.push({
      role: "user",
      text: record.lang === "hi" ? "पता नहीं / छोड़ें" : "Not sure / skip",
      at: now(),
      slot: key,
    });
  }

  const view = advance(record);
  await put(record);
  return view;
}

export async function submitText(id: string, text: string): Promise<CaseView | null> {
  const record = await get(id);
  const trimmed = text.trim();
  if (!record || trimmed.length === 0) return null;

  record.transcript.push({ role: "user", text: trimmed, at: now() });

  const parsed = await structureComplaint(trimmed, record.patient, record.lang);
  for (const [key, value] of Object.entries(parsed.slots)) {
    if (!(key in SLOTS) || value === undefined) continue;
    const slotKey = key as SlotKey;
    const coerced = coerce(slotKey, value);
    if (coerced !== undefined) record.slots[slotKey] = coerced;
  }
  if (!isKnown(record.slots, "complaint")) {
    const complaint = guessComplaint(record.slots);
    if (complaint) record.slots.complaint = complaint;
  }

  record.tiers.push(parsed.usage.tier);
  record.spendInr += parsed.usage.costInr;
  if (parsed.usage.provider === "remote") record.transcript.push({
    role: "setu",
    text:
      record.lang === "hi"
        ? `समझा: ${parsed.summary}`
        : `Noted: ${parsed.summary}`,
    at: now(),
    meta: "parse",
  });

  // A free-text reply replaces the pending question instead of stalling it.
  if (record.pending && !isKnown(record.slots, record.pending)) record.pending = null;

  const view = advance(record);
  await put(record);
  return view;
}

export async function escalate(id: string): Promise<CaseView | null> {
  const record = await get(id);
  if (!record) return null;
  if (record.transcript.some((turn) => turn.meta === "explanation")) return present(record);

  const view = present(record);
  const explanation = await explainCase({
    patient: record.patient,
    slots: record.slots,
    level: view.level,
    hits: view.hits,
    facility: view.referral.options[0]?.facility.name ?? null,
    lang: record.lang,
  });

  record.tiers.push(explanation.usage.tier);
  record.spendInr += explanation.usage.costInr;
  const turn: Turn = {
    role: "setu",
    text: explanation.text,
    at: now(),
    meta: explanation.blocked ? "explanation-blocked" : "explanation",
  };
  record.transcript.push(turn);
  record.updatedAt = now();
  await put(record);
  return present(record);
}

export interface SyncItem {
  ageMonths: number;
  sex: Sex;
  slots: Slots;
  createdAt?: number;
}

/**
 * Batch intake for ASHA field mode: cases recorded without network are
 * reconciled here, and because they are protocol-only they cost ₹0 to triage.
 */
export async function syncOffline(items: SyncItem[]): Promise<{ accepted: number; emergency: number; urgent: number }> {
  let accepted = 0;
  let emergency = 0;
  let urgent = 0;

  for (const item of items.slice(0, 200)) {
    const patient: Patient = { ageMonths: clampAge(item.ageMonths), sex: item.sex };
    const record: CaseRecord = {
      id: Math.random().toString(36).slice(2, 10),
      createdAt: item.createdAt ?? now(),
      updatedAt: now(),
      patient,
      lang: "hi",
      slots: item.slots,
      asked: criticalSlots(patient, item.slots),
      pending: null,
      transcript: [],
      tiers: [0],
      spendInr: 0,
      latencyMs: 0,
      offline: true,
      demo: false,
    };
    const level = evaluate(patient, record.slots).level;
    if (level === "emergency") emergency += 1;
    if (level === "urgent") urgent += 1;
    await put(record);
    accepted += 1;
  }
  return { accepted, emergency, urgent };
}

export interface Metrics {
  total: number;
  today: number;
  byLevel: Record<Level, number>;
  byTier: Record<Tier, number>;
  spendInr: number;
  avgCostInr: number;
  baselineInr: number;
  savingsPct: number;
  escalationRate: number;
  emergencyRate: number;
  offlineShare: number;
  avgLatencyMs: number;
  dangerCoverage: number;
  llm: typeof llmStatus;
  projection: {
    perConsultInr: number;
    perConsultAt10k: number;
    perConsultAt1L: number;
    plan10kInr: number;
    plan1LInr: number;
  };
  recent: {
    id: string;
    ageMonths: number;
    sex: Sex;
    level: Level;
    tier: Tier;
    costInr: number;
    createdAt: number;
    offline: boolean;
    complaint: string;
  }[];
}

function dominantTier(tiers: Tier[]): Tier {
  if (tiers.includes(2)) return 2;
  if (tiers.includes(1)) return 1;
  return 0;
}

export async function getMetrics(): Promise<Metrics> {
  await ensureSeed();
  const records = await all();
  const byLevel: Record<Level, number> = { emergency: 0, urgent: 0, soon: 0, self_care: 0, need_info: 0 };
  const byTier: Record<Tier, number> = { 0: 0, 1: 0, 2: 0 };
  let spend = 0;
  let latency = 0;
  let escalated = 0;
  let offline = 0;
  let coverageSum = 0;
  const dayStart = new Date();
  dayStart.setHours(0, 0, 0, 0);

  for (const record of records) {
    const result = evaluate(record.patient, record.slots);
    byLevel[result.level] += 1;
    byTier[dominantTier(record.tiers)] += 1;
    spend += record.spendInr;
    latency += record.latencyMs;
    if (record.tiers.includes(2)) escalated += 1;
    if (record.offline) offline += 1;
    const critical = criticalSlots(record.patient, record.slots);
    const answered = critical.filter((key) => isKnown(record.slots, key)).length;
    coverageSum += critical.length === 0 ? 1 : answered / critical.length;
  }

  const total = records.length || 1;
  const mix = { 0: byTier[0], 1: byTier[1], 2: byTier[2] } as Record<Tier, number>;
  const perConsult = blendedCost(mix);
  const measuredAvg = spend / total + INFRA_INR_PER_CONSULT;

  return {
    total: records.length,
    today: records.filter((record) => record.createdAt >= dayStart.getTime()).length,
    byLevel,
    byTier,
    spendInr: spend,
    avgCostInr: measuredAvg,
    baselineInr: NAIVE_BASELINE_INR,
    savingsPct: 1 - measuredAvg / NAIVE_BASELINE_INR,
    escalationRate: escalated / total,
    emergencyRate: byLevel.emergency / total,
    offlineShare: offline / total,
    avgLatencyMs: latency / total,
    dangerCoverage: coverageSum / total,
    llm: llmStatus,
    projection: {
      perConsultInr: perConsult,
      perConsultAt10k: perConsult * 10_000,
      perConsultAt1L: perConsult * 100_000,
      plan10kInr: perConsult * 10_000,
      plan1LInr: perConsult * 100_000,
    },
    recent: records
      .slice()
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 8)
      .map((record) => ({
        id: record.id,
        ageMonths: record.patient.ageMonths,
        sex: record.patient.sex,
        level: evaluate(record.patient, record.slots).level,
        tier: dominantTier(record.tiers),
        costInr: record.spendInr || costForTier(dominantTier(record.tiers)),
        createdAt: record.createdAt,
        offline: record.offline,
        complaint: String(record.slots.complaint ?? "—"),
      })),
  };
}

export function levelLabel(level: Level, lang: Lang): string {
  return LEVEL_META[level].label[lang];
}

let seedPromise: Promise<void> | null = null;

/** Seed once, only when the store is empty, so the dashboard is never blank. */
async function ensureSeed(): Promise<void> {
  if (!seedPromise) seedPromise = seedOnce();
  await seedPromise;
}

async function seedOnce(): Promise<void> {
  if (!(await isEmpty())) return;
  for (const fixture of SEED_CASES) {
    const createdAt = now() - fixture.hoursAgo * 3_600_000;
    const patient: Patient = { ageMonths: fixture.ageMonths, sex: fixture.sex };
    const record: CaseRecord = {
      id: `demo-${Math.random().toString(36).slice(2, 8)}`,
      createdAt,
      updatedAt: createdAt,
      patient,
      lang: "hi",
      slots: fixture.slots,
      asked: criticalSlots(patient, fixture.slots),
      pending: null,
      transcript: [],
      tiers: [fixture.tier],
      spendInr: fixture.tier === 0 ? 0 : costForTier(fixture.tier) - INFRA_INR_PER_CONSULT,
      latencyMs: 0,
      offline: fixture.offline,
      demo: true,
    };
    await put(record);
  }
}
