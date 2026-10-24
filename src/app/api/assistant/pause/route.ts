import { NextResponse } from "next/server";
import { setEmergencyPause } from "@/lib/db/repository";

export async function POST() {
  try {
    const updated = await setEmergencyPause(true);
    return NextResponse.json({ ok: true, data: updated, message: "Emergency pause activated" });
  } catch (err: unknown) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ ok: false, error: errorMessage }, { status: 500 });
  }
}
