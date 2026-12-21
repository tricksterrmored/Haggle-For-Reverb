import { NextResponse } from "next/server";
import {
  SellerSandboxError,
  acceptSellerOffer,
  createSellerChat,
  endSellerChat,
  getSellerChat,
  replyAsSeller,
} from "@/lib/seller-sandbox";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function errorResponse(error: unknown, fallback: string) {
  if (error instanceof SellerSandboxError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  console.error(`[haggle] /api/seller failed: ${fallback}`, error);
  return NextResponse.json({ error: fallback }, { status: 500 });
}

/** Restores a test chat after a page refresh, when it is still in memory. */
export async function GET(request: Request) {
  try {
    const id = new URL(request.url).searchParams.get("id") ?? "";
    if (!id) {
      return NextResponse.json({ error: "Missing chat id." }, { status: 400 });
    }
    const chat = getSellerChat(id);
    if (!chat) {
      return NextResponse.json(
        { error: "This test chat is no longer available." },
        { status: 404 },
      );
    }
    return NextResponse.json({ chat });
  } catch (error) {
    return errorResponse(error, "Could not load this test chat.");
  }
}

/**
 * Seller-mode actions:
 *   { action: "new", excludeScenarioId?: string }
 *   { action: "message", id, message }
 *   { action: "accept", id }
 *   { action: "end", id }
 */
export async function POST(request: Request) {
  try {
    const body: unknown = await request.json().catch(() => null);
    const payload = (body ?? {}) as Record<string, unknown>;
    const action = typeof payload.action === "string" ? payload.action : "";
    const id = typeof payload.id === "string" ? payload.id : "";

    if (action === "new") {
      const exclude =
        typeof payload.excludeScenarioId === "string"
          ? payload.excludeScenarioId
          : null;
      const chat = await createSellerChat(exclude);
      return NextResponse.json({ chat });
    }
    if (action === "message") {
      if (!id) return NextResponse.json({ error: "Missing chat id." }, { status: 400 });
      const message = typeof payload.message === "string" ? payload.message : "";
      const chat = await replyAsSeller(id, message);
      return NextResponse.json({ chat });
    }
    if (action === "accept") {
      if (!id) return NextResponse.json({ error: "Missing chat id." }, { status: 400 });
      const chat = await acceptSellerOffer(id);
      return NextResponse.json({ chat });
    }
    if (action === "end") {
      if (!id) return NextResponse.json({ error: "Missing chat id." }, { status: 400 });
      const chat = endSellerChat(id);
      return NextResponse.json({ chat });
    }
    return NextResponse.json({ error: "Unknown seller-mode action." }, { status: 400 });
  } catch (error) {
    return errorResponse(error, "The buyer could not answer. Please try again.");
  }
}
