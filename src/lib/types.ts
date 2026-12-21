import type { ReverbListingData } from "./reverb";
import type { SellerTactic } from "./negotiation";

export type CategoryId =
  | "bikes"
  | "cameras"
  | "audio"
  | "espresso"
  | "gaming"
  | "home-office"
  | "tech"
  | "all";

export type ConditionName = "Like new" | "Excellent" | "Good" | "Fair";
export type ConditionPref = "Like new" | "Excellent" | "Good" | null;

export type SellerStyle = "friendly" | "brief" | "warm" | "firm";

export type ArtKind =
  | "bike"
  | "camera"
  | "headphones"
  | "espresso"
  | "console"
  | "controller"
  | "switch"
  | "desk"
  | "chair"
  | "monitor"
  | "laptop"
  | "tablet"
  | "phone"
  | "guitar";

export type ArtTone =
  | "sage"
  | "navy"
  | "coral"
  | "amber"
  | "sand"
  | "plum"
  | "sky"
  | "slate"
  | "olive"
  | "rose"
  | "rust"
  | "teal";

export interface PublicListing {
  id: string;
  title: string;
  category: Exclude<CategoryId, "all">;
  categoryLabel: string;
  price: number;
  condition: ConditionName;
  conditionRank: number;
  description: string;
  art: ArtKind;
  tone: ArtTone;
  location: string;
  distance: number;
  sellerName: string;
  sellerRating: number;
  sellerSales: number;
  listedDays: number;
  tags: string[];
  /** Set to "reverb" for listings that come from the live Reverb API. */
  source?: "demo" | "reverb";
  url?: string;
  imageUrl?: string;
  shopId?: string;
  /** Exact Reverb condition name, e.g. "Very Good" or "Brand New". */
  reverbCondition?: string;
}

export interface ListingSecret {
  floor: number;
  patience: number;
  stubbornness: number;
  style: SellerStyle;
  /** Last tough move used by a simulated seller, so it is not repeated. */
  lastTactic?: SellerTactic;
}

export interface SeedListing extends PublicListing {
  secret: ListingSecret;
}

export interface Brief {
  item: string;
  category: CategoryId;
  categoryLabel: string;
  keywords: string[];
  condition: ConditionPref;
  mustHaves: string[];
  budget: number;
  summary: string;
  raw: string;
}

export type MessageFrom = "buyer" | "seller" | "system";
export type MessageKind =
  | "text"
  | "offer"
  | "counter"
  | "deal"
  | "walkaway"
  | "system"
  | "purchase"
  | "withdraw";

export interface Message {
  id: string;
  from: MessageFrom;
  kind: MessageKind;
  text: string;
  offer?: number;
  at: number;
  /** True for a live draft that has not been sent to Reverb yet. */
  pending?: boolean;
  /** Stable key for messages imported from a live marketplace. */
  externalKey?: string;
}

export type ConversationStatus =
  | "draft"
  | "awaiting"
  | "countered"
  | "active"
  | "deal"
  | "walked"
  | "withdrawn"
  | "approved";

export interface LiveConversation {
  listingNumericId: number;
  slug?: string;
  shopId?: string;
  negotiationId?: string | null;
  reverbState?: string | null;
  offerSentAt?: number | null;
  expiresAt?: number | null;
  lastSyncedAt?: number | null;
  /** What the user must confirm next: the opening offer or the seller's counter. */
  pendingKind?: "offer" | "answer" | null;
  recommendedAction?: "counter" | "accept" | "decline" | null;
  draftCounterAmount?: number | null;
  lastSellerOfferKey?: string | null;
  sandbox?: boolean;
}

export interface Conversation {
  id: string;
  listingId: string;
  listing: PublicListing;
  status: ConversationStatus;
  askPrice: number;
  openingOffer: number;
  targetPrice: number;
  ceilingPrice: number;
  currentOffer: number | null;
  sellerOffer: number | null;
  agreedPrice: number | null;
  replyCount: number;
  sellerFinalSent: boolean;
  score: number;
  /** Set when a suggested listing is only a close match for the request. */
  matchNote?: string;
  matchMissing?: string[];
  thread: Message[];
  createdAt: number;
  updatedAt: number;
  /** Hidden seller parameters. Removed before any API response. */
  secret: ListingSecret;
  /** Extra state for live Reverb negotiations. */
  live?: LiveConversation;
}

export type PublicConversation = Omit<Conversation, "secret">;

export type ActivityType =
  | "search"
  | "filter"
  | "shortlist"
  | "outreach"
  | "offer"
  | "deal"
  | "walkaway"
  | "purchase"
  | "withdraw"
  | "info";

export interface ActivityEvent {
  id: string;
  at: number;
  type: ActivityType;
  text: string;
  conversationId?: string;
}

export type MissionStatus =
  | "results_ready"
  | "negotiating"
  | "deal_ready"
  | "purchased"
  | "no_deal";

export type MissionEngine = "local" | "groq" | "baseten" | "selfhosted";
export type MissionMode = "demo" | "reverb";

export type SearchMatchLevel = "exact" | "close" | "none";

/** What the Reverb search looked for and how close the suggested items are. */
export interface SearchFeedback {
  /** The keyword query sent to Reverb. */
  query: string;
  /** The item name Haggle understood from the request. */
  requested: string;
  level: SearchMatchLevel;
  exactCount: number;
  closeCount: number;
  suggestedCount: number;
  /** Requested words that the suggested listings do not show. */
  missing: string[];
  note: string;
  /** How many ranked listings are shown on the results board. */
  shownCount?: number;
  /** How many matching listings allow offers in total. */
  totalCount?: number;
  /** Filters Haggle extracted from the request and applied on Reverb. */
  filters?: SearchFiltersSummary;
  /** True when the condition filter had to be relaxed to show results. */
  relaxedCondition?: boolean;
  /** True when the AI search planner read the request. */
  aiUsed?: boolean;
}

/** Display-ready summary of the Reverb filters Haggle applied. */
export interface SearchFiltersSummary {
  category?: string;
  make?: string;
  condition?: string;
  years?: string;
  handedness?: string;
  location?: string;
  price?: string;
  extras?: string[];
  exclude?: string[];
  ranking?: string[];
  /** Filters that were relaxed because they left no usable matches. */
  relaxed?: string[];
}

/** One ranked Reverb listing shown before negotiation starts. */
export interface SearchResult {
  listing: PublicListing;
  score: number;
  suggested: boolean;
  suggestedRank: number | null;
  reason: string;
  matchNote?: string;
  matchMissing?: string[];
  openingOffer: number;
  targetPrice: number;
  ceilingPrice: number;
  /** Private listing copy used when negotiation starts. Never sent to the browser. */
  source?: ReverbListingData;
}

export type PublicSearchResult = Omit<SearchResult, "source">;

export interface Mission {
  id: string;
  createdAt: number;
  updatedAt: number;
  /** Missing on older stored missions; treat those as demo missions. */
  mode?: MissionMode;
  /**
   * True for Reverb missions that negotiate inside Haggle with real Reverb
   * listings and simulated sellers. Nothing is sent to Reverb.
   */
  simulated?: boolean;
  status: MissionStatus;
  engine: MissionEngine;
  llmModel?: string;
  request: string;
  budget: number;
  matchesCount: number;
  rounds: number;
  brief: Brief;
  /** What the Reverb search looked for and how close the picks are. */
  search?: SearchFeedback;
  /** Reverb results-first flow: ranked listings waiting for the user's OK. */
  results?: SearchResult[];
  /** Listing ids of the best picks Haggle suggests (up to 4). */
  suggestedIds?: string[];
  conversations: Conversation[];
  recommendedConversationId: string | null;
  approvedConversationId: string | null;
  purchasedAt: number | null;
  activity: ActivityEvent[];
}

export type PublicMission = Omit<Mission, "conversations" | "results"> & {
  conversations: PublicConversation[];
  results?: PublicSearchResult[];
};

export interface MissionSummary {
  id: string;
  createdAt: number;
  updatedAt: number;
  mode: MissionMode;
  simulated: boolean;
  status: MissionStatus;
  item: string;
  budget: number;
  matchesCount: number;
  sellerCount: number;
  picksCount: number;
  dealsCount: number;
  bestPrice: number | null;
  askingPrice: number | null;
  saved: number | null;
  bestSeller: string | null;
  bestListingTitle: string | null;
}

export const CATEGORY_LABELS: Record<CategoryId, string> = {
  bikes: "Bikes",
  cameras: "Cameras",
  audio: "Audio",
  espresso: "Espresso",
  gaming: "Gaming",
  "home-office": "Home office",
  tech: "Tech",
  all: "Everything",
};

export const CONDITION_RANK: Record<ConditionName, number> = {
  "Like new": 4,
  Excellent: 3,
  Good: 2,
  Fair: 1,
};
