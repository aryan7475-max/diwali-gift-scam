import type { RuleContext, SlotKey, TriageRule } from "./types";

const yes = (c: RuleContext, key: SlotKey) => c.slots[key] === true;
const no = (c: RuleContext, key: SlotKey) => c.slots[key] === false;
const days = (c: RuleContext, key: SlotKey) =>
  typeof c.slots[key] === "number" ? (c.slots[key] as number) : undefined;
const anyYes = (c: RuleContext, keys: SlotKey[]) => keys.some((k) => yes(c, k));
const allNo = (c: RuleContext, keys: SlotKey[]) => keys.every((k) => no(c, k));
const child = (c: RuleContext) => c.patient.ageMonths < 60;
const adult = (c: RuleContext) => c.patient.ageMonths >= 144;

/** WHO IMCI general danger signs for a child under five. */
export const CHILD_DANGER: SlotKey[] = ["unableToDrink", "vomitsEverything", "convulsions", "lethargic"];

/**
 * The adult screen that must be complete before a level is called confident:
 * the killers a caregiver will not volunteer. Rarer red flags (trauma, animal
 * bite, self-harm, acute abdomen) are still screened when the intake reaches them.
 */
export const ADULT_CORE: SlotKey[] = [
  "convulsions",
  "lethargic",
  "breathlessAtRest",
  "severeBleeding",
  "strokeSigns",
  "chestPain",
  "chestPainSweating",
  "severeHeadache",
];

/** Everything an adult is eventually asked about. */
export const ADULT_DANGER: SlotKey[] = [...ADULT_CORE, "abdominalPainSevere", "injuryTrauma", "dogBite", "suicideRisk"];

export const RULES: TriageRule[] = [
  // ---------------------------------------------------------------- child < 5y
  // One rule per danger sign: a single positive finding is conclusive, so it must
  // fire immediately instead of waiting for the rest of the checklist.
  ...CHILD_DANGER.map((sign) => ({
    id: `imci.danger-${sign}`,
    level: "emergency" as const,
    needs: [sign],
    tags: ["imci", "danger-sign"],
    when: (c: RuleContext) => child(c) && yes(c, sign),
    protocol: "WHO IMCI chart booklet, check for general danger signs",
    title: {
      en: "General danger sign in a child under 5",
      hi: "5 वर्ष से छोटे बच्चे में खतरे का सामान्य संकेत",
    },
    action: {
      en: "Go to a 24×7 facility now — do not wait for morning. Keep the child warm, continue feeding, and do not delay referral for paperwork.",
      hi: "तुरंत 24×7 अस्पताल जाएँ — सुबह का इंतज़ार न करें। बच्चे को गर्म रखें, दूध/भोजन जारी रखें, कागज़ी काम के लिए रेफ़रल न रोकें।",
    },
  })),

  {
    id: "imci.severe-pneumonia",
    level: "emergency",
    needs: ["cough", "chestIndrawing", "stridor"],
    tags: ["imci", "respiratory"],
    when: (c) => child(c) && yes(c, "cough") && (yes(c, "chestIndrawing") || yes(c, "stridor")),
    protocol: "WHO IMCI, classify cough or difficult breathing",
    title: { en: "Severe pneumonia", hi: "गंभीर निमोनिया" },
    action: {
      en: "Refer urgently for oxygen and injectable antibiotics. Do not give oral antibiotics and send home.",
      hi: "ऑक्सीजन और इंजेक्शन एंटीबायोटिक के लिए तुरंत रेफ़र करें। केवल खाने वाली दवा देकर घर न भेजें।",
    },
  },
  {
    id: "imci.pneumonia",
    level: "urgent",
    needs: ["cough", "fastBreathing", "chestIndrawing", "stridor"],
    tags: ["imci", "respiratory"],
    when: (c) => child(c) && yes(c, "cough") && yes(c, "fastBreathing") && !yes(c, "chestIndrawing") && !yes(c, "stridor"),
    protocol: "WHO IMCI, fast breathing thresholds (50/min <1y, 40/min 1–5y)",
    title: { en: "Pneumonia — needs an antibiotic today", hi: "निमोनिया — आज एंटीबायोटिक ज़रूरी" },
    action: {
      en: "See a clinician today for oral amoxicillin. Come back at once if breathing gets faster or the child stops feeding.",
      hi: "आज ही डॉक्टर से मिलें, खाने वाली एमोक्सिसिलिन मिलेगी। सांस और तेज़ हो या बच्चा दूध छोड़े तो तुरंत लौटें।",
    },
  },
  {
    id: "imci.severe-dehydration",
    level: "emergency",
    needs: ["diarrhoea", "dehydrationSigns"],
    tags: ["imci", "diarrhoea"],
    when: (c) => child(c) && yes(c, "diarrhoea") && c.slots.dehydrationSigns === "severe",
    protocol: "WHO IMCI, classify diarrhoea (Plan C)",
    title: { en: "Severe dehydration", hi: "गंभीर निर्जलीकरण" },
    action: {
      en: "IV fluids are needed — go to hospital now. Start ORS sips on the way if the child can drink.",
      hi: "IV फ्लूइड ज़रूरी है — अभी अस्पताल जाएँ। रास्ते में बच्चा पी सके तो ORS घूँट-घूँट पिलाएँ।",
    },
  },
  {
    id: "imci.some-dehydration",
    level: "urgent",
    needs: ["diarrhoea", "dehydrationSigns"],
    tags: ["imci", "diarrhoea"],
    when: (c) => child(c) && yes(c, "diarrhoea") && c.slots.dehydrationSigns === "some",
    protocol: "WHO IMCI, classify diarrhoea (Plan B)",
    title: { en: "Some dehydration", hi: "कुछ निर्जलीकरण" },
    action: {
      en: "ORS under observation at the PHC (Plan B), plus zinc for 14 days. Recheck in 4 hours.",
      hi: "PHC में निगरानी में ORS (Plan B) और 14 दिन ज़िंक। 4 घंटे बाद दोबारा जाँच।",
    },
  },
  {
    id: "imci.dysentery",
    level: "urgent",
    needs: ["diarrhoea", "bloodInStool", "dehydrationSigns"],
    tags: ["imci", "diarrhoea"],
    when: (c) =>
      child(c) && yes(c, "diarrhoea") && yes(c, "bloodInStool") && c.slots.dehydrationSigns !== "severe",
    protocol: "WHO IMCI, dysentery classification",
    title: { en: "Dysentery (blood in stool)", hi: "पेचिश (मल में खून)" },
    action: {
      en: "Same-day PHC visit for a stool test and the locally recommended antibiotic. Continue ORS and zinc.",
      hi: "आज ही PHC जाएँ, मल जाँच और स्थानीय एंटीबायोटिक। ORS और ज़िंक जारी रखें।",
    },
  },
  {
    id: "imci.diarrhoea-home",
    level: "self_care",
    needs: ["diarrhoea", "dehydrationSigns", ...CHILD_DANGER],
    tags: ["imci", "diarrhoea"],
    when: (c) => child(c) && yes(c, "diarrhoea") && allNo(c, CHILD_DANGER),
    protocol: "WHO IMCI, Plan A — treat diarrhoea at home",
    title: { en: "Diarrhoea, no dehydration", hi: "दस्त, निर्जलीकरण नहीं" },
    action: {
      en: "ORS after every loose stool, zinc for 14 days, keep feeding. Return at once if the child stops drinking, vomits everything, or has blood in stool.",
      hi: "हर दस्त के बाद ORS, 14 दिन ज़िंक, खाना जारी रखें। पीना बंद करे, सब उल्टी करे या मल में खून आए तो तुरंत लौटें।",
    },
  },
  {
    id: "imci.young-infant-fever",
    level: "emergency",
    needs: ["fever"],
    tags: ["imci", "neonate"],
    when: (c) => c.patient.ageMonths < 3 && yes(c, "fever"),
    protocol: "WHO IMCI / IMNCI: fever in an infant under 2 months is a referral condition",
    title: { en: "Fever in a baby under 3 months", hi: "3 महीने से छोटे बच्चे में बुखार" },
    action: {
      en: "Any fever this young needs same-hour assessment. Go to the district hospital now; keep the baby warm and breastfeeding.",
      hi: "इतनी छोटी उम्र में बुखार की तुरंत जाँच ज़रूरी। अभी ज़िला अस्पताल जाएँ; बच्चे को गर्म रखें और दूध पिलाते रहें।",
    },
  },
  {
    id: "imci.fever-3-days",
    level: "urgent",
    needs: ["fever", "feverDays", ...CHILD_DANGER],
    tags: ["imci", "fever"],
    when: (c) => child(c) && yes(c, "fever") && (days(c, "feverDays") ?? 0) >= 3 && allNo(c, CHILD_DANGER),
    protocol: "IMNCI India: fever 3+ days needs malaria/dengue testing",
    title: { en: "Fever for 3 days or more", hi: "तीन दिन या ज़्यादा बुखार" },
    action: {
      en: "Get a malaria and dengue test at the PHC today. Do not start antibiotics without a test.",
      hi: "आज ही PHC में मलेरिया और डेंगू की जाँच कराएँ। जाँच के बिना एंटीबायोटिक शुरू न करें।",
    },
  },
  {
    id: "imci.fever-mild",
    level: "self_care",
    needs: ["fever", "feverDays", ...CHILD_DANGER],
    tags: ["imci", "fever"],
    when: (c) =>
      child(c) && yes(c, "fever") && (days(c, "feverDays") ?? 99) < 3 && allNo(c, CHILD_DANGER),
    protocol: "WHO IMCI, fever with no danger sign",
    title: { en: "Short fever, no danger signs", hi: "छोटा बुखार, कोई खतरे का संकेत नहीं" },
    action: {
      en: "Fluids, paracetamol by weight, light clothes. See a clinician if fever crosses 3 days or any danger sign appears.",
      hi: "पानी/तरल, वज़न के अनुसार पैरासिटामोल, हल्के कपड़े। 3 दिन से ज़्यादा बुखार या खतरे का संकेत हो तो डॉक्टर को दिखाएँ।",
    },
  },
  {
    id: "imci.cough-cold",
    level: "self_care",
    needs: ["cough", "fastBreathing", "chestIndrawing", "stridor", ...CHILD_DANGER],
    tags: ["imci", "respiratory"],
    when: (c) => child(c) && yes(c, "cough") && allNo(c, ["fastBreathing", "chestIndrawing", "stridor", ...CHILD_DANGER]),
    protocol: "WHO IMCI, no pneumonia: cough or cold",
    title: { en: "Cough or cold, no pneumonia", hi: "खांसी या सर्दी, निमोनिया नहीं" },
    action: {
      en: "Warm fluids, no cough syrup needed for children. Return if breathing becomes fast, chest pulls in, or feeding stops.",
      hi: "गुनगुना पानी, बच्चों को खांसी की सिरप ज़रूरी नहीं। सांस तेज़ हो, पसली धँसे या दूध छूटे तो लौटें।",
    },
  },
  {
    id: "imci.no-red-flag",
    level: "soon",
    fallback: true,
    needs: [...CHILD_DANGER, "fever", "cough", "diarrhoea"],
    tags: ["catch-all"],
    when: (c) => child(c) && allNo(c, [...CHILD_DANGER, "fever", "cough", "diarrhoea"]),
    protocol: "No IMCI classification triggered — clinician review within 72 hours",
    title: { en: "Nothing urgent found, but a clinician should look", hi: "कुछ तुरंत गंभीर नहीं, फिर भी डॉक्टर को दिखाएँ" },
    action: {
      en: "Book a PHC visit within 3 days. Return to Setu at once if feeding stops, breathing changes or fever starts.",
      hi: "3 दिन में PHC विज़िट लें। दूध छूटे, सांस बदले या बुखार आए तो तुरंत सेतु पर लौटें।",
    },
  },
  {
    id: "imci.persistent-diarrhoea",
    level: "urgent",
    needs: ["diarrhoea", "diarrhoeaDays"],
    tags: ["imci", "diarrhoea"],
    when: (c) => yes(c, "diarrhoea") && (days(c, "diarrhoeaDays") ?? 0) >= 14,
    protocol: "WHO IMCI, persistent diarrhoea (14 days or more)",
    title: { en: "Persistent diarrhoea", hi: "लगातार दस्त" },
    action: {
      en: "Needs assessment for malnutrition and a change of feeding plan — PHC today.",
      hi: "कुपोषण की जाँच और खानपान की योजना बदलनी ज़रूरी — आज ही PHC जाएँ।",
    },
  },

  // -------------------------------------------------------------- adults 12y+
  {
    id: "adult.convulsions",
    level: "emergency",
    needs: ["convulsions"],
    tags: ["neuro", "danger-sign"],
    when: (c) => !child(c) && yes(c, "convulsions"),
    protocol: "WHO PEC: a first seizure or status epilepticus needs emergency care",
    title: { en: "Convulsions", hi: "दौरे / झटके" },
    action: {
      en: "Call 108. Turn the person on their side, clear the area, and do not put anything in the mouth.",
      hi: "108 पर कॉल करें। मरीज़ को करवट दिलाएँ, आसपास साफ़ करें, मुँह में कुछ न डालें।",
    },
  },
  {
    id: "adult.unconscious",
    level: "emergency",
    needs: ["lethargic"],
    tags: ["neuro", "danger-sign"],
    when: (c) => !child(c) && yes(c, "lethargic"),
    protocol: "WHO PEC: altered consciousness is a red flag at any age",
    title: { en: "Drowsy or unconscious", hi: "सुस्त या बेहोश" },
    action: {
      en: "Go to hospital now. Do not give food or water to someone who cannot stay awake.",
      hi: "अभी अस्पताल जाएँ। जो जाग न सके उसे खाना-पानी न दें।",
    },
  },
  {
    id: "adult.acs",
    level: "emergency",
    needs: ["chestPain", "chestPainSweating"],
    tags: ["cardiac", "danger-sign"],
    when: (c) => adult(c) && yes(c, "chestPain") && yes(c, "chestPainSweating"),
    protocol: "AHA heart-attack warning signs; WHO HEARTS",
    title: { en: "Possible heart attack", hi: "संभावित हार्ट अटैक" },
    action: {
      en: "Call 108 now. Sit upright, do not drive yourself. Chew 325 mg aspirin only if the 108 doctor confirms and there is no allergy.",
      hi: "अभी 108 पर कॉल करें। सीधे बैठें, खुद गाड़ी न चलाएँ। 108 डॉक्टर कहे और एलर्जी न हो तो 325 mg एस्पिरिन चबाएँ।",
    },
  },
  {
    id: "adult.chest-pain",
    level: "urgent",
    needs: ["chestPain", "chestPainSweating"],
    tags: ["cardiac"],
    when: (c) => adult(c) && yes(c, "chestPain") && !yes(c, "chestPainSweating"),
    protocol: "AHA: new chest pain needs an ECG the same day",
    title: { en: "Chest pain needs an ECG today", hi: "सीने का दर्द — आज ECG ज़रूरी" },
    action: {
      en: "Go to a CHC or district hospital today for an ECG. If pain increases, spreads to the jaw or arm, or you sweat — call 108.",
      hi: "आज ही CHC या ज़िला अस्पताल में ECG कराएँ। दर्द बढ़े, जबड़े/हाथ तक जाए या पसीना आए — 108 कॉल करें।",
    },
  },
  {
    id: "adult.stroke",
    level: "emergency",
    needs: ["strokeSigns"],
    tags: ["neuro", "danger-sign"],
    when: (c) => yes(c, "strokeSigns"),
    protocol: "FAST stroke screen; thrombolysis window is time-critical",
    title: { en: "Possible stroke", hi: "संभावित स्ट्रोक" },
    action: {
      en: "Call 108 and note the exact time symptoms started — treatment is time-limited. Do not give food or water.",
      hi: "108 पर कॉल करें और लक्षण शुरू होने का समय लिखें — इलाज समय-सीमा में है। कुछ खिलाएँ-पिलाएँ नहीं।",
    },
  },
  {
    id: "adult.breathless",
    level: "emergency",
    needs: ["breathlessAtRest"],
    tags: ["respiratory", "danger-sign"],
    when: (c) => yes(c, "breathlessAtRest"),
    protocol: "WHO PEC: respiratory distress at rest",
    title: { en: "Breathless at rest", hi: "आराम में भी सांस फूलना" },
    action: {
      en: "Go to hospital now. Sit the person upright and loosen tight clothing.",
      hi: "अभी अस्पताल जाएँ। मरीज़ को सीधा बैठाएँ और तंग कपड़े ढीले करें।",
    },
  },
  {
    id: "adult.hypoxia",
    level: "emergency",
    needs: ["spo2"],
    tags: ["respiratory", "danger-sign"],
    when: (c) => adult(c) && typeof c.slots.spo2 === "number" && (c.slots.spo2 as number) < 94,
    protocol: "WHO: oxygen saturation below 94% needs hospital assessment",
    title: { en: "Low oxygen level", hi: "ऑक्सीजन स्तर कम" },
    action: {
      en: "SpO₂ under 94% needs oxygen assessment — go to hospital now.",
      hi: "SpO₂ 94% से कम है — ऑक्सीजन जाँच के लिए अभी अस्पताल जाएँ।",
    },
  },
  {
    id: "adult.meningitis",
    level: "emergency",
    needs: ["fever", "neckStiffness"],
    tags: ["infection", "danger-sign"],
    when: (c) => adult(c) && yes(c, "fever") && yes(c, "neckStiffness"),
    protocol: "WHO PEC: fever with neck stiffness",
    title: { en: "Fever with a stiff neck", hi: "बुखार के साथ गर्दन अकड़ी" },
    action: {
      en: "Go to hospital now — this needs urgent assessment for meningitis.",
      hi: "अभी अस्पताल जाएँ — मेनिनजाइटिस की तुरंत जाँच ज़रूरी है।",
    },
  },
  {
    id: "adult.sah",
    level: "urgent",
    needs: ["severeHeadache"],
    tags: ["neuro"],
    when: (c) => adult(c) && yes(c, "severeHeadache"),
    protocol: "Sudden severe headache: same-day CT/neuro review",
    title: { en: "Sudden severe headache", hi: "अचानक तेज़ सिरदर्द" },
    action: {
      en: "Get a same-day assessment at a facility with CT or referral capacity.",
      hi: "CT या रेफ़रल सुविधा वाले अस्पताल में आज ही जाँच कराएँ।",
    },
  },
  {
    id: "adult.suicide-risk",
    level: "emergency",
    needs: ["suicideRisk"],
    tags: ["mental-health", "danger-sign"],
    when: (c) => yes(c, "suicideRisk"),
    protocol: "Tele-MANAS 14416; do not leave the person alone",
    title: { en: "Suicidal thoughts need immediate human support", hi: "आत्मघाती विचार — तुरंत मानव सहायता" },
    action: {
      en: "Please call Tele-MANAS 14416 now and stay with the person. Setu will not try to counsel through chat.",
      hi: "अभी Tele-MANAS 14416 पर कॉल करें और व्यक्ति के साथ रहें। सेतु चैट से सलाह नहीं देगा।",
    },
  },
  {
    id: "adult.severe-bleeding",
    level: "emergency",
    needs: ["severeBleeding"],
    tags: ["trauma", "danger-sign"],
    when: (c) => yes(c, "severeBleeding"),
    protocol: "WHO PEC: haemorrhage control and urgent referral",
    title: { en: "Heavy bleeding", hi: "बहुत ज़्यादा खून बहना" },
    action: {
      en: "Press firmly on the wound, keep the person lying down, and call 108.",
      hi: "घाव पर कसकर दबाएँ, मरीज़ को लिटाएँ और 108 पर कॉल करें।",
    },
  },
  {
    id: "adult.abdomen",
    level: "urgent",
    needs: ["abdominalPainSevere"],
    tags: ["surgical"],
    when: (c) => adult(c) && yes(c, "abdominalPainSevere"),
    protocol: "Acute abdomen red flags — surgical review",
    title: { en: "Severe abdominal pain", hi: "पेट में तेज़ दर्द" },
    action: {
      en: "Go to a CHC or district hospital today. Do not eat or drink until reviewed; avoid painkillers that mask the exam.",
      hi: "आज ही CHC या ज़िला अस्पताल जाएँ। जाँच से पहले कुछ खाएँ-पिएँ नहीं; दर्द छिपाने वाली दवा न लें।",
    },
  },
  {
    id: "adult.trauma",
    level: "urgent",
    needs: ["injuryTrauma"],
    tags: ["trauma"],
    when: (c) => yes(c, "injuryTrauma"),
    protocol: "Trauma: assess for fracture/head injury the same day",
    title: { en: "Injury needs assessment", hi: "चोट की जाँच ज़रूरी" },
    action: {
      en: "Get the injury examined today. Return at once for vomiting, drowsiness, or inability to move a limb.",
      hi: "आज ही चोट की जाँच कराएँ। उल्टी, सुस्ती या अंग न हिल पाने पर तुरंत लौटें।",
    },
  },
  {
    id: "adult.dog-bite",
    level: "urgent",
    needs: ["dogBite"],
    tags: ["rabies"],
    when: (c) => yes(c, "dogBite"),
    protocol: "WHO rabies guidance / National Rabies Control Programme",
    title: { en: "Animal bite — rabies prevention starts today", hi: "जानवर का काटना — रेबीज़ रोकथाम आज से" },
    action: {
      en: "Wash the wound with soap and running water for 15 minutes, then get the first anti-rabies vaccine dose today. Do not apply chilli, lime or turmeric.",
      hi: "घाव को साबुन और बहते पानी से 15 मिनट धोएँ, आज ही रेबीज़ वैक्सीन की पहली खुराक लें। मिर्च, नींबू या हल्दी न लगाएँ।",
    },
  },
  {
    id: "adult.tb-suspect",
    level: "urgent",
    needs: ["cough", "coughDays"],
    tags: ["tb"],
    when: (c) => yes(c, "cough") && (days(c, "coughDays") ?? 0) >= 14,
    protocol: "NTEP: cough for 2 weeks or more needs sputum testing",
    title: { en: "Cough for 2 weeks — test for TB", hi: "दो हफ़्ते की खांसी — टीबी जाँच" },
    action: {
      en: "Give a sputum sample at the nearest NTEP lab. TB testing and treatment are free.",
      hi: "नज़दीकी NTEP लैब में बलगम का नमूना दें। टीबी जाँच और इलाज मुफ़्त है।",
    },
  },
  {
    id: "adult.fever-3-days",
    level: "urgent",
    needs: ["fever", "feverDays"],
    tags: ["fever"],
    when: (c) => adult(c) && yes(c, "fever") && (days(c, "feverDays") ?? 0) >= 3,
    protocol: "NVBDCP: fever 3+ days needs malaria/dengue testing",
    title: { en: "Fever for 3 days or more", hi: "तीन दिन या ज़्यादा बुखार" },
    action: {
      en: "Get malaria and dengue tests today. Avoid self-prescribed antibiotics and painkillers before the test.",
      hi: "आज ही मलेरिया और डेंगू की जाँच कराएँ। जाँच से पहले खुद से एंटीबायोटिक/दर्द निवारक न लें।",
    },
  },
  {
    id: "adult.fever-mild",
    level: "self_care",
    needs: ["fever", "feverDays", "lethargic"],
    tags: ["fever"],
    when: (c) => adult(c) && yes(c, "fever") && (days(c, "feverDays") ?? 99) < 3 && allNo(c, ["lethargic"]),
    protocol: "Fever under 3 days without red flags",
    title: { en: "Short fever, no red flags", hi: "छोटा बुखार, कोई खतरे का संकेत नहीं" },
    action: {
      en: "Fluids and paracetamol. Test if fever crosses 3 days, or if there is breathlessness, rash or bleeding.",
      hi: "तरल और पैरासिटामोल। 3 दिन से ज़्यादा बुखार, सांस फूलना, चकत्ते या खून आने पर जाँच कराएँ।",
    },
  },
  {
    id: "adult.uri",
    level: "self_care",
    needs: ["cough", "fever", "feverDays"],
    tags: ["respiratory"],
    when: (c) => adult(c) && yes(c, "cough") && (days(c, "feverDays") ?? 0) < 3,
    protocol: "Upper respiratory infection without red flags",
    title: { en: "Cough or cold without red flags", hi: "खांसी-सर्दी, कोई खतरे का संकेत नहीं" },
    action: {
      en: "Warm fluids, steam, rest. Antibiotics do not help a viral cold. See a clinician if it lasts beyond 2 weeks.",
      hi: "गुनगुना पानी, भाप, आराम। वायरल सर्दी में एंटीबायोटिक काम नहीं करती। 2 हफ़्ते से ज़्यादा रहे तो डॉक्टर को दिखाएँ।",
    },
  },
  {
    id: "pregnancy.bleeding",
    level: "emergency",
    needs: ["pregnant", "pregnancyBleeding"],
    tags: ["pregnancy", "danger-sign"],
    when: (c) => c.pregnant && yes(c, "pregnancyBleeding"),
    protocol: "WHO ANC: antepartum haemorrhage is an obstetric emergency",
    title: { en: "Bleeding in pregnancy", hi: "गर्भावस्था में रक्तस्राव" },
    action: {
      en: "Go to a facility with a blood bank and C-section capacity now. Call 108 — do not travel by bike.",
      hi: "अभी ब्लड बैंक और सिज़ेरियन सुविधा वाले अस्पताल जाएँ। 108 कॉल करें — बाइक से न जाएँ।",
    },
  },
  {
    id: "pregnancy.preeclampsia-headache",
    level: "emergency",
    needs: ["pregnant", "severeHeadache"],
    tags: ["pregnancy", "danger-sign"],
    when: (c) => c.pregnant && yes(c, "severeHeadache"),
    protocol: "WHO ANC: severe headache in pregnancy is a pre-eclampsia warning sign",
    title: { en: "Severe headache in pregnancy", hi: "गर्भावस्था में तेज़ सिरदर्द" },
    action: {
      en: "Get BP and urine protein checked today at a facility that can handle eclampsia. Do not wait for the next antenatal visit.",
      hi: "आज ही ऐसे अस्पताल में बीपी और यूरिन प्रोटीन जाँच कराएँ जहाँ एक्लेम्पसिया संभाल सकें। अगली ANC विज़िट का इंतज़ार न करें।",
    },
  },
  {
    id: "pregnancy.preeclampsia-vision",
    level: "emergency",
    needs: ["pregnant", "blurredVision"],
    tags: ["pregnancy", "danger-sign"],
    when: (c) => c.pregnant && yes(c, "blurredVision"),
    protocol: "WHO ANC: visual disturbance in pregnancy is a pre-eclampsia warning sign",
    title: { en: "Blurred vision in pregnancy", hi: "गर्भावस्था में धुंधला दिखना" },
    action: {
      en: "Go for an urgent BP check at a C-section-capable facility. Blurred vision can be the first sign of eclampsia.",
      hi: "सिज़ेरियन सुविधा वाले अस्पताल में तुरंत बीपी जाँच कराएँ। धुंधला दिखना एक्लेम्पसिया का पहला संकेत हो सकता है।",
    },
  },
  {
    id: "pregnancy.high-bp",
    level: "emergency",
    needs: ["pregnant", "systolicBp"],
    tags: ["pregnancy", "danger-sign"],
    when: (c) => c.pregnant && typeof c.slots.systolicBp === "number" && (c.slots.systolicBp as number) >= 140,
    protocol: "WHO ANC: systolic BP 140 mmHg or more in pregnancy",
    title: { en: "High BP in pregnancy", hi: "गर्भावस्था में उच्च बीपी" },
    action: {
      en: "Get reviewed today at a C-section-capable facility. Do not take BP medicine on your own.",
      hi: "आज ही सिज़ेरियन सुविधा वाले अस्पताल में जाँच कराएँ। बीपी की दवा खुद न लें।",
    },
  },
  {
    id: "pregnancy.reduced-movement",
    level: "emergency",
    needs: ["pregnant", "noFetalMovement"],
    tags: ["pregnancy", "danger-sign"],
    when: (c) => c.pregnant && yes(c, "noFetalMovement"),
    protocol: "WHO ANC: reduced fetal movements need same-day assessment",
    title: { en: "Reduced baby movements", hi: "बच्चे की हलचल कम" },
    action: {
      en: "Go for a fetal heart check today — do not wait for the next antenatal visit.",
      hi: "आज ही बच्चे की धड़कन की जाँच कराएँ — अगली ANC विज़िट का इंतज़ार न करें।",
    },
  },
  {
    id: "pregnancy.routine",
    level: "soon",
    needs: ["pregnant", "pregnancyBleeding", "noFetalMovement", "severeHeadache"],
    tags: ["pregnancy"],
    when: (c) => c.pregnant && allNo(c, ["pregnancyBleeding", "noFetalMovement", "severeHeadache"]),
    protocol: "WHO ANC schedule (8 contacts)",
    title: { en: "Continue antenatal care", hi: "प्रसवपूर्व देखभाल जारी रखें" },
    action: {
      en: "Keep the next ANC visit, take iron and folic acid, and get BP checked at every visit.",
      hi: "अगली ANC विज़िट पर जाएँ, आयरन-फोलिक एसिड लें, हर विज़िट पर बीपी जँचवाएँ।",
    },
  },
  {
    id: "general.no-red-flag",
    level: "soon",
    fallback: true,
    needs: [...ADULT_DANGER, "fever", "cough"],
    tags: ["catch-all"],
    when: (c) => adult(c) && allNo(c, ADULT_DANGER),
    protocol: "No red flag identified — clinician review within 72 hours",
    title: { en: "No red flag found, but a clinician should look", hi: "कोई खतरे का संकेत नहीं, फिर भी डॉक्टर को दिखाएँ" },
    action: {
      en: "Book a PHC visit within 3 days. Come back to Setu at once if anything gets worse.",
      hi: "3 दिन में PHC विज़िट लें। हालत बिगड़े तो तुरंत सेतु पर लौटें।",
    },
  },
];
