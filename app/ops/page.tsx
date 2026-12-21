"use client";

import { useCallback, useEffect, useState } from "react";
import { Nav } from "@/components/Nav";
import { LevelBadge } from "@/components/LevelBadge";
import { inr } from "@/lib/cost";
import type { Metrics } from "@/lib/service";
import type { Level } from "@/lib/triage/types";

const LEVEL_ROWS: { level: Level; label: string; bar: string }[] = [
  { level: "emergency", label: "Emergency", bar: "bg-alert" },
  { level: "urgent", label: "Urgent", bar: "bg-warn" },
  { level: "soon", label: "Clinician 24–72h", bar: "bg-brand" },
  { level: "self_care", label: "Home care", bar: "bg-calm" },
  { level: "need_info", label: "Needs info", bar: "bg-ink/25" },
];

const TIER_ROWS = [
  { tier: 0 as const, label: "Tier 0 · protocol engine", note: "offline, ₹0 tokens" },
  { tier: 1 as const, label: "Tier 1 · small model", note: "Hinglish intake" },
  { tier: 2 as const, label: "Tier 2 · frontier model", note: "explanation only" },
];

export default function OpsPage() {
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/metrics", { cache: "no-store" });
      setMetrics((await response.json()) as Metrics);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const maxLevel = metrics ? Math.max(1, ...Object.values(metrics.byLevel)) : 1;
  const maxTier = metrics ? Math.max(1, ...Object.values(metrics.byTier)) : 1;

  return (
    <>
      <Nav />
      <main className="mx-auto max-w-6xl px-5 py-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Ops &amp; unit economics</h1>
            <p className="mt-1 text-sm text-ink/55">
              Every number below is computed from the same case records the triage flow writes.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-calm/25 bg-calm-soft px-3 py-1 text-[11px] font-semibold text-calm">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-calm" />
              live
            </span>
            <button type="button" onClick={load} disabled={loading} className="btn-ghost">
              {loading ? "Refreshing…" : "Refresh"}
            </button>
          </div>
        </div>

        {!metrics ? (
          <p className="mt-10 text-sm text-ink/45">Loading metrics…</p>
        ) : (
          <>
            <section className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { label: "Cases triaged", value: String(metrics.total), sub: `${metrics.today} today` },
                {
                  label: "Blended cost / consult",
                  value: inr(metrics.avgCostInr),
                  sub: `vs ${inr(metrics.baselineInr)} frontier-only`,
                },
                {
                  label: "Saving vs frontier-only",
                  value: `${Math.round(metrics.savingsPct * 100)}%`,
                  sub: `${(metrics.baselineInr / Math.max(metrics.avgCostInr, 0.001)).toFixed(0)}× cheaper`,
                },
                {
                  label: "Red flags caught",
                  value: String(metrics.byLevel.emergency),
                  sub: `${Math.round(metrics.emergencyRate * 100)}% of cases`,
                },
              ].map((card) => (
                <div key={card.label} className="card-pad">
                  <p className="label">{card.label}</p>
                  <p className="mt-1.5 text-3xl font-bold tracking-tight tabular">{card.value}</p>
                  <p className="mt-1 text-[11.5px] text-ink/45">{card.sub}</p>
                </div>
              ))}
            </section>

            <section className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {[
                {
                  label: "Danger-sign coverage",
                  value: `${Math.round(metrics.dangerCoverage * 100)}%`,
                  sub: "critical questions answered per case",
                },
                {
                  label: "Tier-2 escalation",
                  value: `${Math.round(metrics.escalationRate * 100)}%`,
                  sub: "cases that ever touched the frontier model",
                },
                {
                  label: "Offline cases",
                  value: `${Math.round(metrics.offlineShare * 100)}%`,
                  sub: "synced from field mode, ₹0 model cost",
                },
                {
                  label: "Avg engine latency",
                  value: `${Math.max(1, Math.round(metrics.avgLatencyMs))} ms`,
                  sub: "triage decision, excluding chat",
                },
              ].map((card) => (
                <div key={card.label} className="rounded-2xl border border-line bg-white/60 px-4 py-3">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-ink/40">{card.label}</p>
                  <p className="mt-0.5 text-xl font-bold tabular">{card.value}</p>
                  <p className="text-[11px] text-ink/40">{card.sub}</p>
                </div>
              ))}
            </section>

            <div className="mt-6 grid gap-4 lg:grid-cols-2">
              {/* Tier waterfall */}
              <section className="card-pad">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold uppercase tracking-[0.1em] text-ink/50">Model tier waterfall</h2>
                  <span className="text-[11px] text-ink/40">cases by deepest tier used</span>
                </div>
                <div className="mt-4 space-y-3.5">
                  {TIER_ROWS.map((row) => {
                    const count = metrics.byTier[row.tier];
                    const share = metrics.total ? count / metrics.total : 0;
                    return (
                      <div key={row.tier}>
                        <div className="flex items-baseline justify-between text-[12px]">
                          <span className="font-semibold">{row.label}</span>
                          <span className="tabular text-ink/50">
                            {count} · {Math.round(share * 100)}%
                          </span>
                        </div>
                        <div className="mt-1 h-2 overflow-hidden rounded-full bg-mist">
                          <div
                            className={`h-full rounded-full ${
                              row.tier === 0 ? "bg-calm" : row.tier === 1 ? "bg-brand" : "bg-warn"
                            }`}
                            style={{ width: `${Math.max(2, (count / maxTier) * 100)}%` }}
                          />
                        </div>
                        <p className="mt-0.5 text-[10.5px] text-ink/35">{row.note}</p>
                      </div>
                    );
                  })}
                </div>
                <div className="mt-4 rounded-xl bg-mist px-3.5 py-3 text-[12px] leading-relaxed text-ink/60">
                  <span className="font-semibold text-ink/75">Runway:</span> at the current mix, 10,000 consults
                  cost <span className="font-semibold">{inr(metrics.projection.perConsultAt10k, 0)}</span> and
                  1,00,000 cost <span className="font-semibold">{inr(metrics.projection.perConsultAt1L, 0)}</span> in
                  model spend. The same volume on a frontier-only design would cost{" "}
                  {inr(metrics.baselineInr * 100_000, 0)} per lakh.
                </div>
              </section>

              {/* Level distribution */}
              <section className="card-pad">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold uppercase tracking-[0.1em] text-ink/50">Triage outcomes</h2>
                  <span className="text-[11px] text-ink/40">safety mix</span>
                </div>
                <div className="mt-4 space-y-3">
                  {LEVEL_ROWS.map((row) => {
                    const count = metrics.byLevel[row.level];
                    return (
                      <div key={row.level}>
                        <div className="flex items-baseline justify-between text-[12px]">
                          <LevelBadge level={row.level} />
                          <span className="tabular text-ink/50">{count}</span>
                        </div>
                        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-mist">
                          <div
                            className={`h-full rounded-full ${row.bar}`}
                            style={{ width: `${Math.max(1.5, (count / maxLevel) * 100)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="mt-4 grid grid-cols-2 gap-2 text-[11.5px]">
                  <div className="rounded-xl bg-mist px-3 py-2.5">
                    <p className="font-semibold text-ink/70">Offline-capable share</p>
                    <p className="tabular text-ink/50">{Math.round(metrics.offlineShare * 100)}% of cases</p>
                  </div>
                  <div className="rounded-xl bg-mist px-3 py-2.5">
                    <p className="font-semibold text-ink/70">Model mode</p>
                    <p className="text-ink/50">
                      {metrics.llm.configured ? `remote · ${metrics.llm.tier1Model}` : "offline · deterministic"}
                    </p>
                  </div>
                </div>
              </section>
            </div>

            {/* Recent */}
            <section className="card mt-4 overflow-hidden">
              <div className="flex items-center justify-between border-b border-line px-5 py-3">
                <h2 className="text-sm font-bold uppercase tracking-[0.1em] text-ink/50">Recent encounters</h2>
                <span className="text-[11px] text-ink/40">synthetic demo records included</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[620px] text-left text-[12.5px]">
                  <thead className="bg-mist text-[10.5px] uppercase tracking-wide text-ink/40">
                    <tr>
                      <th className="px-5 py-2 font-semibold">Case</th>
                      <th className="px-3 py-2 font-semibold">Age / sex</th>
                      <th className="px-3 py-2 font-semibold">Chief complaint</th>
                      <th className="px-3 py-2 font-semibold">Level</th>
                      <th className="px-3 py-2 font-semibold">Tier</th>
                      <th className="px-3 py-2 text-right font-semibold">Cost</th>
                      <th className="px-5 py-2 font-semibold">Source</th>
                    </tr>
                  </thead>
                  <tbody>
                    {metrics.recent.map((row) => (
                      <tr key={row.id} className="border-t border-line/70">
                        <td className="px-5 py-2 font-mono text-[11px] text-ink/45">{row.id}</td>
                        <td className="px-3 py-2 tabular">
                          {row.ageMonths < 24 ? `${row.ageMonths} mo` : `${Math.floor(row.ageMonths / 12)} y`} ·{" "}
                          {row.sex}
                        </td>
                        <td className="px-3 py-2 capitalize text-ink/70">{row.complaint.replace("_", " ")}</td>
                        <td className="px-3 py-2">
                          <LevelBadge level={row.level} />
                        </td>
                        <td className="px-3 py-2 tabular text-ink/60">T{row.tier}</td>
                        <td className="px-3 py-2 text-right tabular">{inr(row.costInr, 3)}</td>
                        <td className="px-5 py-2 text-[11px] text-ink/45">{row.offline ? "field · offline" : "app"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <p className="mt-4 text-[11px] leading-relaxed text-ink/40">
              Baseline assumption: a frontier model on every one of four conversational turns (3,200 input / 900
              output tokens) plus the same ₹0.03 infra allowance. Setu&apos;s blended cost is measured from the
              actual tokens each case used, with a deterministic fallback costing ₹0. Pricing snapshot and sources
              live in <span className="font-mono">docs/COST_MODEL.md</span>.
            </p>
          </>
        )}
      </main>
    </>
  );
}
