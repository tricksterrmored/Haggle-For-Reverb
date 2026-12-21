/**
 * Minimal Reverb API client for Haggle.
 *
 * Uses Reverb's official API (https://api.reverb.com/api) with an optional
 * personal access token. Public listing search works without a token. Account
 * actions (offers, negotiations, conversations) need REVERB_API_TOKEN.
 */

const DEFAULT_BASE_URL = "https://api.reverb.com/api";

export interface ReverbConfig {
  token: string | null;
  baseUrl: string;
  sandbox: boolean;
}

export class ReverbError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ReverbError";
    this.status = status;
  }
}

export interface ReverbStatus {
  configured: boolean;
  connected: boolean;
  sandbox: boolean;
  missingScopes?: string[];
  error?: string;
  checkedAt: number;
}

export interface ReverbListingData {
  id: number;
  title: string;
  make: string | null;
  model: string | null;
  year: string | null;
  finish: string | null;
  description: string;
  conditionName: string;
  conditionSlug: string | null;
  price: number;
  currency: string;
  offersEnabled: boolean;
  auction: boolean;
  shopName: string;
  shopId: string | null;
  shopSlug: string | null;
  shopRating: number | null;
  shopSales: number | null;
  location: string | null;
  listedDays: number;
  slug: string | null;
  url: string | null;
  photoUrl: string | null;
  categories: string[];
  stateSlug: string | null;
}

export interface ReverbNegotiationOffer {
  key: string;
  amount: number;
  currency: string;
  message: string;
  fromBuyer: boolean;
  createdAt: number | null;
}

export interface ReverbNegotiationData {
  id: string | null;
  state: string;
  offers: ReverbNegotiationOffer[];
  latest: ReverbNegotiationOffer | null;
  actionable: boolean;
  expiresAt: number | null;
  listingId: number | null;
  raw: Record<string, unknown>;
}

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------

export function getReverbConfig(): ReverbConfig {
  const token = process.env.REVERB_API_TOKEN?.trim() || null;
  const rawBase = process.env.REVERB_API_BASE_URL?.trim() || DEFAULT_BASE_URL;
  const baseUrl = rawBase.replace(/\/+$/, "");
  let sandbox = false;
  try {
    sandbox = new URL(baseUrl).hostname.includes("sandbox");
  } catch {
    sandbox = false;
  }
  return { token, baseUrl, sandbox };
}

export function requireReverbToken(): { config: ReverbConfig; token: string } {
  const config = getReverbConfig();
  if (!config.token) {
    throw new ReverbError(
      "Reverb is not connected yet. Save your Reverb personal token as REVERB_API_TOKEN in project secrets.",
      409,
    );
  }
  return { config, token: config.token };
}

// ---------------------------------------------------------------------------
// Small runtime guards
// ---------------------------------------------------------------------------

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asRecord(value: unknown): Record<string, unknown> {
  return isRecord(value) ? value : {};
}

function asString(value: unknown): string | null {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return null;
}

function asNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string") {
    const parsed = Number(value.replace(/[^0-9.-]/g, ""));
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function parseMoney(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string") return asNumber(value);
  if (isRecord(value)) {
    if (value.display !== undefined) {
      const shown = parseMoney(value.display);
      if (shown !== null) return shown;
    }
    if (value.amount_cents !== undefined) {
      const cents = asNumber(value.amount_cents);
      if (cents !== null) return cents / 100;
    }
    if (value.amount !== undefined) {
      const amount = parseMoney(value.amount);
      if (amount !== null) return amount;
    }
    if (value.original !== undefined) {
      const original = parseMoney(value.original);
      if (original !== null) return original;
    }
  }
  return null;
}

function stripHtml(value: string): string {
  return value
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function extractErrorMessage(data: unknown, text: string, status: number): string {
  if (isRecord(data)) {
    const candidates: unknown[] = [data.message, data.error, data.detail, data.errors];
    for (const candidate of candidates) {
      if (typeof candidate === "string" && candidate.trim()) {
        return stripHtml(candidate).slice(0, 300);
      }
      if (Array.isArray(candidate)) {
        const joined = candidate
          .map((item) => (typeof item === "string" ? item : JSON.stringify(item)))
          .filter(Boolean)
          .join("; ");
        if (joined) return stripHtml(joined).slice(0, 300);
      }
      if (isRecord(candidate)) {
        const joined = Object.entries(candidate)
          .map(([field, val]) => {
            const values = Array.isArray(val) ? val.join(", ") : String(val);
            return `${field} ${values}`;
          })
          .join("; ");
        if (joined) return stripHtml(joined).slice(0, 300);
      }
    }
  }
  const plain = stripHtml(text);
  if (plain && !plain.startsWith("<")) return plain.slice(0, 300);
  return `Reverb returned HTTP ${status}.`;
}

// ---------------------------------------------------------------------------
// HTTP
// ---------------------------------------------------------------------------

interface ReverbRequestOptions {
  method?: "GET" | "POST";
  body?: Record<string, unknown>;
  token?: string | null;
}

async function reverbRequest(
  path: string,
  options: ReverbRequestOptions = {},
): Promise<unknown> {
  const config = getReverbConfig();
  const token = options.token === undefined ? config.token : options.token;
  const url = path.startsWith("http")
    ? path
    : `${config.baseUrl}${path.startsWith("/") ? path : `/${path}`}`;
  const headers: Record<string, string> = {
    Accept: "application/hal+json",
    "Accept-Version": "3.0",
    "X-Display-Currency": "USD",
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  let body: string | undefined;
  if (options.body !== undefined) {
    headers["Content-Type"] = "application/hal+json";
    body = JSON.stringify(options.body);
  }

  let response: Response;
  try {
    response = await fetch(url, {
      method: options.method ?? "GET",
      headers,
      body,
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : "network error";
    throw new ReverbError(`Haggle could not reach Reverb (${reason}).`, 502);
  }

  const text = await response.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }
  if (!response.ok) {
    throw new ReverbError(
      extractErrorMessage(data, text, response.status),
      response.status,
    );
  }
  return data;
}

// ---------------------------------------------------------------------------
// Connection check
// ---------------------------------------------------------------------------

export async function checkReverbStatus(): Promise<ReverbStatus> {
  const config = getReverbConfig();
  const checkedAt = Date.now();
  if (!config.token) {
    return {
      configured: false,
      connected: false,
      sandbox: config.sandbox,
      checkedAt,
      error: "Reverb is not connected yet.",
    };
  }

  const checks: Array<{ scope: string; path: string }> = [
    { scope: "read_offers", path: "/my/negotiations/buying?per_page=1" },
    { scope: "read_messages", path: "/my/conversations?per_page=1" },
  ];
  const missingScopes: string[] = [];
  let fatal: string | null = null;

  for (const check of checks) {
    try {
      await reverbRequest(check.path, { token: config.token });
    } catch (error) {
      if (error instanceof ReverbError) {
        if (error.status === 401) {
          fatal =
            "Reverb rejected the token. Generate a new token and save it as REVERB_API_TOKEN.";
          break;
        }
        if (error.status === 403) {
          missingScopes.push(check.scope);
          continue;
        }
        fatal = error.message;
        break;
      }
      fatal = "Reverb did not answer. Try again in a moment.";
      break;
    }
  }

  if (fatal) {
    return {
      configured: true,
      connected: false,
      sandbox: config.sandbox,
      checkedAt,
      ...(missingScopes.length > 0 ? { missingScopes } : {}),
      error: fatal,
    };
  }
  if (missingScopes.length > 0) {
    return {
      configured: true,
      connected: false,
      sandbox: config.sandbox,
      checkedAt,
      missingScopes,
      error: `The token is missing permissions: ${missingScopes.join(
        ", ",
      )}. Enable all six scopes and save it again.`,
    };
  }
  return {
    configured: true,
    connected: true,
    sandbox: config.sandbox,
    checkedAt,
  };
}

// ---------------------------------------------------------------------------
// Listings (public search + detail enrichment)
// ---------------------------------------------------------------------------

function extractSlug(raw: Record<string, unknown>): string | null {
  const selfHref = asString(asRecord(asRecord(raw._links).self).href);
  if (selfHref) {
    const match = selfHref.match(/\/listings\/([^/?#]+)/);
    if (match) return match[1];
  }
  return asString(raw.slug);
}

function extractPhoto(raw: Record<string, unknown>): string | null {
  const linked = asString(asRecord(asRecord(raw._links).photo).href);
  if (linked) return linked;
  const photos = raw.photos;
  if (Array.isArray(photos)) {
    for (const photo of photos) {
      const links = asRecord(asRecord(photo)._links);
      const href =
        asString(asRecord(links.large_crop).href) ??
        asString(asRecord(links.full).href) ??
        asString(asRecord(links.small_crop).href);
      if (href) return href;
    }
  }
  return null;
}

export function parseReverbListing(
  rawInput: unknown,
  sandbox: boolean,
): ReverbListingData | null {
  const raw = asRecord(rawInput);
  const id = asNumber(raw.id);
  if (id === null) return null;

  const priceInfo = asRecord(raw.price);
  const price = parseMoney(priceInfo) ?? 0;
  const currency =
    asString(priceInfo.currency) ?? asString(raw.listing_currency) ?? "USD";
  const condition = asRecord(raw.condition);
  const conditionName =
    asString(condition.display_name) ?? asString(condition.slug) ?? "Good";
  const shop = asRecord(raw.shop);
  const ratingRaw = asNumber(shop.rating_percentage) ?? asNumber(shop.rating);
  let shopRating: number | null = null;
  if (ratingRaw !== null) {
    // Reverb reports rating_percentage where 1 means 100%.
    const normalized = ratingRaw <= 5 ? ratingRaw * 5 : ratingRaw / 20;
    shopRating = Math.max(1, Math.min(5, normalized));
  }
  const location = asRecord(raw.location);
  const locationLabel =
    asString(location.display_location) ??
    [asString(location.locality), asString(location.region), asString(location.country_code)]
      .filter(Boolean)
      .join(", ") ??
    null;
  const published = asString(raw.published_at) ?? asString(raw.created_at);
  const publishedMs = published ? Date.parse(published) : NaN;
  const listedDays = Number.isFinite(publishedMs)
    ? Math.max(0, Math.round((Date.now() - publishedMs) / 86_400_000))
    : 0;
  const categories = Array.isArray(raw.categories)
    ? raw.categories
        .map((category) => asString(asRecord(category).full_name))
        .filter((name): name is string => Boolean(name))
    : [];
  const slug = extractSlug(raw);
  const webHref = asString(asRecord(asRecord(raw._links).web).href);
  const webBase = sandbox ? "https://sandbox.reverb.com" : "https://reverb.com";
  const url = webHref
    ? webHref.replace(/^https:\/\/(?:www\.)?reverb\.com/i, webBase)
    : slug
      ? `${webBase}/item/${slug}`
      : null;

  return {
    id,
    title: asString(raw.title) ?? "Untitled Reverb listing",
    make: asString(raw.make),
    model: asString(raw.model),
    year: asString(raw.year),
    finish: asString(raw.finish),
    description: stripHtml(asString(raw.description) ?? "").slice(0, 1200),
    conditionName,
    conditionSlug: asString(condition.slug)?.toLowerCase() ?? null,
    price,
    currency,
    offersEnabled: raw.offers_enabled === true,
    auction: raw.auction === true,
    shopName: asString(raw.shop_name) ?? asString(shop.name) ?? "Reverb seller",
    shopId: asString(raw.shop_id) ?? asString(shop.id) ?? asString(shop.slug),
    shopSlug: asString(shop.slug),
    shopRating,
    shopSales: asNumber(shop.feedback_count) ?? asNumber(shop.feedback_count_total),
    location: locationLabel,
    listedDays,
    slug,
    url,
    photoUrl: extractPhoto(raw),
    categories,
    stateSlug: asString(asRecord(raw.state).slug) ?? asString(raw.state),
  };
}

/**
 * Official Reverb listing search filters. Only values the public API accepts
 * are mapped here; everything else is checked locally after the search.
 */
export interface ReverbListingFilters {
  /** One Reverb condition slug, e.g. "very-good" or "used". */
  condition?: string | null;
  /** Root category slug, e.g. "electric-guitars". */
  productType?: string | null;
  /** Subcategory uuid from /categories/flat. Takes priority over productType. */
  categoryUuid?: string | null;
  /** Brand name as Reverb stores it, e.g. "Fender". */
  make?: string | null;
  yearMin?: number | null;
  yearMax?: number | null;
  priceMin?: number | null;
  localPickup?: boolean;
  freeShipping?: boolean;
  paymentPlans?: boolean;
  preferredSeller?: boolean;
  /** Two-letter ISO code for where the item is located. */
  itemCountry?: string | null;
  /** Two-letter ISO code the item must ship to. */
  shipsTo?: string | null;
  /** Reverb sort value, e.g. "price|asc" or "listed_at|desc". */
  sort?: string | null;
}

export interface ReverbFlatCategory {
  uuid: string;
  name: string;
  fullName: string;
  slug: string;
  rootSlug: string;
  listable: boolean;
}

let flatCategoryCache: { at: number; list: ReverbFlatCategory[] } | null = null;

/** Official Reverb category tree (flat). Cached for six hours. */
export async function fetchReverbFlatCategories(): Promise<ReverbFlatCategory[]> {
  if (flatCategoryCache && Date.now() - flatCategoryCache.at < 6 * 60 * 60 * 1000) {
    return flatCategoryCache.list;
  }
  const data = await reverbRequest("/categories/flat");
  const record = asRecord(data);
  const raw = Array.isArray(record.categories) ? record.categories : [];
  const list = raw
    .map((item): ReverbFlatCategory | null => {
      const category = asRecord(item);
      const uuid = asString(category.uuid);
      const name = asString(category.name);
      const slug = asString(category.slug);
      const rootSlug = asString(category.root_slug) ?? slug;
      if (!uuid || !name || !slug || !rootSlug) return null;
      return {
        uuid,
        name,
        fullName: asString(category.full_name) ?? name,
        slug,
        rootSlug,
        listable: category.listable !== false,
      };
    })
    .filter((item): item is ReverbFlatCategory => item !== null);
  flatCategoryCache = { at: Date.now(), list };
  return list;
}

function appendListingFilterParams(
  params: URLSearchParams,
  filters: ReverbListingFilters,
): void {
  if (filters.condition) params.set("condition", filters.condition);
  if (filters.categoryUuid) params.set("category_uuid", filters.categoryUuid);
  else if (filters.productType) params.set("product_type", filters.productType);
  if (filters.make) params.set("make", filters.make);
  if (typeof filters.yearMin === "number") {
    params.set("year_min", String(Math.round(filters.yearMin)));
  }
  if (typeof filters.yearMax === "number") {
    params.set("year_max", String(Math.round(filters.yearMax)));
  }
  if (typeof filters.priceMin === "number" && filters.priceMin > 0) {
    params.set("price_min", String(Math.round(filters.priceMin)));
  }
  if (filters.localPickup) params.set("local_pickup", "true");
  if (filters.freeShipping) params.set("free_shipping", "true");
  if (filters.paymentPlans) params.set("accepts_payment_plans", "true");
  if (filters.preferredSeller) params.set("preferred_seller", "true");
  if (filters.itemCountry) params.set("item_country", filters.itemCountry);
  if (filters.shipsTo) params.set("ships_to", filters.shipsTo);
  if (filters.sort) params.set("sort", filters.sort);
}

async function searchReverbListingPage(input: {
  query: string;
  priceMax: number;
  perPage: number;
  page: number;
  sandbox: boolean;
  filters?: ReverbListingFilters;
}): Promise<{ total: number; listings: ReverbListingData[] }> {
  const params = new URLSearchParams({
    query: input.query,
    price_max: String(Math.max(1, Math.round(input.priceMax))),
    currency: "USD",
    exclude_auctions: "true",
    per_page: String(input.perPage),
    page: String(input.page),
  });
  if (input.filters) appendListingFilterParams(params, input.filters);
  const data = await reverbRequest(`/listings?${params.toString()}`);
  const record = asRecord(data);
  const rawListings = Array.isArray(record.listings) ? record.listings : [];
  const listings = rawListings
    .map((item) => parseReverbListing(item, input.sandbox))
    .filter((item): item is ReverbListingData => item !== null);
  return {
    total: asNumber(record.total) ?? listings.length,
    listings,
  };
}

/**
 * Public listing search. Fetches several result pages in parallel so the
 * caller can pick out listings that allow offers and fit the request. Only
 * page 1 failing is an error; later pages fail soft.
 */
export async function searchReverbListings(input: {
  query: string;
  priceMax: number;
  filters?: ReverbListingFilters;
  perPage?: number;
  pages?: number;
}): Promise<{ total: number; listings: ReverbListingData[] }> {
  const config = getReverbConfig();
  const perPage = Math.max(1, Math.min(Math.round(input.perPage ?? 48), 50));
  const pageCount = Math.max(1, Math.min(Math.round(input.pages ?? 1), 5));
  const results = await Promise.allSettled(
    Array.from({ length: pageCount }, (_, index) =>
      searchReverbListingPage({
        query: input.query,
        priceMax: input.priceMax,
        filters: input.filters,
        perPage,
        page: index + 1,
        sandbox: config.sandbox,
      }),
    ),
  );
  const first = results[0];
  if (!first) {
    throw new ReverbError("Haggle could not search Reverb right now.", 502);
  }
  if (first.status === "rejected") throw first.reason;
  const seen = new Set<number>();
  const listings: ReverbListingData[] = [];
  for (const result of results) {
    if (result.status !== "fulfilled") continue;
    for (const listing of result.value.listings) {
      if (seen.has(listing.id)) continue;
      seen.add(listing.id);
      listings.push(listing);
    }
  }
  return { total: first.value.total, listings };
}

export async function fetchReverbListingDetail(
  listing: ReverbListingData,
): Promise<ReverbListingData | null> {
  const config = getReverbConfig();
  const key = listing.slug ?? String(listing.id);
  try {
    const data = await reverbRequest(`/listings/${encodeURIComponent(key)}`);
    const record = asRecord(data);
    const candidate = isRecord(record.listing) ? record.listing : record;
    const parsed = parseReverbListing(candidate, config.sandbox);
    return parsed ?? listing;
  } catch {
    return listing;
  }
}

// ---------------------------------------------------------------------------
// Buyer offers and negotiations (need REVERB_API_TOKEN)
// ---------------------------------------------------------------------------

export async function makeBuyerOffer(
  listingId: number,
  amount: number,
  message: string,
): Promise<Record<string, unknown>> {
  const { token } = requireReverbToken();
  const data = await reverbRequest(`/listings/${listingId}/offer`, {
    method: "POST",
    token,
    body: {
      price: amount.toFixed(2),
      message,
    },
  });
  return asRecord(data);
}

export async function getBuyerNegotiations(): Promise<unknown> {
  const { token } = requireReverbToken();
  return reverbRequest("/my/negotiations/buying?per_page=50", { token });
}

export async function getBuyerNegotiation(id: string): Promise<unknown> {
  const { token } = requireReverbToken();
  return reverbRequest(`/my/negotiations/${encodeURIComponent(id)}`, { token });
}

export async function getBuyerNegotiationForListing(
  listingId: number,
): Promise<unknown> {
  const { token } = requireReverbToken();
  return reverbRequest(`/listings/${listingId}/negotiation`, { token });
}

export async function counterBuyerNegotiation(
  negotiationId: string,
  amount: number,
  currency: string,
  message: string,
): Promise<unknown> {
  const { token } = requireReverbToken();
  const body: Record<string, unknown> = {
    price: {
      amount: amount.toFixed(2),
      currency,
    },
  };
  if (message.trim()) body.message = message.trim();
  return reverbRequest(
    `/my/negotiations/${encodeURIComponent(negotiationId)}/counter`,
    { method: "POST", token, body },
  );
}

export async function acceptBuyerNegotiation(
  negotiationId: string,
  message?: string,
): Promise<unknown> {
  const { token } = requireReverbToken();
  const body: Record<string, unknown> = {};
  if (message?.trim()) body.message = message.trim();
  return reverbRequest(
    `/my/negotiations/${encodeURIComponent(negotiationId)}/accept`,
    { method: "POST", token, body },
  );
}

export async function declineBuyerNegotiation(
  negotiationId: string,
): Promise<unknown> {
  const { token } = requireReverbToken();
  return reverbRequest(
    `/my/negotiations/${encodeURIComponent(negotiationId)}/decline`,
    { method: "POST", token },
  );
}

// ---------------------------------------------------------------------------
// Conversations / direct messages (need REVERB_API_TOKEN)
// ---------------------------------------------------------------------------

export async function listReverbConversations(): Promise<unknown> {
  const { token } = requireReverbToken();
  return reverbRequest("/my/conversations?per_page=50", { token });
}

export async function getReverbConversation(id: string): Promise<unknown> {
  const { token } = requireReverbToken();
  return reverbRequest(`/my/conversations/${encodeURIComponent(id)}`, { token });
}

export async function sendReverbMessage(
  conversationId: string,
  body: string,
): Promise<unknown> {
  const { token } = requireReverbToken();
  return reverbRequest(
    `/my/conversations/${encodeURIComponent(conversationId)}/messages`,
    { method: "POST", token, body: { body } },
  );
}

export async function startReverbConversation(
  listingId: number,
  body: string,
): Promise<unknown> {
  const { token } = requireReverbToken();
  return reverbRequest(`/listings/${listingId}/conversations`, {
    method: "POST",
    token,
    body: { body },
  });
}

// ---------------------------------------------------------------------------
// Parsing negotiation responses
// ---------------------------------------------------------------------------

export function parseReverbNegotiation(
  rawInput: unknown,
): ReverbNegotiationData | null {
  let record = isRecord(rawInput) ? rawInput : null;
  if (record && isRecord(record.negotiation)) {
    record = asRecord(record.negotiation);
  }
  if (!record) return null;

  const selfHref = asString(asRecord(asRecord(record._links).self).href);
  const idFromHref = selfHref?.match(/\/negotiations\/([^/?#]+)/)?.[1] ?? null;
  const id = asString(record.id) ?? idFromHref;

  const stateValue = record.state;
  const state =
    (isRecord(stateValue)
      ? asString(stateValue.slug)
      : asString(stateValue))?.toLowerCase() ?? "active";
  const lastPrice = asRecord(record.last_offered_price);
  const currencyFallback =
    asString(asRecord(lastPrice.display).currency) ??
    asString(asRecord(lastPrice.original).currency) ??
    "USD";

  const offers: ReverbNegotiationOffer[] = [];
  const rawOffers = Array.isArray(record.offers) ? record.offers : [];
  rawOffers.forEach((item, index) => {
    if (!isRecord(item)) return;
    const amount =
      parseMoney(item.price) ??
      parseMoney(item.last_offered_price) ??
      parseMoney(item.total_price);
    if (amount === null || !Number.isFinite(amount) || amount <= 0) return;
    const createdAtRaw = asString(item.created_at) ?? asString(item.updated_at);
    const createdAtMs = createdAtRaw ? Date.parse(createdAtRaw) : NaN;
    const priceRecord = asRecord(item.price);
    const currency =
      asString(asRecord(priceRecord.display).currency) ??
      asString(asRecord(priceRecord.original).currency) ??
      currencyFallback;
    const message = asString(item.message) ?? "";
    const initiatorType = asString(item.initiator_type)?.toLowerCase();
    const fromBuyer = item.initiated_by_me === true || initiatorType === "buyer";
    offers.push({
      key: `${createdAtRaw ?? index}|${fromBuyer ? "buyer" : "seller"}|${amount.toFixed(2)}|${message.slice(0, 48)}`,
      amount,
      currency,
      message,
      fromBuyer,
      createdAt: Number.isFinite(createdAtMs) ? createdAtMs : null,
    });
  });

  if (offers.length > 1 && offers.every((offer) => offer.createdAt !== null)) {
    offers.sort((a, b) => (a.createdAt as number) - (b.createdAt as number));
  }

  if (offers.length === 0) {
    const amount = parseMoney(record.last_offered_price);
    if (amount !== null && amount > 0) {
      const fromBuyer =
        record.you_last_initiated === true ||
        asString(record.initiator_type)?.toLowerCase() === "buyer";
      offers.push({
        key: `last|${fromBuyer ? "buyer" : "seller"}|${amount.toFixed(2)}`,
        amount,
        currency: currencyFallback,
        message: "",
        fromBuyer,
        createdAt: null,
      });
    }
  }

  let listingId = asNumber(record.listing_id);
  if (listingId === null && isRecord(record.listing)) {
    listingId =
      asNumber(record.listing.id) ?? asNumber(record.listing.listing_id);
  }
  if (listingId === null) {
    const listingHref = asString(asRecord(asRecord(record._links).listing).href);
    const match = listingHref?.match(/\/listings\/(\d+)/);
    if (match) listingId = Number(match[1]);
  }

  const expiresRaw = asString(record.expires_at);
  const expiresMs = expiresRaw ? Date.parse(expiresRaw) : NaN;

  return {
    id,
    state,
    offers,
    latest: offers.length > 0 ? offers[offers.length - 1] : null,
    actionable: record.actionable === true,
    expiresAt: Number.isFinite(expiresMs) ? expiresMs : null,
    listingId,
    raw: record,
  };
}

export function extractReverbNegotiations(
  raw: unknown,
): ReverbNegotiationData[] {
  const record = asRecord(raw);
  const candidates: unknown[] = [];
  if (Array.isArray(raw)) candidates.push(...raw);
  if (Array.isArray(record.negotiations)) candidates.push(...record.negotiations);
  if (Array.isArray(record.buying)) candidates.push(...record.buying);
  if (Array.isArray(record.listings)) {
    for (const item of record.listings) {
      if (isRecord(item) && Array.isArray(item.negotiations)) {
        candidates.push(...item.negotiations);
      }
    }
  }
  return candidates
    .map((item) => parseReverbNegotiation(item))
    .filter((item): item is ReverbNegotiationData => item !== null);
}

export function negotiationIdFromOfferResponse(data: unknown): string | null {
  const direct = parseReverbNegotiation(data);
  if (direct?.id) return direct.id;
  const record = asRecord(data);
  const nested = parseReverbNegotiation(record.negotiation);
  if (nested?.id) return nested.id;
  const links = asRecord(record._links);
  const link =
    asString(asRecord(links.negotiation).href) ??
    asString(asRecord(links.self).href);
  const match = link?.match(/\/negotiations\/([^/?#]+)/);
  if (match) return match[1];
  return asString(record.negotiation_id) ?? asString(record.offer_id);
}

export async function fetchBuyerNegotiation(
  listingId: number,
  knownId?: string | null,
): Promise<ReverbNegotiationData | null> {
  if (knownId) {
    try {
      return parseReverbNegotiation(await getBuyerNegotiation(knownId));
    } catch (error) {
      if (!(error instanceof ReverbError) || error.status !== 404) throw error;
    }
  }
  try {
    const latest = await getBuyerNegotiationForListing(listingId);
    const parsed = parseReverbNegotiation(latest);
    if (parsed) return parsed;
  } catch (error) {
    if (!(error instanceof ReverbError) || error.status !== 404) throw error;
  }
  const all = extractReverbNegotiations(await getBuyerNegotiations());
  const matches = all.filter((item) => item.listingId === listingId);
  return matches.length > 0 ? matches[matches.length - 1] : null;
}

export function reverbWebBaseUrl(sandbox: boolean | undefined): string {
  return sandbox ? "https://sandbox.reverb.com" : "https://reverb.com";
}
