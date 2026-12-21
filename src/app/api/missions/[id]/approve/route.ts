import { NextResponse } from "next/server";
import { AgentError, approveDeal } from "@/lib/agent";
import { getMission, saveMission } from "@/lib/db";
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

    const body: unknown = await request.json().catch(() => null);
    const conversationId =
      body && typeof body === "object" && "conversationId" in body
        ? (body as { conversationId?: unknown }).conversationId
        : undefined;

    if (typeof conversationId !== "string" || conversationId.length === 0) {
      return NextResponse.json(
        { error: "Choose a deal to approve." },
        { status: 400 },
      );
    }

    const updated = approveDeal(mission, conversationId);
    await saveMission(updated);
    return NextResponse.json({ mission: toPublicMission(updated) });
  } catch (error) {
    if (error instanceof AgentError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("[haggle] POST /api/missions/[id]/approve failed", error);
    return NextResponse.json(
      { error: "Haggle could not approve this deal. Please try again." },
      { status: 500 },
    );
  }
}
