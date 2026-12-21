import { NextResponse } from "next/server";
import { answerSlot } from "@/lib/service";
import { SLOTS } from "@/lib/triage/slots";
import type { SlotKey, SlotValue } from "@/lib/triage/types";

export const runtime = "nodejs";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const body = (await request.json()) as { key?: string; value?: SlotValue | "skip" };
    if (!body.key || !(body.key in SLOTS)) {
      return NextResponse.json({ error: "unknown slot" }, { status: 400 });
    }
    if (body.value === undefined) {
      return NextResponse.json({ error: "value is required" }, { status: 400 });
    }
    const view = await answerSlot(id, body.key as SlotKey, body.value);
    if (!view) return NextResponse.json({ error: "not found" }, { status: 404 });
    return NextResponse.json(view);
  } catch {
    return NextResponse.json({ error: "could not record answer" }, { status: 500 });
  }
}
