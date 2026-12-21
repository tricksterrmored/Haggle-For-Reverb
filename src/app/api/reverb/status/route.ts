import { NextResponse } from "next/server";
import { checkReverbStatus } from "@/lib/reverb";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const status = await checkReverbStatus();
    return NextResponse.json(status);
  } catch (error) {
    console.error("[haggle] GET /api/reverb/status failed", error);
    return NextResponse.json(
      {
        configured: false,
        connected: false,
        sandbox: false,
        error: "Could not check the Reverb connection right now.",
        checkedAt: Date.now(),
      },
      { status: 500 },
    );
  }
}
