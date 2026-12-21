import { randomBytes } from "node:crypto";
import { AgentError } from "./agent";
import { firstName, money } from "./format";
import { draftBuyerTurn, threadToHistory } from "./buyer-brain";
import { engineInfo, interpretReverbSearch } from "./llm";
import { matchTokens, parseRequest } from "./parser";
import {
  ReverbError,
  acceptBuyerNegotiation,
  counterBuyerNegotiation,
  declineBuyerNegotiation,
  fetchBuyerNegotiation,
  fetchReverbFlatCategories,
  fetchReverbListingDetail,
  getReverbConfig,
  makeBuyerOffer,
  negotiationIdFromOfferResponse,
  searchReverbListings,
  type ReverbListingData,
  type ReverbListingFilters,
  type ReverbNegotiationData,
} from "./reverb";
import {
  REVERB_GRADE_ORDER,
  REVERB_SUBCATEGORY_RULES,
  conditionEvidence,
  conditionFilterLabel,
  conditionQuerySlugs,
  countryName,
  exclusionMatches,
  findBrandInText,
  findLocatedCountry,
  findShipsToCountry,
  inferReverbCategory,
  normalizeReverbCondition,
  reverbCategoryName,
  reverbCondition,
  reverbConditionLabel,
  reverbConditionRank,
} from "./reverb-taxonomy";
import {
  type ActivityEvent,
  type ActivityType,
  type ArtTone,
  type Brief,
  type ConditionName,
  type Conversation,
  type ListingSecret,
  type MessageKind,
  type Mission,
  type PublicListing,
  type SearchFeedback,
  type SearchFiltersSummary,
  type SearchResult,
  type SellerStyle,
} from "./types";

export type ReverbAnswerAction = "counter" | "accept" | "decline";

const TONES: ArtTone[] = [
  "sage",
  "navy",
  "coral",
  "amber",
  "sand",
  "plum",
  "sky",
  "slate",
  "olive",
  "rose",
  "rust",
  "teal",
];

// ---------------------------------------------------------------------------
// Search intent: keywords, gear families, and non-gear filters
// ---------------------------------------------------------------------------

// The gear family a request noun belongs to. Used to drop look-alike items
// such as "Guitar Amplifier" for a guitar request or a guitar pedal for an amp.
type GearFamily =
  | "guitar"
  | "bass"
  | "amp"
  | "pedal"
  | "synth"
  | "drums"
  | "mic"
  | "proaudio"
  | "dj"
  | "ukulele"
  | "folk"
  | "orchestral";

const NOUN_FAMILIES: Record<string, GearFamily[]> = {
  guitar: ["guitar"],
  guitars: ["guitar"],
  bass: ["bass"],
  basses: ["bass"],
  amp: ["amp"],
  amps: ["amp"],
  amplifier: ["amp"],
  amplifiers: ["amp"],
  pedal: ["pedal"],
  pedals: ["pedal"],
  synth: ["synth"],
  synths: ["synth"],
  synthesizer: ["synth"],
  synthesizers: ["synth"],
  keyboard: ["synth"],
  keyboards: ["synth"],
  piano: ["synth"],
  pianos: ["synth"],
  drum: ["drums"],
  drums: ["drums"],
  microphone: ["mic", "proaudio"],
  microphones: ["mic", "proaudio"],
  mic: ["mic", "proaudio"],
  mics: ["mic", "proaudio"],
  interface: ["proaudio"],
  interfaces: ["proaudio"],
  monitor: ["proaudio"],
  monitors: ["proaudio"],
  speaker: ["proaudio"],
  speakers: ["proaudio"],
  headphone: ["proaudio"],
  headphones: ["proaudio"],
  turntable: ["dj", "proaudio"],
  turntables: ["dj", "proaudio"],
  ukulele: ["ukulele", "folk"],
  ukuleles: ["ukulele", "folk"],
  banjo: ["folk"],
  banjos: ["folk"],
  mandolin: ["folk"],
  mandolins: ["folk"],
  saxophone: ["orchestral", "folk"],
  saxophones: ["orchestral", "folk"],
  trumpet: ["orchestral"],
  trumpets: ["orchestral"],
  violin: ["orchestral"],
  violins: ["orchestral"],
  cello: ["orchestral"],
  cellos: ["orchestral"],
  flute: ["orchestral"],
  flutes: ["orchestral"],
  clarinet: ["orchestral"],
  clarinets: ["orchestral"],
  accordion: ["folk", "orchestral"],
  accordions: ["folk", "orchestral"],
  harmonica: ["folk"],
  harmonicas: ["folk"],
  sampler: ["synth"],
  samplers: ["synth"],
  sequencer: ["synth"],
  sequencers: ["synth"],
  theremin: ["synth"],
  theremins: ["synth"],
};

// Reverb's top-level listing categories mapped to gear families.
const TOP_CATEGORY_FAMILIES: Record<string, GearFamily[]> = {
  "electric guitars": ["guitar"],
  "acoustic guitars": ["guitar"],
  "classical guitars": ["guitar"],
  guitars: ["guitar"],
  "bass guitars": ["bass"],
  amps: ["amp"],
  amplifiers: ["amp"],
  "effects and pedals": ["pedal"],
  "keyboards and synths": ["synth"],
  keyboards: ["synth"],
  synths: ["synth"],
  "drums and percussion": ["drums"],
  microphones: ["mic", "proaudio"],
  "pro audio": ["proaudio"],
  "recording equipment": ["proaudio"],
  "dj equipment": ["dj", "proaudio"],
  "dj and lighting": ["dj", "proaudio"],
  ukuleles: ["ukulele", "folk"],
  "folk instruments": ["folk", "ukulele", "guitar"],
  "orchestral instruments": ["orchestral", "folk"],
  "band and orchestra": ["orchestral", "folk"],
  "orchestral strings": ["orchestral"],
  woodwinds: ["orchestral"],
  brass: ["orchestral"],
};

// Accessory subcategories that Reverb sometimes files under "Amps".
const NON_GEAR_CATEGORY_PATH_RE =
  /\b(?:amp attenuators?|power attenuators?|attenuators?|load box(?:es)?)\b/i;

const NON_GEAR_TOP_CATEGORIES = new Set([
  "accessories",
  "parts",
  "books",
  "books and dvds",
  "merchandise",
  "cds",
  "dvds",
  "videos",
  "toys",
]);

// Colour, finish and era words describe a listing but are not required to
// match its title, brand or model fields.
const SOFT_WORDS = new Set([
  "vintage", "rare", "classic", "retro", "antique", "old", "older", "oldest",
  "collectible", "collector", "model", "models", "version", "versions",
  "sunburst", "burst", "black", "white", "red", "blue", "green", "natural", "blonde",
  "cream", "mint", "pink", "purple", "silver", "gold", "gray", "grey", "brown", "orange",
  "yellow", "tortoise", "shell", "transparent", "metallic", "satin", "gloss", "matte",
  "flame", "quilt", "sparkle", "seafoam", "turquoise", "cherry", "wine", "violet", "ivory",
  "real", "genuine", "authentic", "actual",
  "beginner", "beginners", "starter", "practice", "student", "travel", "portable", "compact",
  "lightweight", "loud", "quiet", "recording", "gigging", "stage", "reliable",
]);

// Playing styles are soft when a gear type noun is present ("blues guitar").
// Known model names such as "Blues Junior" or "Jazz Bass" keep them as hard.
const STYLE_WORDS = new Set([
  "blues", "rock", "jazz", "metal", "country", "punk", "indie", "funk", "pop", "worship",
]);
const STYLE_MODEL_PHRASE_RE =
  /\b(?:blues junior|blues deluxe|blues deville|jazz bass|jazzmaster|jazz chorus|metal zone|rock ?man|punk ified)\b/i;

// Words that add nothing to a Reverb keyword search.
const QUERY_NOISE_WORDS = new Set([
  "older", "oldest", "model", "models", "version", "versions",
  "real", "genuine", "authentic", "actual", "beginner", "beginners", "starter", "practice", "student",
]);

// Words buyers use for the same thing on Reverb.
const KEYWORD_ALIASES: Record<string, string[]> = {
  strat: ["stratocaster"],
  stratocaster: ["strat"],
  tele: ["telecaster"],
  telecaster: ["tele"],
  squire: ["squier"],
  squier: ["squire"],
  amp: ["amp", "amps", "amplifier", "amplifiers"],
  amps: ["amp", "amps", "amplifier", "amplifiers"],
  amplifier: ["amp", "amps", "amplifier", "amplifiers"],
  amplifiers: ["amp", "amps", "amplifier", "amplifiers"],
  mic: ["mic", "mics", "microphone", "microphones"],
  mics: ["mic", "mics", "microphone", "microphones"],
  microphone: ["mic", "mics", "microphone", "microphones"],
  microphones: ["mic", "mics", "microphone", "microphones"],
  synth: ["synth", "synths", "synthesizer", "synthesizers"],
  synths: ["synth", "synths", "synthesizer", "synthesizers"],
  synthesizer: ["synth", "synths", "synthesizer", "synthesizers"],
  synthesizers: ["synth", "synths", "synthesizer", "synthesizers"],
  pedal: ["pedal", "pedals"],
  pedals: ["pedal", "pedals"],
  japanese: ["japan", "japanese"],
  japan: ["japan", "japanese"],
  mexican: ["mexico", "mexican", "mim"],
  mexico: ["mexico", "mexican", "mim"],
  mim: ["mim", "mexico", "mexican"],
  american: ["american", "usa"],
  usa: ["usa", "american"],
  lefty: ["lefty", "left-handed"],
  p: ["p", "precision"],
  j: ["j", "jazz"],
};

const ELECTRIC_GUITAR_MODEL_WORDS = new Set([
  "strat", "stratocaster", "tele", "telecaster", "sg", "jazzmaster", "jaguar",
  "mustang", "explorer", "firebird", "offset",
]);

const ACCESSORY_KEYWORDS = new Set([
  "pickguard", "pickguards", "pickup", "pickups", "knob", "knobs", "strap", "straps",
  "case", "cases", "bag", "bags", "gig", "cover", "covers", "cable", "cables",
  "string", "strings", "capo", "capos", "tuner", "tuners", "stand", "stands", "book",
  "books", "poster", "posters", "part", "parts", "mounting", "bracket", "brackets",
  "screw", "screws", "spring", "springs", "switch", "switches", "jack", "jacks",
  "keychain", "keychains", "toy", "toys", "shirt", "shirts", "mug", "mugs", "sticker",
  "stickers", "decal", "decals", "pick", "picks", "attenuator", "attenuators",
]);

const TOY_KEYWORDS = new Set(["toy", "toys", "kid", "kids", "children", "child", "toddler", "loog"]);

// Words already handled by the Reverb filters (shipping, payments, seller
// type, handedness, conditions, decades) or filler. They never act as product
// keywords, otherwise no listing could match them exactly.
const FILTER_NOISE_WORDS = new Set([
  "free", "shipping", "shipped", "ship", "ships", "delivery", "postage", "pickup",
  "local", "monthly", "payments", "payment", "financing", "financed", "installments",
  "installment", "affirm", "klarna", "afterpay", "preferred", "rated", "trusted",
  "reputable", "left", "handed", "lefty", "right", "southpaw", "only", "exactly",
  "condition", "conditions", "seller", "sellers", "located", "based", "excellent",
  "mint", "good", "great", "fair", "poor", "vg", "used", "new", "brand", "stock",
  "b-stock", "bstock", "blemished", "refurbished", "refurb", "sealed", "unopened",
  "unused", "broken", "non-functioning", "nonfunctioning", "non", "functioning",
  "working", "sixties", "seventies", "eighties", "nineties", "fifties", "forties",
  "thirties", "twenties",
]);

// Accessory and bonus words. On a gear request they are nice-to-have details
// that lift listings in the ranking, never required words for an exact match.
const EXTRA_DETAIL_KEYWORDS = new Set([
  ...ACCESSORY_KEYWORDS,
  "hard", "hardshell", "hardcase", "hard-shell", "ohsc", "original", "gig",
  "tremolo", "whammy", "bar", "arm", "power", "supply", "paperwork", "candy",
  "key", "keys", "boxed",
]);

// Title and category filters for things that are not a playable instrument or
// piece of gear. Words like "pickups" or "maple neck" are left alone unless
// the listing sits in a non-gear category.
const ALWAYS_NON_GEAR_RE =
  /\b(arm ?rests?|attenuators?|load box(?:es)?|(?:guitar|bass|amp) kits?|mounting tape|reference guide|owner'?s manual|user manual|handbook|parts?|replacement (?:necks?|bodies|body|parts?|pickups?|tuners?|pickguards?)|(?:guitar|bass) (?:bodies|body)|(?:stratocaster|strat|telecaster|tele|jazzmaster|jaguar|mustang|precision) (?:bodies|body|necks?)|rock band|guitar hero|guitar controller|midi guitar controller|artwork|framed print|art prints?|wired control|control assembl(?:y|ies)|wiring|harness(?:es)?|pre-?wired|pickguards?|scratchplates?|backplates?|pickup covers?|knob sets?|knobs?|cutting boards?|chew toys?|keychains?|key chains?|posters?|song ?books?|books?|sheet music|t-shirts?|shirts?|hoodies?|mugs?|coasters?|ornaments?|stickers?|decals?|magnets?|accessor(?:y|ies) kits?|switch tips?|jack plates?|ferrules?|string trees?|string retainers?|truss rod covers?|bridge pins?|tremolo arms?|whammy bars?|pick holders?|control plates?|neck plates?|husks?)\b/i;

const SOFT_ACCESSORY_RE =
  /\b(straps?|cases?|gig bags?|bags?|covers?|cables?|strings?|capos?|stands?|picks?|tuning gears?|tuning machines?|tuning keys?|machine heads?|polish(?:es)?|cloths?|wall hangers?)\b/i;

// Hardware parts that Reverb sellers sometimes list under Electric Guitars.
// They are allowed only after "with" ("Stratocaster with new pickups").
const PART_PRODUCT_RE =
  /\b(pickups?|pickup sets?|bridges?|tailpieces?|knobs?|pots?|potentiometers?|capacitors?|output jacks?|input jacks?|switch tips?|truss rod covers?|wiring harness(?:es)?|control plates?|backplates?|hardware|bushings?)\b/i;

// "Bridge ... for Gibson Les Paul" and "Pickup ... Fits Fender" name the item
// they fit, so they are parts, not the instrument itself.
const FOR_ITEM_RE =
  /\b(?:for|fits?|compatible with)\s+(?:a\s+|an\s+|the\s+)?(?:fender|squier|squire|gibson|epiphone|prs|ibanez|gretsch|martin|taylor|yamaha|guild|rickenbacker|music ?man|sterling|schecter|esp|ltd|jackson|charvel|washburn|stratocaster|strat|telecaster|tele|les paul|sg|jazzmaster|jaguar|mustang|precision|jazz bass|p bass)\b/i;

// Vacuum tubes often sit in the "Amps" category. A tube code in the title is
// a part unless the title or category also names a complete amp.
const TUBE_PART_RE =
  /\b(?:12 ?a[xu]7|12 ?at7|12 ?au7|12 ?ay7|5751|7025|ecc83s?|ecc82|ecc81|6l6|el34|el84|6v6|kt88|5881|6550|7591)\b/i;
const AMP_CONTEXT_RE =
  /\b(?:amplifiers?|guitar amps?|bass amps?|combos?|cabinets?|heads?|watts?|\d+\s*w)\b/i;

const PART_NOUN_RE = /\b(hardware|assembl(?:y|ies)|loaded|upgrade kits?|electronics kits?)\b/i;

const WITH_INCLUDED_RE = /(?:\b(?:with|includes?|incl\.?|plus|comes with)\b|\bw\/|\+)/i;

const NON_WORKING_RE =
  /\b(non[- ]functioning|not working|does not work|for parts|project guitar|guitar husk|husk)\b/i;

const TOY_TITLE_RE =
  /\b(toys?|kids?|childrens?|childs?|toddler|preschool|loog|miniature|plush|squishy|guitar hero|novelty)\b/i;

const GEAR_NOUN_RE =
  /\b(guitars?|basses|bass|amps?|amplifiers?|synths?|synthesizers?|keyboards?|pianos?|drums?|pedals?|microphones?|mics?|interfaces?|monitors?|speakers?|headphones?|turntables?|saxophones?|trumpets?|violins?|ukuleles?|banjos?|mandolins?|cellos?|flutes?|clarinets?|accordions?|harmonicas?|samplers?|sequencers?|theremins?)\b/i;

const FENDER_MODEL_RE =
  /\b(strat|stratocaster|tele|telecaster|jazzmaster|jaguar|mustang|precision)\b|\b(?:jazz|p|j) bass\b/i;
const GIBSON_MODEL_RE = /\b(sg|explorer|firebird|es-?335|flying v)\b|\bles paul\b/i;
const BRAND_KEYWORDS = new Set(["fender", "squier", "squire", "gibson", "epiphone"]);
const COPY_TITLE_RE =
  /\b(?:fender|gibson|squier|epiphone|strat|stratocaster|tele|telecaster|les paul)\b[\s-]*(?:style|clone|copy|replica)\b|\b(?:style|clone|copy|replica)\b[\s-]*(?:fender|gibson|squier|epiphone|strat|stratocaster|tele|telecaster|les paul)\b|\bkit (?:guitar|bass)\b/i;
const COPY_WORDS = new Set(["copy", "clone", "replica", "style", "kit"]);

function hasOwn<T>(record: Record<string, T>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(record, key);
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function keywordVariants(keyword: string): string[] {
  const variants = new Set<string>([keyword]);
  const bases = new Set<string>([keyword]);
  if (keyword.length >= 3) {
    if (keyword.endsWith("es")) {
      const base = keyword.slice(0, -2);
      if (base.length >= 3) {
        variants.add(base);
        bases.add(base);
      }
    }
    if (keyword.endsWith("s")) {
      const base = keyword.slice(0, -1);
      if (base.length >= 3) {
        variants.add(base);
        bases.add(base);
      }
      if (keyword.endsWith("ss")) variants.add(`${keyword}es`);
    } else {
      variants.add(`${keyword}s`);
      if (/(s|x|z|ch|sh)$/.test(keyword)) variants.add(`${keyword}es`);
    }
  }
  for (const base of bases) {
    if (!hasOwn(KEYWORD_ALIASES, base)) continue;
    for (const alias of KEYWORD_ALIASES[base]) variants.add(alias);
  }
  return Array.from(variants);
}

const NEGATED_WORD_RE =
  /\b(?:not|no|never|without|instead of|rather than|don'?t want|do not want)\s+(?:an?\s+|any\s+|the\s+)?([a-z0-9]+)/gi;
const EXTRA_DETAIL_TRIGGER_RE = /\b(?:with|including|includes?|comes with|plus|w\/|\+)\s+(.+)$/i;

// "not a toy", "no case" and "instead of a Squier" remove words from the search.
function removeNegatedKeywords(request: string, keywords: string[]): string[] {
  const negated = new Set<string>();
  for (const match of request.matchAll(NEGATED_WORD_RE)) {
    if (match[1]) negated.add(match[1].toLowerCase());
  }
  if (negated.size === 0) return keywords;
  const kept = keywords.filter((keyword) => !negated.has(keyword));
  return kept.length > 0 ? kept : keywords;
}

// Words in "with ...", after a full stop, or after a semicolon are extra
// details. They lift listings in the ranking but do not exclude an item.
function detailTail(request: string): string {
  const sentenceBreak = request.search(/[.;\n]/);
  const withMatch = EXTRA_DETAIL_TRIGGER_RE.exec(request);
  const withIndex = withMatch?.index ?? -1;
  if (sentenceBreak >= 0 && (withIndex < 0 || sentenceBreak < withIndex)) {
    return request.slice(sentenceBreak + 1);
  }
  return withMatch?.[1] ?? "";
}

function extractExtraDetailWords(request: string, keywords: string[]): string[] {
  const tail = detailTail(request);
  if (!tail.trim()) return [];
  const tailWords = new Set(
    tail
      .toLowerCase()
      .replace(/-/g, " ")
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter(Boolean),
  );
  return keywords.filter((keyword) => tailWords.has(keyword));
}

// The main product part of a request, without the extra details.
function requestCore(request: string): string {
  const beforeBreak = request.split(/[.;\n]/)[0] ?? request;
  const withMatch = EXTRA_DETAIL_TRIGGER_RE.exec(beforeBreak);
  const core = withMatch ? beforeBreak.slice(0, withMatch.index) : beforeBreak;
  return core.trim();
}

interface ReverbSearchIntent {
  keywords: string[];
  nouns: string[];
  hard: string[];
  soft: string[];
  patterns: Map<string, RegExp>;
  requestedFamilies: Set<GearFamily>;
  asksAccessory: boolean;
  asksToy: boolean;
  asksMini: boolean;
  asksCopy: boolean;
}

function buildIntent(
  baseKeywords: string[],
  extraSoft: string[] = [],
  extraHard: string[] = [],
): ReverbSearchIntent {
  // Years such as 1975 never act as hard filters; a matching year lifts a
  // listing in the ranking instead. Model numbers such as 37 must match.
  const keywords = Array.from(new Set([...baseKeywords, ...extraHard, ...extraSoft]));
  const softWords = new Set<string>([...SOFT_WORDS, ...extraSoft]);
  // Only the main product words define the gear type and required nouns.
  // Extra details, years and style words stay optional.
  const nouns = baseKeywords.filter((keyword) => hasOwn(NOUN_FAMILIES, keyword));
  const soft = keywords.filter(
    (keyword) => !hasOwn(NOUN_FAMILIES, keyword) && softWords.has(keyword),
  );
  const hard = keywords.filter(
    (keyword) => !hasOwn(NOUN_FAMILIES, keyword) && !softWords.has(keyword),
  );
  const patterns = new Map<string, RegExp>();
  for (const keyword of keywords) {
    patterns.set(
      keyword,
      new RegExp(
        `(^|[^a-z0-9])(?:${keywordVariants(keyword).map(escapeRegExp).join("|")})([^a-z0-9]|$)`,
      ),
    );
  }
  const requestedFamilies = new Set<GearFamily>();
  for (const noun of nouns) {
    for (const family of NOUN_FAMILIES[noun] ?? []) requestedFamilies.add(family);
  }
  if (requestedFamilies.size === 0) {
    const joined = keywords.join(" ");
    if (FENDER_MODEL_RE.test(joined) || GIBSON_MODEL_RE.test(joined)) {
      requestedFamilies.add("guitar");
    }
  }
  return {
    keywords,
    nouns,
    hard,
    soft,
    patterns,
    requestedFamilies,
    asksAccessory: baseKeywords.some((keyword) => ACCESSORY_KEYWORDS.has(keyword)),
    asksToy: baseKeywords.some((keyword) => TOY_KEYWORDS.has(keyword)),
    asksMini: baseKeywords.includes("mini"),
    asksCopy: baseKeywords.some((keyword) => COPY_WORDS.has(keyword)),
  };
}

// "Fender Stratocaster" alone makes Reverb return mostly shop accessories.
// Adding the instrument type gives Reverb a much better result set.
function buildReverbQuery(baseKeywords: string[]): string {
  const words = baseKeywords
    .filter((keyword) => !QUERY_NOISE_WORDS.has(keyword))
    .slice(0, 8);
  const has = (word: string) => words.includes(word);
  const additions: string[] = [];
  const hasGuitar = has("guitar") || has("guitars");
  const hasGuitarType = has("electric") || has("acoustic") || has("classical");
  const insertElectricBeforeGuitar = () => {
    const guitarIndex = words.findIndex(
      (word) => word === "guitar" || word === "guitars",
    );
    if (guitarIndex >= 0) words.splice(guitarIndex, 0, "electric");
    else additions.push("electric");
  };
  const modelHit =
    baseKeywords.some((keyword) => ELECTRIC_GUITAR_MODEL_WORDS.has(keyword)) ||
    (has("les") && has("paul")) ||
    (has("flying") && has("v"));
  if (modelHit) {
    if (!has("electric")) insertElectricBeforeGuitar();
    if (!hasGuitar) additions.push("guitar");
  } else if (has("bass")) {
    if (!hasGuitar) additions.push("guitar");
  } else if (
    hasGuitar &&
    !hasGuitarType &&
    !baseKeywords.some(
      (keyword) =>
        keyword !== "guitar" &&
        keyword !== "guitars" &&
        hasOwn(NOUN_FAMILIES, keyword),
    )
  ) {
    // "older fender guitar" -> "fender electric guitar", "guitar" ->
    // "electric guitar". Plain "guitar" results on Reverb are mostly amps and
    // accessories.
    insertElectricBeforeGuitar();
  } else if (hasGuitarType && !hasGuitar) {
    additions.push("guitar");
  }
  return [...words, ...additions].slice(0, 10).join(" ");
}

interface RequestNumbers {
  /** Model numbers such as 37 in "Subsequent 37"; these must match. */
  modelNumbers: string[];
  /** Years such as 1975; a matching year only lifts a listing. */
  years: string[];
}

// Prices in the request are not model numbers, so they are removed first.
const BROAD_BRAND_WORDS = new Set([
  "fender", "squier", "squire", "gibson", "epiphone", "prs", "ibanez", "gretsch", "martin", "taylor",
  "yamaha", "guild", "rickenbacker", "esp", "ltd", "jackson", "charvel", "schecter", "sterling",
  "washburn", "kiesel", "cort", "moog", "roland", "korg", "boss", "digitech", "harmonix",
]);
const BROAD_MODEL_WORDS = new Set([
  ...ELECTRIC_GUITAR_MODEL_WORDS, "les", "paul", "flying", "v", "es", "es335", "precision", "jazz",
  "starcaster", "sonic", "duo", "bronco", "toronado", "cyclone", "meteora", "subsequent", "prophet",
  "juno", "microkorg", "minilogue", "monologue", "tr8", "sp404",
]);

// A wider Reverb query with only the brand, model and gear type. Used when
// the full query finds no exact match, so the shopper still sees close items.
function buildBroadReverbQuery(
  requiredKeywords: string[],
  numbers: RequestNumbers,
): string | null {
  if (requiredKeywords.length === 0) return null;
  const core = requiredKeywords.filter(
    (keyword) =>
      BROAD_BRAND_WORDS.has(keyword) ||
      BROAD_MODEL_WORDS.has(keyword) ||
      hasOwn(NOUN_FAMILIES, keyword),
  );
  const base =
    core.length >= 2
      ? core
      : requiredKeywords.slice(0, Math.min(2, requiredKeywords.length));
  const words = Array.from(new Set([...base, ...numbers.modelNumbers]));
  return buildReverbQuery(words) || null;
}

function extractRequestNumbers(request: string, keywords: string[]): RequestNumbers {
  const stripped = request
    .replace(/\$\s?\d[\d,]*(?:\.\d+)?/g, " ")
    .replace(
      /\b(?:under|below|max(?:imum)?|budget(?:\s+is|\s+of|:)?|up to|at most|no more than|less than|around|about|for|over|above)\s+\d[\d,]*(?:\.\d+)?\b/gi,
      " ",
    );
  const numbers = Array.from(new Set(stripped.match(/\b\d{2,4}\b/g) ?? []))
    .filter((number) => !keywords.includes(number))
    .slice(0, 3);
  const modelNumbers: string[] = [];
  const years: string[] = [];
  for (const number of numbers) {
    const value = Number(number);
    if (number.length === 4 && value >= 1900 && value <= 2099) years.push(number);
    else modelNumbers.push(number);
  }
  return { modelNumbers, years };
}

// A clean item name when the AI is unavailable: main product words plus any
// model number or year, without filler or extra detail words.
function fallbackItemName(keywords: string[], numbers: RequestNumbers): string | null {
  const words = [
    ...keywords.filter((word) => !QUERY_NOISE_WORDS.has(word) && !/^\d+$/.test(word)),
    ...numbers.modelNumbers,
    ...numbers.years,
  ].slice(0, 5);
  if (words.length === 0) return null;
  const text = words.join(" ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

interface ListingFields {
  title: string;
  makeModel: string;
  categories: string;
  core: string;
  full: string;
}

function listingFields(listing: ReverbListingData): ListingFields {
  const title = listing.title.toLowerCase();
  const makeModel = `${listing.make ?? ""} ${listing.model ?? ""}`.toLowerCase();
  const categories = listing.categories.join(" ").toLowerCase();
  const description = listing.description.toLowerCase();
  return {
    title,
    makeModel,
    categories,
    core: `${title} ${makeModel} ${categories}`,
    full: `${title} ${makeModel} ${categories} ${description}`,
  };
}

function topCategories(listing: ReverbListingData): string[] {
  return listing.categories.map((category) =>
    category.split(" / ")[0].trim().toLowerCase(),
  );
}

function listingFamilies(listing: ReverbListingData): GearFamily[] {
  const families = new Set<GearFamily>();
  for (const top of topCategories(listing)) {
    if (!hasOwn(TOP_CATEGORY_FAMILIES, top)) continue;
    for (const family of TOP_CATEGORY_FAMILIES[top]) families.add(family);
  }
  return Array.from(families);
}

/** False only when the listing's category is a different kind of gear. */
function fitsFamilies(listing: ReverbListingData, intent: ReverbSearchIntent): boolean {
  if (intent.requestedFamilies.size === 0) return true;
  if (listing.categories.length === 0) return true;
  const families = listingFamilies(listing);
  if (families.length === 0) return true;
  return families.some((family) => intent.requestedFamilies.has(family));
}

// True when the accessory or part word comes before any "with", "w/" or "+".
function namesAccessoryProduct(title: string, pattern: RegExp): boolean {
  const product = pattern.exec(title);
  if (!product) return false;
  const bundle = WITH_INCLUDED_RE.exec(title);
  return !(
    bundle !== null &&
    bundle.index < (product.index ?? Number.MAX_SAFE_INTEGER)
  );
}

function isNonGearListing(listing: ReverbListingData, intent: ReverbSearchIntent): boolean {
  const title = listing.title.toLowerCase();
  const tops = topCategories(listing);
  if (!intent.asksAccessory) {
    if (tops.some((top) => NON_GEAR_TOP_CATEGORIES.has(top))) return true;
    if (listing.categories.some((category) => NON_GEAR_CATEGORY_PATH_RE.test(category))) {
      return true;
    }
    if (NON_WORKING_RE.test(`${listing.conditionName} ${title}`)) return true;
    if (ALWAYS_NON_GEAR_RE.test(title)) return true;
    if (FOR_ITEM_RE.test(title)) return true;
    if (namesAccessoryProduct(title, PART_PRODUCT_RE)) return true;
    if (!intent.asksCopy && COPY_TITLE_RE.test(title)) return true;
    if (
      TUBE_PART_RE.test(title) &&
      !AMP_CONTEXT_RE.test(`${title} ${listing.categories.join(" ")}`)
    ) {
      return true;
    }
    // A soft accessory word is fine when it comes after "with", "w/" or "+"
    // ("Stratocaster with case"), but not when it names the product itself
    // ("Moog Subsequent 37 Hard Case w/ Wheels").
    if (namesAccessoryProduct(title, SOFT_ACCESSORY_RE)) return true;
    const bundled = WITH_INCLUDED_RE.test(title);
    if (!bundled && !GEAR_NOUN_RE.test(title) && PART_NOUN_RE.test(title)) return true;
  }
  if (!intent.asksToy) {
    // Pedal and amp names sometimes include "Toy" (Memory Toy); only apply the
    // toy filter where a kids' instrument could be listed.
    const toyContext =
      tops.length === 0 ||
      !tops.some(
        (top) =>
          top === "amps" ||
          top === "amplifiers" ||
          top === "effects and pedals" ||
          top === "pro audio" ||
          top === "dj equipment" ||
          top === "microphones",
      );
    if (toyContext && TOY_TITLE_RE.test(title)) return true;
  }
  return false;
}

function hasKeyword(text: string, keyword: string, intent: ReverbSearchIntent): boolean {
  const pattern = intent.patterns.get(keyword);
  return pattern ? pattern.test(text) : text.includes(keyword);
}

type MatchLevel = "strict" | "relaxed" | "partial" | "none";

function matchLevel(listing: ReverbListingData, intent: ReverbSearchIntent): MatchLevel {
  if (intent.keywords.length === 0) return "strict";
  const fields = listingFields(listing);
  if (intent.nouns.length > 0) {
    const missingNouns = intent.nouns.filter(
      (keyword) => !hasKeyword(fields.core, keyword, intent),
    );
    if (missingNouns.length > 0) {
      const anyNoun = intent.nouns.some((keyword) => hasKeyword(fields.core, keyword, intent));
      return anyNoun ? "partial" : "none";
    }
  }
  const missingHard = intent.hard.filter(
    (keyword) => !hasKeyword(fields.core, keyword, intent),
  );
  if (missingHard.length === 0) return "strict";
  // A missing model number ("Subsequent 37" vs 25) is never relaxed away.
  if (missingHard.some((keyword) => /^\d+$/.test(keyword))) return "none";
  const hardHits = intent.hard.length - missingHard.length;
  if (
    hardHits >= Math.ceil(intent.hard.length * 0.5) &&
    (intent.nouns.length === 0 || hardHits > 0)
  ) {
    return "relaxed";
  }
  return "none";
}

/** Required words (nouns and hard keywords) that the listing does not show. */
function missingRequired(listing: ReverbListingData, intent: ReverbSearchIntent): string[] {
  if (matchLevel(listing, intent) === "strict") return [];
  const fields = listingFields(listing);
  const missing: string[] = [];
  for (const keyword of [...intent.nouns, ...intent.hard]) {
    if (missing.includes(keyword)) continue;
    if (!hasKeyword(fields.core, keyword, intent)) missing.push(keyword);
  }
  return missing;
}

function quoteWords(words: string[]): string {
  return words.map((word) => `“${word}”`).join(", ");
}

function closeMatchNote(missing: string[]): string {
  return `This listing does not show ${quoteWords(missing)} in its title, model or category. It is not an exact match for your request.`;
}

function listingRelevance(listing: ReverbListingData, intent: ReverbSearchIntent): number {
  if (intent.keywords.length === 0) return 1;
  const fields = listingFields(listing);
  let score = 0;
  for (const keyword of intent.keywords) {
    if (hasKeyword(fields.title, keyword, intent)) score += 4;
    else if (hasKeyword(fields.makeModel, keyword, intent)) score += 3;
    else if (hasKeyword(fields.categories, keyword, intent)) score += 2;
    else if (hasKeyword(fields.full, keyword, intent)) score += 0.5;
  }
  for (let index = 0; index < intent.keywords.length - 1; index += 1) {
    const phrase = `${intent.keywords[index]} ${intent.keywords[index + 1]}`;
    if (fields.title.includes(phrase)) score += 2;
  }
  if (!intent.asksMini && /\bmini\b/i.test(fields.title)) score -= 4;
  if (COPY_TITLE_RE.test(fields.title)) score -= 5;
  if (!intent.keywords.some((keyword) => BRAND_KEYWORDS.has(keyword))) {
    const joined = intent.keywords.join(" ");
    const brandText = `${fields.title} ${fields.makeModel}`;
    if (FENDER_MODEL_RE.test(joined)) {
      if (/\b(?:fender|squier|squire)\b/i.test(brandText)) score += 3;
    } else if (GIBSON_MODEL_RE.test(joined)) {
      if (/\b(?:gibson|epiphone)\b/i.test(brandText)) score += 3;
    }
  }
  return score;
}

function rid(prefix: string): string {
  return `${prefix}_${randomBytes(5).toString("hex")}`;
}

function round5(value: number): number {
  return Math.round(value / 5) * 5;
}

function clampMoney(value: number, budget: number): number {
  return Math.max(5, Math.min(budget, Math.round(value)));
}

function hashString(value: string): number {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) >>> 0;
  }
  return hash;
}

const SIMULATED_STYLES: SellerStyle[] = ["friendly", "warm", "brief", "firm"];

/**
 * Hidden seller terms for practice missions on real Reverb listings. They are
 * derived from the listing so nobody is contacted, yet each simulated seller
 * still counters and holds a believable bottom price.
 */
function simulatedSellerSecret(
  listing: ReverbListingData,
  budget: number,
): ListingSecret {
  const hash = hashString(`${listing.id}:${listing.shopId ?? listing.shopName}`);
  const floorRatio = 0.8 + (hash % 11) / 100;
  return {
    floor: Math.max(5, Math.min(budget, round5(listing.price * floorRatio))),
    patience: 3 + ((hash >>> 4) % 3),
    stubbornness: 0.25 + ((hash >>> 8) % 5) * 0.08,
    style: SIMULATED_STYLES[(hash >>> 12) % SIMULATED_STYLES.length],
  };
}

function mapCondition(reverbName: string): { name: ConditionName; rank: number } {
  const key = reverbName.toLowerCase();
  if (/brand new|mint|like new|sealed/.test(key)) {
    return { name: "Like new", rank: 4 };
  }
  if (/b-stock|excellent/.test(key)) {
    return { name: "Excellent", rank: 3 };
  }
  if (/very good|good/.test(key)) {
    return { name: "Good", rank: 2 };
  }
  return { name: "Fair", rank: 1 };
}

function toneFor(id: number): ArtTone {
  return TONES[Math.abs(Math.round(id)) % TONES.length];
}

/**
 * Lower offers below ~65% of asking price are usually auto-rejected by
 * Reverb's lowball policy, so the opening offer starts near 70% or higher.
 */
function pricePlan(askPrice: number, budget: number): {
  openingOffer: number;
  targetPrice: number;
  ceilingPrice: number;
} {
  const openingBase = clampMoney(
    round5(Math.min(askPrice * 0.8, budget * 0.84)),
    budget,
  );
  const lowballFloor = Math.min(
    budget,
    Math.ceil((askPrice * 0.66) / 5) * 5,
  );
  const openingOffer = clampMoney(
    Math.max(openingBase, lowballFloor),
    budget,
  );
  const ceilingBase = clampMoney(
    Math.min(budget, round5(askPrice * 0.94)),
    budget,
  );
  const ceilingPrice = Math.max(openingOffer, ceilingBase);
  const targetBase = round5(Math.min(askPrice * 0.82, budget * 0.9));
  const targetPrice = Math.max(
    openingOffer,
    Math.min(ceilingPrice, targetBase),
  );
  return { openingOffer, targetPrice, ceilingPrice };
}

function toPublicListing(data: ReverbListingData): PublicListing {
  const condition = mapCondition(data.conditionName);
  const tags = Array.from(
    new Set([
      ...matchTokens(data.title),
      ...(data.make ? matchTokens(data.make) : []),
      ...(data.model ? matchTokens(data.model) : []),
      ...data.categories.flatMap((category) => matchTokens(category)),
    ]),
  ).slice(0, 16);

  return {
    id: `reverb-${data.id}`,
    title: data.title,
    category: "audio",
    categoryLabel: "Reverb · Music gear",
    price: data.price,
    condition: condition.name,
    conditionRank: condition.rank,
    description:
      data.description ||
      `${data.conditionName} condition listing on Reverb. Item price in ${data.currency}; shipping and tax are extra.`,
    art: "guitar",
    tone: toneFor(data.id),
    location: data.location ?? "Ships from seller",
    distance: 0,
    sellerName: data.shopName,
    sellerRating: data.shopRating ?? 4.5,
    sellerSales: data.shopSales ?? 0,
    listedDays: data.listedDays,
    tags,
    source: "reverb",
    ...(data.url ? { url: data.url } : {}),
    ...(data.photoUrl ? { imageUrl: data.photoUrl } : {}),
    ...(data.shopId ? { shopId: data.shopId } : {}),
    ...(data.conditionName ? { reverbCondition: data.conditionName } : {}),
  };
}

function toAgentError(
  error: unknown,
  fallback = "Reverb did not complete that step.",
): AgentError {
  if (error instanceof AgentError) return error;
  if (error instanceof ReverbError) {
    if (error.status === 401) {
      return new AgentError(
        "Reverb rejected the token. Save a new REVERB_API_TOKEN and try again.",
        409,
      );
    }
    if (error.status === 403) {
      return new AgentError(
        "The Reverb token is missing a permission. Enable public, read_listings, read_offers, write_offers, read_messages and write_messages.",
        403,
      );
    }
    if (error.status === 409) return new AgentError(error.message, 409);
    if (error.status === 400 || error.status === 422) {
      return new AgentError(`Reverb refused that step: ${error.message}`, 400);
    }
    if (error.status === 404) {
      return new AgentError(
        "Reverb could not find that listing or offer. It may have ended or sold.",
        404,
      );
    }
    if (error.status === 429) {
      return new AgentError(
        "Reverb is limiting requests right now. Wait a minute and try again.",
        429,
      );
    }
    return new AgentError(`${fallback} ${error.message}`, 502);
  }
  return new AgentError(fallback, 502);
}

function closeWithoutDeal(
  conv: Conversation,
  systemText: string,
  at: number,
): void {
  conv.thread = conv.thread.filter((message) => !message.pending);
  conv.status = "walked";
  if (conv.live) {
    conv.live.pendingKind = null;
    conv.live.draftCounterAmount = null;
    conv.live.recommendedAction = null;
  }
  conv.thread.push({
    id: rid("msg"),
    from: "system",
    kind: "walkaway",
    text: systemText,
    at,
  });
  conv.updatedAt = at;
}

function closeOtherDrafts(
  mission: Mission,
  chosenId: string,
  at: number,
): void {
  for (const other of mission.conversations) {
    if (other.id === chosenId || other.status !== "draft") continue;
    other.status = "withdrawn";
    other.thread = other.thread.filter((message) => !message.pending);
    if (other.live) {
      other.live.pendingKind = null;
      other.live.draftCounterAmount = null;
      other.live.recommendedAction = null;
    }
    other.thread.push({
      id: rid("msg"),
      from: "system",
      kind: "withdraw",
      text: "Closed — you reached a deal on another Reverb listing.",
      at,
    });
    other.updatedAt = at;
    mission.activity.push({
      id: rid("evt"),
      at,
      type: "withdraw",
      text: `Closed the draft for the ${other.listing.title} after your Reverb deal.`,
      conversationId: other.id,
    });
  }
}

function finalizeReverbMission(mission: Mission, at: number): void {
  if (mission.status !== "negotiating") return;
  const deals = mission.conversations
    .filter((conv) => conv.status === "deal")
    .sort(
      (a, b) =>
        (a.agreedPrice ?? Number.MAX_SAFE_INTEGER) -
        (b.agreedPrice ?? Number.MAX_SAFE_INTEGER),
    );
  if (deals.length > 0) {
    const best = deals[0];
    closeOtherDrafts(mission, best.id, at);
    mission.status = "deal_ready";
    mission.recommendedConversationId = best.id;
    mission.updatedAt = at;
    return;
  }
  const activeStatuses = new Set(["draft", "awaiting", "countered", "active"]);
  if (!mission.conversations.some((conv) => activeStatuses.has(conv.status))) {
    mission.status = "no_deal";
    mission.recommendedConversationId = null;
    mission.activity.push({
      id: rid("evt"),
      at,
      type: "walkaway",
      text: `No live Reverb deal this time. All offers for “${mission.brief.item}” ended without a deal.`,
    });
    mission.updatedAt = at;
  }
}

// ---------------------------------------------------------------------------
// Reverb search plan: built-in fallback + AI plan, merged into one plan
// ---------------------------------------------------------------------------

interface PlanCondition {
  condition: string | null;
  orBetter: boolean;
  usedOnly: boolean;
}

interface FallbackPlan {
  query: string;
  category: string | null;
  subcategory: string | null;
  make: string | null;
  condition: PlanCondition;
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

interface ResolvedReverbPlan {
  query: string;
  item: string | null;
  category: string | null;
  categoryName: string | null;
  subcategory: string | null;
  subcategoryName: string | null;
  categoryUuid: string | null;
  make: string | null;
  condition: string | null;
  conditionOrBetter: boolean;
  usedOnly: boolean;
  /** Reverb condition slugs to search in parallel. Empty means any condition. */
  conditions: string[];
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
  aiUsed: boolean;
}

const FALLBACK_FLAG_PATTERNS = {
  freeShipping:
    /\b(?:free (?:2[- ]day )?(?:shipping|delivery)|ships? free|free postage|no shipping (?:costs?|fees?|charges?))\b/i,
  paymentPlans:
    /\b(?:monthly payments?|payment plans?|financ(?:e|ing)|installments?|affirm|klarna|afterpay)\b/i,
  localPickup:
    /\b(?:local pick[- ]?up|pick ?up locally|pick (?:it )?up in person|collect in person|collection in person|in[- ]person pick[- ]?up)\b/i,
  preferredSeller:
    /\b(?:preferred sellers?|top[- ]rated sellers?|top sellers?|trusted sellers?|reputable sellers?|highly rated sellers?|best[- ]rated sellers?)\b/i,
};

const FALLBACK_EXCLUDE_IGNORE = new Set([
  "case", "cases", "bag", "bags", "box", "boxes", "charger", "chargers",
  "cable", "cables", "string", "strings", "strap", "straps", "cover", "covers",
  "pick", "picks", "stand", "stands", "manual", "manuals", "shipping", "tax",
  "taxes", "fee", "fees", "trade", "trades", "lowball", "lowballs", "spam",
  "thanks", "problem", "problems", "issue", "issues",
]);

/** Built-in condition detector, used when the AI planner is unavailable. */
function detectFallbackCondition(request: string): PlanCondition {
  const text = request.toLowerCase();
  if (/\b(?:new or used|used or new|any condition|any grade)\b/.test(text)) {
    return { condition: null, orBetter: false, usedOnly: false };
  }
  const usedMention = conditionEvidence(request, "used");
  const onlyPhrase = /\b(?:only|exactly)\b/.test(text);
  if (conditionEvidence(request, "non-functioning")) {
    return { condition: "non-functioning", orBetter: false, usedOnly: false };
  }
  if (conditionEvidence(request, "b-stock")) {
    return { condition: "b-stock", orBetter: false, usedOnly: false };
  }
  for (const slug of REVERB_GRADE_ORDER) {
    if (conditionEvidence(request, slug)) {
      return { condition: slug, orBetter: !onlyPhrase, usedOnly: usedMention };
    }
  }
  if (usedMention) return { condition: "used", orBetter: false, usedOnly: false };
  if (conditionEvidence(request, "new")) {
    return { condition: "new", orBetter: false, usedOnly: false };
  }
  return { condition: null, orBetter: false, usedOnly: false };
}

/** Built-in year / decade detector for the fallback plan. */
function detectFallbackYears(request: string): { min: number | null; max: number | null } {
  const text = request.toLowerCase();
  const inRange = (year: number) => year >= 1900 && year <= 2035;
  const range =
    /\bbetween\s+((?:19|20)\d{2})\s+and\s+((?:19|20)\d{2})\b/.exec(text) ??
    /\b((?:19|20)\d{2})\s*(?:-|–|to|through)\s*((?:19|20)\d{2})\b/.exec(text);
  if (range) {
    const first = Number(range[1]);
    const second = Number(range[2]);
    if (inRange(first) && inRange(second)) {
      return first <= second
        ? { min: first, max: second }
        : { min: second, max: first };
    }
  }
  const before = /\b(?:pre[- ]?|before|prior to)\s*((?:19|20)\d{2})\b/.exec(text);
  if (before) {
    const year = Number(before[1]);
    if (inRange(year)) return { min: null, max: year - 1 };
  }
  const after = /\b(?:post[- ]?|after|since|newer than)\s*((?:19|20)\d{2})\b/.exec(text);
  if (after) {
    const year = Number(after[1]);
    if (inRange(year)) return { min: year + 1, max: null };
  }
  const newer = /\b((?:19|20)\d{2})\s*(?:or newer|or later|\+|and newer|and up)\b/.exec(
    text,
  );
  if (newer) {
    const year = Number(newer[1]);
    if (inRange(year)) return { min: year, max: null };
  }
  const decadePart = (part: string | undefined, start: number) => {
    if (part === "late") return { min: start + 5, max: start + 9 };
    if (part === "early") return { min: start, max: start + 4 };
    if (part === "mid") return { min: start + 3, max: start + 7 };
    return { min: start, max: start + 9 };
  };
  const fullDecade = /\b(?:(late|early|mid)[- ]?)?((?:19|20)\d0)'?s\b/.exec(text);
  if (fullDecade) {
    const start = Number(fullDecade[2]);
    if (inRange(start)) return decadePart(fullDecade[1], start);
  }
  const shortDecade = /\b(?:(late|early|mid)[- ]?)?['’]?(\d0)'?s\b/.exec(text);
  if (shortDecade) {
    const tens = Number(shortDecade[2]);
    if (tens >= 20 && tens <= 90) {
      const start = [50, 60, 70, 80, 90].includes(tens) || tens === 40
        ? 1900 + tens
        : 2000 + tens;
      return decadePart(shortDecade[1], start);
    }
  }
  const years = Array.from(text.matchAll(/\b((?:19|20)\d{2})\b/g))
    .map((match) => Number(match[1]))
    .filter(inRange);
  if (years.length > 0) {
    return { min: Math.min(...years), max: Math.max(...years) };
  }
  return { min: null, max: null };
}

function detectFallbackPriceMin(request: string, budget: number): number | null {
  const text = request.replace(/,/g, "");
  const match =
    /\b(?:at least|over|above|min(?:imum)?(?: of)?|starting at)\s*\$\s*(\d{2,6})\b/i.exec(text) ??
    /\bbetween\s*\$\s*(\d{2,6})\s*(?:and|to|-)\s*\$\s*(\d{2,6})\b/i.exec(text) ??
    /\$\s?(\d{2,6})\s*(?:\+|or more|and up|and above)\b/i.exec(text);
  if (!match) return null;
  const value = Number(match[1]);
  if (!Number.isFinite(value) || value <= 0 || value >= budget) return null;
  return Math.round(value);
}

function detectFallbackExcludes(request: string): string[] {
  const out: string[] = [];
  for (const match of request.matchAll(
    /\b(?:not|no|never|without|instead of|rather than|don'?t want|do not want)\s+(?:an?\s+|any\s+|the\s+)?([a-z0-9]+)/gi,
  )) {
    const word = match[1].toLowerCase();
    if (FALLBACK_EXCLUDE_IGNORE.has(word)) continue;
    if (!out.includes(word)) out.push(word);
    if (out.length >= 5) break;
  }
  return out;
}

function buildFallbackPlan(input: {
  request: string;
  coreRequest: string;
  fallbackQuery: string;
  budget: number;
}): FallbackPlan {
  const { request, coreRequest, fallbackQuery, budget } = input;
  let category = inferReverbCategory(request);
  if (!category) {
    if (/\belectric guitar\b/.test(fallbackQuery)) category = "electric-guitars";
    else if (/\bacoustic guitar\b/.test(fallbackQuery)) category = "acoustic-guitars";
    else if (/\bbass guitar\b/.test(fallbackQuery)) category = "bass-guitars";
    else if (/\bamp\b|\bamplifier\b/.test(fallbackQuery)) category = "amps";
  }
  let subcategory: string | null = null;
  if (category) {
    const text = request.toLowerCase();
    for (const rule of REVERB_SUBCATEGORY_RULES) {
      if (rule.root === category && rule.pattern.test(text)) {
        subcategory = rule.slug;
        break;
      }
    }
  }
  const years = detectFallbackYears(request);
  return {
    query: fallbackQuery,
    category,
    subcategory,
    make: findBrandInText(coreRequest || request),
    condition: detectFallbackCondition(request),
    yearMin: years.min,
    yearMax: years.max,
    handedness: /\bleft[- ]?(?:hand(?:ed)?|y)\b|\blefty\b|\bsouthpaw\b/i.test(request)
      ? "left"
      : /\bright[- ]?hand(?:ed)?\b/i.test(request)
        ? "right"
        : null,
    freeShipping: FALLBACK_FLAG_PATTERNS.freeShipping.test(request),
    paymentPlans: FALLBACK_FLAG_PATTERNS.paymentPlans.test(request),
    localPickup: FALLBACK_FLAG_PATTERNS.localPickup.test(request),
    preferredSeller: FALLBACK_FLAG_PATTERNS.preferredSeller.test(request),
    priceMin: detectFallbackPriceMin(request, budget),
    country: findLocatedCountry(request),
    shipsTo: findShipsToCountry(request),
    exclude: detectFallbackExcludes(request),
  };
}

async function resolveReverbSearchPlan(input: {
  request: string;
  coreRequest: string;
  budget: number;
  fallbackQuery: string;
}): Promise<ResolvedReverbPlan> {
  const { request, coreRequest, budget, fallbackQuery } = input;
  const fallback = buildFallbackPlan({ request, coreRequest, fallbackQuery, budget });
  const ai = await interpretReverbSearch(request, { budget }).catch(() => null);

  const query = ai?.query ?? fallback.query;
  let category = ai?.category ?? fallback.category;
  let subcategory = ai?.subcategory ?? fallback.subcategory;
  const make = ai?.make ?? fallback.make;
  const condition = ai?.condition
    ? {
        condition: ai.condition,
        orBetter: ai.conditionOrBetter,
        usedOnly: ai.usedOnly,
      }
    : fallback.condition;
  const aiHasYear = ai !== null && (ai.yearMin !== null || ai.yearMax !== null);
  const yearMin = aiHasYear ? ai.yearMin : fallback.yearMin;
  const yearMax = aiHasYear ? ai.yearMax : fallback.yearMax;
  const handedness = ai?.handedness ?? fallback.handedness;
  const freeShipping = (ai?.freeShipping ?? false) || fallback.freeShipping;
  const paymentPlans = (ai?.paymentPlans ?? false) || fallback.paymentPlans;
  const localPickup = (ai?.localPickup ?? false) || fallback.localPickup;
  const preferredSeller = (ai?.preferredSeller ?? false) || fallback.preferredSeller;
  const priceMin = ai?.priceMin ?? fallback.priceMin;
  const country = ai?.country ?? fallback.country;
  const shipsTo = ai?.shipsTo ?? fallback.shipsTo;
  const exclude: string[] = [];
  for (const word of [...(ai?.exclude ?? []), ...fallback.exclude]) {
    const key = word.toLowerCase();
    if (exclude.some((existing) => existing.toLowerCase() === key)) continue;
    if (
      exclude.some(
        (existing) =>
          exclusionMatches(existing, word) && exclusionMatches(word, existing),
      )
    ) {
      continue;
    }
    exclude.push(word);
  }

  let categoryUuid: string | null = null;
  let subcategoryName: string | null = null;
  if (category || subcategory) {
    try {
      const flat = await fetchReverbFlatCategories();
      if (subcategory) {
        const matches = flat.filter(
          (entry) =>
            entry.listable &&
            entry.slug !== entry.rootSlug &&
            entry.slug === subcategory &&
            (!category || entry.rootSlug === category),
        );
        if (matches.length === 1) {
          category = matches[0].rootSlug;
          categoryUuid = matches[0].uuid;
          subcategory = matches[0].slug;
          subcategoryName = matches[0].name;
        } else {
          subcategory = null;
        }
      }
    } catch {
      subcategory = null;
    }
  }

  return {
    query,
    item: ai?.item ?? null,
    category,
    categoryName: reverbCategoryName(category),
    subcategory,
    subcategoryName,
    categoryUuid,
    make,
    condition: condition.condition,
    conditionOrBetter: condition.orBetter,
    usedOnly: condition.usedOnly,
    conditions: conditionQuerySlugs(
      condition.condition,
      condition.orBetter,
      condition.usedOnly,
    ),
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
    aiUsed: ai !== null,
  };
}

function yearsSummaryLabel(min: number | null, max: number | null): string | null {
  if (min !== null && max !== null) {
    return min === max ? String(min) : `${min}–${max}`;
  }
  if (min !== null) return `${min} and newer`;
  if (max !== null) return `Before ${max + 1}`;
  return null;
}

interface SearchStage {
  filters: ReverbListingFilters;
  conditions: string[];
  /** Cumulative, user-facing names of the filters dropped by this stage. */
  relaxedLabels: string[];
}

/**
 * Ordered fallback stages used only when every filter together returns no
 * usable listing. Deal extras go first, then condition, years, subcategory,
 * brand, category and a minimum price. Budget, handedness and exclusions are
 * never relaxed.
 */
function filterRelaxationStages(
  plan: ResolvedReverbPlan,
  base: ReverbListingFilters,
): SearchStage[] {
  const stages: SearchStage[] = [];
  const relaxed: string[] = [];
  let filters: ReverbListingFilters = { ...base };
  let conditions = plan.conditions;
  const push = () => {
    stages.push({ filters, conditions, relaxedLabels: [...relaxed] });
  };
  const dealLabels: string[] = [];
  if (filters.freeShipping) dealLabels.push("free shipping");
  if (filters.paymentPlans) dealLabels.push("monthly payments");
  if (filters.preferredSeller) dealLabels.push("preferred sellers");
  if (filters.localPickup) dealLabels.push("local pickup");
  if (filters.shipsTo) {
    dealLabels.push(`ships to ${countryName(filters.shipsTo) ?? filters.shipsTo}`);
  }
  if (filters.itemCountry) {
    dealLabels.push(`ships from ${countryName(filters.itemCountry) ?? filters.itemCountry}`);
  }
  if (dealLabels.length > 0) {
    filters = {
      ...filters,
      freeShipping: false,
      paymentPlans: false,
      preferredSeller: false,
      localPickup: false,
      shipsTo: null,
      itemCountry: null,
    };
    relaxed.push(...dealLabels);
    push();
  }
  if (conditions.length > 0 && plan.condition) {
    conditions = [];
    const label = conditionFilterLabel(
      plan.condition,
      plan.conditionOrBetter,
      plan.usedOnly,
    );
    relaxed.push(`condition: ${label ?? plan.condition}`);
    push();
  }
  if (filters.yearMin != null || filters.yearMax != null) {
    const label = yearsSummaryLabel(
      filters.yearMin ?? null,
      filters.yearMax ?? null,
    );
    filters = { ...filters, yearMin: null, yearMax: null };
    relaxed.push(`years: ${label ?? "year range"}`);
    push();
  }
  if (filters.categoryUuid && plan.category) {
    filters = { ...filters, categoryUuid: null, productType: plan.category };
    relaxed.push(`subcategory: ${plan.subcategoryName ?? "narrow category"}`);
    push();
  }
  if (filters.make) {
    const brand = filters.make;
    filters = { ...filters, make: null };
    relaxed.push(`brand: ${brand}`);
    push();
  }
  if (filters.productType) {
    const category = plan.categoryName ?? filters.productType;
    filters = { ...filters, productType: null };
    relaxed.push(`category: ${category}`);
    push();
  }
  if (filters.priceMin != null) {
    const minimum = money(filters.priceMin);
    filters = { ...filters, priceMin: null };
    relaxed.push(`minimum price: ${minimum}`);
    push();
  }
  return stages;
}

function buildFilterSummary(
  plan: ResolvedReverbPlan,
  extraDetails: string[],
  applied: { filters: ReverbListingFilters; conditions: string[] },
  relaxedLabels: string[],
): SearchFiltersSummary {
  const summary: SearchFiltersSummary = {};
  const { filters, conditions } = applied;
  const categoryText = filters.categoryUuid
    ? plan.categoryName && plan.subcategoryName
      ? `${plan.categoryName} · ${plan.subcategoryName}`
      : (plan.categoryName ?? plan.subcategoryName)
    : filters.productType
      ? plan.categoryName
      : null;
  if (categoryText) summary.category = categoryText;
  if (filters.make) summary.make = filters.make;
  if (conditions.length > 0) {
    const conditionText = conditionFilterLabel(
      plan.condition,
      plan.conditionOrBetter,
      plan.usedOnly,
    );
    if (conditionText) summary.condition = conditionText;
  }
  const yearsText = yearsSummaryLabel(
    filters.yearMin ?? null,
    filters.yearMax ?? null,
  );
  if (yearsText) summary.years = yearsText;
  if (plan.handedness === "left") summary.handedness = "Left-handed";
  else if (plan.handedness === "right") summary.handedness = "Right-handed";
  const location: string[] = [];
  if (filters.itemCountry) {
    location.push(`Ships from ${countryName(filters.itemCountry) ?? filters.itemCountry}`);
  }
  if (filters.shipsTo) {
    location.push(`Ships to ${countryName(filters.shipsTo) ?? filters.shipsTo}`);
  }
  if (location.length > 0) summary.location = location.join(" · ");
  if (filters.priceMin != null) summary.price = `Over ${money(filters.priceMin)}`;
  const extras: string[] = [];
  if (filters.freeShipping) extras.push("Free shipping");
  if (filters.paymentPlans) extras.push("Monthly payments OK");
  if (filters.localPickup) extras.push("Local pickup");
  if (filters.preferredSeller) extras.push("Preferred sellers");
  if (extras.length > 0) summary.extras = extras;
  if (plan.exclude.length > 0) summary.exclude = plan.exclude;
  if (extraDetails.length > 0) summary.ranking = extraDetails;
  if (relaxedLabels.length > 0) summary.relaxed = relaxedLabels;
  return summary;
}

function filterSummaryLabels(summary: SearchFiltersSummary): string[] {
  const labels: string[] = [];
  if (summary.category) labels.push(summary.category);
  if (summary.make) labels.push(summary.make);
  if (summary.condition) labels.push(summary.condition);
  if (summary.years) labels.push(summary.years);
  if (summary.handedness) labels.push(summary.handedness);
  if (summary.location) labels.push(summary.location);
  if (summary.price) labels.push(summary.price);
  if (summary.extras) labels.push(...summary.extras);
  if (summary.exclude) {
    labels.push(...summary.exclude.map((word) => `No ${word}`));
  }
  return labels;
}

interface CollectedListings {
  listings: ReverbListingData[];
  succeeded: number;
}

/**
 * Runs one Reverb search per condition slug in parallel (Reverb takes a
 * single condition per call). Refused filter values fall back to the same
 * keywords without filters so one bad value never breaks the search.
 */
async function collectReverbListings(input: {
  query: string;
  priceMax: number;
  filters: ReverbListingFilters;
  conditionSlugs: string[];
  pages: number;
}): Promise<CollectedListings> {
  const { query, priceMax, filters, conditionSlugs } = input;
  const slugs: Array<string | null> =
    conditionSlugs.length > 0 ? conditionSlugs : [null];
  const tasks = slugs.map(async (condition) => {
    const pageFilters: ReverbListingFilters = { ...filters, condition };
    try {
      return await searchReverbListings({
        query,
        priceMax,
        perPage: 50,
        pages: input.pages,
        filters: pageFilters,
      });
    } catch (error) {
      if (error instanceof ReverbError && (error.status === 400 || error.status === 422)) {
        return searchReverbListings({
          query,
          priceMax,
          perPage: 50,
          pages: input.pages,
          filters: condition ? { condition } : {},
        });
      }
      throw error;
    }
  });
  const settled = await Promise.allSettled(tasks);
  const fulfilled = settled.filter(
    (
      result,
    ): result is PromiseFulfilledResult<{
      total: number;
      listings: ReverbListingData[];
    }> => result.status === "fulfilled",
  );
  if (fulfilled.length === 0) {
    const first = settled[0];
    if (first && first.status === "rejected") throw first.reason;
    throw new ReverbError("Haggle could not search Reverb right now.", 502);
  }
  const seen = new Set<number>();
  const listings: ReverbListingData[] = [];
  for (const result of fulfilled) {
    for (const listing of result.value.listings) {
      if (seen.has(listing.id)) continue;
      seen.add(listing.id);
      listings.push(listing);
    }
  }
  return { listings, succeeded: fulfilled.length };
}

function pagesPerConditionQuery(conditionCount: number): number {
  if (conditionCount >= 4) return 1;
  if (conditionCount >= 2) return 2;
  return 3;
}

function preliminaryListingScore(
  listing: ReverbListingData,
  intent: ReverbSearchIntent,
  budget: number,
): number {
  const relevance = listingRelevance(listing, intent);
  const value = ((budget - listing.price) / Math.max(1, budget)) * 2;
  const freshness = listing.listedDays <= 14 ? 0.4 : 0;
  return relevance + value + freshness;
}

function detailListingScore(
  listing: ReverbListingData,
  intent: ReverbSearchIntent,
  plan: ResolvedReverbPlan,
  budget: number,
): number {
  const pricing = pricePlan(listing.price, budget);
  const relevance = listingRelevance(listing, intent);
  const fields = listingFields(listing);
  let score = relevance * 2.1 + (listing.shopRating ?? 4.5) * 1.1;
  score += Math.min(0.5, Math.log10((listing.shopSales ?? 0) + 1) * 0.15);
  const actualSlug =
    normalizeReverbCondition(listing.conditionSlug) ?? listing.conditionSlug;
  if (plan.condition) {
    const requested = reverbCondition(plan.condition);
    const actual = reverbCondition(actualSlug);
    if (requested && requested.kind === "grade") {
      if (actualSlug === requested.slug) {
        // Exact grade requested: this listing is the best condition fit.
        score += plan.conditionOrBetter ? 2.0 : 2.6;
      } else if (plan.conditionOrBetter) {
        const actualRank =
          reverbConditionRank(actualSlug) ??
          mapCondition(listing.conditionName).rank + 2;
        if (actualRank >= requested.rank) {
          score += 1.2 + Math.min(0.8, (actualRank - requested.rank) * 0.2);
        }
      }
    } else if (actualSlug === plan.condition) {
      score += 1.2;
    } else if (requested?.kind === "used" && actual?.kind === "grade") {
      score += 1.0;
    }
  }
  score += Math.min(3, ((budget - pricing.openingOffer) / Math.max(1, budget)) * 4);
  // Extra details ("hard case"), style words and years lift matching listings.
  for (const word of intent.soft) {
    if (hasKeyword(fields.title, word, intent)) score += 0.7;
    else if (hasKeyword(fields.full, word, intent)) score += 0.25;
  }
  if (plan.yearMin !== null || plan.yearMax !== null) {
    if (/\b(?:19|20)\d{2}\b/.test(`${listing.year ?? ""} ${fields.title}`)) {
      score += 0.2;
    }
  }
  if (listing.listedDays <= 14) score += 0.4;
  else if (listing.listedDays > 120) score -= 0.4;
  return score;
}

function buildPickReason(input: {
  listing: ReverbListingData;
  strict: boolean;
  intent: ReverbSearchIntent;
  budget: number;
}): string {
  const { listing, strict, intent, budget } = input;
  const parts: string[] = [strict ? "Exact match" : "Close match"];
  const conditionLabel =
    reverbConditionLabel(listing.conditionSlug) ?? listing.conditionName.trim();
  if (conditionLabel) parts.push(`${conditionLabel} condition`);
  const under = Math.round(budget - listing.price);
  if (under > 0) parts.push(`${money(under)} under budget`);
  if (listing.shopRating !== null && listing.shopRating >= 4.5) {
    parts.push(
      `${listing.shopRating.toFixed(1)}-star shop${
        listing.shopSales ? ` · ${listing.shopSales} sales` : ""
      }`,
    );
  }
  const fields = listingFields(listing);
  const hit = intent.soft.find(
    (word) =>
      /^[a-z]{3,}$/.test(word) && hasKeyword(fields.title, word, intent),
  );
  if (hit) parts.push(`has ${hit}`);
  return parts.join(" · ");
}

// ---------------------------------------------------------------------------
// Create a Reverb mission: extract filters, show every match, suggest 4 picks
// ---------------------------------------------------------------------------

export async function createReverbMission(
  request: string,
  budget: number,
): Promise<Mission> {
  const cleanRequest = request.trim().replace(/\s+/g, " ").slice(0, 500);
  const brief: Brief = parseRequest(cleanRequest, budget);
  const now = Date.now();
  const missionId = rid("m");
  const { engine, model } = engineInfo();
  const config = getReverbConfig();
  // Without a Reverb token, Haggle still reads real public listings and runs
  // the negotiation as a private practice chat. Nothing is sent to Reverb.
  const simulated = !config.token;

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
    mode: "reverb" as const,
    simulated,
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

  // Keep the actual product words as required filters. Words from "with ..."
  // and after a full stop are optional details that only lift the ranking.
  // Decades ("1960s", "60s") and parser-built joins like "sg1960s" are
  // handled by the year filter, never by keywords.
  const isNoiseKeyword = (keyword: string) =>
    FILTER_NOISE_WORDS.has(keyword) ||
    /^\d{2,4}s$/.test(keyword) ||
    /^[a-z][a-z0-9-]*(?:\d{2}|\d{4})s$/.test(keyword);
  const keywordsBase = removeNegatedKeywords(cleanRequest, brief.keywords).filter(
    (keyword) => !isNoiseKeyword(keyword),
  );
  const extraDetailsBase = extractExtraDetailWords(cleanRequest, keywordsBase);
  const identityBase = keywordsBase.filter(
    (keyword) => !extraDetailsBase.includes(keyword),
  );
  const hasGearNoun = identityBase.some((keyword) => hasOwn(NOUN_FAMILIES, keyword));
  const styleBase =
    hasGearNoun && !STYLE_MODEL_PHRASE_RE.test(cleanRequest)
      ? identityBase.filter((keyword) => STYLE_WORDS.has(keyword))
      : [];
  const requiredBase = identityBase.filter(
    (keyword) => !styleBase.includes(keyword),
  );
  const coreRequest = requestCore(cleanRequest) || cleanRequest;
  const numbers = extractRequestNumbers(coreRequest, keywordsBase);
  const fallbackCategoryHint = inferReverbCategory(cleanRequest);
  const fallbackQueryWords = Array.from(
    new Set([...requiredBase, ...numbers.modelNumbers]),
  );
  const fallbackQuery =
    (fallbackCategoryHint === "accessories" || fallbackCategoryHint === "parts"
      ? fallbackQueryWords.join(" ").trim()
      : buildReverbQuery(fallbackQueryWords)) ||
    cleanRequest.replace(/[^\w\s-]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);

  // One plan from the shopper's words: filters first, built-in fallback and
  // the AI planner merged, so every Reverb search uses the best inputs.
  const plan = await resolveReverbSearchPlan({
    request: cleanRequest,
    coreRequest,
    budget,
    fallbackQuery,
  });

  const accessoryMode =
    plan.category === "accessories" || plan.category === "parts";
  // On a gear request, accessory words ("hard case", "cable") are extras:
  // they lift listings in the ranking but never block an exact match.
  const accessoryDetailKeywords = accessoryMode
    ? []
    : identityBase.filter((keyword) => EXTRA_DETAIL_KEYWORDS.has(keyword));
  const allExtraDetailsBase = Array.from(
    new Set([...extraDetailsBase, ...accessoryDetailKeywords]),
  );
  const isExcludedKeyword = (keyword: string) =>
    plan.exclude.some((excluded) => exclusionMatches(keyword, excluded));
  const extraDetails = allExtraDetailsBase.filter(
    (keyword) => !isExcludedKeyword(keyword),
  );
  const styleWords = styleBase.filter((keyword) => !isExcludedKeyword(keyword));
  const requiredKeywords = requiredBase.filter(
    (keyword) =>
      !isExcludedKeyword(keyword) && !allExtraDetailsBase.includes(keyword),
  );
  const intent = buildIntent(
    requiredKeywords,
    [...numbers.years, ...extraDetails, ...styleWords],
    numbers.modelNumbers,
  );
  if (accessoryMode) intent.asksAccessory = true;
  if (
    plan.category === "keyboards-and-synths" &&
    plan.subcategory === "drum-machines"
  ) {
    intent.requestedFamilies = new Set(["synth"]);
  }

  let query = plan.query;
  const itemName =
    plan.item ??
    fallbackItemName(
      identityBase.filter(
        (keyword) =>
          !isExcludedKeyword(keyword) && !allExtraDetailsBase.includes(keyword),
      ),
      numbers,
    );
  if (itemName) {
    brief.item = itemName;
    const conditionText =
      conditionFilterLabel(plan.condition, plan.conditionOrBetter, plan.usedOnly) ??
      (brief.condition ? `${brief.condition} condition or better` : "Any condition");
    brief.summary = `${brief.item} · ${conditionText} · up to ${brief.budget.toLocaleString("en-US")}`;
  }

  const baseFilters: ReverbListingFilters = {
    productType: plan.category,
    categoryUuid: plan.categoryUuid,
    make: plan.make,
    yearMin: plan.yearMin,
    yearMax: plan.yearMax,
    priceMin: plan.priceMin,
    localPickup: plan.localPickup,
    freeShipping: plan.freeShipping,
    paymentPlans: plan.paymentPlans,
    preferredSeller: plan.preferredSeller,
    itemCountry: plan.country,
    shipsTo: plan.shipsTo,
  };

  const isOfferableListing = (listing: ReverbListingData): boolean => {
    if (!listing.offersEnabled || listing.auction) return false;
    if (listing.currency !== "USD") return false;
    if (!(listing.price > 0) || listing.price > budget) return false;
    if (listing.stateSlug && listing.stateSlug !== "live") return false;
    return true;
  };

  // Handedness and exclusions are checked locally because Reverb's public API
  // has no reliable parameter for them (left-handed is handled in the query).
  const matchesPlanLocally = (listing: ReverbListingData): boolean => {
    const core = `${listing.title} ${listing.make ?? ""} ${listing.model ?? ""}`;
    if (plan.handedness === "left") {
      if (!/\bleft[- ]?(?:hand(?:ed)?|y)\b|\blefty\b/i.test(`${core} ${listing.description}`)) {
        return false;
      }
    } else if (
      plan.handedness === "right" &&
      /\bleft[- ]?(?:hand(?:ed)?|y)\b|\blefty\b/i.test(core)
    ) {
      return false;
    }
    if (
      plan.exclude.length > 0 &&
      plan.exclude.some((excluded) => exclusionMatches(core, excluded))
    ) {
      return false;
    }
    return true;
  };

  const stageHasCategory = (filters: ReverbListingFilters) =>
    Boolean(filters.categoryUuid || filters.productType);
  const filterOfferableGear = (
    listings: ReverbListingData[],
    categoryFiltered: boolean,
  ) =>
    listings
      .filter(isOfferableListing)
      .filter(
        (listing) =>
          matchesPlanLocally(listing) &&
          !isNonGearListing(listing, intent) &&
          (categoryFiltered || fitsFamilies(listing, intent)),
      );

  const matchLevelFor = (listing: ReverbListingData): MatchLevel => {
    if (!accessoryMode) return matchLevel(listing, intent);
    const fields = listingFields(listing);
    return intent.keywords.some((keyword) => hasKeyword(fields.core, keyword, intent))
      ? "strict"
      : "none";
  };
  const missingFor = (listing: ReverbListingData): string[] =>
    accessoryMode ? [] : missingRequired(listing, intent);

  const classify = (listings: ReverbListingData[], categoryFiltered: boolean) => {
    const gear = filterOfferableGear(listings, categoryFiltered);
    const strict = gear.filter((listing) => matchLevelFor(listing) === "strict");
    const valid =
      strict.length > 0
        ? strict
        : gear.filter((listing) => matchLevelFor(listing) !== "none");
    return { strict, valid };
  };

  const initialStage: SearchStage = {
    filters: baseFilters,
    conditions: plan.conditions,
    relaxedLabels: [],
  };
  let activeStage = initialStage;
  let activeCategoryFiltered = stageHasCategory(initialStage.filters);
  let collected: CollectedListings;
  try {
    collected = await collectReverbListings({
      query,
      priceMax: budget,
      filters: activeStage.filters,
      conditionSlugs: activeStage.conditions,
      pages: pagesPerConditionQuery(activeStage.conditions.length),
    });
  } catch (error) {
    throw toAgentError(error, "Haggle could not search Reverb right now.");
  }
  let graded = classify(collected.listings, activeCategoryFiltered);
  let broadenedFrom: string | null = null;

  // No exact match in the first result set: try a wider query with only the
  // brand, model and gear type. Close matches from both searches are merged.
  if (graded.strict.length === 0) {
    const broadQuery = buildBroadReverbQuery(requiredKeywords, numbers);
    if (broadQuery && broadQuery.toLowerCase() !== query.toLowerCase()) {
      let broadCollected: CollectedListings | null = null;
      try {
        broadCollected = await collectReverbListings({
          query: broadQuery,
          priceMax: budget,
          filters: activeStage.filters,
          conditionSlugs: activeStage.conditions,
          pages: pagesPerConditionQuery(activeStage.conditions.length),
        });
      } catch {
        broadCollected = null;
      }
      if (broadCollected) {
        broadenedFrom = query;
        query = broadQuery;
        const broadGraded = classify(broadCollected.listings, activeCategoryFiltered);
        if (broadGraded.strict.length > 0) {
          graded = broadGraded;
        } else {
          const merged = new Map<number, ReverbListingData>();
          for (const listing of [...graded.valid, ...broadGraded.valid]) {
            if (!merged.has(listing.id)) merged.set(listing.id, listing);
          }
          graded = { strict: [], valid: Array.from(merged.values()) };
        }
      }
    }
  }

  // No usable results with every filter: relax optional filters one group at
  // a time (deal extras, condition, years, subcategory, brand, category) and
  // keep the shopper's hard limits (budget, handedness, exclusions).
  if (graded.valid.length === 0) {
    for (const stage of filterRelaxationStages(plan, baseFilters)) {
      let stageCollected: CollectedListings | null = null;
      try {
        stageCollected = await collectReverbListings({
          query,
          priceMax: budget,
          filters: stage.filters,
          conditionSlugs: stage.conditions,
          pages: pagesPerConditionQuery(stage.conditions.length),
        });
      } catch {
        stageCollected = null;
      }
      if (!stageCollected) continue;
      const stageCategoryFiltered = stageHasCategory(stage.filters);
      const stageGraded = classify(stageCollected.listings, stageCategoryFiltered);
      if (stageGraded.valid.length > 0) {
        activeStage = stage;
        activeCategoryFiltered = stageCategoryFiltered;
        graded = stageGraded;
        break;
      }
    }
  }
  const relaxedCondition =
    Boolean(plan.condition) && activeStage.conditions.length === 0;
  const relaxedLabels = activeStage.relaxedLabels;
  const filterSummary = buildFilterSummary(
    plan,
    extraDetails,
    { filters: activeStage.filters, conditions: activeStage.conditions },
    relaxedLabels,
  );
  const filterLabels = filterSummaryLabels(filterSummary);
  const filterPhrase =
    filterLabels.length > 0 ? ` with ${filterLabels.join(" · ")}` : "";
  const noDealMission = (finalQuery: string): Mission => {
    const noneFeedback: SearchFeedback = {
      query: finalQuery,
      requested: brief.item,
      level: "none",
      exactCount: 0,
      closeCount: 0,
      suggestedCount: 0,
      missing: [],
      shownCount: 0,
      totalCount: 0,
      filters: filterSummary,
      aiUsed: plan.aiUsed,
      note: `No Reverb listings with offers matched “${brief.item}” under ${money(budget)}.`,
    };
    addInitialActivity(
      "search",
      broadenedFrom
        ? `Searched Reverb listings for “${broadenedFrom}” under ${money(budget)} — no exact fit. Broadened to “${finalQuery}”${filterPhrase} — no listings with offers matched.`
        : `Searched Reverb listings for “${finalQuery || brief.item}” under ${money(budget)}${filterPhrase} — no listings with offers matched.`,
    );
    if (filterLabels.length > 0) {
      addInitialActivity("filter", `Filters from your words: ${filterLabels.join(" · ")}.`);
    }
    if (extraDetails.length > 0) {
      addInitialActivity(
        "info",
        `Extra details noted for ranking: ${extraDetails.join(", ")}.`,
      );
    }
    addInitialActivity(
      "info",
      "Reverb covers music gear only. Prices are item prices in USD; shipping and tax are extra.",
    );
    addInitialActivity(
      "info",
      "Try a broader item name, a higher budget, or add more details in Search again.",
    );
    return {
      ...baseMission,
      status: "no_deal",
      search: noneFeedback,
      matchesCount: 0,
      conversations: [],
      activity,
      updatedAt: now + initialOffset,
    };
  };

  let pool = graded.valid;
  if (pool.length === 0) return noDealMission(query);

  // Enrich the strongest candidates with full listing details (description,
  // live price, shop history), then rank every match.
  const preliminary = pool
    .map((listing) => ({
      listing,
      prelim: preliminaryListingScore(listing, intent, budget),
    }))
    .sort((a, b) => b.prelim - a.prelim)
    .slice(0, 12)
    .map((item) => item.listing);
  const enriched = await Promise.all(
    preliminary.map(async (listing) => {
      const detail = await fetchReverbListingDetail(listing).catch(() => listing);
      return detail ?? listing;
    }),
  );
  const enrichedById = new Map(enriched.map((listing) => [listing.id, listing]));
  const finalPool = pool
    .map((listing) => enrichedById.get(listing.id) ?? listing)
    .filter(isOfferableListing)
    .filter(
      (listing) =>
        matchesPlanLocally(listing) &&
        !isNonGearListing(listing, intent) &&
        (activeCategoryFiltered || fitsFamilies(listing, intent)) &&
        matchLevelFor(listing) !== "none",
    );

  const rankedAll = finalPool
    .map((listing) => ({
      listing,
      score: detailListingScore(listing, intent, plan, budget),
      missing: missingFor(listing),
    }))
    .sort(
      (a, b) =>
        b.score - a.score ||
        a.listing.price - b.listing.price ||
        a.listing.id - b.listing.id,
    );
  if (rankedAll.length === 0) return noDealMission(query);

  const matchCount = rankedAll.length;
  const exactCount = rankedAll.filter((item) => item.missing.length === 0).length;
  const usingCloseMatches = exactCount === 0;

  // Show every possible match (best 36 ranked) and mark the 4 best picks
  // from different shops as suggestions. Negotiation starts only on approval.
  const shownWindow = rankedAll.slice(0, 36);
  const chosen: typeof rankedAll = [];
  const usedShops = new Set<string>();
  for (const item of shownWindow) {
    const shopKey = (
      item.listing.shopId ??
      item.listing.shopSlug ??
      item.listing.shopName
    ).toLowerCase();
    if (usedShops.has(shopKey)) continue;
    usedShops.add(shopKey);
    chosen.push(item);
    if (chosen.length === 4) break;
  }
  if (chosen.length < 4) {
    const chosenIds = new Set(chosen.map((item) => item.listing.id));
    for (const item of shownWindow) {
      if (chosenIds.has(item.listing.id)) continue;
      chosen.push(item);
      chosenIds.add(item.listing.id);
      if (chosen.length === 4) break;
    }
  }
  const suggestedRank = new Map<number, number>();
  chosen.forEach((item, index) => suggestedRank.set(item.listing.id, index + 1));

  const results: SearchResult[] = shownWindow.map((item) => {
    const listing = item.listing;
    const pricing = pricePlan(listing.price, budget);
    const publicListing = toPublicListing(listing);
    const rank = suggestedRank.get(listing.id) ?? null;
    const missing = item.missing;
    return {
      listing: publicListing,
      score: Number(item.score.toFixed(2)),
      suggested: rank !== null,
      suggestedRank: rank,
      reason: buildPickReason({
        listing,
        strict: missing.length === 0,
        intent,
        budget,
      }),
      ...(missing.length > 0
        ? { matchNote: closeMatchNote(missing), matchMissing: missing }
        : {}),
      openingOffer: pricing.openingOffer,
      targetPrice: pricing.targetPrice,
      ceilingPrice: pricing.ceilingPrice,
      source: listing,
    };
  });

  addInitialActivity(
    "search",
    broadenedFrom
      ? `Searched Reverb listings for “${broadenedFrom}” under ${money(budget)} — no exact fit. Broadened to “${query}”${filterPhrase} — ${matchCount} matching ${matchCount === 1 ? "listing allows" : "listings allow"} offers.`
      : `Searched Reverb listings for “${query || brief.item}” under ${money(budget)}${filterPhrase} — ${matchCount} matching ${matchCount === 1 ? "listing allows" : "listings allow"} offers.`,
  );
  if (filterLabels.length > 0) {
    addInitialActivity("filter", `Filters from your words: ${filterLabels.join(" · ")}.`);
  }
  if (relaxedLabels.length > 0) {
    addInitialActivity(
      "filter",
      `Some filters had no matches, so I relaxed: ${relaxedLabels.join(", ")}.`,
    );
  }
  if (extraDetails.length > 0) {
    addInitialActivity(
      "filter",
      `Extra details rank the results: ${extraDetails.join(", ")}.`,
    );
  }
  if (usingCloseMatches) {
    addInitialActivity(
      "filter",
      `No exact match for “${brief.item}” with offers under ${money(budget)}. Showing close matches instead — check the missing details marked on each listing.`,
    );
  }
  addInitialActivity(
    "info",
    "Reverb prices are item prices in USD. Shipping and tax are extra.",
  );
  if (simulated) {
    addInitialActivity(
      "info",
      "Reverb practice: listings are real, but this chat is simulated with AI. Nothing is sent to Reverb and nothing is bought.",
    );
  } else {
    addInitialActivity(
      "info",
      "Live offers are binding if the seller accepts. Haggle drafts first; you confirm every offer.",
    );
  }

  const shortlistMissing = Array.from(
    new Set(chosen.flatMap((item) => item.missing)),
  );
  const shownCount = results.length;
  const searchFeedback: SearchFeedback = {
    query,
    requested: brief.item,
    level: usingCloseMatches || relaxedLabels.length > 0 ? "close" : "exact",
    exactCount,
    closeCount: matchCount,
    suggestedCount: chosen.length,
    missing: shortlistMissing,
    note: usingCloseMatches
      ? `No exact match for “${brief.item}” with offers under ${money(budget)}. Showing ${shownCount} close ${shownCount === 1 ? "match" : "matches"} — check each missing detail before you approve.${
          relaxedLabels.length > 0
            ? ` Filters relaxed: ${relaxedLabels.join(", ")}.`
            : ""
        }`
      : relaxedLabels.length > 0
        ? `Found ${matchCount} matching Reverb ${matchCount === 1 ? "listing" : "listings"} for “${brief.item}”. Some filters had no matches, so they were relaxed: ${relaxedLabels.join(", ")}.`
        : `Found ${matchCount} matching Reverb ${matchCount === 1 ? "listing" : "listings"} for “${brief.item}”. The top ${chosen.length} ${chosen.length === 1 ? "pick is" : "picks are"} suggested for you.`,
    shownCount,
    totalCount: matchCount,
    filters: filterSummary,
    ...(relaxedCondition ? { relaxedCondition: true } : {}),
    aiUsed: plan.aiUsed,
  };

  addInitialActivity(
    "shortlist",
    `Marked the top ${chosen.length} of ${matchCount} matches as best picks by item fit, condition, price and shop history. Approve them to start negotiating.`,
  );

  return {
    ...baseMission,
    status: "results_ready",
    search: searchFeedback,
    matchesCount: matchCount,
    results,
    suggestedIds: chosen.map((item) => `reverb-${item.listing.id}`),
    conversations: [],
    activity,
    updatedAt: now + initialOffset,
  };
}

/**
 * Starts negotiating for the Reverb listings the user approved from the
 * results board (1 to 4 picks). Practice missions open chats right away;
 * live missions draft the opening offers for the user to send.
 */
export async function startReverbNegotiation(
  mission: Mission,
  listingIds: string[],
): Promise<Mission> {
  if (mission.mode !== "reverb") {
    throw new AgentError("Only Reverb missions can start negotiation from picks.", 400);
  }
  if (mission.status !== "results_ready") {
    throw new AgentError(
      mission.status === "negotiating"
        ? "Negotiation has already started for this mission."
        : "This mission is not waiting for picks.",
      409,
    );
  }
  const results = mission.results ?? [];
  if (results.length === 0) {
    throw new AgentError(
      "No listings are stored for this mission. Run the search again.",
      409,
    );
  }
  const wanted = new Set(listingIds.map((id) => id.trim()).filter(Boolean));
  if (wanted.size === 0) {
    throw new AgentError("Choose at least one listing to negotiate.", 400);
  }
  if (wanted.size > 4) {
    throw new AgentError("Choose up to 4 listings to negotiate.", 400);
  }
  const picked = results.filter((result) => wanted.has(result.listing.id));
  const foundIds = new Set(picked.map((result) => result.listing.id));
  const unknown = Array.from(wanted).filter((id) => !foundIds.has(id));
  if (unknown.length > 0) {
    throw new AgentError(
      "One of your picks is not in these results. Search again and choose from the list.",
      400,
    );
  }
  if (picked.some((result) => !result.source)) {
    throw new AgentError(
      "Listing details are missing for a pick. Run the search again.",
      409,
    );
  }

  const budget = mission.budget;
  const simulated = mission.simulated === true;
  const config = getReverbConfig();
  const sandbox = config.sandbox;
  const openedAt = Date.now();
  const conversations: Conversation[] = picked.map((result, index) => {
    const listing = result.source as ReverbListingData;
    const publicListing = result.listing;
    const pricing = pricePlan(listing.price, budget);
    const missing = result.matchMissing ?? [];
    const match =
      missing.length > 0
        ? {
            matchNote: result.matchNote ?? closeMatchNote(missing),
            matchMissing: missing,
          }
        : {};
    const shared = {
      id: rid("c"),
      listingId: publicListing.id,
      listing: publicListing,
      askPrice: listing.price,
      openingOffer: pricing.openingOffer,
      targetPrice: pricing.targetPrice,
      ceilingPrice: pricing.ceilingPrice,
      currentOffer: pricing.openingOffer,
      sellerOffer: null,
      agreedPrice: null,
      replyCount: 0,
      sellerFinalSent: false,
      score: result.score,
      ...match,
      thread: [],
      createdAt: openedAt + index,
      updatedAt: openedAt + index,
    };
    if (simulated) {
      // Practice mission: real listing, locally simulated seller.
      return {
        ...shared,
        status: "active",
        secret: simulatedSellerSecret(listing, budget),
      };
    }
    return {
      ...shared,
      status: "draft",
      // Live missions do not use simulated seller floors.
      secret: { floor: 0, patience: 1, stubbornness: 0, style: "brief" },
      live: {
        listingNumericId: listing.id,
        ...(listing.slug ? { slug: listing.slug } : {}),
        ...(listing.shopId ? { shopId: listing.shopId } : {}),
        negotiationId: null,
        reverbState: null,
        offerSentAt: null,
        expiresAt: null,
        lastSyncedAt: null,
        pendingKind: "offer",
        recommendedAction: null,
        draftCounterAmount: null,
        lastSellerOfferKey: null,
        sandbox,
      },
    };
  });

  const drafts = await Promise.all(
    conversations.map(async (conv) => {
      const turn = await draftBuyerTurn({
        kind: "opener",
        channel: "online",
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

  mission.activity.push({
    id: rid("evt"),
    at: openedAt,
    type: "shortlist",
    text: `You approved ${conversations.length} ${
      conversations.length === 1 ? "pick" : "picks"
    } from the results. Starting ${simulated ? "practice chats" : "offer drafts"}.`,
  });

  conversations.forEach((conv, index) => {
    const at = openedAt + index + 1;
    conv.thread.push({
      id: rid("msg"),
      from: "buyer",
      kind: "offer",
      text: drafts[index],
      offer: conv.openingOffer,
      at,
      ...(simulated ? {} : { pending: true }),
    });
    conv.updatedAt = at;
    if (!simulated) {
      mission.activity.push({
        id: rid("evt"),
        at,
        type: "offer",
        text: `Drafted an opening offer of ${money(conv.openingOffer)} for the ${conv.listing.title} — not sent yet.`,
        conversationId: conv.id,
      });
    }
  });

  if (simulated && conversations.length > 0) {
    const offers = conversations.map((conv) => conv.openingOffer);
    const low = Math.min(...offers);
    const high = Math.max(...offers);
    const count = conversations.length;
    mission.activity.push({
      id: rid("evt"),
      at: openedAt + count + 1,
      type: "outreach",
      text:
        high > low
          ? `Opened practice chats with ${count} Reverb ${count === 1 ? "shop" : "shops"}, offering ${money(low)} to ${money(high)}.`
          : `Opened practice chats with ${count} Reverb ${count === 1 ? "shop" : "shops"} at ${money(low)}.`,
    });
  }

  mission.conversations = conversations;
  mission.status = "negotiating";
  mission.recommendedConversationId = null;
  mission.approvedConversationId = null;
  mission.purchasedAt = null;
  mission.rounds = 0;
  mission.updatedAt = openedAt + conversations.length + 3;
  return mission;
}

/**
 * Runs a fresh Reverb search for an existing mission and keeps its id.
 * Practice chats can be replaced at any time. Live missions can only be
 * searched again while every offer is still an unsent draft.
 */
export async function refineReverbMission(
  mission: Mission,
  request: string,
  budget: number,
): Promise<Mission> {
  if (mission.mode !== "reverb") {
    throw new AgentError("Only Reverb missions can be searched again.", 400);
  }
  if (mission.status === "purchased" || mission.purchasedAt !== null) {
    throw new AgentError(
      "This mission is finished. Start a new mission to search again.",
      409,
    );
  }
  if (!mission.simulated) {
    const hasSentOffer = mission.conversations.some(
      (conv) => conv.status !== "draft",
    );
    if (hasSentOffer) {
      throw new AgentError(
        "This mission has offers on Reverb. Start a new mission to search again.",
        409,
      );
    }
  }
  const fresh = await createReverbMission(request, budget);
  return {
    ...fresh,
    id: mission.id,
    createdAt: mission.createdAt,
  };
}

// ---------------------------------------------------------------------------
// Sync with Reverb: read replies, update counters, draft the next move
// ---------------------------------------------------------------------------

async function draftReverbAnswer(
  mission: Mission,
  conv: Conversation,
  sellerOffer: number,
  now: number,
  sellerMessage: string,
): Promise<void> {
  conv.thread = conv.thread.filter((message) => !message.pending);
  if (conv.live) {
    conv.live.pendingKind = "answer";
    conv.live.draftCounterAmount = null;
    conv.live.recommendedAction = null;
  }

  const cap = Math.min(conv.ceilingPrice, mission.budget);
  const sellerName = conv.listing.sellerName;
  const sellerFirst = firstName(sellerName);

  const recommendAccept = () => {
    if (conv.live) {
      conv.live.recommendedAction = "accept";
      conv.live.draftCounterAmount = null;
    }
    conv.thread.push({
      id: rid("msg"),
      from: "system",
      kind: "system",
      text: `${sellerFirst} countered at ${money(sellerOffer)}, within Haggle's target. Accept on Reverb (binding) or decline.`,
      at: now,
    });
    mission.activity.push({
      id: rid("evt"),
      at: now,
      type: "deal",
      text: `${sellerName} countered at ${money(sellerOffer)} — within target. Waiting for you to accept or decline.`,
      conversationId: conv.id,
    });
  };

  const recommendDecline = (reason: string) => {
    if (conv.live) {
      conv.live.recommendedAction = "decline";
      conv.live.draftCounterAmount = null;
    }
    conv.thread.push({
      id: rid("msg"),
      from: "system",
      kind: "system",
      text: `${sellerFirst} countered at ${money(sellerOffer)}. ${reason} Decline this offer on Reverb.`,
      at: now,
    });
    mission.activity.push({
      id: rid("evt"),
      at: now,
      type: "walkaway",
      text: `${sellerName} countered at ${money(sellerOffer)} — above Haggle's ${money(cap)} limit. Waiting for you to decline.`,
      conversationId: conv.id,
    });
  };

  if (sellerOffer > mission.budget) {
    recommendDecline(`That is above your ${money(mission.budget)} limit.`);
    conv.updatedAt = now;
    return;
  }

  if (sellerOffer <= conv.targetPrice) {
    recommendAccept();
    conv.updatedAt = now;
    return;
  }

  const buyerOffer = conv.currentOffer ?? conv.openingOffer;

  if (buyerOffer >= cap) {
    if (sellerOffer <= cap) recommendAccept();
    else recommendDecline(`That is above Haggle's ${money(cap)} limit for this item.`);
    conv.updatedAt = now;
    return;
  }

  const gapBase = Math.min(sellerOffer, cap) - buyerOffer;
  const next = Math.min(cap, buyerOffer + Math.max(5, round5(gapBase * 0.45)));

  if (next <= buyerOffer || next >= sellerOffer) {
    if (sellerOffer <= cap) recommendAccept();
    else recommendDecline(`That is above Haggle's ${money(cap)} limit for this item.`);
    conv.updatedAt = now;
    return;
  }

  const sellerReply = sellerMessage.replace(/\s+/g, " ").trim().slice(0, 500);
  const history = threadToHistory(conv.thread, sellerReply);
  const turn = await draftBuyerTurn({
    kind: "counter",
    channel: "online",
    sellerName,
    listing: {
      title: conv.listing.title,
      condition: conv.listing.condition,
      description: conv.listing.description,
      location: conv.listing.location,
    },
    askPrice: conv.askPrice,
    currentOffer: buyerOffer,
    maxPrice: cap,
    targetPrice: conv.targetPrice,
    sellerOffer,
    sellerMessage: sellerReply,
    history,
    round: conv.replyCount,
    fallbackOffer: next,
    mustOffer: true,
  });
  const amount =
    turn.offer != null && turn.offer > buyerOffer && turn.offer <= cap
      ? turn.offer
      : next;

  const at = now + 1;
  if (conv.live) {
    conv.live.recommendedAction = "counter";
    conv.live.draftCounterAmount = amount;
  }
  conv.thread.push({
    id: rid("msg"),
    from: "buyer",
    kind: "offer",
    offer: amount,
    text: turn.text,
    at,
    pending: true,
  });
  conv.thread.push({
    id: rid("msg"),
    from: "system",
    kind: "system",
    text: `Drafted a counter of ${money(amount)} — not sent yet. Tap Send counter to submit it on Reverb.`,
    at: at + 1,
  });
  conv.updatedAt = at + 1;
  mission.activity.push({
    id: rid("evt"),
    at: at + 1,
    type: "offer",
    text: `Drafted a counter of ${money(amount)} to ${sellerName} after their ${money(sellerOffer)} counter — not sent yet.`,
    conversationId: conv.id,
  });
}

export async function syncReverbMission(mission: Mission): Promise<Mission> {
  if (mission.mode !== "reverb" || mission.status !== "negotiating") {
    return mission;
  }

  const now = Date.now();
  let changed = false;

  for (const conv of mission.conversations) {
    if (!conv.live) continue;
    if (conv.status !== "awaiting" && conv.status !== "countered") continue;

    let negotiation: ReverbNegotiationData | null = null;
    try {
      negotiation = await fetchBuyerNegotiation(
        conv.live.listingNumericId,
        conv.live.negotiationId,
      );
    } catch (error) {
      throw toAgentError(error, "Haggle could not check Reverb for replies.");
    }

    if (!negotiation) {
      if (conv.live.negotiationId) {
        conv.live.negotiationId = null;
        changed = true;
      }
      const sentAt = conv.live.offerSentAt ?? 0;
      const dayAndHour = 25 * 60 * 60 * 1000;
      if (sentAt > 0 && now - sentAt > dayAndHour) {
        closeWithoutDeal(
          conv,
          "No active offer was found on Reverb after 25 hours. It may have expired.",
          now,
        );
        mission.activity.push({
          id: rid("evt"),
          at: now,
          type: "walkaway",
          text: `The Reverb offer for the ${conv.listing.title} expired or was removed.`,
          conversationId: conv.id,
        });
        changed = true;
      }
      continue;
    }

    conv.live.reverbState = negotiation.state;
    conv.live.expiresAt = negotiation.expiresAt;
    conv.live.lastSyncedAt = now;
    if (negotiation.id) conv.live.negotiationId = negotiation.id;

    if (negotiation.state === "accepted") {
      if ((conv.status as Conversation["status"]) !== "deal") {
        const buyerOffer = [...negotiation.offers]
          .reverse()
          .find((offer) => offer.fromBuyer);
        const agreed = Math.round(
          buyerOffer?.amount ?? conv.currentOffer ?? conv.openingOffer,
        );
        conv.thread = conv.thread.filter((message) => !message.pending);
        conv.status = "deal";
        conv.agreedPrice = agreed;
        conv.currentOffer = agreed;
        conv.sellerOffer = null;
        conv.live.pendingKind = null;
        conv.live.draftCounterAmount = null;
        conv.live.recommendedAction = null;
        const acceptedKey = `reverb:${negotiation.id ?? conv.id}:accepted:${agreed}`;
        if (!conv.thread.some((message) => message.externalKey === acceptedKey)) {
          conv.thread.push({
            id: rid("msg"),
            from: "seller",
            kind: "deal",
            offer: agreed,
            text: `Accepted your ${money(agreed)} offer on Reverb.`,
            at: now,
            externalKey: acceptedKey,
          });
          conv.thread.push({
            id: rid("msg"),
            from: "system",
            kind: "deal",
            text: `Deal accepted on Reverb at ${money(agreed)}. Pay on Reverb within 24 hours. Shipping and tax are extra.`,
            at: now + 1,
          });
        }
        conv.updatedAt = now + 1;
        mission.activity.push({
          id: rid("evt"),
          at: now,
          type: "deal",
          text: `Deal on Reverb! ${conv.listing.sellerName} accepted ${money(agreed)} for the ${conv.listing.title}.`,
          conversationId: conv.id,
        });
        changed = true;
      }
      continue;
    }

    if (
      negotiation.state === "declined" ||
      negotiation.state === "expired" ||
      negotiation.state === "cancelled" ||
      negotiation.state === "canceled"
    ) {
      if ((conv.status as Conversation["status"]) !== "walked") {
        const expired = negotiation.state === "expired";
        closeWithoutDeal(
          conv,
          expired
            ? "The Reverb offer expired after 24 hours."
            : "The seller declined your offer on Reverb.",
          now,
        );
        conv.live.reverbState = negotiation.state;
        mission.activity.push({
          id: rid("evt"),
          at: now,
          type: "walkaway",
          text: `${expired ? "Offer expired" : "Offer declined"} on Reverb for the ${conv.listing.title}.`,
          conversationId: conv.id,
        });
        changed = true;
      }
      continue;
    }

    if (negotiation.state !== "active") {
      changed = true;
      continue;
    }

    const latest = negotiation.latest;
    if (!latest) continue;

    if (latest.fromBuyer) {
      if (conv.status !== "awaiting") {
        conv.status = "awaiting";
        conv.live.pendingKind = null;
        conv.live.draftCounterAmount = null;
        conv.live.recommendedAction = null;
        conv.thread = conv.thread.filter((message) => !message.pending);
        conv.updatedAt = now;
        changed = true;
      }
      if (
        latest.amount > 0 &&
        Math.round(latest.amount) !== Math.round(conv.currentOffer ?? 0)
      ) {
        conv.currentOffer = latest.amount;
        changed = true;
      }
      continue;
    }

    // The latest offer is from the seller: show it once, then draft a reply.
    const offerKey = `reverb:${negotiation.id ?? conv.id}:${latest.key}`;
    if (!conv.thread.some((message) => message.externalKey === offerKey)) {
      conv.thread.push({
        id: rid("msg"),
        from: "seller",
        kind: "counter",
        offer: Math.round(latest.amount),
        text: latest.message.trim() || `I can do ${money(latest.amount)}.`,
        at: latest.createdAt ?? now,
        externalKey: offerKey,
      });
      changed = true;
    }

    if (conv.live.lastSellerOfferKey !== latest.key) {
      conv.sellerOffer = Math.round(latest.amount);
      conv.replyCount += 1;
      conv.live.lastSellerOfferKey = latest.key;
      conv.status = "countered";
      conv.updatedAt = now;
      await draftReverbAnswer(
        mission,
        conv,
        Math.round(latest.amount),
        now + 1,
        latest.message,
      );
      changed = true;
    } else if (conv.status !== "countered") {
      conv.status = "countered";
      changed = true;
    }
  }

  if (changed) {
    finalizeReverbMission(mission, now + 5);
    mission.updatedAt = now + 5;
  }
  return mission;
}

// ---------------------------------------------------------------------------
// User-confirmed live actions
// ---------------------------------------------------------------------------

export async function sendReverbOpeningOffer(
  mission: Mission,
  conversationId: string,
): Promise<Mission> {
  if (mission.mode !== "reverb") {
    throw new AgentError("This is not a live Reverb mission.", 400);
  }
  if (mission.status !== "negotiating") {
    throw new AgentError("This live mission is already finished.", 409);
  }
  const conv = mission.conversations.find((item) => item.id === conversationId);
  if (!conv || !conv.live) {
    throw new AgentError("That Reverb listing is not part of this mission.", 404);
  }
  if (conv.status !== "draft") {
    throw new AgentError(
      conv.status === "awaiting"
        ? "That offer was already sent on Reverb."
        : "That draft cannot be sent now.",
      409,
    );
  }
  const active = mission.conversations.find(
    (item) =>
      item.id !== conv.id &&
      (item.status === "awaiting" ||
        item.status === "countered" ||
        item.status === "deal"),
  );
  if (active) {
    throw new AgentError(
      `You already have an active offer on Reverb for “${active.listing.title}”. Finish that offer first, then try another seller.`,
      409,
    );
  }

  const pendingMessage = conv.thread.find(
    (message) => message.pending && message.from === "buyer" && message.kind === "offer",
  );
  if (!pendingMessage) {
    throw new AgentError(
      "The draft offer is missing. Start a new live mission.",
      409,
    );
  }
  const amount = Math.round(
    pendingMessage.offer ?? conv.currentOffer ?? conv.openingOffer,
  );
  if (!Number.isFinite(amount) || amount <= 0 || amount > mission.budget) {
    throw new AgentError(
      `Haggle only sends offers up to your ${money(mission.budget)} budget.`,
      400,
    );
  }

  let response: Record<string, unknown>;
  try {
    response = await makeBuyerOffer(
      conv.live.listingNumericId,
      amount,
      pendingMessage.text,
    );
  } catch (error) {
    throw toAgentError(error, "Reverb did not accept that offer.");
  }

  const at = Date.now();
  pendingMessage.pending = false;
  conv.status = "awaiting";
  conv.currentOffer = amount;
  conv.live.pendingKind = null;
  conv.live.offerSentAt = at;
  conv.live.reverbState = "active";
  conv.live.negotiationId =
    negotiationIdFromOfferResponse(response) ?? conv.live.negotiationId ?? null;
  conv.thread.push({
    id: rid("msg"),
    from: "system",
    kind: "system",
    text: `Offer of ${money(amount)} sent on Reverb. It is binding if ${conv.listing.sellerName} accepts it. Waiting for the seller (up to 24 hours).`,
    at: at + 1,
  });
  conv.updatedAt = at + 1;
  mission.rounds += 1;
  mission.activity.push({
    id: rid("evt"),
    at,
    type: "outreach",
    text: `Sent a binding offer of ${money(amount)} to ${conv.listing.sellerName} on Reverb for the ${conv.listing.title}.`,
    conversationId: conv.id,
  });
  mission.updatedAt = at + 1;
  return mission;
}

export async function respondToReverbCounter(
  mission: Mission,
  conversationId: string,
  action: ReverbAnswerAction,
): Promise<Mission> {
  if (mission.mode !== "reverb") {
    throw new AgentError("This is not a live Reverb mission.", 400);
  }
  if (mission.status !== "negotiating") {
    throw new AgentError("This live mission is already finished.", 409);
  }
  const conv = mission.conversations.find((item) => item.id === conversationId);
  if (!conv || !conv.live) {
    throw new AgentError("That Reverb listing is not part of this mission.", 404);
  }
  if (conv.status !== "countered") {
    throw new AgentError("There is no seller counter to answer right now.", 409);
  }
  if (!conv.live.negotiationId) {
    throw new AgentError(
      "Haggle has not received the seller's counter from Reverb yet. Tap Check Reverb, then try again.",
      409,
    );
  }
  const negotiationId = conv.live.negotiationId;
  const sellerOffer = conv.sellerOffer;

  if (action === "accept") {
    if (sellerOffer == null) {
      throw new AgentError(
        "The seller's counter price is missing. Tap Check Reverb and try again.",
        409,
      );
    }
    if (sellerOffer > mission.budget) {
      throw new AgentError(
        `That counter is above your ${money(mission.budget)} budget, so Haggle will not accept it.`,
        400,
      );
    }
    const sellerText =
      [...conv.thread]
        .reverse()
        .find((item) => item.from === "seller" && item.kind === "counter")?.text ?? "";
    const acceptTurn = await draftBuyerTurn({
      kind: "accept",
      channel: "online",
      sellerName: conv.listing.sellerName,
      listing: {
        title: conv.listing.title,
        condition: conv.listing.condition,
        description: conv.listing.description,
        location: conv.listing.location,
      },
      askPrice: conv.askPrice,
      currentOffer: Math.round(conv.currentOffer ?? conv.openingOffer),
      maxPrice: Math.min(conv.ceilingPrice, mission.budget),
      targetPrice: conv.targetPrice,
      sellerOffer,
      acceptPrice: sellerOffer,
      sellerMessage: sellerText.slice(0, 500),
      history: threadToHistory(conv.thread, sellerText),
      round: conv.replyCount,
    });
    const message = acceptTurn.text;
    try {
      await acceptBuyerNegotiation(negotiationId, message);
    } catch (error) {
      throw toAgentError(error, "Reverb did not accept that response.");
    }
    const at = Date.now();
    conv.thread = conv.thread.filter((item) => !item.pending);
    conv.status = "deal";
    conv.agreedPrice = sellerOffer;
    conv.currentOffer = sellerOffer;
    conv.sellerOffer = null;
    conv.live.reverbState = "accepted";
    conv.live.pendingKind = null;
    conv.live.draftCounterAmount = null;
    conv.live.recommendedAction = null;
    conv.thread.push({
      id: rid("msg"),
      from: "buyer",
      kind: "text",
      text: message,
      at,
    });
    conv.thread.push({
      id: rid("msg"),
      from: "system",
      kind: "deal",
      text: `Accepted ${money(sellerOffer)} on Reverb. An order was created — pay on Reverb within 24 hours.`,
      at: at + 1,
    });
    conv.updatedAt = at + 1;
    mission.rounds += 1;
    mission.activity.push({
      id: rid("evt"),
      at,
      type: "deal",
      text: `Deal on Reverb! You accepted ${money(sellerOffer)} for the ${conv.listing.title} from ${conv.listing.sellerName}. Pay on Reverb within 24 hours.`,
      conversationId: conv.id,
    });
    closeOtherDrafts(mission, conv.id, at + 2);
    mission.status = "deal_ready";
    mission.recommendedConversationId = conv.id;
    mission.updatedAt = at + 3;
    return mission;
  }

  if (action === "decline") {
    try {
      await declineBuyerNegotiation(negotiationId);
    } catch (error) {
      throw toAgentError(error, "Reverb did not decline that offer.");
    }
    const at = Date.now();
    conv.live.reverbState = "declined";
    closeWithoutDeal(conv, "You declined the seller's counter on Reverb.", at);
    mission.rounds += 1;
    mission.activity.push({
      id: rid("evt"),
      at,
      type: "walkaway",
      text: `Declined ${conv.listing.sellerName}'s counter for the ${conv.listing.title} on Reverb.`,
      conversationId: conv.id,
    });
    mission.updatedAt = at + 1;
    finalizeReverbMission(mission, at + 2);
    return mission;
  }

  // action === "counter"
  const pending = conv.thread.find(
    (message) => message.pending && message.from === "buyer" && message.kind === "offer",
  );
  const amount = Math.round(conv.live.draftCounterAmount ?? pending?.offer ?? 0);
  if (!pending || !Number.isFinite(amount) || amount <= 0) {
    throw new AgentError(
      "There is no counter draft to send. Tap Check Reverb and try again.",
      409,
    );
  }
  if (amount > mission.budget) {
    throw new AgentError(
      `Haggle only offers up to your ${money(mission.budget)} budget.`,
      400,
    );
  }
  if (amount <= Math.round(conv.currentOffer ?? 0)) {
    throw new AgentError(
      "The counter draft is not higher than your last offer. Tap Check Reverb to refresh.",
      409,
    );
  }

  try {
    await counterBuyerNegotiation(negotiationId, amount, "USD", pending.text);
  } catch (error) {
    throw toAgentError(error, "Reverb did not send that counter.");
  }

  const at = Date.now();
  pending.pending = false;
  pending.offer = amount;
  conv.status = "awaiting";
  conv.currentOffer = amount;
  conv.live.pendingKind = null;
  conv.live.draftCounterAmount = null;
  conv.live.recommendedAction = null;
  conv.live.offerSentAt = at;
  conv.live.reverbState = "active";
  conv.thread.push({
    id: rid("msg"),
    from: "system",
    kind: "system",
    text: `Counter of ${money(amount)} sent on Reverb. It is binding if accepted. Waiting for the seller.`,
    at: at + 1,
  });
  conv.updatedAt = at + 1;
  mission.rounds += 1;
  mission.activity.push({
    id: rid("evt"),
    at,
    type: "offer",
    text: `Countered ${money(amount)} to ${conv.listing.sellerName} on Reverb for the ${conv.listing.title}.`,
    conversationId: conv.id,
  });
  mission.updatedAt = at + 1;
  return mission;
}
