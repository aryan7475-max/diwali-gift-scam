import { LEVEL_META, type Lang, type Level } from "@/lib/triage/types";

const tones: Record<string, string> = {
  alert: "border-alert/25 bg-alert-soft text-alert",
  warn: "border-warn/25 bg-warn-soft text-warn",
  brand: "border-brand/25 bg-brand-soft text-brand-dark",
  calm: "border-calm/25 bg-calm-soft text-calm",
  muted: "border-line bg-mist text-ink/55",
};

export function LevelBadge({ level, lang = "en", full = false }: { level: Level; lang?: Lang; full?: boolean }) {
  const meta = LEVEL_META[level];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide ${tones[meta.tone]}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {meta.label[lang]}
      {full ? <span className="font-medium normal-case opacity-70">· {meta.timeframe[lang]}</span> : null}
    </span>
  );
}
