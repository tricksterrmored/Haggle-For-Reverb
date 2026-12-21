import { NextResponse } from "next/server";
import { AgentError, createMission } from "@/lib/agent";
import { listMissions, saveMission } from "@/lib/db";
import { createReverbMission } from "@/lib/reverb-live";
import { summarizeMission, toPublicMission } from "@/lib/serialize";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const missions = (await listMissions()).map(summarizeMission);
    return NextResponse.json({ missions });
  } catch (error) {
    console.error("[haggle] GET /api/missions failed", error);
    return NextResponse.json(
      { error: "Could not load your missions." },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  try {
    const body: unknown = await request.json().catch(() => null);
    const payload = (body ?? {}) as Record<string, unknown>;
    const requestText =
      typeof payload.request === "string" ? payload.request.trim() : "";
    const budgetValue =
      typeof payload.budget === "number"
        ? payload.budget
        : Number(payload.budget);

    if (requestText.length < 3) {
      return NextResponse.json(
        { error: "Tell Haggle what you want to buy." },
        { status: 400 },
      );
    }
    if (requestText.length > 500) {
      return NextResponse.json(
        { error: "Please keep the request under 500 characters." },
        { status: 400 },
      );
    }
    if (!Number.isFinite(budgetValue) || budgetValue < 5 || budgetValue > 100_000) {
      return NextResponse.json(
        { error: "Enter a budget between $5 and $100,000." },
        { status: 400 },
      );
    }

    const mode = payload.mode === "reverb" ? "reverb" : "demo";
    const mission =
      mode === "reverb"
        ? await createReverbMission(requestText, Math.round(budgetValue))
        : await createMission(requestText, Math.round(budgetValue));
    await saveMission(mission);
    return NextResponse.json(
      { mission: toPublicMission(mission) },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof AgentError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("[haggle] POST /api/missions failed", error);
    return NextResponse.json(
      { error: "Haggle could not start this mission. Please try again." },
      { status: 500 },
    );
  }
}
