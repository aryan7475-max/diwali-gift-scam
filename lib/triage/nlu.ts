import type { SlotKey, Slots } from "./types";

/**
 * Tier-0.5 language understanding: a deterministic Hinglish/Devanagari/English
 * keyword + negation parser. It runs offline, costs ₹0 and is what keeps the
 * product usable when there is no model, no network, or no budget left.
 * It is intentionally dumb and auditable — the LLM tier can only improve on it.
 */

type Entry = { key: SlotKey; pattern: RegExp };

/**
 * Devanagari matras are not \w characters in JS, so \b silently fails on Hindi.
 * These lookarounds treat letters, numbers and combining marks as one word class.
 */
const B = "(?<![\\p{L}\\p{N}\\p{M}])";
const E = "(?![\\p{L}\\p{N}\\p{M}])";
const rx = (body: string) => new RegExp(`${B}(?:${body})${E}`, "iu");

const LEXICON: Entry[] = [
  { key: "fever", pattern: rx("fever|bukhaar|bukhar|बुखार|ज्वर|temperature") },
  { key: "cough", pattern: rx("cough|khansi|khasi|खांसी|खाँसी") },
  { key: "diarrhoea", pattern: rx("dast|loose motions?|diarrh\\w*|दस्त|पतला मल") },
  { key: "fastBreathing", pattern: rx("tez saans|saans tez|fast breathing|तेज़ सांस|तेज सांस") },
  { key: "breathlessAtRest", pattern: rx("saans phool|saans nahi aa|breathless|short(?:ness)? of breath|दम घुट|सांस फूल") },
  { key: "chestPain", pattern: rx("chest pain|seene? mein dard|सीने में दर्द|सीना भारी") },
  { key: "convulsions", pattern: rx("fits|convulsion\\w*|seizure\\w*|jhatke|मिर्गी|दौरे|झटके") },
  { key: "lethargic", pattern: rx("behosh|unconscious|lethargic|bahut sust|बेहोश|सुस्त") },
  { key: "vomitsEverything", pattern: rx("sab kuch ulti|vomit(?:s)? everything|सब कुछ उल्टी") },
  { key: "unableToDrink", pattern: rx("pi nahi|doodh nahi|not drinking|unable to drink|पी नहीं|दूध नहीं") },
  { key: "bloodInStool", pattern: rx("khoon.{0,20}(?:potty|stool|latrine)|blood in (?:stool|potty)|मल में खून") },
  { key: "strokeSigns", pattern: rx("lakwa|paralysis|slurred speech|face droop|लकवा") },
  { key: "severeHeadache", pattern: rx("tez sir ?dard|severe headache|सिरदर्द|सिर में दर्द") },
  { key: "blurredVision", pattern: rx("dhundhla|blurred vision|धुंधला") },
  { key: "neckStiffness", pattern: rx("gardan akdi|neck stiff|गर्दन अकड़") },
  { key: "pregnancyBleeding", pattern: rx("bleeding.{0,20}(?:pregnan|garbh)|pregnan.{0,20}bleeding|गर्भ.{0,20}खून") },
  { key: "noFetalMovement", pattern: rx("baby (?:ka )?movement kam|hulchul kam|reduced fetal|हलचल कम") },
  { key: "dogBite", pattern: rx("kutta|kutte|dog bite|कुत्ता|कुत्ते") },
  { key: "injuryTrauma", pattern: rx("accident|gir gaya|gir gayi|injury|चोट|दुर्घटना") },
  { key: "severeBleeding", pattern: rx("bahut khoon|heavy bleeding|बहुत खून") },
  { key: "abdominalPainSevere", pattern: rx("pet (?:mein )?dard|stomach pain|पेट दर्द") },
  { key: "suicideRisk", pattern: rx("suicide|self[- ]harm|atmahatya|आत्महत्या") },
  { key: "chestPainSweating", pattern: rx("pasina|sweating|पसीना") },
];

const NEGATION = rx("nahi|nahin|nhi|no|not|without|bina|नहीं|बिना");
const DURATION = new RegExp(`${B}(\\d{1,2}|ek|do|teen|char|paanch|chhe|saat|aath|das|पंद्रह|दो|तीन|चार|पांच|आठ|दस)\\s*(?:din|days?|दिन)${E}`, "iu");
const YEARS = new RegExp(`${B}(\\d{1,2})\\s*(?:saal|sal|year|years|साल|वर्ष)${E}`, "iu");
const MONTHS = new RegExp(`${B}(\\d{1,2})\\s*(?:mahine|mahina|month|months|महीने|माह)${E}`, "iu");

const WORD_NUMBERS: Record<string, number> = {
  ek: 1, do: 2, teen: 3, char: 4, paanch: 5, chhe: 6, saat: 7, aath: 8, das: 10,
  "दो": 2, "तीन": 3, "चार": 4, "पांच": 5, "आठ": 8, "दस": 10, "पंद्रह": 15,
};

export interface ParsedText {
  slots: Slots;
  matched: string[];
  ageMonths?: number;
}

/**
 * Negation is clause-scoped: "bukhar nahi hai, khansi hai" denies fever only.
 * Anything after a comma/full stop belongs to a new clause and is ignored.
 */
function nearbyNegation(text: string, index: number, length: number): boolean {
  const before = text.slice(Math.max(0, index - 16), index).split(/[,.;|।]/).pop() ?? "";
  const after = text.slice(index + length, index + length + 16).split(/[,.;|।]/)[0] ?? "";
  return NEGATION.test(before) || NEGATION.test(after);
}

/** Extract facts from free text. Never infers a symptom that is not literally there. */
export function parseText(text: string): ParsedText {
  const slots: Slots = {};
  const matched: string[] = [];

  for (const entry of LEXICON) {
    const match = entry.pattern.exec(text);
    if (!match) continue;
    const value = !nearbyNegation(text, match.index, match[0].length);
    // Never let a later mention overwrite an explicit positive with a negative.
    if (slots[entry.key] === true) continue;
    slots[entry.key] = value;
    if (value) matched.push(match[0].trim());
  }

  const duration = DURATION.exec(text);
  if (duration) {
    const raw = duration[1].toLowerCase();
    const days = WORD_NUMBERS[raw] ?? Number(raw);
    if (Number.isFinite(days)) {
      // Attach the duration to the first symptom mentioned in the sentence.
      const target = (["fever", "cough", "diarrhoea"] as SlotKey[]).find((key) => slots[key] === true);
      if (target) {
        slots[target === "fever" ? "feverDays" : target === "cough" ? "coughDays" : "diarrhoeaDays"] = days;
      }
    }
  }

  const years = YEARS.exec(text);
  const months = MONTHS.exec(text);
  const parsed: ParsedText = { slots, matched };
  if (years) parsed.ageMonths = Number(years[1]) * 12;
  else if (months) parsed.ageMonths = Number(months[1]);
  return parsed;
}

/** Map free text onto the complaint enum so the question engine can focus. */
export function guessComplaint(slots: Slots): string | undefined {
  if (slots.chestPain === true) return "chest_pain";
  if (slots.diarrhoea === true) return "diarrhoea";
  if (slots.cough === true) return "cough";
  if (slots.fever === true) return "fever";
  if (slots.injuryTrauma === true) return "injury";
  if (slots.pregnant === true) return "pregnancy";
  return undefined;
}
