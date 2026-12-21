import type { Mission, MissionSummary, PublicMission } from "./types";

/** Removes hidden seller terms before a mission leaves the server. */
export function toPublicMission(mission: Mission): PublicMission {
  const { results, ...rest } = mission;
  const publicResults = results?.map(({ source: _source, ...result }) => {
    void _source;
    return result;
  });
  return {
    ...rest,
    mode: mission.mode === "reverb" ? "reverb" : "demo",
    conversations: mission.conversations.map(({ secret: _secret, ...conversation }) => {
      void _secret;
      return conversation;
    }),
    ...(publicResults ? { results: publicResults } : {}),
  };
}

export function summarizeMission(mission: Mission): MissionSummary {
  const approved =
    mission.status === "purchased"
      ? mission.conversations.find((conv) => conv.status === "approved")
      : undefined;
  const recommended = mission.conversations.find(
    (conv) => conv.id === mission.recommendedConversationId,
  );
  const firstDeal = mission.conversations.find((conv) => conv.status === "deal");
  const chosen = approved ?? recommended ?? firstDeal ?? null;
  const deals = mission.conversations.filter(
    (conv) => conv.status === "deal" || conv.status === "approved",
  );

  const bestPrice = chosen?.agreedPrice ?? null;
  const askingPrice = chosen?.askPrice ?? null;

  return {
    id: mission.id,
    createdAt: mission.createdAt,
    updatedAt: mission.updatedAt,
    mode: mission.mode === "reverb" ? "reverb" : "demo",
    simulated: mission.simulated === true,
    status: mission.status,
    item: mission.brief.item,
    budget: mission.budget,
    matchesCount: mission.matchesCount,
    sellerCount: mission.conversations.length,
    picksCount: mission.results
      ? (mission.suggestedIds?.length ?? Math.min(4, mission.results.length))
      : 0,
    dealsCount: deals.length,
    bestPrice,
    askingPrice,
    saved:
      bestPrice !== null && askingPrice !== null ? askingPrice - bestPrice : null,
    bestSeller: chosen?.listing.sellerName ?? null,
    bestListingTitle: chosen?.listing.title ?? null,
  };
}
