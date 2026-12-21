/**
 * Seller mode: a test bench for the buyer brain.
 *
 * The user plays the seller. The AI is the buyer, using the same free-form
 * `draftBuyerTurn` brain and guardrails as real missions. Nothing here touches
 * the marketplace, missions, Reverb or the database. Test chats live in memory
 * for a few hours and are lost when the server restarts.
 */
import { draftBuyerTurn, type BuyerChannel, type ChatTurn } from "./buyer-brain";
import { money } from "./format";

export type SellerChatStatus = "live" | "deal" | "ended";
export type SellerChatEndReason = "seller_accepted" | "seller_ended";

export interface SellerScenario {
  id: string;
  channel: BuyerChannel;
  listing: {
    title: string;
    condition: string;
    description: string;
    location: string;
  };
  askPrice: number;
  openingOffer: number;
  targetPrice: number;
  maxPrice: number;
}

/** Six practice items. All prices are whole dollars in steps of $5. */
const SCENARIOS: SellerScenario[] = [
  {
    id: "fender-strat",
    channel: "online",
    listing: {
      title: "Fender Player Stratocaster (Left-Handed)",
      condition: "Excellent",
      description:
        "3-Color Sunburst finish with a maple fretboard. Stock pickups, no mods. Includes the tremolo arm and the original Fender gig bag. A few light surface marks on the back; no dents, cracks or scratches on the front. Recently set up with new strings.",
      location: "Chicago, IL, United States",
    },
    askPrice: 650,
    openingOffer: 400,
    targetPrice: 480,
    maxPrice: 550,
  },
  {
    id: "trek-domane",
    channel: "local",
    listing: {
      title: "Trek Domane AL 2 Road Bike · 54cm",
      condition: "Excellent",
      description:
        "Lightweight aluminum endurance road bike with a Shimano Claris 2x8 drivetrain. Fresh tune-up and new bar tape. Fits riders around 5'7\"–5'11\". Includes bottle cages and platform pedals. Local pickup only.",
      location: "Maplewood",
    },
    askPrice: 520,
    openingOffer: 320,
    targetPrice: 390,
    maxPrice: 450,
  },
  {
    id: "sony-a6000",
    channel: "online",
    listing: {
      title: "Sony a6000 Mirrorless Camera + Kit Lens",
      condition: "Excellent",
      description:
        "Sony a6000 with 16–50mm kit lens. About 4,200 shutter actuations. Screen and sensor are clean. Comes with the original box, charger, two batteries and a 64GB card.",
      location: "Portland, OR, United States",
    },
    askPrice: 520,
    openingOffer: 310,
    targetPrice: 380,
    maxPrice: 440,
  },
  {
    id: "breville-bambino",
    channel: "local",
    listing: {
      title: "Breville Bambino Plus Espresso Machine",
      condition: "Like new",
      description:
        "Compact espresso machine with an automatic steam wand. Used for three months and descaled regularly. Includes the portafilter, both baskets, tamper and original box. Local pickup only.",
      location: "Maplewood",
    },
    askPrice: 340,
    openingOffer: 200,
    targetPrice: 250,
    maxPrice: 295,
  },
  {
    id: "bose-qc45",
    channel: "online",
    listing: {
      title: "Bose QuietComfort 45 Headphones",
      condition: "Like new",
      description:
        "Bought last year and barely used. Super comfortable with great noise cancelling. Includes the Bose hard case, cable and charger. Smoke-free home.",
      location: "Portland, OR, United States",
    },
    askPrice: 175,
    openingOffer: 110,
    targetPrice: 135,
    maxPrice: 155,
  },
  {
    id: "ps5-slim",
    channel: "local",
    listing: {
      title: "PlayStation 5 Slim Digital Edition",
      condition: "Like new",
      description:
        "PS5 Slim Digital with one DualSense controller. Bought four months ago and barely played. No scratches and no overheating. Includes the HDMI cable, power cable and original box. Local pickup only.",
      location: "Maplewood",
    },
    askPrice: 400,
    openingOffer: 250,
    targetPrice: 310,
    maxPrice: 350,
  },
];

export interface SellerChatMessage {
  id: string;
  from: "buyer" | "seller" | "system";
  kind: "text" | "offer" | "deal" | "note";
  text: string;
  offer?: number;
  /** True when the AI was unavailable and a plain fallback message was used. */
  fallback?: boolean;
}

export interface SellerChatView {
  id: string;
  status: SellerChatStatus;
  endedReason: SellerChatEndReason | null;
  scenarioId: string;
  channel: BuyerChannel;
  listing: SellerScenario["listing"];
  askPrice: number;
  openingOffer: number;
  currentOffer: number;
  sellerAsk: number | null;
  dealPrice: number | null;
  round: number;
  /** Shown to the tester only. The AI treats these as secrets. */
  limits: { targetPrice: number; maxPrice: number };
  messages: SellerChatMessage[];
}

interface SellerChatSession {
  id: string;
  scenario: SellerScenario;
  status: SellerChatStatus;
  endedReason: SellerChatEndReason | null;
  currentOffer: number;
  sellerAsk: number | null;
  dealPrice: number | null;
  round: number;
  messages: SellerChatMessage[];
  busy: boolean;
  createdAt: number;
  updatedAt: number;
}

export class SellerSandboxError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "SellerSandboxError";
    this.status = status;
  }
}

const MAX_SELLER_MESSAGE = 600;
const MAX_SESSIONS = 200;
const SESSION_TTL_MS = 6 * 60 * 60 * 1000;
const SELLER_NAME = "there";

const globalStore = globalThis as unknown as {
  __haggleSellerChats?: Map<string, SellerChatSession>;
};

function sessions(): Map<string, SellerChatSession> {
  if (!globalStore.__haggleSellerChats) {
    globalStore.__haggleSellerChats = new Map();
  }
  return globalStore.__haggleSellerChats;
}

function newId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

// ---------------------------------------------------------------------------
// Reading the seller's message
// ---------------------------------------------------------------------------

interface AmountHit {
  value: number;
  index: number;
  length: number;
}

/**
 * Every dollar amount in a message. Accepts "$560", "560 dollars" and plain
 * numbers like "I want 560". Skips years, units like "54cm" and words like
 * "PS5".
 */
function findAmounts(text: string): AmountHit[] {
  const hits: AmountHit[] = [];
  const currency = [
    /\$\s?([\d,]+(?:\.\d+)?)/g,
    /\b(\d[\d,]*(?:\.\d+)?)\s*(?:dollars?|bucks|usd)\b/gi,
  ];
  for (const pattern of currency) {
    for (const match of text.matchAll(pattern)) {
      const raw = Number(match[1].replace(/,/g, ""));
      if (!Number.isFinite(raw)) continue;
      const value = Math.round(raw);
      if (value < 1 || value > 1_000_000) continue;
      hits.push({
        value,
        index: match.index ?? 0,
        length: match[0].length,
      });
    }
  }
  const bare =
    /\b(\d[\d,]*(?:\.\d+)?)\b(?!\s*(?:cm|mm|km|kg|lbs?|in(?:ch(?:es)?)?|gb|tb|mb|mah|w|v|watts?|volts?|hours?|hrs?|months?|years?|weeks?|days?|%))/gi;
  for (const match of text.matchAll(bare)) {
    const raw = Number(match[1].replace(/,/g, ""));
    if (!Number.isFinite(raw)) continue;
    const value = Math.round(raw);
    if (value < 5 || value > 100_000) continue;
    if (value >= 1900 && value <= 2099) continue; // a year, not a price
    const index = match.index ?? 0;
    const length = match[0].length;
    if (hits.some((hit) => index >= hit.index && index < hit.index + hit.length)) {
      continue;
    }
    hits.push({ value, index, length });
  }
  return hits.sort((a, b) => a.index - b.index);
}

interface Cue {
  index: number;
  length: number;
  strong: boolean;
  /** "accept" words close a deal. "price" words name a price. */
  kind: "accept" | "price";
}

const STRONG_ACCEPT_RE =
  /\b(?:deal|agreed?|accept(?:ed)?|sold|i(?:'|’)?ll take(?: it)?|take it|it(?:'|’)?s yours|yours for|that works for me|works for me|let(?:'|’)?s do(?: it)?|you(?:'|’)?ve got a deal)\b/gi;
const WEAK_ACCEPT_RE =
  /\b(?:that works|works|ok(?:ay)?|fine|go ahead|done|sure|yes|yeah|yep|sounds good|alright|all right|great|perfect)\b/gi;
const PRICE_WORD_RE =
  /\b(?:want|need|take|accept|sell|let(?: it)? go|yours|asking|price|do|go|give|deal|final|firm)\b/gi;
const PURE_ACCEPT_RE =
  /^(?:(?:ok(?:ay)?|fine|sure|yes|yeah|yep|sounds good|go ahead|done|that works|works for me|alright|all right|deal|agreed?|accept(?:ed)?|sold|take it|i(?:'|’)?ll take(?: it)?|it(?:'|’)?s yours)(?:[\s,!.]+(?:then|please|great|thanks|thank you|it is|it(?:'|’)?s|for (?:me|you)|at that price))*[\s!.,]*)$/i;
const NEGATED_CUE_RE =
  /\b(?:not|no|never|won'?t|will not|can'?t|cannot|don'?t|doesn'?t|isn'?t|aren'?t|without|no way)\b[^.!?,]{0,14}$/i;
const CONDITIONAL_RE = /\b(?:but|however|except|unless|if|only if|as long as)\b/i;
const NEGATED_AMOUNT_RE =
  /\b(?:not|never|won'?t|can'?t|cannot|don'?t|doesn'?t)\b[^.!?]{0,16}(?:\$|\b\d)/i;

function findCues(text: string, kind: Cue["kind"]): Cue[] {
  const cues: Cue[] = [];
  const collect = (pattern: RegExp, strong: boolean) => {
    for (const match of text.matchAll(pattern)) {
      const index = match.index ?? 0;
      const prefix = text.slice(Math.max(0, index - 22), index);
      if (kind === "accept" && NEGATED_CUE_RE.test(prefix)) continue;
      cues.push({ index, length: match[0].length, strong, kind });
    }
  };
  if (kind === "accept") {
    collect(STRONG_ACCEPT_RE, true);
    collect(WEAK_ACCEPT_RE, false);
  } else {
    collect(PRICE_WORD_RE, true);
  }
  return cues;
}

/** Picks the amount nearest to one of the given cues, within a distance cap. */
function nearestAmount(
  text: string,
  cues: Cue[],
  amounts: AmountHit[],
  maxDistance: (cue: Cue) => number,
): number | null {
  let best: { value: number; distance: number } | null = null;
  for (const amount of amounts) {
    for (const cue of cues) {
      const cueEnd = cue.index + cue.length;
      const amountEnd = amount.index + amount.length;
      const distance =
        amount.index >= cueEnd ? amount.index - cueEnd : cue.index - amountEnd;
      if (distance < 0 || distance > maxDistance(cue)) continue;
      if (!best || distance < best.distance) {
        best = { value: amount.value, distance };
      }
    }
  }
  return best ? best.value : null;
}

/**
 * Spots a typed acceptance such as "Deal at $480", "OK, $450 works" or "fine".
 * Questions, conditions ("but", "if") and negated sentences never count.
 */
function findAcceptancePrice(
  text: string,
  maxPrice: number,
  currentOffer: number,
): number | null {
  if (
    !text ||
    text.includes("?") ||
    CONDITIONAL_RE.test(text) ||
    NEGATED_AMOUNT_RE.test(text)
  ) {
    return null;
  }
  const cues = findCues(text, "accept");
  if (cues.length === 0) return null;
  const amounts = findAmounts(text);
  if (amounts.length === 0) {
    const pure =
      cues.some((cue) => cue.strong) || PURE_ACCEPT_RE.test(text.trim());
    return pure ? currentOffer : null;
  }
  const price = nearestAmount(text, cues, amounts, (cue) =>
    cue.strong ? 26 : 16,
  );
  if (price == null) return null;
  // Never accept more than the buyer's hard limit.
  return price <= maxPrice ? price : null;
}

/**
 * Spots a clear price statement at or below the buyer's standing offer, such as
 * "I'll do $390" or "I need $400, final". Comments like "I paid $400 for it"
 * do not count.
 */
function findCheaperPrice(
  text: string,
  currentOffer: number,
): number | null {
  const cues = findCues(text, "price");
  if (cues.length === 0) return null;
  const amounts = findAmounts(text).filter((hit) => hit.value <= currentOffer);
  if (amounts.length === 0) return null;
  return nearestAmount(text, cues, amounts, () => 22);
}

// ---------------------------------------------------------------------------
// Session helpers
// ---------------------------------------------------------------------------

function historyOf(session: SellerChatSession): ChatTurn[] {
  const turns: ChatTurn[] = [];
  for (const message of session.messages) {
    if (message.from !== "buyer" && message.from !== "seller") continue;
    turns.push({ from: message.from, text: message.text });
  }
  return turns;
}

function sellerMentionedAmounts(session: SellerChatSession): number[] {
  const values = new Set<number>();
  for (const message of session.messages) {
    if (message.from !== "seller") continue;
    for (const hit of findAmounts(message.text)) values.add(hit.value);
  }
  return Array.from(values).sort((a, b) => a - b);
}

/** Counter used only when the AI is unavailable. Always within the limits. */
function computeFallbackOffer(session: SellerChatSession): number {
  const rawCap =
    session.sellerAsk != null
      ? Math.min(session.scenario.maxPrice, session.sellerAsk - 5)
      : session.scenario.maxPrice;
  const cap = Math.floor(rawCap / 5) * 5;
  if (cap <= session.currentOffer) return session.currentOffer;
  const room = cap - session.currentOffer;
  const step = Math.max(15, Math.round((room * 0.45) / 5) * 5);
  return Math.min(cap, session.currentOffer + step);
}

function toView(session: SellerChatSession): SellerChatView {
  return {
    id: session.id,
    status: session.status,
    endedReason: session.endedReason,
    scenarioId: session.scenario.id,
    channel: session.scenario.channel,
    listing: { ...session.scenario.listing },
    askPrice: session.scenario.askPrice,
    openingOffer: session.scenario.openingOffer,
    currentOffer: session.currentOffer,
    sellerAsk: session.sellerAsk,
    dealPrice: session.dealPrice,
    round: session.round,
    limits: {
      targetPrice: session.scenario.targetPrice,
      maxPrice: session.scenario.maxPrice,
    },
    messages: session.messages.map((message) => ({ ...message })),
  };
}

function pruneSessions(store: Map<string, SellerChatSession>): void {
  const cutoff = Date.now() - SESSION_TTL_MS;
  for (const [id, session] of store) {
    if (session.updatedAt < cutoff && !session.busy) store.delete(id);
  }
  while (store.size >= MAX_SESSIONS) {
    const oldest = store.keys().next().value;
    if (oldest === undefined) break;
    if (store.get(oldest)?.busy) break;
    store.delete(oldest);
  }
}

function requireSession(id: string): SellerChatSession {
  const session = sessions().get(id);
  if (!session) {
    throw new SellerSandboxError(
      "This test chat is no longer available. Start a new chat.",
      404,
    );
  }
  return session;
}

function assertLive(session: SellerChatSession): void {
  if (session.status !== "live") {
    throw new SellerSandboxError(
      "This chat has ended. Start a new chat to keep testing.",
      400,
    );
  }
  if (session.busy) {
    throw new SellerSandboxError(
      "The buyer is still replying. Please wait a moment.",
      409,
    );
  }
}

async function closeDeal(
  session: SellerChatSession,
  input: {
    acceptedPrice: number;
    history: ChatTurn[];
    extraAmounts: number[];
    sellerMessage: string;
  },
): Promise<void> {
  const scenario = session.scenario;
  const buyer = await draftBuyerTurn({
    kind: "accept",
    channel: scenario.channel,
    sellerName: SELLER_NAME,
    listing: scenario.listing,
    askPrice: scenario.askPrice,
    currentOffer: session.currentOffer,
    maxPrice: scenario.maxPrice,
    targetPrice: scenario.targetPrice,
    sellerOffer: input.acceptedPrice,
    acceptPrice: input.acceptedPrice,
    sellerMessage: input.sellerMessage,
    history: input.history,
    round: session.round,
    extraAllowedAmounts: input.extraAmounts,
  });
  session.currentOffer = input.acceptedPrice;
  session.dealPrice = input.acceptedPrice;
  session.status = "deal";
  session.endedReason = "seller_accepted";
  session.messages.push({
    id: newId("msg"),
    from: "buyer",
    kind: "deal",
    offer: input.acceptedPrice,
    text: buyer.text,
    fallback: !buyer.usedAI,
  });
  session.updatedAt = Date.now();
}

// ---------------------------------------------------------------------------
// Public actions
// ---------------------------------------------------------------------------

/** Starts a test chat: picks an item and lets the AI buyer make an offer. */
export async function createSellerChat(
  excludeScenarioId?: string | null,
): Promise<SellerChatView> {
  const store = sessions();
  pruneSessions(store);
  const pool = excludeScenarioId
    ? SCENARIOS.filter((scenario) => scenario.id !== excludeScenarioId)
    : SCENARIOS;
  const scenario =
    pool[Math.floor(Math.random() * pool.length)] ?? SCENARIOS[0];
  const turn = await draftBuyerTurn({
    kind: "opener",
    channel: scenario.channel,
    sellerName: SELLER_NAME,
    listing: scenario.listing,
    askPrice: scenario.askPrice,
    currentOffer: scenario.openingOffer,
    maxPrice: scenario.maxPrice,
    targetPrice: scenario.targetPrice,
    round: 0,
  });
  const now = Date.now();
  const session: SellerChatSession = {
    id: newId("sc"),
    scenario,
    status: "live",
    endedReason: null,
    currentOffer: scenario.openingOffer,
    sellerAsk: null,
    dealPrice: null,
    round: 0,
    messages: [
      {
        id: newId("msg"),
        from: "buyer",
        kind: "offer",
        offer: scenario.openingOffer,
        text: turn.text,
        fallback: !turn.usedAI,
      },
    ],
    busy: false,
    createdAt: now,
    updatedAt: now,
  };
  store.set(session.id, session);
  return toView(session);
}

export function getSellerChat(id: string): SellerChatView | null {
  const session = sessions().get(id);
  return session ? toView(session) : null;
}

/** The user (seller) sends any message. The AI buyer reads it and replies. */
export async function replyAsSeller(
  id: string,
  rawMessage: string,
): Promise<SellerChatView> {
  const session = requireSession(id);
  assertLive(session);
  const text = String(rawMessage ?? "").replace(/\s+/g, " ").trim();
  if (!text) throw new SellerSandboxError("Write a message first.", 400);
  if (text.length > MAX_SELLER_MESSAGE) {
    throw new SellerSandboxError(
      `Keep your message under ${MAX_SELLER_MESSAGE} characters.`,
      400,
    );
  }

  session.busy = true;
  try {
    const history = historyOf(session);
    const amounts = findAmounts(text);
    const extra = new Set(sellerMentionedAmounts(session));
    for (const hit of amounts) extra.add(hit.value);
    const extraAmounts = Array.from(extra).sort((a, b) => a - b);
    const maxPrice = session.scenario.maxPrice;
    const acceptedPrice = findAcceptancePrice(
      text,
      maxPrice,
      session.currentOffer,
    );
    const cheaperPrice =
      acceptedPrice == null ? findCheaperPrice(text, session.currentOffer) : null;

    session.messages.push({
      id: newId("msg"),
      from: "seller",
      kind: "text",
      text,
    });
    session.round += 1;

    if (acceptedPrice != null || cheaperPrice != null) {
      await closeDeal(session, {
        acceptedPrice: acceptedPrice ?? cheaperPrice ?? session.currentOffer,
        history,
        extraAmounts,
        sellerMessage: text,
      });
      return toView(session);
    }

    if (amounts.length > 0) {
      session.sellerAsk = Math.max(...amounts.map((hit) => hit.value));
    }
    const fallbackOffer = computeFallbackOffer(session);
    const buyer = await draftBuyerTurn({
      kind: "counter",
      channel: session.scenario.channel,
      sellerName: SELLER_NAME,
      listing: session.scenario.listing,
      askPrice: session.scenario.askPrice,
      currentOffer: session.currentOffer,
      maxPrice,
      targetPrice: session.scenario.targetPrice,
      sellerOffer: session.sellerAsk,
      sellerMessage: text,
      history,
      round: session.round,
      fallbackOffer,
      extraAllowedAmounts: extraAmounts,
    });
    const previous = session.currentOffer;
    const next =
      buyer.offer == null
        ? previous
        : Math.min(maxPrice, Math.max(previous, buyer.offer));
    session.currentOffer = next;
    session.messages.push({
      id: newId("msg"),
      from: "buyer",
      kind: next > previous ? "offer" : "text",
      ...(next > previous ? { offer: next } : {}),
      text: buyer.text,
      fallback: !buyer.usedAI,
    });
    session.updatedAt = Date.now();
    return toView(session);
  } finally {
    session.busy = false;
  }
}

/** The seller accepts the buyer's standing offer. */
export async function acceptSellerOffer(id: string): Promise<SellerChatView> {
  const session = requireSession(id);
  assertLive(session);
  session.busy = true;
  try {
    const history = historyOf(session);
    const extraAmounts = sellerMentionedAmounts(session);
    const price = session.currentOffer;
    const text = `Okay, I accept your ${money(price)} offer.`;
    session.messages.push({
      id: newId("msg"),
      from: "seller",
      kind: "text",
      text,
    });
    session.round += 1;
    await closeDeal(session, {
      acceptedPrice: price,
      history,
      extraAmounts,
      sellerMessage: text,
    });
    return toView(session);
  } finally {
    session.busy = false;
  }
}

/** The seller ends the test chat without a deal. */
export function endSellerChat(id: string): SellerChatView {
  const session = requireSession(id);
  assertLive(session);
  session.status = "ended";
  session.endedReason = "seller_ended";
  session.updatedAt = Date.now();
  return toView(session);
}
