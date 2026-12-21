/**
 * Demo facility graph for Bhopal district + neighbouring Sehore/Raisen/Vidisha.
 * Distances and capabilities are indicative, shaped like MP's public tiering:
 * HWC/PHC (Tier 1) → CHC (Tier 2) → district hospital / medical college (Tier 3).
 * In production this comes from the state HMIS / ABDM facility registry.
 */

export type Capability =
  | "opd"
  | "emergency_24x7"
  | "pediatric"
  | "nicu"
  | "oxygen"
  | "iv_fluids"
  | "ecg"
  | "xray"
  | "ultrasound"
  | "ct"
  | "lab"
  | "bloodbank"
  | "csection"
  | "surgery"
  | "dialysis"
  | "trauma"
  | "rabies_vaccine"
  | "tb_test"
  | "malaria_test"
  | "dengue_test"
  | "mental_health";

export type FacilityTier = 1 | 2 | 3;

export interface Facility {
  id: string;
  name: string;
  /** 1 = HWC/PHC, 2 = CHC, 3 = district hospital or medical college */
  tier: FacilityTier;
  town: string;
  kmFromVillage: number;
  capabilities: Capability[];
  /** Free/very low cost under PM-JAY or state scheme */
  public: boolean;
  pmjay: boolean;
  /** Typical out-of-pocket for this visit: OPD + tests + medicines */
  visitCostInr: number;
  open: "24x7" | "8am-2pm";
}

export const FACILITIES: Facility[] = [
  {
    id: "berasia-hwc",
    name: "Berasia Health & Wellness Centre",
    tier: 1,
    town: "Berasia",
    kmFromVillage: 3,
    capabilities: ["opd", "iv_fluids", "lab", "malaria_test", "tb_test", "mental_health"],
    public: true,
    pmjay: true,
    visitCostInr: 30,
    open: "8am-2pm",
  },
  {
    id: "berasia-phc",
    name: "Berasia PHC",
    tier: 1,
    town: "Berasia",
    kmFromVillage: 6,
    capabilities: ["opd", "iv_fluids", "lab", "malaria_test", "tb_test", "rabies_vaccine", "oxygen", "pediatric"],
    public: true,
    pmjay: true,
    visitCostInr: 60,
    open: "24x7",
  },
  {
    id: "sehore-chc",
    name: "Sehore CHC",
    tier: 2,
    town: "Sehore",
    kmFromVillage: 28,
    capabilities: [
      "opd",
      "emergency_24x7",
      "pediatric",
      "oxygen",
      "iv_fluids",
      "ecg",
      "xray",
      "ultrasound",
      "lab",
      "malaria_test",
      "dengue_test",
      "tb_test",
      "rabies_vaccine",
      "mental_health",
    ],
    public: true,
    pmjay: true,
    visitCostInr: 120,
    open: "24x7",
  },
  {
    id: "raisen-chc",
    name: "Raisen CHC",
    tier: 2,
    town: "Raisen",
    kmFromVillage: 34,
    capabilities: [
      "opd",
      "emergency_24x7",
      "pediatric",
      "oxygen",
      "iv_fluids",
      "ecg",
      "xray",
      "ultrasound",
      "lab",
      "dengue_test",
      "tb_test",
      "mental_health",
    ],
    public: true,
    pmjay: true,
    visitCostInr: 110,
    open: "24x7",
  },
  {
    id: "bhopal-dh",
    name: "Bhopal District Hospital",
    tier: 3,
    town: "Bhopal",
    kmFromVillage: 46,
    capabilities: [
      "opd",
      "emergency_24x7",
      "pediatric",
      "nicu",
      "oxygen",
      "iv_fluids",
      "ecg",
      "xray",
      "ultrasound",
      "lab",
      "bloodbank",
      "csection",
      "surgery",
      "trauma",
      "rabies_vaccine",
      "tb_test",
      "dengue_test",
      "malaria_test",
      "mental_health",
    ],
    public: true,
    pmjay: true,
    visitCostInr: 180,
    open: "24x7",
  },
  {
    id: "hamidia",
    name: "Hamidia Hospital, Bhopal",
    tier: 3,
    town: "Bhopal",
    kmFromVillage: 49,
    capabilities: [
      "opd",
      "emergency_24x7",
      "pediatric",
      "nicu",
      "oxygen",
      "iv_fluids",
      "ecg",
      "xray",
      "ultrasound",
      "ct",
      "lab",
      "bloodbank",
      "csection",
      "surgery",
      "trauma",
      "dialysis",
      "rabies_vaccine",
      "tb_test",
      "dengue_test",
    ],
    public: true,
    pmjay: true,
    visitCostInr: 200,
    open: "24x7",
  },
  {
    id: "aiims-bhopal",
    name: "AIIMS Bhopal",
    tier: 3,
    town: "Bhopal",
    kmFromVillage: 52,
    capabilities: [
      "opd",
      "emergency_24x7",
      "pediatric",
      "nicu",
      "oxygen",
      "iv_fluids",
      "ecg",
      "xray",
      "ultrasound",
      "ct",
      "lab",
      "bloodbank",
      "csection",
      "surgery",
      "trauma",
      "dialysis",
      "mental_health",
      "tb_test",
      "dengue_test",
    ],
    public: true,
    pmjay: true,
    visitCostInr: 220,
    open: "24x7",
  },
  {
    id: "vidisha-dh",
    name: "Vidisha District Hospital",
    tier: 3,
    town: "Vidisha",
    kmFromVillage: 58,
    capabilities: [
      "opd",
      "emergency_24x7",
      "pediatric",
      "oxygen",
      "iv_fluids",
      "ecg",
      "xray",
      "ultrasound",
      "lab",
      "bloodbank",
      "csection",
      "surgery",
      "trauma",
      "rabies_vaccine",
      "tb_test",
    ],
    public: true,
    pmjay: true,
    visitCostInr: 170,
    open: "24x7",
  },
  {
    id: "sarthak-private",
    name: "Sarthak Multispeciality (private)",
    tier: 3,
    town: "Bhopal",
    kmFromVillage: 44,
    capabilities: [
      "opd",
      "emergency_24x7",
      "pediatric",
      "nicu",
      "oxygen",
      "iv_fluids",
      "ecg",
      "xray",
      "ultrasound",
      "ct",
      "lab",
      "bloodbank",
      "csection",
      "surgery",
      "trauma",
      "dialysis",
    ],
    public: false,
    pmjay: false,
    visitCostInr: 1450,
    open: "24x7",
  },
];

/** Two-wheeler/auto fare used for both directions, ₹12/km. */
export const TRANSPORT_INR_PER_KM = 12;
