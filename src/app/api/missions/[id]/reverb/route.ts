import { NextResponse } from "next/server";
import { AgentError } from "@/lib/agent";
import { getMission, saveMission } from "@/lib/db";
import { getReverbConfig } from "@/lib/reverb";
import {
  respondToReverbCounter,
  sendReverbOpeningOffer,
  syncReverbMission,
  type ReverbAnswerAction,
} from "@/lib/reverb-live";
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
        { error: "This is not a live Reverb mission." },
        { status: 400 },
      );
    }

    const body: unknown = await request.json().catch(() => null);
    const payload = (body ?? {}) as Record<string, unknown>;
    const action = typeof payload.action === "string" ? payload.action : "";
    const conversationId =
      typeof payload.conversationId === "string" ? payload.conversationId : "";

    let updated = mission;
    if (action === "sync") {
      if (!getReverbConfig().token) {
        throw new AgentError(
          "Reverb is not connected yet. Save your Reverb personal token as REVERB_API_TOKEN in project secrets.",
          409,
        );
      }
      updated = await syncReverbMission(mission);
    } else if (action === "send") {
      if (!conversationId) {
        return NextResponse.json(
          { error: "Choose a conversation to send." },
          { status: 400 },
        );
      }
      updated = await sendReverbOpeningOffer(mission, conversationId);
    } else if (
      action === "counter" ||
      action === "accept" ||
      action === "decline"
    ) {
      if (!conversationId) {
        return NextResponse.json(
          { error: "Choose a conversation to answer." },
          { status: 400 },
        );
      }
      updated = await respondToReverbCounter(
        mission,
        conversationId,
        action as ReverbAnswerAction,
      );
    } else {
      return NextResponse.json(
        { error: "Unknown Reverb action." },
        { status: 400 },
      );
    }

    await saveMission(updated);
    return NextResponse.json({ mission: toPublicMission(updated) });
  } catch (error) {
    if (error instanceof AgentError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("[haggle] POST /api/missions/[id]/reverb failed", error);
    return NextResponse.json(
      { error: "Haggle could not complete that Reverb step. Please try again." },
      { status: 500 },
    );
  }
}
