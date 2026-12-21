import { randomBytes } from "node:crypto";
import {
  draftBuyerTurn,
  draftSellerMessage,
  threadToHistory,
} from "./buyer-brain";
import { toPublicListing } from "./catalog";
import { firstName, money } from "./format";
import { engineInfo } from "./llm";
import { pickSellerTactic, type SellerTactic } from "./negotiation";
import { parseRequest } from "./parser";
import { findMatches } from "./search";
import type {
  ActivityEvent,
  ActivityType,
  Conversation,
  MessageFrom,
  MessageKind,
  Mission,
  SeedListing,
  SellerStyle,
} from "./types";

export class AgentError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "AgentError";
    this.status = status;
  }
}

function rid(prefix: string): string {
  return `${prefix}_${randomBytes(5).toString("hex")}`;
}

function round5(value: number): number {
  return Math.round(value / 5) * 5;
}

function hashString(value: string): number {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) >>> 0;
  }
  return hash;
}

function pick<T>(items: T[], seed: string): T {
  return items[hashString(seed) % items.length];
}

function clampMoney(value: number, budget: number): number {
  return Math.max(5, Math.min(budget, Math.round(value)));
}

// ---------------------------------------------------------------------------
// Pricing
// ---------------------------------------------------------------------------

interface Pricing {
  openingOffer: number;
  targetPrice: number;
  ceilingPrice: number;
}

export function priceForListing(listing: SeedListing, budget: number): Pricing {
  const openingOffer = clampMoney(
    round5(Math.min(listing.price * 0.8, budget * 0.84)),
    budget,
  );
  const ceilingPrice = Math.max(
    openingOffer,
    clampMoney(
      Math.min(budget, round5(listing.price * 0.94)),
      budget,
    ),
  );
  const targetPrice = Math.max(
    5,
    Math.min(
      ceilingPrice,
      round5(Math.min(listing.price * 0.82, budget * 0.9)),
    ),
  );
  return { openingOffer, targetPrice, ceilingPrice };
}

// ---------------------------------------------------------------------------
// Local message writing
// ---------------------------------------------------------------------------

function buyerWithdrawText(): string {
  return "Thanks for your time. I've decided to go with another option, so I'll pass for now.";
}

function sellerCounterText(
  style: SellerStyle,
  opts: {
    counter: number;
    buyerOffer: number;
    isFirst: boolean;
    seed: string;
    online?: boolean;
  },
): string {
  const { counter, buyerOffer, isFirst, seed, online } = opts;
  if (isFirst) {
    const byStyle: Record<SellerStyle, string[]> = {
      friendly: online
        ? [
            `Hi! Yes, it's still available. Thanks for the offer — I can't do ${money(buyerOffer)}, but I could do ${money(counter)}.`,
            `Thanks for reaching out — yes, still available! I could do ${money(counter)}. Let me know what you think.`,
            `Hi! Thanks for the offer. It's a little low for me, but I could do ${money(counter)}.`,
          ]
        : [
            `Hi! Yes, it's still available. I've had a few messages, but I'd rather sell to someone who can pick up soon. I could do ${money(counter)}.`,
            `Thanks for reaching out — yes, still available! I can't do ${money(buyerOffer)}, but ${money(counter)} works for me. I'm free most evenings.`,
            `Hi! Thanks for the offer. It's a little low for me, but I could meet you at ${money(counter)}. Let me know what you think.`,
          ],
      warm: online
        ? [
            `Hi! Yes, it's still here. ${money(counter)} and it's yours.`,
            `Thanks for your interest! I was hoping for a bit more. Could you do ${money(counter)}?`,
            `Hello! Thanks for reaching out. I could come down to ${money(counter)} if that works for you.`,
          ]
        : [
            `Hi! Yes, it's still here. ${money(counter)} and it's yours — I'm around most evenings for pickup.`,
            `Thanks for your interest! I was hoping for a bit more. Could you do ${money(counter)}?`,
            `Hello! Thanks for reaching out. I could come down to ${money(counter)} if that works for you.`,
          ],
      brief: [
        `Still available. Best I can do is ${money(counter)}.`,
        `Thanks. ${money(counter)} and it's yours.`,
        `It's available. I can do ${money(counter)}.`,
      ],
      firm: [
        `It's still available. ${money(counter)} is fair for this one — that's what I'm looking for.`,
        `Thanks for the offer, but I'm not in a hurry to sell. I could do ${money(counter)}.`,
        `I appreciate the interest. ${money(counter)} is my best for now.`,
      ],
    };
    return pick(byStyle[style], seed);
  }

  const later: Record<SellerStyle, string[]> = {
    friendly: [
      `Thanks for stretching — I appreciate it. Could we do ${money(counter)}? That's getting close to my bottom line.`,
      `I'm enjoying this back-and-forth! I can come down to ${money(counter)}. Does that work?`,
    ],
    warm: [
      `Thanks for working with me on this. I can do ${money(counter)} if that helps.`,
      `We're getting close! I could meet you at ${money(counter)}.`,
    ],
    brief: [
      `I can do ${money(counter)}. Let me know.`,
      `Closer. ${money(counter)} works for me.`,
    ],
    firm: [
      `I'm at ${money(counter)}. That's already below what I listed it for.`,
      `I've moved as far as I can for now: ${money(counter)}.`,
    ],
  };
  return pick(later[style], seed);
}

function sellerTacticText(
  tactic: SellerTactic,
  style: SellerStyle,
  opts: {
    counter: number;
    buyerOffer: number;
    isFirst: boolean;
    seed: string;
    online?: boolean;
  },
): string {
  const { counter, buyerOffer, isFirst, seed, online } = opts;
  if (tactic === "plain") return sellerCounterText(style, opts);
  const price = money(counter);
  let lines: string[];
  switch (tactic) {
    case "firm":
      lines = [
        `I appreciate the offer, but I'm not looking to drop the price right now. I'm at ${price} for the item.`,
        `I'm holding firm at ${price} for now. Let me know if that works for you.`,
        `I'm not dropping the price yet. I'm at ${price} for the item.`,
      ];
      break;
    case "competing":
      lines = online
        ? [
            `Another buyer is looking at it, so I can't hold it long. I could do ${price} if you can decide soon.`,
            `I've had some other interest in this one. I can do ${price} if you can move quickly.`,
          ]
        : [
            `Someone else is coming to look at it soon. I can still do ${price} if you can decide quickly.`,
            `I've had a few messages about it already. I could do ${price} if you can pick it up soon.`,
          ];
      break;
    case "deadline":
      lines = online
        ? [
            `I need to wrap this up soon. I can do ${price} if you can decide soon.`,
            `I'm trying to clear this out this week. Could you do ${price} and let me know soon?`,
          ]
        : [
            `I need it gone this week. I can do ${price} if you can pick it up soon.`,
            `I'm trying to wrap this up soon. Could you do ${price} and collect it soon?`,
          ];
      break;
    case "budget-probe":
      lines = [
        `I could do ${price}. What's your best price?`,
        `I can do ${price} for it. What's your best offer?`,
      ];
      break;
    case "lowball":
      lines = [
        `That's lower than I was hoping for. I can do ${price} if you're serious.`,
        `That's too low for me. I could do ${price}. Let me know what you think.`,
        `I was hoping for more than that. I can do ${price}.`,
      ];
      break;
    case "impatient":
      lines = [
        `I don't have time to waste on low offers. It's ${price} if you want it.`,
        `I'm not interested in going back and forth all day. I can do ${price} if you're serious.`,
        `Let's keep this short. I can do ${price}, and that's it for now.`,
      ];
      break;
    case "as-is":
      lines = [
        `Just to be clear, it's sold as described with no returns. I can do ${price} for it.`,
        `Just so you know, it's being sold as-is. I'm at ${price} if you want it.`,
        `It's sold as described, so no returns on this one. I can do ${price} for it.`,
      ];
      break;
    case "fees":
      lines = online
        ? [
            `Just to be clear, shipping and fees are extra. I can do ${price} for the item.`,
            `That price is for the item only, and shipping is not included. I can do ${price}.`,
            `Buyer pays shipping and fees. I could do ${price} for the item.`,
          ]
        : [
            `Just to be clear, it's pickup only and cash on collection. I can do ${price}.`,
            `I can do ${price}, but you'd need to collect it and pay cash.`,
            `No delivery on this one, and I'd like cash when you pick it up. I can do ${price}.`,
          ];
      break;
    case "off-platform":
      lines = online
        ? [
            `I can do ${price} if we keep it simple and pay outside the site to skip the fees.`,
            `Could you do ${price} and send the payment direct? It saves us both the platform fees.`,
            `I can do ${price}, but I'd need a deposit first by gift card or wire.`,
          ]
        : [
            `I can do ${price} if you send a deposit upfront by wire or gift card, and we sort the rest later.`,
            `I can do ${price}, but I'd need payment sent direct before pickup.`,
            `Could you do ${price} and leave a deposit first? I'll hold it for you.`,
          ];
      break;
    default:
      lines = [`I can do ${price}. Let me know what you think.`];
      break;
  }
  return pick(lines, `${seed}-${tactic}`);
}

function sellerFinalText(style: SellerStyle, counter: number, seed: string): string {
  const byStyle: Record<SellerStyle, string[]> = {
    friendly: [
      `I've had quite a bit of interest, so I'm going to hold at ${money(counter)} — that's my lowest.`,
      `Thanks for being straight with me. I can't go below ${money(counter)}; that's my final price.`,
    ],
    warm: [
      `Thanks for being patient with me. The lowest I can go is ${money(counter)}.`,
      `I've thought about it, and ${money(counter)} is my bottom line.`,
    ],
    brief: [
      `${money(counter)} is my lowest. That's final.`,
      `I can't go lower than ${money(counter)}.`,
    ],
    firm: [
      `${money(counter)} is my lowest — I'd rather wait for the right buyer than go below that.`,
      `I'm firm at ${money(counter)}. That's the best I can do.`,
    ],
  };
  return pick(byStyle[style], seed);
}

function sellerAcceptText(
  style: SellerStyle,
  price: number,
  location: string,
  seed: string,
  online = false,
): string {
  if (online) {
    const onlineByStyle: Record<SellerStyle, string[]> = {
      friendly: [
        `That works for me — ${money(price)} it is! I'll get it packed up for shipping.`,
        `Great, ${money(price)} works! I'm glad it's going to a good home.`,
      ],
      warm: [
        `Perfect, ${money(price)} works. I'll send the tracking details once it ships.`,
        `Sounds good — ${money(price)} it is. I'll have it ready to ship.`,
      ],
      brief: [
        `Deal at ${money(price)}. I'll ship it out.`,
        `Fine, ${money(price)} works. I'll get it sent.`,
      ],
      firm: [
        `Fine, ${money(price)} works. I'll get it shipped.`,
        `Agreed at ${money(price)}. I'll have it on its way.`,
      ],
    };
    return pick(onlineByStyle[style], seed);
  }
  const byStyle: Record<SellerStyle, string[]> = {
    friendly: [
      `That works for me — ${money(price)} it is! I can meet near ${location} this week. I'll hold it for you.`,
      `Great, ${money(price)} works! I'm glad it's going to a good home. What day suits you for pickup?`,
    ],
    warm: [
      `Perfect, ${money(price)} works. I'm free Thursday evening or Saturday morning for pickup near ${location}.`,
      `Sounds good — ${money(price)} it is. I'll send you the pickup details near ${location}.`,
    ],
    brief: [
      `Deal at ${money(price)}. Let's set up pickup.`,
      `Fine, ${money(price)} works. Let me know when you can collect it.`,
    ],
    firm: [
      `Fine, ${money(price)} works. Let me know when you can pick it up.`,
      `Agreed at ${money(price)}. It's yours — when can you collect it?`,
    ],
  };
  return pick(byStyle[style], seed);
}

function withSentenceDot(name: string): string {
  return /[.!?]$/.test(name) ? name : `${name}.`;
}

function dealSystemText(price: number, askPrice: number): string {
  const saved = askPrice - price;
  return saved > 0
    ? `Deal reached at ${money(price)} — ${money(saved)} below asking.`
    : `Deal reached at ${money(price)}.`;
}

// ---------------------------------------------------------------------------
// Mission creation
// ---------------------------------------------------------------------------

export async function createMission(
  request: string,
  budget: number,
): Promise<Mission> {
  const cleanRequest = request.trim().replace(/\s+/g, " ").slice(0, 500);
  const brief = parseRequest(cleanRequest, budget);
  const outcome = findMatches(brief);
  const now = Date.now();
  const missionId = rid("m");
  const { engine, model } = engineInfo();

  const activity: ActivityEvent[] = [];
  let initialOffset = 0;
  const addInitialActivity = (
    type: ActivityType,
    text: string,
    conversationId?: string,
  ) => {
    activity.push({
      id: rid("evt"),
      at: now + initialOffset,
      type,
      text,
      ...(conversationId ? { conversationId } : {}),
    });
    initialOffset += 1;
  };

  const baseMission = {
    id: missionId,
    createdAt: now,
    updatedAt: now,
    mode: "demo" as const,
    engine,
    ...(model ? { llmModel: model } : {}),
    request: cleanRequest,
    budget,
    rounds: 0,
    brief,
    recommendedConversationId: null,
    approvedConversationId: null,
    purchasedAt: null,
  };

  if (outcome.results.length === 0) {
    addInitialActivity(
      "search",
      `Searched the marketplace for “${brief.item}” — no listings matched.`,
    );
    if (brief.condition) {
      addInitialActivity(
        "filter",
        `Your condition preference (${brief.condition} or better) was noted.`,
      );
    }
    addInitialActivity(
      "info",
      "Try a higher budget, a broader description, or browse the marketplace for ideas.",
    );
    return {
      ...baseMission,
      status: "no_deal",
      matchesCount: 0,
      conversations: [],
      activity,
      updatedAt: now + initialOffset,
    };
  }

  const shortlist = outcome.results.slice(0, 4);
  const plural = outcome.textMatchCount === 1 ? "listing" : "listings";
  addInitialActivity(
    "search",
    `Searched the marketplace for “${brief.item}” — ${outcome.textMatchCount} ${plural} matched.`,
  );

  if (brief.condition) {
    addInitialActivity(
      "filter",
      outcome.relaxedCondition
        ? `No listing met “${brief.condition} or better,” so I relaxed that filter.`
        : `Keeping listings in ${brief.condition} condition or better.`,
    );
  }
  if (brief.mustHaves.length > 0) {
    const features = brief.mustHaves.join(", ");
    addInitialActivity(
      "filter",
      outcome.relaxedMustHaves
        ? `No listing had every must-have (${features}), so I treated them as nice-to-have.`
        : `Checking that every match has: ${features}.`,
    );
  }
  addInitialActivity(
    "shortlist",
    `Shortlisted ${shortlist.length} ${shortlist.length === 1 ? "seller" : "sellers"} by price, condition, distance and rating.`,
  );

  const openedAt = Date.now();
  const conversations: Conversation[] = shortlist.map(({ listing, score }, index) => {
    const pricing = priceForListing(listing, budget);
    return {
      id: rid("c"),
      listingId: listing.id,
      listing: toPublicListing(listing),
      status: "active" as const,
      askPrice: listing.price,
      openingOffer: pricing.openingOffer,
      targetPrice: pricing.targetPrice,
      ceilingPrice: pricing.ceilingPrice,
      currentOffer: pricing.openingOffer,
      sellerOffer: null,
      agreedPrice: null,
      replyCount: 0,
      sellerFinalSent: false,
      score,
      thread: [],
      createdAt: openedAt + index,
      updatedAt: openedAt + index,
      secret: { ...listing.secret },
    };
  });

  const openerTexts = await Promise.all(
    conversations.map(async (conv) => {
      const turn = await draftBuyerTurn({
        kind: "opener",
        channel: "local",
        sellerName: conv.listing.sellerName,
        listing: {
          title: conv.listing.title,
          condition: conv.listing.condition,
          description: conv.listing.description,
          location: conv.listing.location,
        },
        askPrice: conv.askPrice,
        currentOffer: conv.openingOffer,
        maxPrice: Math.min(conv.ceilingPrice, budget),
        targetPrice: conv.targetPrice,
        round: 0,
      });
      return turn.text;
    }),
  );

  conversations.forEach((conv, index) => {
    const at = openedAt + index;
    conv.thread.push({
      id: rid("msg"),
      from: "buyer",
      kind: "offer",
      text: openerTexts[index],
      offer: conv.openingOffer,
      at,
    });
    conv.updatedAt = at;
  });

  const offers = conversations.map((conv) => conv.openingOffer);
  const low = Math.min(...offers);
  const high = Math.max(...offers);
  addInitialActivity(
    "outreach",
    high > low
      ? `Messaged ${conversations.length} sellers with opening offers from ${money(low)} to ${money(high)}.`
      : `Messaged ${conversations.length} ${conversations.length === 1 ? "seller" : "sellers"} with opening offers of ${money(low)}.`,
  );

  return {
    ...baseMission,
    status: "negotiating",
    matchesCount: outcome.results.length,
    conversations,
    activity,
    updatedAt: openedAt + conversations.length,
  };
}

// ---------------------------------------------------------------------------
// One negotiation round
// ---------------------------------------------------------------------------

interface PlannedUpdates {
  status?: Conversation["status"];
  replyCount: number;
  currentOffer?: number;
  sellerOffer?: number | null;
  agreedPrice?: number;
  sellerFinalSent?: boolean;
  lastTactic?: SellerTactic;
}

interface PlannedMessage {
  from: MessageFrom;
  kind: MessageKind;
  text: string;
  offer?: number;
}

interface PlannedEvent {
  type: ActivityType;
  text: string;
}

interface ConversationPlan {
  messages: PlannedMessage[];
  updates: PlannedUpdates;
  events: PlannedEvent[];
}

async function planConversation(
  conv: Conversation,
  mission: Mission,
): Promise<ConversationPlan | null> {
  if (conv.status !== "active" || conv.currentOffer == null) return null;

  const { secret, listing } = conv;
  const sellerName = listing.sellerName;
  const buyerOffer = conv.currentOffer;
  const ask = conv.askPrice;
  const replyNo = conv.replyCount + 1;
  const online = mission.mode === "reverb";
  const channel = online ? ("online" as const) : ("local" as const);
  const cap = Math.min(conv.ceilingPrice, mission.budget);
  const history = threadToHistory(conv.thread);
  const baseCtx = {
    channel,
    sellerName,
    listing: {
      title: listing.title,
      condition: listing.condition,
      description: listing.description,
      location: listing.location,
    },
    askPrice: ask,
    maxPrice: cap,
    targetPrice: conv.targetPrice,
  };
  const messages: PlannedMessage[] = [];
  const events: PlannedEvent[] = [];
  const updates: PlannedUpdates = {
    replyCount: replyNo,
    sellerOffer: conv.sellerOffer,
  };
  const seed = conv.id;

  // Seller accepts the standing buyer offer.
  if (buyerOffer >= secret.floor) {
    updates.status = "deal";
    updates.agreedPrice = buyerOffer;
    updates.sellerOffer = null;
    updates.currentOffer = buyerOffer;
    messages.push({
      from: "seller",
      kind: "deal",
      offer: buyerOffer,
      text: sellerAcceptText(
        secret.style,
        buyerOffer,
        listing.location,
        `${seed}-accept-seller-${replyNo}`,
        online,
      ),
    });
    messages.push({
      from: "system",
      kind: "deal",
      text: dealSystemText(buyerOffer, ask),
    });
    events.push({
      type: "deal",
      text: `Deal! ${sellerName} accepted ${money(buyerOffer)} for the ${listing.title}.`,
    });
    return { messages, updates, events };
  }

  // Otherwise the seller counters. Price math stays deterministic; the AI
  // writes the seller's words and the buyer's free-form reply.
  const isFinal = replyNo >= secret.patience || conv.sellerFinalSent;
  let tactic: SellerTactic = "plain";
  let counter: number;
  if (isFinal) {
    counter = secret.floor;
  } else {
    tactic = pickSellerTactic({
      seed,
      round: replyNo,
      lastTactic: secret.lastTactic ?? null,
    });
    const progress = replyNo / secret.patience;
    const factor = 0.82 + secret.stubbornness * 0.28;
    const raw = secret.floor + (ask - secret.floor) * (1 - progress * 0.82) * factor;
    counter = Math.max(secret.floor, round5(raw));
    counter = Math.min(counter, ask - 5);
    counter = Math.max(counter, secret.floor);
    if (tactic === "firm") {
      // A firm seller holds at asking price first, then holds their last
      // number for one round before moving again.
      counter = replyNo <= 1 ? ask : Math.max(counter, conv.sellerOffer ?? secret.floor);
    }
    updates.lastTactic = tactic;
  }

  const scriptedSeller = isFinal
    ? sellerFinalText(secret.style, counter, `${seed}-final-${replyNo}`)
    : sellerTacticText(tactic, secret.style, {
        counter,
        buyerOffer,
        isFirst: replyNo === 1,
        seed: `${seed}-counter-${replyNo}`,
        online,
      });
  const sellerTurn = await draftSellerMessage(
    {
      channel,
      sellerName,
      style: secret.style,
      listing: baseCtx.listing,
      askPrice: ask,
      buyerOffer,
      sellerOffer: counter,
      floorPrice: secret.floor,
      finalRound: isFinal,
      history,
      round: replyNo,
    },
    scriptedSeller,
  );
  const sellerMessage = sellerTurn.text;

  updates.sellerOffer = counter;
  updates.sellerFinalSent = isFinal;
  messages.push({
    from: "seller",
    kind: "counter",
    offer: counter,
    text: sellerMessage,
  });

  const finishDeal = (price: number, buyerText: string): ConversationPlan => {
    updates.status = "deal";
    updates.agreedPrice = price;
    updates.currentOffer = price;
    messages.push({
      from: "buyer",
      kind: "text",
      text: buyerText,
    });
    messages.push({
      from: "system",
      kind: "deal",
      text: dealSystemText(price, ask),
    });
    events.push({
      type: "deal",
      text: `Deal! Agreed on ${money(price)} with ${sellerName} for the ${listing.title}.`,
    });
    return { messages, updates, events };
  };

  const finishWalk = (sellerPrice: number, buyerText: string): ConversationPlan => {
    updates.status = "walked";
    messages.push({
      from: "buyer",
      kind: "text",
      text: buyerText,
    });
    messages.push({
      from: "system",
      kind: "walkaway",
      text: `No deal — ${money(sellerPrice)} was above Haggle's ${money(cap)} limit for this item.`,
    });
    events.push({
      type: "walkaway",
      text: `Walked away from ${sellerName} — ${money(sellerPrice)} was above the ${money(cap)} limit.`,
    });
    return { messages, updates, events };
  };

  const acceptCounter = async (price: number): Promise<ConversationPlan> => {
    const turn = await draftBuyerTurn({
      ...baseCtx,
      kind: "accept",
      currentOffer: buyerOffer,
      sellerOffer: price,
      acceptPrice: price,
      sellerMessage,
      history,
      round: replyNo,
    });
    return finishDeal(price, turn.text);
  };

  const walkAway = async (price: number): Promise<ConversationPlan> => {
    const turn = await draftBuyerTurn({
      ...baseCtx,
      kind: "walk",
      currentOffer: buyerOffer,
      sellerOffer: price,
      sellerMessage,
      history,
      round: replyNo,
    });
    return finishWalk(price, turn.text);
  };

  if (isFinal) {
    return counter <= cap ? acceptCounter(counter) : walkAway(counter);
  }
  if (counter <= conv.targetPrice && counter <= cap) {
    return acceptCounter(counter);
  }
  if (buyerOffer >= cap) {
    return walkAway(counter);
  }

  // Middle of the negotiation: the AI reads the seller's message and decides
  // whether to answer, counter, or (only when the counter is out of reach) walk.
  const gapBase = Math.min(counter, cap) - buyerOffer;
  const stepFraction = counter <= cap ? 0.45 : 0.35;
  const step = Math.max(5, round5(gapBase * stepFraction));
  const next = Math.min(cap, buyerOffer + step);

  if (next <= buyerOffer) {
    return walkAway(counter);
  }
  if (counter <= cap && next >= counter) {
    return acceptCounter(counter);
  }

  const turn = await draftBuyerTurn({
    ...baseCtx,
    kind: "counter",
    currentOffer: buyerOffer,
    sellerOffer: counter,
    sellerMessage,
    history,
    round: replyNo,
    fallbackOffer: next,
  });

  if (turn.walk) {
    return finishWalk(counter, turn.text);
  }

  if (turn.offer != null && turn.offer > buyerOffer) {
    updates.currentOffer = turn.offer;
    messages.push({
      from: "buyer",
      kind: "offer",
      offer: turn.offer,
      text: turn.text,
    });
    events.push({
      type: "offer",
      text: `Offered ${money(turn.offer)} to ${sellerName} after their ${money(counter)} counter.`,
    });
    return { messages, updates, events };
  }

  // The AI answered without moving the price. The standing offer stays open.
  messages.push({
    from: "buyer",
    kind: "text",
    text: turn.text,
  });
  events.push({
    type: "info",
    text: `Replied to ${sellerName} — offer stays at ${money(buyerOffer)}.`,
  });
  return { messages, updates, events };
}

function sortDeals(a: Conversation, b: Conversation): number {
  const priceA = a.agreedPrice ?? Number.MAX_SAFE_INTEGER;
  const priceB = b.agreedPrice ?? Number.MAX_SAFE_INTEGER;
  if (priceA !== priceB) return priceA - priceB;
  if (a.listing.sellerRating !== b.listing.sellerRating) {
    return b.listing.sellerRating - a.listing.sellerRating;
  }
  return a.listing.distance - b.listing.distance;
}

export async function advanceMission(mission: Mission): Promise<Mission> {
  // Reverb practice missions (simulated: true) run through this local engine
  // with real listing data. Only token-backed live missions sync with Reverb.
  if (mission.mode === "reverb" && !mission.simulated) {
    throw new AgentError(
      "This is a live Reverb mission. Sync it with Reverb instead of running a demo round.",
      409,
    );
  }
  if (mission.status !== "negotiating") return mission;

  const startedAt = Date.now();
  mission.rounds += 1;

  // Plan each active conversation in parallel. Seller and buyer messages are
  // written by the AI inside this step; without a key, or when a draft breaks
  // a rule, the helpers use plain safe fallback messages.
  const planned = await Promise.all(
    mission.conversations.map(async (conv) => ({
      conv,
      plan: await planConversation(conv, mission),
    })),
  );
  const plans = planned.filter(
    (entry): entry is { conv: Conversation; plan: ConversationPlan } =>
      entry.plan !== null,
  );

  let offset = 0;
  const nextTime = () => startedAt + offset++;

  for (const { conv, plan } of plans) {
    const updates = plan.updates;
    conv.replyCount = updates.replyCount;
    if (updates.sellerFinalSent !== undefined) {
      conv.sellerFinalSent = updates.sellerFinalSent;
    }
    if (updates.lastTactic !== undefined) {
      conv.secret.lastTactic = updates.lastTactic;
    }
    if (updates.sellerOffer !== undefined) {
      conv.sellerOffer = updates.sellerOffer;
    }
    if (updates.currentOffer !== undefined) {
      conv.currentOffer = updates.currentOffer;
    }
    if (updates.agreedPrice !== undefined) {
      conv.agreedPrice = updates.agreedPrice;
    }
    if (updates.status) {
      conv.status = updates.status;
    }

    for (const message of plan.messages) {
      const at = nextTime();
      conv.thread.push({
        id: rid("msg"),
        from: message.from,
        kind: message.kind,
        text: message.text,
        ...(message.offer !== undefined ? { offer: message.offer } : {}),
        at,
      });
      conv.updatedAt = at;
    }

    for (const event of plan.events) {
      mission.activity.push({
        id: rid("evt"),
        at: nextTime(),
        type: event.type,
        text: event.text,
        conversationId: conv.id,
      });
    }
  }

  const stillActive = mission.conversations.some((conv) => conv.status === "active");
  if (!stillActive) {
    const deals = mission.conversations
      .filter((conv) => conv.status === "deal")
      .sort(sortDeals);

    if (deals.length > 0) {
      const best = deals[0];
      mission.status = "deal_ready";
      mission.recommendedConversationId = best.id;
      const price = best.agreedPrice ?? best.currentOffer ?? best.askPrice;
      const saved = best.askPrice - price;
      const prefix =
        deals.length > 1
          ? `${deals.length} sellers came in under budget. `
          : "";
      mission.activity.push({
        id: rid("evt"),
        at: nextTime(),
        type: "deal",
        conversationId: best.id,
        text: `${prefix}Best deal: ${money(price)} with ${best.listing.sellerName} for the ${best.listing.title}${saved > 0 ? ` (saved ${money(saved)})` : ""}.`,
      });
    } else {
      mission.status = "no_deal";
      mission.recommendedConversationId = null;
      mission.activity.push({
        id: rid("evt"),
        at: nextTime(),
        type: "walkaway",
        text: `Negotiations finished — no seller came down to your ${money(mission.budget)} budget this time.`,
      });
    }
  }

  mission.updatedAt = Date.now();
  return mission;
}

// ---------------------------------------------------------------------------
// Approval
// ---------------------------------------------------------------------------

export function approveDeal(mission: Mission, conversationId: string): Mission {
  if (mission.mode === "reverb" && !mission.simulated) {
    throw new AgentError(
      "Live Reverb deals are completed on Reverb. Open Reverb to pay for an accepted offer.",
      409,
    );
  }
  const practice = mission.mode === "reverb";
  if (mission.status === "purchased") {
    throw new AgentError("This purchase is already approved.", 409);
  }
  if (mission.status !== "deal_ready") {
    throw new AgentError("No deal is ready to approve yet.", 409);
  }

  const chosen = mission.conversations.find((conv) => conv.id === conversationId);
  if (!chosen || chosen.status !== "deal" || chosen.agreedPrice == null) {
    throw new AgentError("That offer is not available to approve.", 400);
  }
  if (chosen.agreedPrice > mission.budget) {
    throw new AgentError("That price is above your budget.", 400);
  }

  const now = Date.now();
  let offset = 0;
  const at = () => now + offset++;
  const price = chosen.agreedPrice;

  chosen.status = "approved";
  chosen.thread.push({
    id: rid("msg"),
    from: "system",
    kind: "purchase",
    text: practice
      ? `Practice deal approved at ${money(price)}. Nothing was sent to Reverb and no payment was made.`
      : `Purchase approved at ${money(price)}. Arrange pickup with ${chosen.listing.sellerName} near ${chosen.listing.location}.`,
    at: at(),
  });
  chosen.updatedAt = at();

  mission.activity.push({
    id: rid("evt"),
    at: at(),
    type: "purchase",
    conversationId: chosen.id,
    text: practice
      ? `Practice deal approved — ${money(price)} for the ${chosen.listing.title} from ${withSentenceDot(chosen.listing.sellerName)} (not sent to Reverb)`
      : `Purchase approved — ${money(price)} for the ${chosen.listing.title} from ${withSentenceDot(chosen.listing.sellerName)}`,
  });

  for (const other of mission.conversations) {
    if (other.id === chosen.id) continue;
    if (other.status !== "deal" && other.status !== "active") continue;

    const hadDeal = other.status === "deal";
    other.status = "withdrawn";
    other.thread.push({
      id: rid("msg"),
      from: "buyer",
      kind: "text",
      text: buyerWithdrawText(),
      at: at(),
    });
    other.thread.push({
      id: rid("msg"),
      from: "system",
      kind: "withdraw",
      text: "Withdrawn — you chose another deal.",
      at: at(),
    });
    other.updatedAt = at();
    mission.activity.push({
      id: rid("evt"),
      at: at(),
      type: "withdraw",
      conversationId: other.id,
      text: hadDeal
        ? `Withdrew the ${money(other.agreedPrice ?? other.askPrice)} offer from ${other.listing.sellerName} after you approved another deal.`
        : `Withdrew from ${other.listing.sellerName} after you approved another deal.`,
    });
  }

  mission.status = "purchased";
  mission.approvedConversationId = chosen.id;
  mission.purchasedAt = now;
  mission.updatedAt = at();
  return mission;
}
