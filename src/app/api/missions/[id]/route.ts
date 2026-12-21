import { NextResponse } from "next/server";
import { AgentError, advanceMission } from "@/lib/agent";
import { getMission, saveMission } from "@/lib/db";
import { toPublicMission } from "@/lib/serialize";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const mission = await getMission(id);
    if (!mission) {
      return NextResponse.json({ error: "Mission not found." }, { status: 404 });
    }
    return NextResponse.json({ mission: toPublicMission(mission) });
  } catch (error) {
    console.error("[haggle] GET /api/missions/[id] failed", error);
    return NextResponse.json(
      { error: "Could not load this mission." },
      { status: 500 },
    );
  }
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const mission = await getMission(id);
    if (!mission) {
      return NextResponse.json({ error: "Mission not found." }, { status: 404 });
    }
    // A round that was sent before a search was refined must not overwrite it.
    const body: unknown = await request.json().catch(() => null);
    const payload = (body ?? {}) as Record<string, unknown>;
    if (typeof payload.since === "number" && mission.updatedAt !== payload.since) {
      return NextResponse.json({ mission: toPublicMission(mission) });
    }
    const updated = await advanceMission(mission);
    await saveMission(updated);
    return NextResponse.json({ mission: toPublicMission(updated) });
  } catch (error) {
    if (error instanceof AgentError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("[haggle] POST /api/missions/[id] failed", error);
    return NextResponse.json(
      { error: "Haggle could not finish this round." },
      { status: 500 },
    );
  }
}
