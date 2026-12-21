import Link from "next/link";

const links = [
  { href: "/triage", label: "Triage" },
  { href: "/asha", label: "Field mode" },
  { href: "/ops", label: "Ops & cost" },
];

export function Nav() {
  return (
    <header className="sticky top-0 z-30 border-b border-line/80 bg-mist/85 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3.5">
        <Link href="/" className="group flex items-center gap-2.5">
          <span className="relative grid h-9 w-9 place-items-center rounded-xl bg-brand text-white">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M3 17c3-8 6-8 9 0s6 8 9 0" strokeLinecap="round" />
            </svg>
          </span>
          <span className="leading-tight">
            <span className="block text-[15px] font-bold tracking-tight">Setu</span>
            <span className="block text-[10px] font-medium uppercase tracking-[0.16em] text-ink/45">
              Triage &amp; referral
            </span>
          </span>
        </Link>
        <nav className="flex items-center gap-1 text-sm">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="rounded-full px-3 py-1.5 font-medium text-ink/65 transition hover:bg-white hover:text-ink"
            >
              {link.label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
