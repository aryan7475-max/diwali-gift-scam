import { describe, expect, it } from "vitest";
import { guessComplaint, parseText } from "../lib/triage/nlu";

describe("offline Hinglish parser (Tier 0)", () => {
  it("reads symptoms and duration from one sentence", () => {
    const parsed = parseText("3 din se bukhar aur dast hai");
    expect(parsed.slots.fever).toBe(true);
    expect(parsed.slots.feverDays).toBe(3);
    expect(parsed.slots.diarrhoea).toBe(true);
  });

  it("understands word numbers", () => {
    expect(parseText("teen din se khansi").slots.coughDays).toBe(3);
  });

  it("honours negation", () => {
    const parsed = parseText("bukhar nahi hai, sirf khansi hai");
    expect(parsed.slots.fever).toBe(false);
    expect(parsed.slots.cough).toBe(true);
  });

  it("reads Devanagari", () => {
    const parsed = parseText("बच्चे को बुखार और खांसी है");
    expect(parsed.slots.fever).toBe(true);
    expect(parsed.slots.cough).toBe(true);
  });

  it("detects red-flag phrases", () => {
    expect(parseText("bache ko jhatke aa rahe hain").slots.convulsions).toBe(true);
    expect(parseText("saans phool rahi hai").slots.breathlessAtRest).toBe(true);
    expect(parseText("kutte ne kaata").slots.dogBite).toBe(true);
    expect(parseText("seene mein dard aur pasina").slots.chestPain).toBe(true);
  });

  it("does not invent symptoms from unrelated text", () => {
    const parsed = parseText("aaj mausam accha hai");
    expect(Object.keys(parsed.slots)).toHaveLength(0);
  });

  it("extracts age", () => {
    expect(parseText("2 saal ka bacha").ageMonths).toBe(24);
    expect(parseText("6 mahine ki bachi").ageMonths).toBe(6);
  });

  it("maps symptoms to a chief complaint", () => {
    expect(guessComplaint(parseText("bukhar hai").slots)).toBe("fever");
    expect(guessComplaint(parseText("seene mein dard").slots)).toBe("chest_pain");
  });
});
