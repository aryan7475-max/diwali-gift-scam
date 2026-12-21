import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { CaseRecord } from "./case";

/**
 * Case store. In-memory map with best-effort JSON persistence so a dev restart
 * does not lose the demo. In production this is Postgres + object storage for
 * audio; the interface (`get`, `put`, `all`) is the only thing the app sees.
 */

const MAX_CASES = 400;
const DATA_DIR = path.join(process.cwd(), ".data");
const DATA_FILE = path.join(DATA_DIR, "cases.json");

const globalStore = globalThis as unknown as { __setuCases?: Map<string, CaseRecord> };
const cases: Map<string, CaseRecord> = globalStore.__setuCases ?? new Map();
globalStore.__setuCases = cases;

let loaded = false;
let writeTimer: ReturnType<typeof setTimeout> | null = null;

async function load() {
  if (loaded) return;
  loaded = true;
  try {
    const raw = await readFile(DATA_FILE, "utf8");
    const parsed = JSON.parse(raw) as CaseRecord[];
    for (const record of parsed.slice(-MAX_CASES)) cases.set(record.id, record);
  } catch {
    // No file yet, or a corrupt one: an empty store is a valid start state.
  }
}

function scheduleFlush() {
  if (writeTimer) return;
  writeTimer = setTimeout(async () => {
    writeTimer = null;
    try {
      await mkdir(DATA_DIR, { recursive: true });
      await writeFile(DATA_FILE, JSON.stringify([...cases.values()].slice(-MAX_CASES)));
    } catch {
      // Persistence is a convenience, never a dependency.
    }
  }, 800);
}

export async function get(id: string): Promise<CaseRecord | undefined> {
  await load();
  return cases.get(id);
}

export async function put(record: CaseRecord): Promise<void> {
  await load();
  cases.set(record.id, record);
  if (cases.size > MAX_CASES) {
    const oldest = [...cases.values()].sort((a, b) => a.createdAt - b.createdAt)[0];
    if (oldest) cases.delete(oldest.id);
  }
  scheduleFlush();
}

export async function all(): Promise<CaseRecord[]> {
  await load();
  return [...cases.values()];
}

export async function isEmpty(): Promise<boolean> {
  await load();
  return cases.size === 0;
}
