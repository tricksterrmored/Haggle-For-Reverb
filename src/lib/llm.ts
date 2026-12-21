import type { MissionEngine } from "./types";
import {
  REVERB_ROOT_CATEGORIES,
  brandAllowedInText,
  brandMentioned,
  conditionEvidence,
  countryMentioned,
  findBrandByName,
  isReverbRootCategory,
  normalizeCountryCode,
  normalizeReverbCondition,
  planTokens,
  reverbCondition,
  wordVariants,
} from "./reverb-taxonomy";

export type LLMProvider = "groq" | "baseten" | "local";

export interface LLMConfig {
  provider: LLMProvider;
  apiKey: string;
  model: string;
  baseUrl: string;
  timeoutMs: number;
}

const GROQ_DEFAULT_MODEL = "openai/gpt-oss-120b";
const GROQ_DEFAULT_SIM_MODEL = "openai/gpt-oss-20b";
const GROQ_DEFAULT_BASE_URL = "https://api.groq.com/openai/v1";
const BASETEN_DEFAULT_MODEL = "zai-org/GLM-5.3";
const BASETEN_DEFAULT_BASE_URL = "https://inference.baseten.co/v1";
const LOCAL_DEFAULT_MODEL = "gpt-oss:20b";
const LOCAL_DEFAULT_BASE_URL = "http://127.0.0.1:11434/v1";
const LOCAL_DEFAULT_TIMEOUT_MS = 120_000;
const CLOUD_TIMEOUT_MS = 12_000;

function providerLabel(provider: LLMProvider): string {
  if (provider === "groq") return "Groq";
  if (provider === "baseten") return "Baseten";
  return "Local AI";
}

function groqConfig(role: "buyer" | "sim"): LLMConfig | null {
  const groqKey = process.env.GROQ_API_KEY?.trim();
  if (!groqKey) return null;
  const model =
    role === "sim"
      ? process.env.GROQ_SIM_MODEL_ID?.trim() || GROQ_DEFAULT_SIM_MODEL
      : process.env.GROQ_MODEL_ID?.trim() || GROQ_DEFAULT_MODEL;
  const baseUrl = process.env.GROQ_API_URL?.trim() || GROQ_DEFAULT_BASE_URL;
  return {
    provider: "groq",
    apiKey: groqKey,
    model,
    baseUrl: baseUrl.replace(/\/+$/, ""),
    timeoutMs: CLOUD_TIMEOUT_MS,
  };
}

function basetenConfig(role: "buyer" | "sim"): LLMConfig | null {
  const basetenKey = process.env.BASETEN_API_KEY?.trim();
  if (!basetenKey) return null;
  const model =
    role === "sim"
      ? process.env.BASETEN_SIM_MODEL_ID?.trim() || process.env.BASETEN_MODEL_ID?.trim() || BASETEN_DEFAULT_MODEL
      : process.env.BASETEN_MODEL_ID?.trim() || BASETEN_DEFAULT_MODEL;
  const baseUrl = process.env.BASETEN_API_URL?.trim() || BASETEN_DEFAULT_BASE_URL;
  return {
    provider: "baseten",
    apiKey: basetenKey,
    model,
    baseUrl: baseUrl.replace(/\/+$/, ""),
    timeoutMs: CLOUD_TIMEOUT_MS,
  };
}

/**
 * Self-hosted AI: Ollama or any OpenAI-compatible server. No API key or daily
 * request cap. It is chosen when LLM_PROVIDER=local (or ollama), or when no
 * provider is set and a LOCAL_LLM_* setting is present.
 */
function localConfig(role: "buyer" | "sim"): LLMConfig {
  const model =
    role === "sim"
      ? process.env.LOCAL_LLM_SIM_MODEL?.trim() ||
        process.env.LOCAL_LLM_MODEL?.trim() ||
        LOCAL_DEFAULT_MODEL
      : process.env.LOCAL_LLM_MODEL?.trim() || LOCAL_DEFAULT_MODEL;
  const baseUrl = process.env.LOCAL_LLM_URL?.trim() || LOCAL_DEFAULT_BASE_URL;
  const timeout = Number(process.env.LOCAL_LLM_TIMEOUT_MS);
  return {
    provider: "local",
    apiKey: process.env.LOCAL_LLM_API_KEY?.trim() || "haggle-local",
    model,
    baseUrl: baseUrl.replace(/\/+$/, ""),
    timeoutMs:
      Number.isFinite(timeout) && timeout >= 1_000
        ? Math.round(timeout)
        : LOCAL_DEFAULT_TIMEOUT_MS,
  };
}

/**
 * Chooses the AI writer. LLM_PROVIDER picks one explicitly (local, groq or
 * baseten). Without it, local settings win if present, then Groq, then
 * Baseten. Without any configuration, the built-in fallback is used.
 *
 * "buyer" reads seller messages and writes replies. "sim" writes practice
 * seller lines. On Groq it defaults to a different free model, so practice
 * sellers use their own daily quota.
 */
export function getLLMConfig(role: "buyer" | "sim" = "buyer"): LLMConfig | null {
  const choice = process.env.LLM_PROVIDER?.trim().toLowerCase();
  const hasLocalSetting = Boolean(
    process.env.LOCAL_LLM_URL?.trim() ||
      process.env.LOCAL_LLM_MODEL?.trim() ||
      process.env.LOCAL_LLM_SIM_MODEL?.trim(),
  );
  if (choice === "local" || choice === "ollama" || (!choice && hasLocalSetting)) {
    return localConfig(role);
  }
  if (choice === "groq") return groqConfig(role);
  if (choice === "baseten") return basetenConfig(role);
  return groqConfig(role) ?? basetenConfig(role);
}

export function engineInfo(): { engine: MissionEngine; model?: string } {
  const config = getLLMConfig();
  if (!config) return { engine: "local" };
  return {
    engine: config.provider === "local" ? "selfhosted" : config.provider,
    model: config.model,
  };
}

function extractContent(data: unknown): string | null {
  if (!data || typeof data !== "object") return null;
  const choices = (data as { choices?: unknown }).choices;
  if (!Array.isArray(choices) || choices.length === 0) return null;
  const first = choices[0] as { message?: { content?: unknown } };
  const content = first?.message?.content;
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === "string") return part;
        if (part && typeof part === "object" && "text" in part) {
          return String((part as { text: unknown }).text ?? "");
        }
        return "";
      })
      .join("");
  }
  return null;
}

function requestBody(
  config: LLMConfig,
  messages: Array<{ role: "system" | "user" | "assistant"; content: string }>,
  maxTokens: number,
  temperature: number,
  json = false,
): Record<string, unknown> {
  if (config.provider === "groq") {
    return {
      model: config.model,
      messages,
      // Reasoning models (GPT-OSS) spend tokens thinking before they answer.
      max_completion_tokens: maxTokens + 250,
      temperature,
      ...(json ? { response_format: { type: "json_object" } } : {}),
      ...(/gpt-oss/i.test(config.model) ? { reasoning_effort: "low" } : {}),
    };
  }
  if (config.provider === "local") {
    const reasoningModel = /gpt-oss/i.test(config.model);
    return {
      model: config.model,
      messages,
      // gpt-oss thinks before it answers, so give it extra room for that.
      max_tokens: maxTokens + (reasoningModel ? 600 : 0),
      temperature,
      ...(json ? { response_format: { type: "json_object" } } : {}),
      ...(reasoningModel ? { reasoning_effort: "low" } : {}),
    };
  }
  return {
    model: config.model,
    messages,
    ...(json ? { response_format: { type: "json_object" } } : {}),
    max_tokens: maxTokens,
    temperature,
  };
}

/** Reads a Retry-After value: plain seconds, or a duration like "7m12.5s". */
function parseDurationMs(value: string | null): number {
  if (!value) return 0;
  const text = value.trim();
  if (/^\d+(?:\.\d+)?$/.test(text)) return Number(text) * 1_000;
  let total = 0;
  for (const match of text.matchAll(/(\d+(?:\.\d+)?)\s*(ms|h|m|s)/gi)) {
    const amount = Number(match[1]);
    const unit = match[2].toLowerCase();
    total +=
      amount *
      (unit === "ms" ? 1 : unit === "s" ? 1_000 : unit === "m" ? 60_000 : 3_600_000);
  }
  return total;
}

export async function chat(
  config: LLMConfig,
  messages: Array<{ role: "system" | "user" | "assistant"; content: string }>,
  maxTokens: number,
  temperature: number,
  json = false,
): Promise<string | null> {
  const label = providerLabel(config.provider);
  const body = JSON.stringify(
    requestBody(config, messages, maxTokens, temperature, json),
  );
  const maxAttempts = 4;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    try {
      const response = await fetch(`${config.baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${config.apiKey}`,
        },
        body,
        signal: AbortSignal.timeout(config.timeoutMs),
      });
      // Hosted free tiers limit tokens per minute (resets in seconds) and
      // requests per day. Short bursts get a few spaced retries; a long daily
      // reset falls back to the plain message right away.
      if (response.status === 429) {
        // Groq sends Retry-After as seconds or as a duration like "7m12.5s".
        const retryAfterMs = parseDurationMs(response.headers.get("retry-after"));
        const daily =
          retryAfterMs > 60_000 ||
          response.headers.get("x-ratelimit-remaining-requests") === "0";
        if (daily || attempt === maxAttempts - 1) {
          console.warn(`[haggle] ${label} limit reached; using the fallback.`);
          return null;
        }
        const waitMs =
          retryAfterMs > 0
            ? Math.min(15_000, Math.max(1_000, retryAfterMs + 250))
            : 1_500 * 2 ** attempt;
        await new Promise((resolve) => setTimeout(resolve, waitMs));
        continue;
      }
      if (!response.ok) {
        console.warn(`[haggle] ${label} returned HTTP ${response.status}; using the fallback.`);
        return null;
      }
      const data: unknown = await response.json();
      return extractContent(data);
    } catch (error) {
      const message = error instanceof Error ? error.message : "unknown error";
      console.warn(`[haggle] ${label} call failed (${message}); using the fallback.`);
      return null;
    }
  }
  return null;
}

const SEARCH_PLAN_SYSTEM_PROMPT = `You are Haggle's search planner for Reverb, a marketplace for music gear. Turn the shopper's request into ONE JSON search plan that uses Reverb's official search filters.

Return only a JSON object with exactly these keys:
{
  "query": string,
  "item": string,
  "category": string|null,
  "subcategory": string|null,
  "make": string|null,
  "condition": string|null,
  "condition_or_better": boolean,
  "used_only": boolean,
  "year_min": number|null,
  "year_max": number|null,
  "handedness": "left"|"right"|null,
  "free_shipping": boolean,
  "payment_plans": boolean,
  "local_pickup": boolean,
  "preferred_seller": boolean,
  "price_min": number|null,
  "country": string|null,
  "ships_to": string|null,
  "exclude": string[]
}

FIELD RULES
- query: 2 to 9 lowercase keywords for Reverb's keyword search. Keep the brand, model, series and gear type that the shopper wrote. Add only the gear type when it is missing: "Fender Stratocaster" -> "fender stratocaster electric guitar"; "SG" -> "sg electric guitar"; "Moog Subsequent 37" -> "moog subsequent 37 synthesizer"; "drum machine" -> "drum machine". Keep model numbers exactly as written. Add a colour or finish word only when the shopper named it ("sunburst", "black"). Add "left handed" when the shopper wants a left-handed instrument. Never add accessory words (case, bag, box, charger, cable, strings), budget, condition, shipping or seller words.
- item: clean product name for the shopper, 1 to 6 words from the request. No price, condition, seller or filler words.
- category: pick one slug from the CATEGORY LIST only when the gear type is clear; otherwise null. "guitar" alone, a brand alone, or an unclear request -> null. A drum machine belongs to keyboards-and-synths. A guitar case, strap, strings or cable belongs to accessories. Pickups, bridges, necks and pickguards belong to parts.
- subcategory: pick one slug from the SUBCATEGORY LIST that belongs to your category, only when the shopper names that subtype or it is certain (for example "drum machine" -> drum-machines, "semi-hollow" -> semi-hollow, "fuzz pedal" -> fuzz, "analog synth" -> analog-synths). Otherwise null.
- make: the brand as a clean name ("Fender", "Gibson", "Music Man") only when the shopper names a brand; otherwise null. Never add a brand the shopper did not write.
- condition: "new" for brand new, unused, sealed or new in box; "used" for used, pre-owned or second-hand without a grade word; "b-stock" for b-stock, blemished, open box or refurbished; "mint" for mint or like new; "excellent"; "very-good"; "good"; "fair"; "poor"; "non-functioning" for broken, not working or for parts. If the shopper writes "new or used" or "any condition" -> null. If no condition word -> null.
- condition_or_better: true when the shopper names a used grade (mint, excellent, very-good, good, fair, poor) as a minimum or without saying "only" or "exactly". False for new, used, b-stock and non-functioning, and when they say "only" or "exactly".
- used_only: true only when the shopper says used, pre-owned or second-hand together with a used grade word.
- year_min / year_max: set only from years or decades the shopper wrote. "1975" -> 1975 and 1975. "1970s" or "70s" -> 1970 and 1979. "late 80s" -> 1985 and 1989. "before 1980" or "pre-1980" -> year_max 1979, year_min null. "2000 or newer" or "after 2000" -> year_min 2000, year_max null. Never use model numbers, prices or budget as years. Otherwise null.
- handedness: "left" only for left-handed, lefty or left hand; "right" only for right-handed; otherwise null.
- free_shipping: true only for free shipping, free delivery or ships free.
- payment_plans: true only for monthly payments, payment plans, financing or installments.
- local_pickup: true only for local pickup, pick up locally or collection in person.
- preferred_seller: true only for a preferred, top rated, trusted or reputable seller.
- price_min: a minimum USD price only when the shopper gives one ("at least $500", "over $800", "between $500 and $900" -> 500). Otherwise null. Never copy the budget here.
- country: two-letter code for where the item is located when the shopper names a seller location ("US seller" -> "US", "from Japan" -> "JP", "UK only" -> "GB"). "Made in Japan" is not a seller location. Otherwise null.
- ships_to: two-letter code only when the shopper says it must ship to a country ("ships to US" -> "US", "ships to Canada" -> "CA"). Otherwise null.
- exclude: words for brands, models, parts or kinds of item the shopper does NOT want ("no copies" -> ["copy"], "not a Squier" -> ["squier"], "no mini" -> ["mini"]). Never put shipping, taxes, fees, cases, bags or boxes here. Empty list when none.
- Never invent brands, models, numbers, colours, conditions, countries or flags that are not in the request. If the request is unclear, keep its main words and set optional fields to null or false.

CATEGORY LIST (slug: name)
electric-guitars: Electric Guitars
acoustic-guitars: Acoustic Guitars
bass-guitars: Bass Guitars
amps: Amps
effects-and-pedals: Effects and Pedals
keyboards-and-synths: Keyboards and Synths
drums-and-percussion: Drums and Percussion
pro-audio: Pro Audio
dj-and-lighting-gear: DJ and Lighting Gear
folk-instruments: Folk Instruments
band-and-orchestra: Band and Orchestra
home-audio: Home Audio
accessories: Accessories
parts: Parts

SUBCATEGORY LIST (slug; use only under its category)
electric-guitars: solid-body, semi-hollow, hollow-body, left-handed, 12-string, archtop, baritone, travel-slash-mini, lap-steel, pedal-steel
acoustic-guitars: dreadnought, parlor, om-and-auditorium, jumbo, classical, concert, 12-string, left-handed, resonator, mini-slash-travel
bass-guitars: 4-string, 5-string-or-more, fretless, acoustic-bass-guitars, left-handed, short-scale, active-electronics
amps: guitar-combos, guitar-heads, guitar-cabinets, guitar-amp-stacks, bass-combos, bass-heads, bass-cabinets, bass-amp-stacks, acoustic-guitar-amps, guitar-modeling-amps, bass-modeling-amps, small-amps, boutique-amps, keyboard-amps, guitar-preamps, bass-preamps, amp-attenuators
effects-and-pedals: distortion, overdrive-and-boost, fuzz, delay, reverb, chorus-and-vibrato, compression-and-sustain, eq, flanger, phase-shifters, tremolo, wahs-and-filters, octave-and-pitch, ring-modulators, loop-pedals-and-samplers, multi-effect-unit, amp-simulators, cabinet-simulators, bass-pedals, pedalboards-and-power-supplies, tuning-pedals, preamps, buffer, noise-and-reduction-gates, guitar-synths, vocal
keyboards-and-synths: analog-synths, digital-synths, keyboard-synths, desktop-synths, rackmount-synths, synth-modules, complete-modular-synth-systems, eurorack, drum-machines, grooveboxes, samplers, sequencers, electric-pianos, digital-stage-pianos, digital-home-pianos, grand-pianos, upright-pianos, workstation-keyboards, portable-keyboards, arranger-keyboards, organs, vocoders, keyboard-midi-controllers, pad-midi-controllers, keytar-midi-controllers
drums-and-percussion: full-acoustic-kits, full-electronic-kits, snare, bass-drum, tom, crash, ride, hi-hats, cymbal-packs, cajons, djembes, congas-and-bongos, auxiliary-percussion, marimbas, timpani, xylophones, vibraphones, gongs, concert-toms
pro-audio: microphones, microphone-preamps, interfaces, studio-monitors, powered-speakers, passive-speakers, mixers, powered-mixers, portable-pa-systems, compressors-and-limiters, equalizers, channel-strips, 500-series, di-boxes, portable-recorders, wireless-instrument-systems, power-amps, patchbays, gates-and-expanders, ad-da-converters
home-audio: over-ear-headphones, on-ear-headphones, in-ear-headphones, closed-back-headphones, open-back-headphones, noise-canceling-headphones, wireless-headphones, bookshelf-speakers, floor-speakers, subwoofers, amplifiers, receivers, turntables, complete-stereo-systems, wireless-speakers, portable-speaker-systems
folk-instruments: ukuleles, banjos, mandolins, harmonicas, accordions, sitars, ouds, guitarrones
band-and-orchestra: saxophones, trumpets, trombones, flutes, clarinets, violins, violas, cellos, upright-bass, french-horns, tubas, oboes, bassoons, harps, baritone
dj-and-lighting-gear: dj-controllers, all-in-one-dj-systems, dj-interfaces, lighting, mixers, turntables
accessories: guitar-cases, guitar-gig-bags, bass-cases, straps, cables, guitar-strings, bass-strings, picks, capos, tuners, stands, headphones, power-supplies, slides, metronome, humidifiers
parts: guitar-pickups, bass-pickups, acoustic-pickups, pickguards, guitar-bodies, necks, bridges, tailpieces, bridge-pins, tuning-heads, knobs, tubes, replacement-speakers, pedal-parts, amp-parts, bass-guitar-parts

EXAMPLES
Request: "Used Fender Stratocaster in excellent condition, left handed, sunburst, hard case, free shipping, under $900"
Answer: {"query":"fender stratocaster left handed sunburst electric guitar","item":"Fender Stratocaster","category":"electric-guitars","subcategory":null,"make":"Fender","condition":"excellent","condition_or_better":true,"used_only":true,"year_min":null,"year_max":null,"handedness":"left","free_shipping":true,"payment_plans":false,"local_pickup":false,"preferred_seller":false,"price_min":null,"country":null,"ships_to":null,"exclude":[]}
Request: "1970s Gibson Les Paul, good condition or better, no copies, under $4000"
Answer: {"query":"gibson les paul electric guitar","item":"Gibson Les Paul","category":"electric-guitars","subcategory":null,"make":"Gibson","condition":"good","condition_or_better":true,"used_only":false,"year_min":1970,"year_max":1979,"handedness":null,"free_shipping":false,"payment_plans":false,"local_pickup":false,"preferred_seller":false,"price_min":null,"country":null,"ships_to":null,"exclude":["copy"]}
Request: "Brand new drum machine under $600 that ships to the US, free shipping"
Answer: {"query":"drum machine","item":"Drum machine","category":"keyboards-and-synths","subcategory":"drum-machines","make":null,"condition":"new","condition_or_better":false,"used_only":false,"year_min":null,"year_max":null,"handedness":null,"free_shipping":true,"payment_plans":false,"local_pickup":false,"preferred_seller":false,"price_min":null,"country":null,"ships_to":"US","exclude":[]}
Request: "Used Moog Subsequent 37 synthesizer in good condition, at least $1500, monthly payments, from a US seller"
Answer: {"query":"moog subsequent 37 synthesizer","item":"Moog Subsequent 37","category":"keyboards-and-synths","subcategory":null,"make":"Moog","condition":"good","condition_or_better":true,"used_only":true,"year_min":null,"year_max":null,"handedness":null,"free_shipping":false,"payment_plans":true,"local_pickup":false,"preferred_seller":false,"price_min":1500,"country":"US","ships_to":null,"exclude":[]}
Request: "Fender guitar with a hard case"
Answer: {"query":"fender electric guitar","item":"Fender guitar","category":null,"subcategory":null,"make":"Fender","condition":null,"condition_or_better":false,"used_only":false,"year_min":null,"year_max":null,"handedness":null,"free_shipping":false,"payment_plans":false,"local_pickup":false,"preferred_seller":false,"price_min":null,"country":null,"ships_to":null,"exclude":[]}`;

const QUERY_TYPE_ADDITIONS = new Set([
  "electric", "acoustic", "classical", "guitar", "guitars", "bass", "amp", "amps",
  "amplifier", "amplifiers", "synthesizer", "synthesizers", "synth", "synths",
  "keyboard", "keyboards", "drum", "drums", "percussion", "microphone",
  "microphones", "mic", "mics", "pedal", "pedals", "effects", "effect",
  "instrument", "instruments", "left", "handed", "hand", "lefty",
]);

const QUERY_COLOR_WORDS = new Set([
  "sunburst", "burst", "black", "white", "cream", "blonde", "natural", "red",
  "blue", "green", "pink", "purple", "silver", "gold", "gray", "grey", "brown",
  "orange", "yellow", "tortoise", "shell", "transparent", "metallic", "satin",
  "gloss", "matte", "flame", "quilt", "sparkle", "seafoam", "turquoise", "cherry",
  "wine", "violet", "ivory", "mint", "olympic", "vintage", "amber", "candy",
]);

const QUERY_ALIASES: Record<string, string[]> = {
  strat: ["stratocaster"],
  stratocaster: ["strat"],
  tele: ["telecaster"],
  telecaster: ["tele"],
  squire: ["squier"],
  squier: ["squire"],
  amp: ["amps", "amplifier", "amplifiers"],
  amps: ["amp", "amplifier", "amplifiers"],
  amplifier: ["amp", "amps", "amplifiers"],
  amplifiers: ["amp", "amps", "amplifier"],
  mic: ["mics", "microphone", "microphones"],
  mics: ["mic", "microphone", "microphones"],
  microphone: ["mic", "mics", "microphones"],
  microphones: ["mic", "mics", "microphone"],
  synth: ["synths", "synthesizer", "synthesizers"],
  synths: ["synth", "synthesizer", "synthesizers"],
  synthesizer: ["synth", "synths", "synthesizers"],
  synthesizers: ["synth", "synths", "synthesizer"],
  pedal: ["pedals"],
  pedals: ["pedal"],
  lefty: ["left", "handed"],
  p: ["precision"],
  j: ["jazz"],
};

const EXCLUDE_IGNORE = new Set([
  "case", "cases", "bag", "bags", "box", "boxes", "charger", "chargers",
  "cable", "cables", "string", "strings", "strap", "straps", "cover", "covers",
  "pick", "picks", "stand", "stands", "manual", "manuals", "shipping", "tax",
  "taxes", "fee", "fees", "trade", "trades", "lowball", "lowballs", "spam",
  "thanks", "problem", "problems", "issue", "issues",
]);

export interface ReverbSearchInterpretation {
  query: string;
  item: string | null;
  category: string | null;
  subcategory: string | null;
  make: string | null;
  condition: string | null;
  conditionOrBetter: boolean;
  usedOnly: boolean;
  yearMin: number | null;
  yearMax: number | null;
  handedness: "left" | "right" | null;
  freeShipping: boolean;
  paymentPlans: boolean;
  localPickup: boolean;
  preferredSeller: boolean;
  priceMin: number | null;
  country: string | null;
  shipsTo: string | null;
  exclude: string[];
}

function parseSearchItem(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value
    .trim()
    .replace(/^["'“”]+|["'“”]+$/g, "")
    .replace(/\s+/g, " ");
  if (text.length < 2 || text.length > 60) return null;
  if (/[^a-zA-Z0-9\s-]/.test(text)) return null;
  const words = text.split(" ").filter(Boolean);
  if (words.length < 1 || words.length > 7) return null;
  return text;
}

function parsePlanAnswer(raw: string): Record<string, unknown> | null {
  const text = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/```$/, "")
    .trim();
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(text.slice(start, end + 1));
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  return parsed as Record<string, unknown>;
}

// The main product part of a request, without "with ..." extra details.
function queryCoreText(request: string): string {
  const beforeBreak = request.split(/[.;\n]/)[0] ?? request;
  const withMatch = /\b(?:with|including|includes?|comes with|plus|w\/|\+)\s+.+$/i.exec(
    beforeBreak,
  );
  return (withMatch ? beforeBreak.slice(0, withMatch.index) : beforeBreak).trim();
}

function negatedTokens(request: string): Set<string> {
  const negated = new Set<string>();
  for (const match of request.matchAll(
    /\b(?:not|no|never|without|instead of|rather than|don'?t want|do not want)\s+(?:an?\s+|any\s+|the\s+)?([a-z0-9]+)/gi,
  )) {
    if (match[1]) negated.add(match[1].toLowerCase());
  }
  return negated;
}

/**
 * Keeps only safe Reverb keywords: words from the main request, the gear type
 * additions, colours the shopper named and model aliases. Accessory words
 * from "with ..." details and negated words never reach the query.
 */
function sanitizeQuery(rawQuery: string, request: string): string | null {
  if (typeof rawQuery !== "string") return null;
  const rawTokens = planTokens(rawQuery);
  if (rawTokens.length === 0) return null;
  const requestTokens = new Set(planTokens(request));
  const coreTokens = new Set(planTokens(queryCoreText(request)));
  const aliases = new Set<string>();
  for (const token of requestTokens) {
    for (const alias of QUERY_ALIASES[token] ?? []) aliases.add(alias);
  }
  const negated = negatedTokens(request);
  const requestHas = (token: string) =>
    requestTokens.has(token) ||
    aliases.has(token) ||
    (token.length >= 3 && wordVariants(token).some((variant) => requestTokens.has(variant)));
  const coreHas = (token: string) =>
    coreTokens.has(token) ||
    (token.length >= 3 && wordVariants(token).some((variant) => coreTokens.has(variant)));
  const out: string[] = [];
  for (const token of rawTokens) {
    if (negated.has(token)) continue;
    if (negated.has("left") && (token === "handed" || token === "hand" || token === "lefty")) continue;
    if (negated.has("right") && (token === "handed" || token === "hand")) continue;
    if (QUERY_TYPE_ADDITIONS.has(token)) {
      out.push(token);
      continue;
    }
    if (QUERY_COLOR_WORDS.has(token) && requestHas(token)) {
      out.push(token);
      continue;
    }
    if (requestHas(token) && coreHas(token)) out.push(token);
  }
  const unique = Array.from(new Set(out)).slice(0, 10);
  if (unique.length === 0) return null;
  if (!unique.some((token) => requestHas(token))) return null;
  return unique.join(" ");
}

function parsePlanCategory(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (!text) return null;
  if (isReverbRootCategory(text.toLowerCase())) return text.toLowerCase();
  const slug = text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  if (isReverbRootCategory(slug)) return slug;
  const byName = REVERB_ROOT_CATEGORIES.find(
    (entry) => entry.name.toLowerCase() === text.toLowerCase(),
  );
  return byName?.slug ?? null;
}

function parsePlanSubcategory(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const slug = value.trim().toLowerCase().replace(/[\s_]+/g, "-");
  return /^[a-z0-9][a-z0-9-]{1,48}$/.test(slug) ? slug : null;
}

function parsePlanMake(
  value: unknown,
  request: string,
  requestTokens: Set<string>,
  requestNumbers: Set<string>,
): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim().replace(/\s+/g, " ");
  if (!text || text.length > 40) return null;
  if (!/^[A-Za-z0-9][A-Za-z0-9 &'.\/-]*$/.test(text)) return null;
  const numbers = text.match(/\d+/g) ?? [];
  if (numbers.some((number) => !requestNumbers.has(number))) return null;
  const brand = findBrandByName(text);
  if (brand) {
    if (!brandMentioned(brand.name, request)) return null;
    if (!brandAllowedInText(brand.name, request)) return null;
    return brand.name;
  }
  const tokens = planTokens(text);
  if (tokens.length === 0 || tokens.length > 4) return null;
  if (!tokens.every((token) => requestTokens.has(token))) return null;
  return text
    .split(" ")
    .map((word) =>
      word.length <= 1 ? word.toUpperCase() : word.charAt(0).toUpperCase() + word.slice(1),
    )
    .join(" ");
}

function validateExcludes(value: unknown, requestTokens: Set<string>): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const entry of value) {
    if (typeof entry !== "string") continue;
    const text = entry
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (!text || text.length > 30) continue;
    const tokens = planTokens(text);
    if (tokens.length === 0 || tokens.length > 3) continue;
    if (tokens.every((token) => EXCLUDE_IGNORE.has(token))) continue;
    const related = tokens.every((token) =>
      wordVariants(token).some((variant) => requestTokens.has(variant)),
    );
    if (!related) continue;
    if (!out.includes(text)) out.push(text);
    if (out.length >= 5) break;
  }
  return out;
}

/**
 * Asks the configured AI to turn a shopper request into a structured Reverb
 * search plan: keywords, category, condition, year range, handedness, deal
 * flags, location and exclusions. Every field is checked against the shopper's
 * own words. Returns null when no AI is configured or the answer is unusable,
 * so the caller can fall back to the built-in keyword planner.
 */
export async function interpretReverbSearch(
  request: string,
  options: { budget?: number } = {},
): Promise<ReverbSearchInterpretation | null> {
  const config = getLLMConfig();
  if (!config) return null;
  const raw = await chat(
    config,
    [
      { role: "system", content: SEARCH_PLAN_SYSTEM_PROMPT },
      { role: "user", content: JSON.stringify({ request: request.slice(0, 500) }) },
    ],
    320,
    0,
    true,
  );
  if (!raw) return null;
  const record = parsePlanAnswer(raw);
  if (!record) return null;

  const query = sanitizeQuery(typeof record.query === "string" ? record.query : "", request);
  if (!query) return null;

  const requestTokens = new Set(planTokens(request));
  const requestNumbers = new Set(request.match(/\d+/g) ?? []);

  let item: string | null = null;
  const parsedItem = parseSearchItem(record.item);
  if (parsedItem) {
    const itemClean = parsedItem.toLowerCase();
    const itemNumbers = itemClean.match(/\d+/g) ?? [];
    const itemWords = planTokens(itemClean);
    if (
      !itemNumbers.some((number) => !requestNumbers.has(number)) &&
      itemWords.some((word) => word.length >= 2 && requestTokens.has(word))
    ) {
      item = parsedItem;
    }
  }

  const category = parsePlanCategory(record.category);
  const subcategory = parsePlanSubcategory(record.subcategory);
  const make = parsePlanMake(record.make, request, requestTokens, requestNumbers);

  // Condition: the slug must be real and supported by a condition word.
  const rawCondition = normalizeReverbCondition(record.condition);
  let condition: string | null = null;
  let conditionOrBetter = false;
  let usedOnly = false;
  if (rawCondition && conditionEvidence(request, rawCondition)) {
    condition = rawCondition;
    const info = reverbCondition(rawCondition);
    if (info?.kind === "grade") {
      conditionOrBetter =
        record.condition_or_better === true && !/\b(?:only|exactly)\b/i.test(request);
      usedOnly =
        record.used_only === true && conditionEvidence(request, "used");
    }
  }

  // Years: only from a year or decade in the request.
  let yearMin: number | null = null;
  let yearMax: number | null = null;
  const yearText = request.toLowerCase();
  const yearEvidence =
    /\b(?:18|19|20)\d{2}\b/.test(yearText) ||
    /\b(?:19|20)\d0s\b/.test(yearText) ||
    /['’]\d0s\b/.test(yearText) ||
    /\b\d0s\b/.test(yearText) ||
    /\b(?:twenties|thirties|forties|fifties|sixties|seventies|eighties|nineties)\b/.test(
      yearText,
    );
  if (yearEvidence) {
    const toYear = (value: unknown): number | null => {
      const parsed =
        typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
      if (!Number.isInteger(parsed) || parsed < 1900 || parsed > 2035) return null;
      return parsed;
    };
    yearMin = toYear(record.year_min);
    yearMax = toYear(record.year_max);
    if (yearMin !== null && yearMax !== null && yearMin > yearMax) {
      yearMin = null;
      yearMax = null;
    }
  }

  let handedness: "left" | "right" | null = null;
  if (
    record.handedness === "left" &&
    /\bleft[- ]?(?:hand(?:ed)?|y)\b|\blefty\b|\bsouthpaw\b/i.test(request)
  ) {
    handedness = "left";
  } else if (
    record.handedness === "right" &&
    /\bright[- ]?hand(?:ed)?\b/i.test(request)
  ) {
    handedness = "right";
  }

  const freeShipping =
    record.free_shipping === true &&
    /\b(?:free (?:2[- ]day )?(?:shipping|delivery)|ships? free|free postage|no shipping (?:costs?|fees?|charges?))\b/i.test(
      request,
    );
  const paymentPlans =
    record.payment_plans === true &&
    /\b(?:monthly payments?|payment plans?|financ(?:e|ing)|installments?|affirm|klarna|afterpay)\b/i.test(
      request,
    );
  const localPickup =
    record.local_pickup === true &&
    /\b(?:local pick[- ]?up|pick ?up locally|pick (?:it )?up in person|collect in person|collection in person|in[- ]person pick[- ]?up)\b/i.test(
      request,
    );
  const preferredSeller =
    record.preferred_seller === true &&
    /\b(?:preferred sellers?|top[- ]rated sellers?|top sellers?|trusted sellers?|reputable sellers?|highly rated sellers?|best[- ]rated sellers?)\b/i.test(
      request,
    );

  let priceMin: number | null = null;
  const rawPriceMin =
    typeof record.price_min === "number" ? record.price_min : Number(record.price_min);
  if (Number.isFinite(rawPriceMin) && rawPriceMin > 0) {
    const value = Math.round(rawPriceMin);
    const number = String(value);
    const text = request.replace(/,/g, "");
    const lowerTrigger = new RegExp(
      `(?:at least|over|above|min(?:imum)?(?: of)?|from|starting at|between|\\+)\\s*\\$?\\s*${number}(?!\\d)`,
      "i",
    );
    const upperSuffix = new RegExp(
      `\\$?\\s*${number}\\s*(?:\\+|or more|and up|and above)`,
      "i",
    );
    const between = new RegExp(
      `between\\s*\\$?\\s*${number}\\s*(?:and|to|-)\\s*\\$?\\s*\\d+`,
      "i",
    );
    const cap = options.budget && options.budget > 0 ? options.budget : null;
    if (
      (lowerTrigger.test(text) || upperSuffix.test(text) || between.test(text)) &&
      (cap === null || value < cap)
    ) {
      priceMin = value;
    }
  }

  let country = normalizeCountryCode(record.country);
  if (country && !countryMentioned(country, request)) country = null;
  let shipsTo = normalizeCountryCode(record.ships_to);
  if (shipsTo && !countryMentioned(shipsTo, request)) shipsTo = null;
  if (country && shipsTo && country === shipsTo) {
    const shipsToPhrase = /\b(?:(?:ships?|shipping|deliver(?:s|y)?|postage)\s+to)\b/i.test(request);
    const locatedPhrase = /\b(?:located|based|ships? from|shipping from|sold from|sellers?)\b/i.test(
      request,
    );
    if (shipsToPhrase && !locatedPhrase) country = null;
    else if (locatedPhrase && !shipsToPhrase) shipsTo = null;
  }

  const exclude = validateExcludes(record.exclude, requestTokens);

  return {
    query,
    item,
    category,
    subcategory,
    make,
    condition,
    conditionOrBetter,
    usedOnly,
    yearMin,
    yearMax,
    handedness,
    freeShipping,
    paymentPlans,
    localPickup,
    preferredSeller,
    priceMin,
    country,
    shipsTo,
    exclude,
  };
}
