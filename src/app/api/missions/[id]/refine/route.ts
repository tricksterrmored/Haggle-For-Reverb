import { NextResponse } from "next/server";
import { AgentError } from "@/lib/agent";
import { getMission, saveMission } from "@/lib/db";
import { refineReverbMission } from "@/lib/reverb-live";
import { toPublicMission } from "@/lib/serialize";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const mission = await getMission(id);
    if (!mission) {
      return NextResponse.json({ error: "Mission not found." }, { status: 404 });
    }
    if (mission.mode !== "reverb") {
      return NextResponse.json(
        { error: "Only Reverb missions can be searched again." },
        { status: 400 },
      );
    }

    const body: unknown = await request.json().catch(() => null);
    const payload = (body ?? {}) as Record<string, unknown>;
    const requestText =
      typeof payload.request === "string" ? payload.request.trim() : "";
    const detailsText =
      typeof payload.details === "string" ? payload.details.trim() : "";
    const budgetValue =
      typeof payload.budget === "number"
        ? payload.budget
        : Number(payload.budget);

    if (requestText.length < 3) {
      return NextResponse.json(
        { error: "Tell Haggle what to search for." },
        { status: 400 },
      );
    }
    if (detailsText.length > 150) {
      return NextResponse.json(
        { error: "Please keep the added details under 150 characters." },
        { status: 400 },
      );
    }
    const fullRequest = detailsText
      ? `${requestText.replace(/[.!?]+$/, "")}. ${detailsText}`
      : requestText;
    if (fullRequest.length > 500) {
      return NextResponse.json(
        {
          error:
            "Please keep the request and details under 500 characters together.",
        },
        { status: 400 },
      );
    }
    if (
      !Number.isFinite(budgetValue) ||
      budgetValue < 5 ||
      budgetValue > 100_000
    ) {
      return NextResponse.json(
        { error: "Enter a budget between $5 and $100,000." },
        { status: 400 },
      );
    }

    const updated = await refineReverbMission(
      mission,
      fullRequest,
      Math.round(budgetValue),
    );
    await saveMission(updated);
    return NextResponse.json({ mission: toPublicMission(updated) });
  } catch (error) {
    if (error instanceof AgentError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("[haggle] POST /api/missions/[id]/refine failed", error);
    return NextResponse.json(
      { error: "Haggle could not search again. Please try again." },
      { status: 500 },
    );
  }
}
