import { NextResponse } from "next/server";
import { AgentError } from "@/lib/agent";
import { getMission, saveMission } from "@/lib/db";
import { startReverbNegotiation } from "@/lib/reverb-live";
import { toPublicMission } from "@/lib/serialize";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ id: string }>;
}

/**
 * The user approved picks on the results board. Start negotiating on those
 * listings only (1 to 4). Nothing starts before this call.
 */
export async function POST(request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const mission = await getMission(id);
    if (!mission) {
      return NextResponse.json({ error: "Mission not found." }, { status: 404 });
    }
    if (mission.mode !== "reverb") {
      return NextResponse.json(
        { error: "Only Reverb missions start negotiation from picks." },
        { status: 400 },
      );
    }

    const body: unknown = await request.json().catch(() => null);
    const payload = (body ?? {}) as Record<string, unknown>;
    const rawIds = Array.isArray(payload.listingIds) ? payload.listingIds : null;
    const listingIds =
      rawIds !== null
        ? rawIds.filter((value): value is string => typeof value === "string")
        : (mission.suggestedIds ?? []);

    if (listingIds.length === 0) {
      return NextResponse.json(
        { error: "Choose at least one listing to negotiate." },
        { status: 400 },
      );
    }
    if (new Set(listingIds).size > 4) {
      return NextResponse.json(
        { error: "Choose up to 4 listings to negotiate." },
        { status: 400 },
      );
    }

    const updated = await startReverbNegotiation(mission, listingIds);
    await saveMission(updated);
    return NextResponse.json({ mission: toPublicMission(updated) });
  } catch (error) {
    if (error instanceof AgentError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("[haggle] POST /api/missions/[id]/negotiate failed", error);
    return NextResponse.json(
      { error: "Haggle could not start negotiating those picks. Please try again." },
      { status: 500 },
    );
  }
}
