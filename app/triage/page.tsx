"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Nav } from "@/components/Nav";
import { LevelBadge } from "@/components/LevelBadge";
import { criticalSlots } from "@/lib/triage/engine";
import type { CaseView } from "@/lib/case";
import type { Lang, Sex, SlotValue } from "@/lib/triage/types";
import { LEVEL_META } from "@/lib/triage/types";

const COPY = {
  en: {
    intakeTitle: "Start a triage",
    intakeBody: "Three facts are enough to begin. Setu will ask the safety questions that matter for this age group.",
    age: "Age",
    years: "years",
    months: "months",
    sex: "Sex",
    male: "Male",
    female: "Female",
    other: "Other",
    pregnant: "Currently pregnant?",
    optional: "asked later if relevant",
    start: "Begin triage",
    try: "Try a sample",
    chat: "Conversation",
    result: "Recommendation",
    yes: "Yes",
    no: "No",
    notSure: "Not sure",
    placeholder: "Type in Hindi, Hinglish or English…",
    send: "Send",
    emergency: "Emergency — act now",
    call: "Call 108",
    why: "Why this level",
    next: "What to do now",
    referral: "Where to go",
    cheaper: "Cheapest capable option",
    biggest: "Most expensive capable option",
    generics: "Generic-first medicine cost",
    brand: "Brand",
    generic: "Jan Aushadhi",
    save: "You save",
    explain: "Explain this simply (Tier 2)",
    explaining: "Explaining…",
    newCase: "New case",
    checks: "safety checks answered",
    provisional: "Still screening — this level can change",
    partial: "Screening paused — some safety checks unanswered",
    settled: "Screening complete",
    provisionalNote: "This level is provisional: safety questions are still unanswered, so it may be too low. A low level here is not reassurance.",
    spend: "Cost of this case",
    tiers: "Tiers used",
    noFacility: "No facility visit needed yet",
    offline: "Protocol engine only · works without network",
  },
  hi: {
    intakeTitle: "जाँच शुरू करें",
    intakeBody: "शुरू करने के लिए तीन जानकारी काफ़ी है। सेतु इस उम्र के लिए ज़रूरी सुरक्षा सवाल पूछेगा।",
    age: "उम्र",
    years: "वर्ष",
    months: "महीने",
    sex: "लिंग",
    male: "पुरुष",
    female: "महिला",
    other: "अन्य",
    pregnant: "क्या गर्भवती हैं?",
    optional: "ज़रूरत पड़ने पर बाद में पूछा जाएगा",
    start: "जाँच शुरू करें",
    try: "नमूना आज़माएँ",
    chat: "बातचीत",
    result: "सलाह",
    yes: "हाँ",
    no: "नहीं",
    notSure: "पता नहीं",
    placeholder: "हिंदी, हिंग्लिश या अंग्रेज़ी में लिखें…",
    send: "भेजें",
    emergency: "आपातकाल — अभी कार्रवाई करें",
    call: "108 पर कॉल करें",
    why: "यह स्तर क्यों",
    next: "अब क्या करें",
    referral: "कहाँ जाएँ",
    cheaper: "सबसे सस्ता सक्षम विकल्प",
    biggest: "सबसे महंगा सक्षम विकल्प",
    generics: "जेनेरिक दवा खर्च",
    brand: "ब्रांड",
    generic: "जन औषधि",
    save: "बचत",
    explain: "आसान भाषा में समझाएँ (Tier 2)",
    explaining: "समझा रहे हैं…",
    newCase: "नया केस",
    checks: "सुरक्षा जाँच पूरी",
    provisional: "जाँच अभी जारी — स्तर बदल सकता है",
    partial: "जाँच अधूरी — कुछ सुरक्षा जाँच बाकी",
    settled: "जाँच पूरी",
    provisionalNote: "यह स्तर अभी अधूरा है: कुछ सुरक्षा सवाल बाकी हैं, इसलिए स्तर कम भी हो सकता है। कम स्तर को ढाढ़स न मानें।",
    spend: "इस केस का खर्च",
    tiers: "इस्तेमाल किए स्तर",
    noFacility: "अभी अस्पताल जाने की ज़रूरत नहीं",
    offline: "केवल प्रोटोकॉल इंजन · बिना नेटवर्क चलेगा",
  },
};

const PRESETS = [
  { label: "Child · 2y · fever", age: "2", unit: "years", sex: "male" },
  { label: "Adult · 64y · chest pain", age: "64", unit: "years", sex: "male" },
  { label: "Pregnant · 26y", age: "26", unit: "years", sex: "female" },
];

type AgeUnit = "years" | "months";

export default function TriagePage() {
  const [lang, setLang] = useState<Lang>("en");
  const [age, setAge] = useState("2");
  const [unit, setUnit] = useState<AgeUnit>("years");
  const [sex, setSex] = useState<Sex>("male");
  const [pregnant, setPregnant] = useState<boolean | undefined>(undefined);
  const [view, setView] = useState<CaseView | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [numberInput, setNumberInput] = useState("");
  const scroller = useRef<HTMLDivElement>(null);

  const t = COPY[lang];
  const ageMonths = Math.round((Number(age) || 0) * (unit === "years" ? 12 : 1));
  const showPregnant = sex === "female" && ageMonths >= 144 && ageMonths <= 600;

  const coverage = useMemo(() => {
    if (!view) return { answered: 0, total: 0 };
    const critical = criticalSlots(view.patient, view.slots);
    return {
      total: critical.length,
      answered: critical.filter((key) => view.slots[key] !== undefined).length,
    };
  }, [view]);

  useEffect(() => {
    if (scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight;
  }, [view?.transcript.length]);

  async function call<T>(url: string, body: unknown): Promise<T | null> {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!response.ok) throw new Error(await response.text());
      return (await response.json()) as T;
    } catch {
      setError(lang === "hi" ? "कुछ गड़बड़ हुई। दोबारा कोशिश करें।" : "Something went wrong. Please try again.");
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function start() {
    const next = await call<CaseView>("/api/cases", {
      ageMonths,
      sex,
      pregnant: showPregnant ? pregnant : undefined,
      lang,
    });
    if (next) setView(next);
  }

  async function answer(value: SlotValue | "skip") {
    if (!view?.currentQuestion) return;
    const key = view.currentQuestion.key;
    const next = await call<CaseView>(`/api/cases/${view.id}/answer`, { key, value });
    if (next) {
      setView(next);
      setNumberInput("");
    }
  }

  async function sendText() {
    if (!view || !text.trim()) return;
    const body = text.trim();
    setText("");
    const next = await call<CaseView>(`/api/cases/${view.id}/text`, { text: body });
    if (next) setView(next);
  }

  async function explain() {
    if (!view) return;
    const next = await call<CaseView>(`/api/cases/${view.id}/explain`, {});
    if (next) setView(next);
  }

  function reset() {
    setView(null);
    setError(null);
    setText("");
    setNumberInput("");
  }

  return (
    <>
      <Nav />
      <main className="mx-auto max-w-6xl px-5 py-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{view ? t.chat : t.intakeTitle}</h1>
            <p className="mt-1 max-w-xl text-sm text-ink/55">
              {view ? t.offline : t.intakeBody}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex overflow-hidden rounded-full border border-line bg-white p-0.5">
              {(["en", "hi"] as Lang[]).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setLang(code)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                    lang === code ? "bg-brand text-white" : "text-ink/60 hover:text-ink"
                  }`}
                >
                  {code === "en" ? "EN" : "हिं"}
                </button>
              ))}
            </div>
            {view ? (
              <button type="button" onClick={reset} className="btn-ghost">
                {t.newCase}
              </button>
            ) : null}
          </div>
        </div>

        {error ? (
          <div className="mb-4 rounded-xl border border-alert/20 bg-alert-soft px-4 py-2.5 text-sm text-alert">{error}</div>
        ) : null}

        {!view ? (
          <section className="mx-auto max-w-xl">
            <div className="card-pad">
              <div className="grid gap-5">
                <div>
                  <p className="label">{t.age}</p>
                  <div className="mt-2 flex gap-2">
                    <input
                      type="number"
                      min={0}
                      value={age}
                      onChange={(event) => setAge(event.target.value)}
                      className="field tabular w-28"
                      aria-label={t.age}
                    />
                    <div className="flex overflow-hidden rounded-xl border border-line bg-white">
                      {(["years", "months"] as AgeUnit[]).map((option) => (
                        <button
                          key={option}
                          type="button"
                          onClick={() => setUnit(option)}
                          className={`px-3 text-sm font-medium transition ${
                            unit === option ? "bg-brand text-white" : "text-ink/60 hover:bg-mist"
                          }`}
                        >
                          {option === "years" ? t.years : t.months}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div>
                  <p className="label">{t.sex}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {(["male", "female", "other"] as Sex[]).map((option) => (
                      <button
                        key={option}
                        type="button"
                        onClick={() => {
                          setSex(option);
                          setPregnant(undefined);
                        }}
                        className={`rounded-full border px-4 py-2 text-sm font-medium transition ${
                          sex === option
                            ? "border-brand bg-brand-soft text-brand-dark"
                            : "border-line bg-white text-ink/70 hover:border-brand/40"
                        }`}
                      >
                        {t[option]}
                      </button>
                    ))}
                  </div>
                </div>

                {showPregnant ? (
                  <div>
                    <p className="label">
                      {t.pregnant} <span className="font-normal normal-case tracking-normal text-ink/35">· {t.optional}</span>
                    </p>
                    <div className="mt-2 flex gap-2">
                      {[true, false].map((option) => (
                        <button
                          key={String(option)}
                          type="button"
                          onClick={() => setPregnant(option)}
                          className={`rounded-full border px-4 py-2 text-sm font-medium transition ${
                            pregnant === option
                              ? "border-brand bg-brand-soft text-brand-dark"
                              : "border-line bg-white text-ink/70 hover:border-brand/40"
                          }`}
                        >
                          {option ? t.yes : t.no}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}

                <button type="button" onClick={start} disabled={busy || ageMonths <= 0} className="btn w-full">
                  {t.start}
                </button>

                <div className="border-t border-line pt-4">
                  <p className="label">{t.try}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {PRESETS.map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => {
                          setAge(preset.age);
                          setUnit(preset.unit as AgeUnit);
                          setSex(preset.sex as Sex);
                          setPregnant(undefined);
                        }}
                        className="chip text-xs"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </section>
        ) : (
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
            {/* Conversation */}
            <section className="card flex h-[620px] flex-col overflow-hidden">
              <header className="flex items-center justify-between border-b border-line px-4 py-2.5">
                <span className="label">{t.chat}</span>
                <span className="text-[11px] font-medium text-ink/40 tabular">
                  {view.patient.ageMonths < 24
                    ? `${view.patient.ageMonths} mo`
                    : `${Math.floor(view.patient.ageMonths / 12)} y`}{" "}
                  · {view.patient.sex}
                </span>
              </header>

              <div ref={scroller} className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
                {view.transcript.map((turn, index) => (
                  <div key={`${turn.at}-${index}`} className={turn.role === "user" ? "flex justify-end" : "flex justify-start"}>
                    <div
                      className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-[13.5px] leading-relaxed ${
                        turn.role === "user"
                          ? "rounded-br-sm bg-brand text-white"
                          : turn.meta === "explanation"
                            ? "rounded-bl-sm border border-brand/25 bg-brand-soft text-ink"
                            : "rounded-bl-sm border border-line bg-mist text-ink"
                      }`}
                    >
                      {turn.meta === "explanation" ? (
                        <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.14em] text-brand-dark">Tier 2</p>
                      ) : null}
                      <p className="whitespace-pre-line">{turn.text}</p>
                      {turn.meta && turn.meta !== "explanation" && turn.meta !== "greeting" ? (
                        <p className={`mt-1 text-[11px] ${turn.role === "user" ? "text-white/70" : "text-ink/45"}`}>
                          {turn.meta}
                        </p>
                      ) : null}
                    </div>
                  </div>
                ))}
                {busy ? <p className="text-xs italic text-ink/40">…</p> : null}
              </div>

              <div className="border-t border-line px-4 py-3">
                {view.done ? (
                  <p className="mb-2 text-[12px] font-medium text-calm">
                    ✓ {t.settled}
                    {view.redFlag ? ` · ${t.emergency}` : ""}
                  </p>
                ) : view.currentQuestion ? (
                  <div className="mb-2">
                    <div className="flex flex-wrap gap-2">
                      {view.currentQuestion.kind === "boolean"
                        ? [
                            { label: t.yes, value: true as SlotValue },
                            { label: t.no, value: false as SlotValue },
                          ].map((option) => (
                            <button
                              key={option.label}
                              type="button"
                              disabled={busy}
                              onClick={() => answer(option.value)}
                              className="chip"
                            >
                              {option.label}
                            </button>
                          ))
                        : view.currentQuestion.options?.map((option) => (
                            <button
                              key={option.value}
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                answer(view.currentQuestion?.kind === "number" ? Number(option.value) : option.value)
                              }
                              className="chip"
                            >
                              {option.label[lang]}
                            </button>
                          ))}

                      {view.currentQuestion.kind === "number" && !view.currentQuestion.options ? (
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            inputMode="decimal"
                            value={numberInput}
                            onChange={(event) => setNumberInput(event.target.value)}
                            placeholder={view.currentQuestion.hint?.[lang] ?? ""}
                            className="field tabular w-32"
                          />
                          <button
                            type="button"
                            disabled={busy || numberInput === ""}
                            onClick={() => answer(Number(numberInput))}
                            className="btn px-4 py-2"
                          >
                            ✓
                          </button>
                        </div>
                      ) : null}

                      <button type="button" disabled={busy} onClick={() => answer("skip")} className="chip text-ink/50">
                        {t.notSure}
                      </button>
                    </div>
                    {view.currentQuestion.hint ? (
                      <p className="mt-2 text-[11px] leading-snug text-ink/40">{view.currentQuestion.hint[lang]}</p>
                    ) : null}
                  </div>
                ) : null}

                <div className="flex items-center gap-2">
                  <input
                    value={text}
                    onChange={(event) => setText(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") void sendText();
                    }}
                    placeholder={t.placeholder}
                    className="field"
                    disabled={busy}
                  />
                  <button type="button" onClick={sendText} disabled={busy || !text.trim()} className="btn px-4">
                    {t.send}
                  </button>
                </div>
              </div>
            </section>

            {/* Result */}
            <section className="space-y-4">
              <div className="card overflow-hidden">
                <div
                  className={`px-5 py-4 ${
                    view.level === "emergency"
                      ? "bg-alert-soft"
                      : view.level === "urgent"
                        ? "bg-warn-soft"
                        : view.level === "self_care"
                          ? "bg-calm-soft"
                          : "bg-brand-soft"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <LevelBadge level={view.level} lang={lang} />
                    <span className="text-[11px] font-semibold text-ink/45">{LEVEL_META[view.level].timeframe[lang]}</span>
                  </div>
                  <h2 className="mt-2 text-lg font-bold leading-snug tracking-tight">{view.headline[lang]}</h2>
                  {view.level === "emergency" ? (
                    <a
                      href="tel:108"
                      className="mt-3 inline-flex items-center gap-2 rounded-full bg-alert px-4 py-2 text-sm font-bold text-white"
                    >
                      ☎ {t.call}
                    </a>
                  ) : null}
                </div>

                <div className="px-5 py-4">
                  <div className="flex items-center justify-between text-[11px] font-medium text-ink/45">
                    <span>
                      {coverage.answered}/{coverage.total} {t.checks}
                    </span>
                    <span className={view.done && !view.provisional ? "text-calm" : "text-warn"}>
                      {view.done ? (view.provisional ? t.partial : t.settled) : t.provisional}
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-line">
                    <div
                      className={`h-full rounded-full transition-all ${view.done ? "bg-calm" : "bg-warn"}`}
                      style={{ width: `${coverage.total ? (coverage.answered / coverage.total) * 100 : 0}%` }}
                    />
                  </div>

                  {view.provisional ? (
                    <p className="mt-3 rounded-xl border border-warn/25 bg-warn-soft px-3 py-2 text-[11.5px] leading-relaxed text-warn">
                      {t.provisionalNote}
                    </p>
                  ) : null}

                  {view.hits.length > 0 ? (
                    <div className="mt-4">
                      <p className="label">{t.next}</p>
                      <ol className="mt-2 space-y-2.5">
                        {view.hits.slice(0, 3).map((hit) => (
                          <li key={hit.id} className="rounded-xl border border-line bg-white px-3 py-2.5">
                            <p className="text-[13px] font-semibold">{hit.title[lang]}</p>
                            <p className="mt-0.5 text-[12.5px] leading-relaxed text-ink/65">{hit.action[lang]}</p>
                            <p className="mt-1 font-mono text-[10px] text-ink/35">{hit.protocol}</p>
                          </li>
                        ))}
                      </ol>
                    </div>
                  ) : null}

                  <div className="mt-4 flex flex-wrap items-center gap-2 text-[11px] font-medium text-ink/50">
                    <span className="rounded-md bg-mist px-2 py-1 tabular">{t.spend}: ₹{view.spendInr.toFixed(3)}</span>
                    <span className="rounded-md bg-mist px-2 py-1">
                      {t.tiers}:{" "}
                      {view.tiers.length ? [...new Set(view.tiers)].sort().join(" → ") : "0 · protocol only"}
                    </span>
                  </div>

                  {!view.transcript.some((turn) => turn.meta === "explanation") ? (
                    <button type="button" onClick={explain} disabled={busy || !view.done} className="btn-ghost mt-3 w-full">
                      {busy ? t.explaining : t.explain}
                    </button>
                  ) : null}
                </div>
              </div>

              {/* Referral */}
              <div className="card-pad">
                <p className="label">{t.referral}</p>
                {view.referral.teleconsultOnly ? (
                  <p className="mt-2 text-[13px] leading-relaxed text-ink/65">{view.referral.note[lang]}</p>
                ) : (
                  <>
                    <p className="mt-2 text-[12.5px] leading-relaxed text-ink/60">{view.referral.note[lang]}</p>
                    <ul className="mt-3 space-y-2">
                      {view.referral.options.map((option, index) => (
                        <li
                          key={option.facility.id}
                          className={`rounded-xl border px-3 py-2.5 ${
                            index === 0 ? "border-brand/35 bg-brand-soft/60" : "border-line bg-white"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="text-[13px] font-semibold">{option.facility.name}</p>
                              <p className="mt-0.5 text-[11px] text-ink/50">
                                Tier {option.facility.tier} · {option.facility.town} · {option.etaMin} min ·{" "}
                                {option.facility.open}
                              </p>
                            </div>
                            <p className="text-sm font-bold tabular">₹{option.totalInr}</p>
                          </div>
                          <p className="mt-1 text-[11.5px] leading-snug text-ink/55">{option.rationale[lang]}</p>
                        </li>
                      ))}
                    </ul>
                    <div className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
                      <div className="rounded-lg bg-calm-soft px-2.5 py-2">
                        <p className="font-semibold text-calm">{t.cheaper}</p>
                        <p className="tabular text-ink/70">₹{view.referral.cheapestCapableInr ?? "—"}</p>
                      </div>
                      <div className="rounded-lg bg-mist px-2.5 py-2">
                        <p className="font-semibold text-ink/50">{t.biggest}</p>
                        <p className="tabular text-ink/70">₹{view.referral.biggestHospitalInr ?? "—"}</p>
                      </div>
                    </div>
                  </>
                )}
              </div>

              {/* Generics */}
              {view.medicines.length > 0 ? (
                <div className="card-pad">
                  <div className="flex items-center justify-between">
                    <p className="label">{t.generics}</p>
                    <p className="text-[11px] font-semibold text-calm tabular">
                      {t.save} ₹{view.medicineTotals.savingInr}
                    </p>
                  </div>
                  <table className="mt-2 w-full text-left text-[12px]">
                    <thead>
                      <tr className="text-[10px] uppercase tracking-wide text-ink/35">
                        <th className="py-1 font-semibold">Molecule</th>
                        <th className="py-1 text-right font-semibold">{t.brand}</th>
                        <th className="py-1 text-right font-semibold">{t.generic}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {view.medicines.map((medicine) => (
                        <tr key={medicine.id} className="border-t border-line/70">
                          <td className="py-1.5 pr-2 text-ink/70">{medicine.molecule}</td>
                          <td className="py-1.5 text-right tabular text-ink/45 line-through">₹{medicine.brandInr}</td>
                          <td className="py-1.5 text-right font-semibold tabular text-calm">₹{medicine.janAushadhiInr}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <p className="mt-2 text-[10.5px] leading-snug text-ink/35">
                    Illustrative PMBJP vs retail prices. Setu never recommends a medicine — this is what a
                    clinician&apos;s usual first-line choice costs.
                  </p>
                </div>
              ) : null}

              <div className="flex items-center justify-between px-1 text-[11px] text-ink/40">
                <span>{t.offline}</span>
                <Link href="/ops" className="font-semibold text-brand hover:underline">
                  Ops →
                </Link>
              </div>
            </section>
          </div>
        )}
      </main>
    </>
  );
}
