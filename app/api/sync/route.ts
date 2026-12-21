import { NextResponse } from "next/server";
import { syncOffline, type SyncItem } from "@/lib/service";

export const runtime = "nodejs";

/** ASHA field mode: push encounters captured offline. */
export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { items?: SyncItem[] };
    if (!Array.isArray(body.items)) {
      return NextResponse.json({ error: "items array is required" }, { status: 400 });
    }
    const result = await syncOffline(body.items);
    return NextResponse.json(result);
  } catch {
    return NextResponse.json({ error: "sync failed" }, { status: 500 });
  }
}
