"use client";

import { useEffect, useMemo, useState } from "react";
import { Nav } from "@/components/Nav";
import { LevelBadge } from "@/components/LevelBadge";
import { evaluate } from "@/lib/triage/engine";
import type { Level, Patient, Sex, SlotKey, Slots } from "@/lib/triage/types";

const OUTBOX_KEY = "setu.outbox.v1";

interface Check {
  key: SlotKey;
  label: { en: string; hi: string };
  danger: boolean;
  childOnly?: boolean;
  adultOnly?: boolean;
}

const CHECKS: Check[] = [
  { key: "unableToDrink", label: { en: "Not able to drink / feed", hi: "पी/खा नहीं पा रहा" }, danger: true, childOnly: true },
  { key: "vomitsEverything", label: { en: "Vomits everything", hi: "सब उल्टी" }, danger: true, childOnly: true },
  { key: "convulsions", label: { en: "Fits / convulsions", hi: "दौरे / झटके" }, danger: true },
  { key: "lethargic", label: { en: "Unusually drowsy / unconscious", hi: "बहुत सुस्त / बेहोश" }, danger: true },
  { key: "breathlessAtRest", label: { en: "Breathless at rest", hi: "आराम में सांस फूलना" }, danger: true },
  { key: "chestPain", label: { en: "Chest pain", hi: "सीने में दर्द" }, danger: true, adultOnly: true },
  { key: "chestPainSweating", label: { en: "Chest pain + sweating", hi: "दर्द + पसीना" }, danger: true, adultOnly: true },
  { key: "strokeSigns", label: { en: "Face droop / weak arm / slurred speech", hi: "चेहरा टेढ़ा / हाथ कमज़ोर / बोली लड़खड़ाना" }, danger: true, adultOnly: true },
  { key: "severeHeadache", label: { en: "Sudden worst headache", hi: "अचानक तेज़ सिरदर्द" }, danger: true },
  { key: "severeBleeding", label: { en: "Heavy bleeding", hi: "बहुत खून" }, danger: true, adultOnly: true },
  { key: "abdominalPainSevere", label: { en: "Severe belly pain", hi: "पेट में तेज़ दर्द" }, danger: true, adultOnly: true },
  { key: "injuryTrauma", label: { en: "Injury today", hi: "आज चोट" }, danger: true, adultOnly: true },
  { key: "dogBite", label: { en: "Animal bite", hi: "जानवर ने काटा" }, danger: true, adultOnly: true },
  { key: "suicideRisk", label: { en: "Self-harm thoughts", hi: "खुद को नुकसान के विचार" }, danger: true, adultOnly: true },
  { key: "fever", label: { en: "Fever", hi: "बुखार" }, danger: false },
  { key: "feverDays", label: { en: "Fever 3+ days", hi: "3+ दिन बुखार" }, danger: false },
  { key: "cough", label: { en: "Cough", hi: "खांसी" }, danger: false },
  { key: "diarrhoea", label: { en: "Loose motions", hi: "दस्त" }, danger: false },
];

interface Queued {
  id: string;
  ageMonths: number;
  sex: Sex;
  slots: Slots;
  createdAt: number;
}

const DANGER_BY_AGE = (ageMonths: number) =>
  CHECKS.filter((check) => (ageMonths < 60 ? !check.adultOnly : !check.childOnly)).map((check) => check.key);

function buildSlots(ageMonths: number, checked: SlotKey[], pregnant?: boolean): Slots {
  const slots: Slots = {};
  // In form mode an unchecked box means the ASHA asked and it was absent, so the
  // engine can reach a decided level instead of staying provisional.
  for (const check of CHECKS) {
    if (check.key === "feverDays") continue;
    if (ageMonths < 60 && check.adultOnly) continue;
    if (ageMonths >= 60 && check.childOnly) continue;
    slots[check.key] = checked.includes(check.key);
  }
  // "Pain + sweating" implies pain; the duration chip drives the fever pathways.
  if (slots.chestPainSweating === true) slots.chestPain = true;
  slots.feverDays = checked.includes("feverDays") ? 5 : 1;
  // Pregnancy status changes which red flags exist at all, so it is never assumed.
  if (pregnant !== undefined) slots.pregnant = pregnant;
  slots.complaint = slots.chestPain === true
    ? "chest_pain"
    : slots.fever === true
      ? "fever"
      : slots.cough === true
        ? "cough"
        : slots.diarrhoea === true
          ? "diarrhoea"
          : "other";
  return slots;
}

function triageOf(item: Queued): { level: Level; title: string } {
  const patient: Patient = { ageMonths: item.ageMonths, sex: item.sex };
  const result = evaluate(patient, item.slots);
  return { level: result.level, title: result.hits[0]?.title.en ?? "Screening incomplete" };
}

export default function FieldModePage() {
  const [age, setAge] = useState("3");
  const [sex, setSex] = useState<Sex>("female");
  const [checked, setChecked] = useState<SlotKey[]>([]);
  const [pregnant, setPregnant] = useState<boolean | undefined>(undefined);
  const [queue, setQueue] = useState<Queued[]>([]);
  const [online, setOnline] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [result, setResult] = useState<{ accepted: number; emergency: number; urgent: number } | null>(null);
  const [mounted, setMounted] = useState(false);

  const ageMonths = Math.max(0, Math.round((Number(age) || 0) * 12));
  const dangerKeys = DANGER_BY_AGE(ageMonths);
  const askPregnancy = sex === "female" && ageMonths >= 144 && ageMonths <= 600;

  useEffect(() => {
    setMounted(true);
    try {
      const raw = localStorage.getItem(OUTBOX_KEY);
      if (raw) setQueue(JSON.parse(raw) as Queued[]);
    } catch {
      // A corrupt outbox must not stop a field worker from recording the next visit.
    }
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  function persist(next: Queued[]) {
    setQueue(next);
    try {
      localStorage.setItem(OUTBOX_KEY, JSON.stringify(next));
    } catch {
      // Storage full or private mode: keep the in-memory queue.
    }
  }

  function addVisit() {
    const item: Queued = {
      id: Math.random().toString(36).slice(2, 8),
      ageMonths,
      sex,
      slots: buildSlots(ageMonths, checked, askPregnancy ? pregnant : undefined),
      createdAt: Date.now(),
    };
    persist([item, ...queue]);
    setChecked([]);
    setResult(null);
  }

  async function sync() {
    if (queue.length === 0) return;
    setSyncing(true);
    try {
      if (!navigator.onLine) throw new Error("offline");
      const response = await fetch("/api/sync", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          items: queue.map((item) => ({
            ageMonths: item.ageMonths,
            sex: item.sex,
            slots: item.slots,
            createdAt: item.createdAt,
          })),
        }),
      });
      if (!response.ok) throw new Error("sync failed");
      const summary = (await response.json()) as { accepted: number; emergency: number; urgent: number };
      setResult(summary);
      persist([]);
    } catch {
      setResult(null);
      setOnline(false);
    } finally {
      setSyncing(false);
    }
  }

  const summary = useMemo(() => {
    const counts: Record<Level, number> = { emergency: 0, urgent: 0, soon: 0, self_care: 0, need_info: 0 };
    for (const item of queue) counts[triageOf(item).level] += 1;
    return counts;
  }, [queue]);

  return (
    <>
      <Nav />
      <main className="mx-auto max-w-6xl px-5 py-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Field mode — ASHA home visits</h1>
            <p className="mt-1 max-w-2xl text-sm text-ink/55">
              Screening runs on the device. No network, no key, no cost. Visits queue locally and reconcile
              when a signal appears.
            </p>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold ${
              online ? "border-calm/25 bg-calm-soft text-calm" : "border-warn/30 bg-warn-soft text-warn"
            }`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${online ? "bg-calm" : "bg-warn"}`} />
            {online ? "network available" : "offline — queueing"}
          </span>
        </div>

        <div className="mt-6 grid gap-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
          {/* New visit */}
          <section className="card-pad">
            <h2 className="text-sm font-bold uppercase tracking-[0.1em] text-ink/50">New visit</h2>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <label className="block">
                <span className="label">Age (years)</span>
                <input
                  type="number"
                  min={0}
                  value={age}
                  onChange={(event) => setAge(event.target.value)}
                  className="field mt-1 tabular"
                />
              </label>
              <div>
                <span className="label">Sex</span>
                <div className="mt-1 flex overflow-hidden rounded-xl border border-line">
                  {(["female", "male"] as Sex[]).map((option) => (
                    <button
                      key={option}
                      type="button"
                      onClick={() => {
                        setSex(option);
                        setPregnant(undefined);
                      }}
                      className={`flex-1 px-2 py-2 text-xs font-semibold capitalize transition ${
                        sex === option ? "bg-brand text-white" : "bg-white text-ink/60 hover:bg-mist"
                      }`}
                    >
                      {option}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {askPregnancy ? (
              <div className="mt-3">
                <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-ink/40">Pregnant?</p>
                <div className="mt-1 flex gap-2">
                  {[
                    { label: "Yes", value: true },
                    { label: "No", value: false },
                  ].map((option) => (
                    <button
                      key={option.label}
                      type="button"
                      onClick={() => setPregnant(option.value)}
                      className={`rounded-full border px-3 py-1.5 text-[12px] font-medium transition ${
                        pregnant === option.value
                          ? "border-brand bg-brand-soft text-brand-dark"
                          : "border-line bg-white text-ink/60 hover:border-brand/40"
                      }`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.1em] text-ink/40">
              Screening checklist · {CHECKS.filter((check) => (ageMonths < 60 ? !check.adultOnly : !check.childOnly)).length} items
            </p>
            <p className="mt-0.5 text-[11px] text-ink/40">Tap what is present. Everything untapped is recorded as asked-and-absent.</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {CHECKS.filter((check) => (ageMonths < 60 ? !check.adultOnly : !check.childOnly)).map((check) => {
                const active = checked.includes(check.key);
                return (
                  <button
                    key={check.key}
                    type="button"
                    onClick={() =>
                      setChecked(active ? checked.filter((key) => key !== check.key) : [...checked, check.key])
                    }
                    className={`rounded-full border px-3 py-1.5 text-[12px] font-medium transition ${
                      active
                        ? check.danger
                          ? "border-alert/40 bg-alert-soft text-alert"
                          : "border-brand/40 bg-brand-soft text-brand-dark"
                        : "border-line bg-white text-ink/65 hover:border-brand/40"
                    }`}
                  >
                    {check.label.en}
                  </button>
                );
              })}
            </div>

            <div className="mt-4 rounded-xl bg-mist px-3 py-2.5 text-[11.5px] leading-relaxed text-ink/55">
              {dangerKeys.length} danger signs screened ·
              <span className="font-semibold text-ink/70"> locally evaluated in &lt;1 ms</span> · 0 tokens
            </div>

            <button type="button" onClick={addVisit} className="btn mt-4 w-full">
              Save visit offline
            </button>

            <div className="mt-4 flex items-center justify-between border-t border-line pt-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-ink/40">Outbox</p>
                <p className="mt-0.5 text-[12px] text-ink/60">
                  {mounted ? queue.length : 0} visit{queue.length === 1 ? "" : "s"} waiting
                  {queue.length > 0 ? ` · ${summary.emergency} emergency` : ""}
                </p>
              </div>
              <button type="button" onClick={sync} disabled={syncing || queue.length === 0} className="btn-ghost">
                {syncing ? "Syncing…" : "Sync now"}
              </button>
            </div>

            {result ? (
              <div className="mt-3 rounded-xl border border-calm/25 bg-calm-soft px-3 py-2 text-[12px] text-calm">
                Synced {result.accepted} visits · {result.emergency} emergency · {result.urgent} urgent referred to a
                human.
              </div>
            ) : null}
          </section>

          {/* Queue */}
          <section className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-line px-5 py-3">
              <h2 className="text-sm font-bold uppercase tracking-[0.1em] text-ink/50">Today&apos;s queue</h2>
              <span className="text-[11px] text-ink/40">sorted by arrival</span>
            </div>
            {queue.length === 0 ? (
              <div className="px-5 py-10 text-center">
                <p className="text-sm font-medium text-ink/60">No visits recorded yet.</p>
                <p className="mx-auto mt-1 max-w-xs text-[12px] leading-relaxed text-ink/40">
                  Fill the checklist and save — the triage level is computed on this device, so it works
                  with the network switched off.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-line/70">
                {queue.map((item) => {
                  const triage = triageOf(item);
                  return (
                    <li key={item.id} className="flex items-start justify-between gap-3 px-5 py-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <LevelBadge level={triage.level} />
                          <span className="text-[11px] text-ink/40 tabular">
                            {item.ageMonths < 24 ? `${item.ageMonths} mo` : `${Math.floor(item.ageMonths / 12)} y`} ·{" "}
                            {item.sex}
                          </span>
                        </div>
                        <p className="mt-1 text-[12.5px] font-medium text-ink/75">{triage.title}</p>
                        <p className="text-[11px] text-ink/35">
                          {Object.entries(item.slots)
                            .filter(([, value]) => value === true)
                            .map(([key]) => key)
                            .join(", ") || "no positive findings"}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => persist(queue.filter((candidate) => candidate.id !== item.id))}
                        className="text-[11px] font-semibold text-ink/35 transition hover:text-alert"
                      >
                        remove
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>

        <p className="mt-4 text-[11px] leading-relaxed text-ink/40">
          The same protocol engine runs on the server and in this browser tab — the artifact is pure TypeScript
          with no I/O, so an offline-first Android wrapper gets the identical decisions. Unchecked boxes are
          treated as clinically absent here because a field worker is physically screening; the chat flow never
          makes that assumption.
        </p>
      </main>
    </>
  );
}
