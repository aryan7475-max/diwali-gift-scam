import { MODELS, costInr, tokens } from "./cost";
import { parseText } from "./triage/nlu";
import type { Lang, Patient, Slots, Tier, Usage } from "./triage/types";

/**
 * Model access layer.
 *
 * Contract: nothing in here may ever be required for a triage decision.
 * - Tier 0: deterministic parser/template (always available, ₹0)
 * - Tier 1: cheap small model for language understanding
 * - Tier 2: stronger model only for explanations of already-decided cases
 *
 * Any failure degrades to Tier 0. The caller never has to handle an exception.
 */

const BASE_URL = process.env.LLM_BASE_URL;
const API_KEY = process.env.LLM_API_KEY;
const TIER1_MODEL = process.env.TIER1_MODEL ?? MODELS.tier1.id;
const TIER2_MODEL = process.env.TIER2_MODEL ?? MODELS.tier2.id;
const DAILY_BUDGET_INR = Number(process.env.DAILY_BUDGET_INR ?? 25);

export const llmStatus = {
  configured: Boolean(BASE_URL && API_KEY),
  baseUrl: BASE_URL ? BASE_URL.replace(/\/\/.*@/, "//") : null,
  tier1Model: TIER1_MODEL,
  tier2Model: TIER2_MODEL,
  dailyBudgetInr: DAILY_BUDGET_INR,
};

let spentTodayInr = 0;
let spendDay = new Date().toISOString().slice(0, 10);

export function recordSpend(cost: number) {
  const today = new Date().toISOString().slice(0, 10);
  if (today !== spendDay) {
    spendDay = today;
    spentTodayInr = 0;
  }
  spentTodayInr += cost;
}

export function budgetRemainingInr(): number {
  return Math.max(0, DAILY_BUDGET_INR - spentTodayInr);
}

function canSpend(): boolean {
  return budgetRemainingInr() > 0.01;
}

interface ChatResult {
  text: string;
  usage: Usage;
}

async function chat(model: string, tier: Tier, system: string, user: string): Promise<ChatResult | null> {
  if (!BASE_URL || !API_KEY || !canSpend()) return null;
  try {
    const response = await fetch(`${BASE_URL.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${API_KEY}` },
      body: JSON.stringify({
        model,
        temperature: 0,
        max_tokens: tier === 2 ? 400 : 220,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      }),
      signal: AbortSignal.timeout(12_000),
    });
    if (!response.ok) return null;
    const data = (await response.json()) as {
      choices?: { message?: { content?: string } }[];
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };
    const text = data.choices?.[0]?.message?.content?.trim();
    if (!text) return null;
    const inputTokens = data.usage?.prompt_tokens ?? tokens(system + user);
    const outputTokens = data.usage?.completion_tokens ?? tokens(text);
    const price = tier === 1 ? MODELS.tier1 : MODELS.tier2;
    const usage: Usage = {
      inputTokens,
      outputTokens,
      costInr: costInr(price, inputTokens, outputTokens),
      model,
      tier,
      provider: "remote",
    };
    recordSpend(usage.costInr);
    return { text, usage };
  } catch {
    return null;
  }
}

const SLOT_SCHEMA = `Return ONLY JSON: {"slots":{...},"summary":"one line"}.
Allowed slot keys and types:
fever(bool) feverDays(number) cough(bool) coughDays(number) diarrhoea(bool) diarrhoeaDays(number)
bloodInStool(bool) dehydrationSigns("none"|"some"|"severe") fastBreathing(bool) chestIndrawing(bool)
stridor(bool) breathlessAtRest(bool) spo2(number) chestPain(bool) chestPainSweating(bool)
strokeSigns(bool) severeHeadache(bool) blurredVision(bool) neckStiffness(bool) convulsions(bool)
lethargic(bool) vomitsEverything(bool) unableToDrink(bool) severeBleeding(bool)
abdominalPainSevere(bool) injuryTrauma(bool) dogBite(bool) suicideRisk(bool)
pregnancyBleeding(bool) noFetalMovement(bool) pregnant(bool) systolicBp(number)
complaint("fever"|"cough"|"diarrhoea"|"chest_pain"|"injury"|"pregnancy"|"other")
Rules: extract only what the text says. Never infer a symptom. If a symptom is denied, set false.
Omit anything not mentioned.`;

export interface StructuredText {
  slots: Slots;
  summary: string;
  usage: Usage;
  /** "remote" means the small model read it; "local" means the deterministic parser did. */
  path: "remote" | "local";
}

export async function structureComplaint(text: string, patient: Patient, lang: Lang): Promise<StructuredText> {
  const local = parseText(text);
  const fallbackSummary = local.matched.length > 0 ? local.matched.join(", ") : text.slice(0, 80);

  const result = await chat(
    TIER1_MODEL,
    1,
    `You are the intake parser for a rural India triage app. Patient: ${patient.ageMonths} months old, ${patient.sex}. Reply in ${lang === "hi" ? "Hindi" : "English"}. ${SLOT_SCHEMA}`,
    text,
  );

  if (!result) {
    return {
      slots: local.slots,
      summary: fallbackSummary,
      path: "local",
      usage: { inputTokens: 0, outputTokens: 0, costInr: 0, model: "tier0-rules", tier: 0, provider: "local" },
    };
  }

  try {
    const json = JSON.parse(result.text.replace(/^```json|```$/g, "").trim()) as { slots?: Slots; summary?: string };
    if (!json.slots || typeof json.slots !== "object") throw new Error("bad shape");
    return { slots: json.slots, summary: json.summary ?? fallbackSummary, path: "remote", usage: result.usage };
  } catch {
    return {
      slots: local.slots,
      summary: fallbackSummary,
      path: "local",
      usage: { inputTokens: result.usage.inputTokens, outputTokens: result.usage.outputTokens, costInr: result.usage.costInr, model: TIER1_MODEL, tier: 1, provider: "remote" },
    };
  }
}

export interface ExplainInput {
  patient: Patient;
  slots: Slots;
  level: string;
  hits: { title: { en: string; hi: string }; action: { en: string; hi: string }; protocol: string }[];
  facility: string | null;
  lang: Lang;
}

/** Phrases a safe explanation must never contain. */
const FORBIDDEN = [/you have\b/i, /diagnos(is|ed)/i, /\bmg\b/i, /prescrib/i, /take .{0,12}(tablet|capsule)/i];

export function templateExplanation(input: ExplainInput): string {
  const hi = input.lang === "hi";
  if (input.hits.length === 0) {
    return hi
      ? "अभी ज़्यादा जानकारी चाहिए। कृपया सवालों के जवाब दें ताकि सुरक्षित सलाह मिल सके।"
      : "More information is needed. Please answer the questions so a safe recommendation can be made.";
  }
  const top = input.hits[0];
  const lines = [
    hi ? `अभी का स्तर: ${input.level}` : `Current level: ${input.level}`,
    `${hi ? top.title.hi : top.title.en} — ${hi ? top.action.hi : top.action.en}`,
    input.facility
      ? hi
        ? `सुझाया गया अस्पताल: ${input.facility}`
        : `Suggested facility: ${input.facility}`
      : "",
    `${hi ? "आधार" : "Based on"}: ${top.protocol}`,
  ];
  return lines.filter(Boolean).join("\n");
}

/**
 * Tier-2 explanation. The triage level is already fixed by the protocol engine,
 * so the model is only asked to explain a decision, never to make one.
 */
export async function explainCase(input: ExplainInput): Promise<{ text: string; usage: Usage; blocked: boolean }> {
  const fallback = {
    text: templateExplanation(input),
    usage: { inputTokens: 0, outputTokens: 0, costInr: 0, model: "tier0-template", tier: 0 as Tier, provider: "template" as const },
  };

  const plan = input.hits.map((hit) => `- ${hit.title.en}: ${hit.action.en} (${hit.protocol})`).join("\n");
  const result = await chat(
    TIER2_MODEL,
    2,
    `You explain a triage decision to a patient in rural India in ${input.lang === "hi" ? "simple Hindi" : "simple English"}.
You must NOT diagnose, must NOT name a medicine or dose, and must NOT add advice beyond the plan.
Use at most 3 short sentences. Mention the level, the next step, and one warning sign.`,
    `Patient: ${input.patient.ageMonths} months, ${input.patient.sex}. Level: ${input.level}.
Plan:
${plan}
Facility: ${input.facility ?? "none"}`,
  );

  if (!result) return { ...fallback, blocked: false };
  if (FORBIDDEN.some((pattern) => pattern.test(result.text))) {
    return { ...fallback, blocked: true };
  }
  return { text: result.text, usage: result.usage, blocked: false };
}
