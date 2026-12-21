import type { Patient, SlotDef, SlotKey, Slots } from "./types";

const under5 = (p: Patient) => p.ageMonths < 60;
const over12 = (p: Patient) => p.ageMonths >= 144;

const durationOptions = (unit: { en: string; hi: string }) => [
  { value: "1", label: { en: `1 ${unit.en}`, hi: `1 ${unit.hi}` } },
  { value: "3", label: { en: `2–3 ${unit.en}`, hi: `2–3 ${unit.hi}` } },
  { value: "5", label: { en: `4–7 ${unit.en}`, hi: `4–7 ${unit.hi}` } },
  { value: "8", label: { en: `More than a week`, hi: `एक हफ़्ते से ज़्यादा` } },
];

/**
 * Single source of truth for every fact Setu can collect.
 * The question engine, the Hinglish parser and the UI chips all read this table,
 * so a new clinical question is added in exactly one place.
 */
export const SLOTS: Record<SlotKey, SlotDef> = {
  unableToDrink: {
    key: "unableToDrink",
    kind: "boolean",
    priority: 1,
    appliesTo: under5,
    prompt: {
      en: "Is the child unable to drink or breastfeed?",
      hi: "क्या बच्चा दूध या पानी पी नहीं पा रहा?",
    },
    hint: { en: "WHO IMCI general danger sign", hi: "WHO IMCI खतरे का संकेत" },
  },
  vomitsEverything: {
    key: "vomitsEverything",
    kind: "boolean",
    priority: 2,
    appliesTo: under5,
    prompt: { en: "Does the child vomit everything?", hi: "क्या बच्चा सब कुछ उल्टी कर देता है?" },
  },
  convulsions: {
    key: "convulsions",
    kind: "boolean",
    priority: 3,
    prompt: { en: "Any fits or convulsions?", hi: "क्या दौरे या झटके आए हैं?" },
  },
  lethargic: {
    key: "lethargic",
    kind: "boolean",
    priority: 4,
    prompt: {
      en: "Is the person unusually drowsy, unconscious or hard to wake?",
      hi: "क्या मरीज़ बहुत सुस्त, बेहोश या जगाने पर मुश्किल से जाग रहा है?",
    },
  },
  breathlessAtRest: {
    key: "breathlessAtRest",
    kind: "boolean",
    priority: 5,
    prompt: {
      en: "Short of breath even while sitting still?",
      hi: "बैठे-बैठे भी सांस फूल रही है?",
    },
  },
  chestPain: {
    key: "chestPain",
    kind: "boolean",
    priority: 6,
    appliesTo: over12,
    prompt: { en: "Chest pain or pressure right now?", hi: "अभी सीने में दर्द या भारीपन?" },
  },
  chestPainSweating: {
    key: "chestPainSweating",
    kind: "boolean",
    priority: 7,
    appliesTo: (p, s) => over12(p) && s.chestPain === true,
    prompt: {
      en: "With the chest pain: sweating, nausea or pain down the left arm?",
      hi: "दर्द के साथ पसीना, उल्टी जैसा या बाएँ हाथ में दर्द?",
    },
    hint: { en: "Possible heart attack pattern", hi: "हार्ट अटैक का संभावित पैटर्न" },
  },
  strokeSigns: {
    key: "strokeSigns",
    kind: "boolean",
    priority: 8,
    appliesTo: over12,
    prompt: {
      en: "Sudden face droop, weak arm or slurred speech?",
      hi: "अचानक चेहरा टेढ़ा, हाथ में कमज़ोरी या बोली लड़खड़ाना?",
    },
    hint: { en: "FAST stroke screen", hi: "FAST स्ट्रोक जाँच" },
  },
  severeBleeding: {
    key: "severeBleeding",
    kind: "boolean",
    priority: 9,
    prompt: { en: "Heavy bleeding that is not stopping?", hi: "बहुत ज़्यादा खून बह रहा है?" },
  },
  fever: {
    key: "fever",
    kind: "boolean",
    priority: 10,
    prompt: { en: "Fever in the last 24 hours?", hi: "पिछले 24 घंटे में बुखार?" },
  },
  feverDays: {
    key: "feverDays",
    kind: "number",
    priority: 11,
    appliesTo: (_p, s) => s.fever === true,
    prompt: { en: "For how long has there been fever?", hi: "बुखार कितने दिन से है?" },
    options: durationOptions({ en: "day", hi: "दिन" }),
  },
  cough: {
    key: "cough",
    kind: "boolean",
    priority: 12,
    prompt: { en: "Cough or difficulty breathing?", hi: "खांसी या सांस लेने में तकलीफ़?" },
  },
  coughDays: {
    key: "coughDays",
    kind: "number",
    priority: 13,
    appliesTo: (_p, s) => s.cough === true,
    prompt: { en: "For how long has there been cough?", hi: "खांसी कितने दिन से है?" },
    options: durationOptions({ en: "day", hi: "दिन" }),
  },
  fastBreathing: {
    key: "fastBreathing",
    kind: "boolean",
    priority: 14,
    appliesTo: (p, s) => under5(p) && s.cough === true,
    prompt: {
      en: "Breathing faster than usual (count breaths for one minute)?",
      hi: "सांस सामान्य से तेज़ (एक मिनट सांसें गिनें)?",
    },
    hint: {
      en: "Fast = 50+/min under 1 year, 40+/min for 1–5 years",
      hi: "तेज़ = 1 वर्ष से छोटे में 50+, 1–5 वर्ष में 40+",
    },
  },
  chestIndrawing: {
    key: "chestIndrawing",
    kind: "boolean",
    priority: 15,
    appliesTo: (p, s) => under5(p) && s.cough === true,
    prompt: {
      en: "Lower chest sucking in with each breath?",
      hi: "सांस लेते समय पसलियों के नीचे धँसना?",
    },
  },
  stridor: {
    key: "stridor",
    kind: "boolean",
    priority: 16,
    appliesTo: (p, s) => under5(p) && s.cough === true,
    prompt: {
      en: "Harsh noise while breathing in, when calm?",
      hi: "शांत अवस्था में सांस लेते समय सीटी जैसी आवाज़?",
    },
  },
  diarrhoea: {
    key: "diarrhoea",
    kind: "boolean",
    priority: 17,
    prompt: { en: "Loose stools or diarrhoea?", hi: "दस्त या पतला मल?" },
  },
  diarrhoeaDays: {
    key: "diarrhoeaDays",
    kind: "number",
    priority: 18,
    appliesTo: (_p, s) => s.diarrhoea === true,
    prompt: { en: "For how many days?", hi: "कितने दिन से?" },
    options: durationOptions({ en: "day", hi: "दिन" }),
  },
  bloodInStool: {
    key: "bloodInStool",
    kind: "boolean",
    priority: 19,
    appliesTo: (_p, s) => s.diarrhoea === true,
    prompt: { en: "Blood in the stool?", hi: "मल में खून?" },
  },
  dehydrationSigns: {
    key: "dehydrationSigns",
    kind: "enum",
    priority: 20,
    appliesTo: (p, s) => under5(p) && s.diarrhoea === true,
    prompt: {
      en: "How many dehydration signs are visible?",
      hi: "निर्जलीकरण के कितने संकेत दिख रहे हैं?",
    },
    hint: {
      en: "Sunken eyes, skin pinch slow, drinking poorly/eagerly, restlessness",
      hi: "धँसी आँखें, त्वचा धीरे लौटना, पीने में असमर्थ/बहुत प्यास, बेचैनी",
    },
    options: [
      { value: "none", label: { en: "None", hi: "कोई नहीं" } },
      { value: "some", label: { en: "Two or more", hi: "दो या ज़्यादा" } },
      { value: "severe", label: { en: "Severe signs", hi: "गंभीर संकेत" } },
    ],
  },
  neckStiffness: {
    key: "neckStiffness",
    kind: "boolean",
    priority: 21,
    appliesTo: (p, s) => !under5(p) && s.fever === true,
    prompt: { en: "Stiff neck, or light hurting the eyes?", hi: "गर्दन अकड़ी, रोशनी से आँखों में दर्द?" },
  },
  severeHeadache: {
    key: "severeHeadache",
    kind: "boolean",
    priority: 9,
    prompt: { en: "Sudden worst-ever headache?", hi: "अचानक अब तक का सबसे तेज़ सिरदर्द?" },
  },
  blurredVision: {
    key: "blurredVision",
    kind: "boolean",
    priority: 23,
    prompt: { en: "Blurred vision or seeing spots?", hi: "धुंधला दिखना या धब्बे दिखना?" },
  },
  pregnant: {
    key: "pregnant",
    kind: "boolean",
    // Asked early and deliberately: pregnancy status changes which red flags exist at all.
    priority: 4.5,
    appliesTo: (p) => p.sex === "female" && p.ageMonths >= 144 && p.ageMonths <= 600,
    prompt: { en: "Is she pregnant?", hi: "क्या वे गर्भवती हैं?" },
  },
  pregnancyBleeding: {
    key: "pregnancyBleeding",
    kind: "boolean",
    priority: 25,
    appliesTo: (_p, s) => s.pregnant === true,
    prompt: { en: "Any bleeding from the vagina?", hi: "योनि से खून आ रहा है?" },
  },
  noFetalMovement: {
    key: "noFetalMovement",
    kind: "boolean",
    priority: 26,
    appliesTo: (_p, s) => s.pregnant === true,
    prompt: { en: "Is the baby moving less than usual?", hi: "बच्चे की हलचल सामान्य से कम?" },
  },
  systolicBp: {
    key: "systolicBp",
    kind: "number",
    priority: 27,
    appliesTo: (_p, s) => s.pregnant === true,
    prompt: { en: "Systolic BP, if measured (top number)", hi: "सिस्टोलिक बीपी, अगर नापा हो (ऊपर की संख्या)" },
    hint: { en: "Skip if no BP cuff available", hi: "बीपी मशीन न हो तो छोड़ें" },
  },
  abdominalPainSevere: {
    key: "abdominalPainSevere",
    kind: "boolean",
    priority: 28,
    prompt: { en: "Severe belly pain, or belly hard as a board?", hi: "पेट में तेज़ दर्द, या पेट कड़ा?" },
  },
  injuryTrauma: {
    key: "injuryTrauma",
    kind: "boolean",
    priority: 29,
    prompt: { en: "Accident, fall or injury today?", hi: "आज कोई दुर्घटना, गिरना या चोट?" },
  },
  dogBite: {
    key: "dogBite",
    kind: "boolean",
    priority: 30,
    prompt: { en: "Animal bite or scratch?", hi: "किसी जानवर ने काटा या खरोंचा?" },
  },
  spo2: {
    key: "spo2",
    kind: "number",
    priority: 31,
    appliesTo: (p, s) => !under5(p) && (s.breathlessAtRest === true || s.cough === true),
    prompt: { en: "Oxygen level (SpO₂), if you have a pulse oximeter", hi: "ऑक्सीजन स्तर (SpO₂), अगर पल्स ऑक्सीमीटर हो" },
    hint: { en: "Enter 70–100. Skip if not available.", hi: "70–100 दर्ज करें। न हो तो छोड़ें।" },
  },
  suicideRisk: {
    key: "suicideRisk",
    kind: "boolean",
    priority: 32,
    prompt: {
      en: "Is there any thought of self-harm? (answered privately)",
      hi: "क्या खुद को नुकसान पहुँचाने का ख़्याल आता है? (गोपनीय)",
    },
    hint: {
      en: "Any yes → immediate human support, never a chatbot reply alone",
      hi: "हाँ → तुरंत मानव सहायता, चैटबॉट अकेले जवाब न दे",
    },
  },
  complaint: {
    key: "complaint",
    kind: "enum",
    priority: 33,
    prompt: { en: "What is the main problem today?", hi: "आज मुख्य समस्या क्या है?" },
    options: [
      { value: "fever", label: { en: "Fever", hi: "बुखार" } },
      { value: "cough", label: { en: "Cough / breathing", hi: "खांसी / सांस" } },
      { value: "diarrhoea", label: { en: "Loose motions", hi: "दस्त" } },
      { value: "chest_pain", label: { en: "Chest pain", hi: "सीने में दर्द" } },
      { value: "injury", label: { en: "Injury", hi: "चोट" } },
      { value: "pregnancy", label: { en: "Pregnancy", hi: "गर्भावस्था" } },
      { value: "other", label: { en: "Something else", hi: "कुछ और" } },
    ],
  },
};

export function isKnown(slots: Slots, key: SlotKey): boolean {
  return slots[key] !== undefined && slots[key] !== "";
}

export function slotApplies(def: SlotDef, patient: Patient, slots: Slots): boolean {
  return def.appliesTo ? def.appliesTo(patient, slots) : true;
}
