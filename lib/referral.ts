import { FACILITIES, TRANSPORT_INR_PER_KM } from "./facilities";
import type { Capability, Facility } from "./facilities";
import type { Bilingual, Patient, Slots, TriageResult } from "./triage/types";

/** Which capability each protocol rule demands, keyed by rule id. */
const NEEDS_BY_RULE: Record<string, Capability[]> = {
  "imci.general-danger": ["emergency_24x7", "pediatric", "oxygen"],
  "imci.severe-pneumonia": ["oxygen", "pediatric", "iv_fluids"],
  "imci.pneumonia": ["opd", "pediatric"],
  "imci.severe-dehydration": ["iv_fluids", "pediatric"],
  "imci.some-dehydration": ["iv_fluids", "pediatric", "opd"],
  "imci.dysentery": ["opd", "lab"],
  "imci.diarrhoea-home": [],
  "imci.young-infant-fever": ["pediatric", "nicu", "emergency_24x7"],
  "imci.fever-3-days": ["malaria_test", "dengue_test", "lab"],
  "imci.persistent-diarrhoea": ["pediatric", "lab", "opd"],
  "adult.acs": ["emergency_24x7", "ecg", "oxygen"],
  "adult.chest-pain": ["ecg", "emergency_24x7"],
  "adult.stroke": ["ct", "emergency_24x7"],
  "adult.breathless": ["emergency_24x7", "oxygen"],
  "adult.hypoxia": ["emergency_24x7", "oxygen"],
  "adult.meningitis": ["emergency_24x7", "iv_fluids", "lab"],
  "adult.sah": ["ct", "emergency_24x7"],
  "adult.suicide-risk": ["mental_health"],
  "adult.severe-bleeding": ["emergency_24x7", "bloodbank", "surgery"],
  "adult.abdomen": ["surgery", "ultrasound", "lab"],
  "adult.trauma": ["trauma", "xray", "surgery"],
  "adult.dog-bite": ["rabies_vaccine"],
  "adult.tb-suspect": ["tb_test"],
  "adult.fever-3-days": ["malaria_test", "dengue_test", "lab"],
  "pregnancy.bleeding": ["csection", "bloodbank", "emergency_24x7"],
  "pregnancy.preeclampsia-headache": ["csection", "lab", "emergency_24x7"],
  "pregnancy.preeclampsia-vision": ["csection", "lab", "emergency_24x7"],
  "pregnancy.high-bp": ["csection", "lab"],
  "pregnancy.reduced-movement": ["ultrasound", "csection"],
  "pregnancy.routine": ["opd"],
  "general.no-red-flag": ["opd"],
};

const LEVEL_FLOOR: Record<string, Capability[]> = {
  emergency: ["emergency_24x7"],
  urgent: ["opd", "lab"],
  soon: ["opd"],
  self_care: [],
  need_info: [],
};

export interface Requirements {
  must: Capability[];
  reasons: string[];
}

export function requirementsFor(result: TriageResult): Requirements {
  const must = new Set<Capability>();
  // Only the findings that set the final level decide the destination. Otherwise a
  // concurrent lower-severity finding (e.g. a headache rule) drags a CT requirement
  // into an obstetric emergency and sends the patient 50 km in the wrong direction.
  const deciding = result.hits[0] ? result.hits.filter((hit) => hit.level === result.hits[0].level) : [];
  for (const hit of deciding) {
    const caps = NEEDS_BY_RULE[hit.id] ?? (hit.id.startsWith("imci.danger-") ? NEEDS_BY_RULE["imci.general-danger"] : []);
    for (const cap of caps) must.add(cap);
  }
  for (const cap of LEVEL_FLOOR[result.level] ?? []) must.add(cap);
  // A patient who no longer needs a facility should not be routed to one.
  if (result.level === "self_care") must.clear();
  return { must: [...must], reasons: deciding.map((hit) => hit.id) };
}

export interface ReferralOption {
  facility: Facility;
  /** Capabilities this facility covers out of what the case needs. */
  matched: Capability[];
  travelInr: number;
  totalInr: number;
  etaMin: number;
  rationale: Bilingual;
}

export interface ReferralPlan {
  needed: Capability[];
  options: ReferralOption[];
  cheapestCapableInr: number | null;
  biggestHospitalInr: number | null;
  teleconsultOnly: boolean;
  note: Bilingual;
}

function transportInr(km: number): number {
  return Math.round(km * 2 * TRANSPORT_INR_PER_KM);
}

/**
 * In an emergency a public facility is treated as this many minutes closer.
 * Rationale: below ~10 minutes the outcome difference is negligible, while a
 * ₹1,200 bill at a private hospital is the difference between going and not going.
 */
const EMERGENCY_PUBLIC_PREFERENCE_MIN = 10;

function emergencySortKey(facility: Facility): number {
  return facility.kmFromVillage * 2.2 - (facility.public ? EMERGENCY_PUBLIC_PREFERENCE_MIN : 0);
}

function covers(facility: Facility, must: Capability[]): boolean {
  return must.every((cap) => facility.capabilities.includes(cap));
}

export function planReferral(result: TriageResult, _patient: Patient, _slots: Slots): ReferralPlan {
  const { must } = requirementsFor(result);

  if (result.level === "need_info" || result.level === "self_care" || must.length === 0) {
    return {
      needed: [],
      options: [],
      cheapestCapableInr: null,
      biggestHospitalInr: null,
      teleconsultOnly: true,
      note: {
        en: "No facility visit is needed yet. Continue home care and use the warning signs above as your stop rule.",
        hi: "अभी अस्पताल जाने की ज़रूरत नहीं। घर पर देखभाल जारी रखें और ऊपर दिए खतरे के संकेतों को 'रुकने का नियम' मानें।",
      },
    };
  }

  const capable = FACILITIES.filter((facility) => covers(facility, must));
  const pool = capable.length > 0 ? capable : FACILITIES.slice().sort(
    (a, b) => b.capabilities.filter((cap) => must.includes(cap)).length - a.capabilities.filter((cap) => must.includes(cap)).length,
  );

  const options: ReferralOption[] = pool
    .map((facility) => {
      const matched = must.filter((cap) => facility.capabilities.includes(cap));
      const travel = transportInr(facility.kmFromVillage);
      return {
        facility,
        matched,
        travelInr: travel,
        totalInr: travel + facility.visitCostInr,
        etaMin: Math.round(facility.kmFromVillage * 2.2),
        rationale: {
          en: facility.public
            ? `Covers ${matched.length}/${must.length} needs, ${facility.open}, ₹${facility.visitCostInr} typical out-of-pocket.`
            : `Private option, ${facility.open}. Costs roughly ${Math.round(facility.visitCostInr / 150)}× a public facility.`,
          hi: facility.public
            ? `${matched.length}/${must.length} ज़रूरतें पूरी, ${facility.open}, औसत खर्च ₹${facility.visitCostInr}।`
            : `निजी विकल्प, ${facility.open}। सरकारी अस्पताल से लगभग ${Math.round(facility.visitCostInr / 150)} गुना खर्च।`,
        },
      };
    })
    .sort((a, b) => {
      const fit = b.matched.length - a.matched.length;
      if (fit !== 0) return fit;
      if (result.level === "emergency") {
        return emergencySortKey(a.facility) - emergencySortKey(b.facility);
      }
      return a.totalInr - b.totalInr;
    })
    .slice(0, 3);

  const capableInr = options.filter((option) => option.matched.length === must.length).map((o) => o.totalInr);
  const biggest = FACILITIES.filter((f) => f.capabilities.includes("emergency_24x7"))
    .map((f) => f.visitCostInr + transportInr(f.kmFromVillage))
    .sort((a, b) => b - a)[0];

  return {
    needed: must,
    options,
    cheapestCapableInr: capableInr.length ? Math.min(...capableInr) : null,
    biggestHospitalInr: biggest ?? null,
    teleconsultOnly: false,
    note:
      result.level === "emergency"
        ? {
            en: "Go to the closest option that covers every listed need; a public facility within ~10 minutes of the closest is ranked first, so cost never blocks care. Do not travel further than that for the same care.",
            hi: "जो विकल्प सभी ज़रूरतें पूरी करता है उसमें सबसे नज़दीक जाएँ; सबसे नज़दीक से ~10 मिनट के भीतर सरकारी अस्पताल हो तो उसे पहले रखा गया है ताकि खर्च इलाज न रोके। उसी इलाज के लिए और दूर न जाएँ।",
          }
        : {
            en: "Start at the lowest tier that can actually handle this — that is where the cost saving is, without losing safety.",
            hi: "सबसे निचले स्तर से शुरू करें जो यह जाँच संभाल सके — सुरक्षा में समझौता किए बिना यहीं बचत है।",
          },
  };
}
