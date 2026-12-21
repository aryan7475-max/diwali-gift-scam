/**
 * Generic-first substitution: brand price vs Jan Aushadhi (PMBJP) price for the
 * same molecule and pack. Prices are illustrative 2026 retail/PMBJP figures and
 * exist to make the out-of-pocket story concrete, not to guide prescribing.
 * Setu never recommends a medicine — it shows what a clinician's first-line
 * choice usually costs.
 */

export interface MedicineCost {
  id: string;
  molecule: string;
  brandExample: string;
  pack: string;
  brandInr: number;
  janAushadhiInr: number;
}

export const MEDICINES: MedicineCost[] = [
  { id: "paracetamol", molecule: "Paracetamol 500 mg", brandExample: "Crocin", pack: "15 tablets", brandInr: 42, janAushadhiInr: 9 },
  { id: "amoxicillin", molecule: "Amoxicillin 500 mg", brandExample: "Mox", pack: "10 capsules", brandInr: 125, janAushadhiInr: 38 },
  { id: "ors", molecule: "ORS sachet (WHO low-osmolarity)", brandExample: "Electral", pack: "5 sachets", brandInr: 110, janAushadhiInr: 25 },
  { id: "zinc", molecule: "Zinc 20 mg dispersible", brandExample: "Zinconia", pack: "14 tablets", brandInr: 55, janAushadhiInr: 12 },
  { id: "amlodipine", molecule: "Amlodipine 5 mg", brandExample: "Amlokind", pack: "30 tablets", brandInr: 98, janAushadhiInr: 18 },
  { id: "metformin", molecule: "Metformin 500 mg", brandExample: "Glycomet", pack: "30 tablets", brandInr: 84, janAushadhiInr: 16 },
  { id: "atorvastatin", molecule: "Atorvastatin 10 mg", brandExample: "Atorva", pack: "30 tablets", brandInr: 210, janAushadhiInr: 30 },
  { id: "azithromycin", molecule: "Azithromycin 500 mg", brandExample: "Azithral", pack: "3 tablets", brandInr: 132, janAushadhiInr: 45 },
  { id: "cetirizine", molecule: "Cetirizine 10 mg", brandExample: "Cetzine", pack: "10 tablets", brandInr: 45, janAushadhiInr: 7 },
  { id: "pantoprazole", molecule: "Pantoprazole 40 mg", brandExample: "Pan 40", pack: "15 tablets", brandInr: 168, janAushadhiInr: 27 },
];

const BY_TAG: Record<string, string[]> = {
  fever: ["paracetamol"],
  respiratory: ["paracetamol", "amoxicillin"],
  diarrhoea: ["ors", "zinc"],
  cardiac: ["atorvastatin", "amlodipine"],
  pregnancy: ["paracetamol"],
  tb: [],
};

export function medicinesForTags(tags: string[]): MedicineCost[] {
  const ids = new Set<string>();
  for (const tag of tags) for (const id of BY_TAG[tag] ?? []) ids.add(id);
  return MEDICINES.filter((medicine) => ids.has(medicine.id));
}

export function totals(medicines: MedicineCost[]): { brandInr: number; janAushadhiInr: number; savingInr: number } {
  const brandInr = medicines.reduce((sum, m) => sum + m.brandInr, 0);
  const janAushadhiInr = medicines.reduce((sum, m) => sum + m.janAushadhiInr, 0);
  return { brandInr, janAushadhiInr, savingInr: brandInr - janAushadhiInr };
}
