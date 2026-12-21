import Link from "next/link";
import { Nav } from "@/components/Nav";
import { LevelBadge } from "@/components/LevelBadge";
import { NAIVE_BASELINE_INR, blendedCost, inr } from "@/lib/cost";

const DEMO_MIX = { 0: 10, 1: 80, 2: 10 } as const;

export default function Home() {
  const perConsult = blendedCost({ ...DEMO_MIX });
  const factor = Math.round(NAIVE_BASELINE_INR / perConsult);

  return (
    <>
      <Nav />
      <main>
        {/* Hero */}
        <section className="mx-auto grid max-w-6xl gap-12 px-5 py-14 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:py-20">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-brand/20 bg-brand-soft px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-dark">
              <span className="h-1.5 w-1.5 rounded-full bg-brand" />
              Bhopal district pilot · hackathon prototype
            </p>
            <h1 className="mt-5 text-[40px] font-black leading-[1.05] tracking-tight text-ink sm:text-[54px]">
              Right care.
              <br />
              Right tier.
              <br />
              <span className="text-brand">Right now.</span>
            </h1>
            <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-ink/70">
              Setu is a three-tier triage and referral copilot for Tier 2/3 India. A deterministic
              WHO/IMCI red-flag engine decides <em>how soon</em> and <em>where</em>. A small model reads
              Hinglish. A frontier model is called only when a case is genuinely ambiguous — so a
              consultation costs {inr(perConsult)} instead of {inr(NAIVE_BASELINE_INR)}.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link href="/triage" className="btn">
                Start a triage
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M5 12h14M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </Link>
              <Link href="/ops" className="btn-ghost">
                See the cost dashboard
              </Link>
            </div>
            <dl className="mt-10 grid grid-cols-3 gap-4 border-t border-line pt-6">
              {[
                { label: "Per consult, blended", value: inr(perConsult) },
                { label: "Cheaper than frontier-only", value: `${factor}×` },
                { label: "Offline triage cost", value: "₹0" },
              ].map((stat) => (
                <div key={stat.label}>
                  <dt className="text-[11px] font-semibold uppercase tracking-[0.1em] text-ink/40">{stat.label}</dt>
                  <dd className="mt-1 text-2xl font-bold tracking-tight tabular">{stat.value}</dd>
                </div>
              ))}
            </dl>
          </div>

          {/* Example output card */}
          <div className="card overflow-hidden shadow-[0_20px_60px_-30px_rgba(11,31,42,0.35)]">
            <div className="flex items-center justify-between border-b border-line px-5 py-3">
              <span className="label">Triage result · sample</span>
              <span className="text-[11px] font-medium text-ink/40">case 7f3a · 64y, male</span>
            </div>
            <div className="border-b border-alert/15 bg-alert-soft px-5 py-4">
              <div className="flex items-center justify-between gap-3">
                <LevelBadge level="emergency" full />
                <span className="rounded-full bg-alert px-2.5 py-1 text-[11px] font-bold text-white">108</span>
              </div>
              <p className="mt-2 text-lg font-bold tracking-tight text-alert">Possible stroke</p>
              <p className="mt-1 text-sm leading-relaxed text-alert/85">
                Call 108 and note the exact time symptoms started — treatment is time-limited. Do not
                give food or water.
              </p>
            </div>
            <div className="space-y-3 px-5 py-4">
              <div className="flex items-center gap-2 rounded-xl border border-line bg-mist px-3 py-2">
                <span className="grid h-6 w-6 place-items-center rounded-full bg-white text-[11px] font-bold text-brand-dark">
                  1
                </span>
                <p className="text-[13px] font-medium">Hamidia Hospital · 22 min · CT + blood bank</p>
              </div>
              <div className="flex items-center gap-2 rounded-xl border border-line px-3 py-2 opacity-70">
                <span className="grid h-6 w-6 place-items-center rounded-full bg-mist text-[11px] font-bold text-ink/50">
                  2
                </span>
                <p className="text-[13px] font-medium">Bhopal District Hospital · 19 min · CT unavailable</p>
              </div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {["FAST", "thrombolysis window", "no food/water"].map((tag) => (
                  <span key={tag} className="rounded-md bg-mist px-2 py-1 text-[11px] font-medium text-ink/55">
                    {tag}
                  </span>
                ))}
              </div>
            </div>
            <div className="flex items-center justify-between border-t border-line bg-mist px-5 py-2.5 text-[11px] font-medium text-ink/50">
              <span>Protocol: FAST stroke screen</span>
              <span className="tabular">tier 0 · 4 ms · ₹0.03</span>
            </div>
          </div>
        </section>

        {/* Tier architecture */}
        <section className="border-y border-line bg-white">
          <div className="mx-auto max-w-6xl px-5 py-14">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="label">The architecture</p>
                <h2 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
                  The model never decides the triage level.
                </h2>
              </div>
              <p className="max-w-md text-sm leading-relaxed text-ink/60">
                Safety is deterministic. Language is probabilistic. Setu keeps those two jobs in
                separate tiers so a hallucination can never clear a red flag.
              </p>
            </div>

            <div className="mt-8 grid gap-4 md:grid-cols-3">
              {[
                {
                  tier: "Tier 0",
                  title: "Protocol engine",
                  body: "WHO IMCI danger signs, adult red flags, obstetric emergencies and newborn fever as auditable rules. Pure functions, runs on the device, no network.",
                  meta: ["0 tokens", "~5 ms", "works offline"],
                  accent: "border-brand/30 bg-brand-soft",
                },
                {
                  tier: "Tier 1",
                  title: "Small model",
                  body: "Reads a Hinglish voice note or sentence into typed slots, picks the next question. Falls back to a deterministic keyword parser when there is no network.",
                  meta: ["~800 in / 150 out", "~₹0.04", "Hinglish + Hindi"],
                  accent: "border-line bg-mist",
                },
                {
                  tier: "Tier 2",
                  title: "Frontier model",
                  body: "Only on genuine ambiguity or when a clinician asks for a second opinion. It explains a decision that Tier 0 already made — it cannot change it.",
                  meta: ["<10% of cases", "budget-capped", "output guardrail"],
                  accent: "border-line bg-mist",
                },
              ].map((item) => (
                <article key={item.tier} className={`rounded-2xl border p-5 ${item.accent}`}>
                  <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand-dark">{item.tier}</p>
                  <h3 className="mt-1.5 text-lg font-bold tracking-tight">{item.title}</h3>
                  <p className="mt-2 text-[13px] leading-relaxed text-ink/65">{item.body}</p>
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {item.meta.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-md border border-white/60 bg-white/80 px-2 py-1 text-[11px] font-medium text-ink/55"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Problem / principles */}
        <section className="mx-auto grid max-w-6xl gap-10 px-5 py-14 lg:grid-cols-2">
          <div>
            <p className="label">The real-world problem</p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
              The bottleneck is not knowledge. It is routing.
            </h2>
            <ul className="mt-5 space-y-4">
              {[
                {
                  title: "First contact is not a doctor",
                  body: "In Tier 2/3 India the first touchpoint is a pharmacy counter, an ASHA home visit or a WhatsApp forward. Nothing there screens for danger signs.",
                },
                {
                  title: "Everyone converges on the district hospital",
                  body: "A viral fever that an HWC can handle and a pre-eclampsia that a PHC cannot both end up in the same queue. Capacity dies in the wrong tier.",
                },
                {
                  title: "English-only, cloud-only tools fail here",
                  body: "Symptom checkers assume 4G, English and a card. Setu assumes a ₹6,000 phone, Hinglish, and a two-bar signal.",
                },
              ].map((item) => (
                <li key={item.title} className="flex gap-3">
                  <span className="mt-1 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-brand-soft text-[11px] font-bold text-brand-dark">
                    ✓
                  </span>
                  <div>
                    <p className="text-sm font-semibold">{item.title}</p>
                    <p className="mt-0.5 text-[13px] leading-relaxed text-ink/60">{item.body}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
          <div className="card-pad">
            <p className="label">Design constraints we took seriously</p>
            <div className="mt-4 space-y-3.5">
              {[
                ["No diagnosis, no prescription", "Triage + navigation only, matching the Telemedicine Practice Guidelines' position that an AI cannot diagnose or prescribe."],
                ["Evidence before advice", "Every recommendation carries the protocol it came from, visible in the UI and the audit log."],
                ["Degrade, never block", "No key, no network, no budget → the deterministic engine still produces a safe level."],
                ["Cost is a clinical variable", "A ₹1,450 private visit for a case a ₹30 HWC can handle is a failure, not a funnel."],
                ["Explainable by construction", "The rule trace is the explanation. The LLM is optional garnish, not the reasoning."],
              ].map(([title, body]) => (
                <div key={title} className="flex gap-3">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" />
                  <div>
                    <p className="text-sm font-semibold">{title}</p>
                    <p className="text-[13px] leading-relaxed text-ink/60">{body}</p>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-5 rounded-xl bg-mist px-4 py-3 text-[12px] leading-relaxed text-ink/55">
              Prototype for demonstration. Not a medical device, not validated for clinical use.
              Safety logic is modelled on public WHO IMCI and IMNCI material; a real deployment needs
              clinician sign-off, localisation and a prospective evaluation.
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="border-t border-line bg-ink text-white">
          <div className="mx-auto flex max-w-6xl flex-col gap-6 px-5 py-12 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-2xl font-bold tracking-tight">Try the whole loop in 60 seconds.</h2>
              <p className="mt-1.5 text-sm text-white/60">
                Triage a patient → see the referral cost → watch the tier waterfall in the ops dashboard.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link href="/triage" className="rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-ink transition hover:bg-brand-soft">
                Open triage
              </Link>
              <Link href="/asha" className="rounded-full border border-white/25 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-white/10">
                Field mode
              </Link>
            </div>
          </div>
        </section>
      </main>
      <footer className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-5 py-6 text-[11px] text-ink/40">
        <span>Setu · three-tier triage for Bharat · built for a hackathon, designed for a PHC</span>
        <span>Docs: README · docs/SYSTEM_DESIGN.md · docs/COST_MODEL.md · docs/CLINICAL_SAFETY.md</span>
      </footer>
    </>
  );
}
