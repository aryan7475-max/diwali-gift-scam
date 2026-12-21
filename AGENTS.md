# AGENTS.md

Agent instructions for this repository.

This file merges two layers:

1. the **karpathy-guidelines** skill (installed at
   [`.claude/skills/karpathy-guidelines/SKILL.md`](.claude/skills/karpathy-guidelines/SKILL.md), MIT, from
   `multica-ai/andrej-karpathy-skills`) — the *why* layer;
2. project-specific rules below — the *what* and *how* layer.

If the two ever conflict on a medical-safety point, the project rules win.

---

## Layer 1 — Karpathy guidelines (verbatim principles)

**Tradeoff: these bias toward caution over speed. Use judgement on trivial changes.**

### 1. Think before coding
Don't assume. Don't hide confusion. Surface tradeoffs.
- State assumptions explicitly. If uncertain, ask.
- If multiple interpretations exist, present them — don't pick silently.
- If a simpler approach exists, say so. Push back when warranted.
- If something is unclear, stop. Name what is confusing. Ask.

### 2. Simplicity first
Minimum code that solves the problem. Nothing speculative.
- No features beyond what was asked.
- No abstractions for single-use code.
- No "flexibility" or "configurability" that wasn't requested.
- No error handling for impossible scenarios.
- If you write 200 lines and it could be 50, rewrite it.
- Ask: "Would a senior engineer say this is overcomplicated?"

### 3. Surgical changes
Touch only what you must. Clean up only your own mess.
- Don't "improve" adjacent code, comments or formatting.
- Don't refactor things that aren't broken.
- Match existing style, even if you'd do it differently.
- If you notice unrelated dead code, mention it — don't delete it.
- Remove imports/variables/functions that *your* change orphaned.
- Every changed line should trace directly to the request.

### 4. Goal-driven execution
Define success criteria. Loop until verified.
- "Add validation" → write tests for invalid inputs, make them pass.
- "Fix the bug" → write a test that reproduces it, then make it pass.
- "Refactor X" → ensure tests pass before and after.
- For multi-step tasks, state a brief plan: step → verify: check.

---

## Layer 2 — Project rules

### What this project is

Setu: a triage and referral copilot for Tier 2/3 India. The product is a **routing decision**, not a
chatbot. Read [`docs/SYSTEM_DESIGN.md`](docs/SYSTEM_DESIGN.md) before changing domain code.

### Non-negotiable safety rules

1. **Only `lib/triage/engine.ts` may produce a `Level`.** A language model may explain a level; it may never
   compute, adjust or override one. Do not add a code path where model output reaches `level`.
2. **A rule fires only when all of its `needs` slots are known.** Never make an unknown slot behave as `false`
   for a safety-critical rule. Unknown ⇒ `provisional`.
3. **Every rule needs a `protocol` citation.** Vague sourcing is a bug.
4. **Never emit diagnosis, prescription or dosage text**, in copy, prompts, templates or docs that a user
   could act on. Prices are fine; instructions to take a medicine are not.
5. **Emergency must short-circuit.** Additional questions after a red flag are a regression.
6. **No new required network dependency on the triage path.** The engine and question selector must stay
   pure TypeScript (no `node:fs`, no `fetch`, no `crypto`) so they can run in the browser.
7. **Bilingual by construction.** Any new user-facing clinical string needs `{ en, hi }`. No English-only copy
   in `rules.ts` or `slots.ts`.

### Architecture rules

- `lib/triage/slots.ts` is the **single source of truth** for collectable facts. New question ⇒ new slot def,
  and the question engine, parser and UI pick it up automatically.
- `lib/cost.ts` is the **single source of truth** for prices. Never hardcode a rupee figure in a component.
- `lib/case.ts` `present()` must stay a pure projection of a stored record. No mutation, no I/O.
- Route handlers stay thin: parse input → call `lib/service.ts` → return JSON. No clinical logic in `app/`.
- No new npm dependency without a stated reason and a note in the PR description. The current set is Next,
  React, Tailwind, Vitest and their types — that's it.
- Prefer deleting code to adding a flag.

### Coding conventions

- TypeScript `strict`; no `any`, no non-null assertions in domain code unless proven by an invariant.
- Exported domain functions get a one-line comment explaining *why they exist*, not what they do.
- Keep components server-first; add `"use client"` only where interaction requires it.
- Tailwind utility classes in JSX; shared patterns live in `app/globals.css` under `@layer components`.
- Comments explain clinical intent and trade-offs. Don't narrate syntax.

### Verify before you claim done

```bash
npm test          # protocol, parser, cost, referral, data integrity
npm run lint      # tsc --noEmit
npm run build     # Next production build
```

A rules change is not done until:
- `npm test` passes,
- a vignette/test exists for the behaviour you added or fixed,
- the rule has a citation and both languages,
- you replayed the affected demo cases (`/triage`, `/asha`) at least once.

### Where to put things

| Change | File |
|---|---|
| New symptom question | `lib/triage/slots.ts` (+ parser entry if the phrase is common) |
| New clinical rule | `lib/triage/rules.ts` (+ test in `tests/triage.test.ts`) |
| New capability requirement | `lib/referral.ts` (`NEEDS_BY_RULE`) + `lib/facilities.ts` |
| Price/token change | `lib/cost.ts` only |
| Model prompt/guardrail | `lib/llm.ts` |
| API shape | `lib/service.ts` + the matching `app/api/**/route.ts` |
| Workflow or design narrative | `docs/` |
