import { NextResponse } from "next/server";
import { createCase } from "@/lib/service";
import type { Sex } from "@/lib/triage/types";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { ageMonths?: number; sex?: Sex; pregnant?: boolean; lang?: string };
    if (typeof body.ageMonths !== "number" || !["male", "female", "other"].includes(String(body.sex))) {
      return NextResponse.json({ error: "ageMonths and sex are required" }, { status: 400 });
    }
    const view = await createCase({
      ageMonths: body.ageMonths,
      sex: body.sex as Sex,
      pregnant: typeof body.pregnant === "boolean" ? body.pregnant : undefined,
      lang: body.lang === "hi" ? "hi" : "en",
    });
    return NextResponse.json(view);
  } catch {
    return NextResponse.json({ error: "could not start case" }, { status: 500 });
  }
}
