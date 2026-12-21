import { NextResponse } from "next/server";
import { submitText } from "@/lib/service";

export const runtime = "nodejs";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const body = (await request.json()) as { text?: string };
    if (typeof body.text !== "string") {
      return NextResponse.json({ error: "text is required" }, { status: 400 });
    }
    const view = await submitText(id, body.text);
    if (!view) return NextResponse.json({ error: "not found" }, { status: 404 });
    return NextResponse.json(view);
  } catch {
    return NextResponse.json({ error: "could not read message" }, { status: 500 });
  }
}
