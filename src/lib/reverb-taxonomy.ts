/**
 * Reverb's official search filters (public API v3, checked December 2026):
 * root categories, subcategory slugs, condition slugs, brands and country
 * codes. These helpers map ordinary shopper words to valid Reverb values and
 * power both the AI search planner and the built-in fallback planner.
 */

export interface ReverbRootCategory {
  slug: string;
  name: string;
}

export const REVERB_ROOT_CATEGORIES: ReverbRootCategory[] = [
  { slug: "electric-guitars", name: "Electric Guitars" },
  { slug: "acoustic-guitars", name: "Acoustic Guitars" },
  { slug: "bass-guitars", name: "Bass Guitars" },
  { slug: "amps", name: "Amps" },
  { slug: "effects-and-pedals", name: "Effects and Pedals" },
  { slug: "keyboards-and-synths", name: "Keyboards and Synths" },
  { slug: "drums-and-percussion", name: "Drums and Percussion" },
  { slug: "pro-audio", name: "Pro Audio" },
  { slug: "dj-and-lighting-gear", name: "DJ and Lighting Gear" },
  { slug: "folk-instruments", name: "Folk Instruments" },
  { slug: "band-and-orchestra", name: "Band and Orchestra" },
  { slug: "home-audio", name: "Home Audio" },
  { slug: "accessories", name: "Accessories" },
  { slug: "parts", name: "Parts" },
];

const ROOT_BY_SLUG = new Map(
  REVERB_ROOT_CATEGORIES.map((category) => [category.slug, category]),
);

export function isReverbRootCategory(value: unknown): value is string {
  return typeof value === "string" && ROOT_BY_SLUG.has(value);
}

export function reverbCategoryName(slug: string | null | undefined): string | null {
  if (!slug) return null;
  return ROOT_BY_SLUG.get(slug)?.name ?? null;
}

// Rules are checked in order. Earlier rules win when a phrase could belong to
// more than one category ("drum machine" is a synth, "bass amp" is an amp).
const CATEGORY_RULES: Array<{ slug: string; pattern: RegExp }> = [
  {
    slug: "keyboards-and-synths",
    pattern:
      /\b(?:drum machines?|groovebox(?:es)?|samplers?|synths?|synthesizers?|keyboards?|keytar|pianos?|electric pianos?|organs?|theremins?|vocoders?|eurorack|sequencers?|workstation keyboards?|subsequent|prophet|juno|jupiter|microkorg|minilogue|monologue|minibrute|microbrute|hydrasynth|microfreak|deepmind|digitakt|syntakt|octatrack|sp[- ]?404|mpc)\b/,
  },
  {
    slug: "parts",
    pattern:
      /\b(?:pickguards?|pickups?|pickup sets?|guitar bodies|bass bodies|bodies|necks?|bridges?|tailpieces?|bridge pins?|tuning heads?|tuning machines?|knobs?|pots?|output jacks?|input jacks?|jacks?|saddles?|frets?|truss rods?|scratchplates?|backplates?|wiring harness(?:es)?|tubes|replacement speakers?|amp parts?|pedal parts?|bass guitar parts?)\b/,
  },
  {
    slug: "accessories",
    pattern:
      /\b(?:cases?|gig ?bags?|bags?|straps?|strings?|cables?|capos?|picks?|tuners?|stands?|covers?|accessor(?:y|ies)|polish(?:es)?|cleaners?|humidifiers?|metronomes?|slides?|tools?|power supplies?|amp covers?)\b/,
  },
  {
    slug: "band-and-orchestra",
    pattern:
      /\b(?:saxophones?|saxes?|\bsax\b|trumpets?|trombones?|flutes?|clarinets?|violins?|violas?|cellos?|double basses?|upright basses?|french horns?|tubas?|oboes?|bassoons?|euphoniums?|piccolos?|harps?|orchestral|band instruments?)\b/,
  },
  {
    slug: "amps",
    pattern:
      /\b(?:amps?|amplifiers?|combos?|amp heads?|heads?|cabinets?|\bcabs?\b|stacks?|amp attenuators?|attenuators?|tube amps?|modeling amps?)\b/,
  },
  {
    slug: "effects-and-pedals",
    pattern:
      /\b(?:pedals?|effects?|stompbox(?:es)?|overdrives?|distortions?|fuzz(?:es)?|delays?|chorus(?:es)?|phasers?|flangers?|tremolos?|loopers?|wahs?|octave pedals?|boost pedals?|amp sims?|amp simulators?|cab simulators?|noise gates?|tuning pedals?|volume pedals?|expression pedals?|bass pedals?|guitar synths?|ring modulators?|modulation pedals?|reverb pedals?|compressor pedals?|compression pedals?)\b/,
  },
  {
    slug: "bass-guitars",
    pattern:
      /\b(?:bass guitars?|basses|electric basses?|precision basses?|jazz basses?|p[- ]?bass|j[- ]?bass|stingrays?|fretless(?: basses?)?|\d[- ]string bass|short[- ]scale bass|acoustic bass(?: guitars?)?|bass)\b/,
  },
  {
    slug: "electric-guitars",
    pattern:
      /\b(?:electric guitars?|strats?|stratocasters?|teles?|telecasters?|les pauls?|\bsg\b|jazzmasters?|jaguars?|mustangs?|explorers?|firebirds?|flying v|es[- ]?\d{3}|semi[- ]?hollow(?: guitars?)?|solid[- ]?body(?: guitars?)?|hollow[- ]?body(?: guitars?)?|superstrats?|archtop(?: guitars?)?|prs|silver sky|custom 24|se custom|ce 24|duo[- ]sonic|starcaster|toronado|cyclone|meteora|baritone guitars?|12[- ]string(?: guitars?)?)\b/,
  },
  {
    slug: "acoustic-guitars",
    pattern:
      /\b(?:acoustic guitars?|classical guitars?|dreadnoughts?|parlors?|om[- ]and[- ]auditoriums?|auditoriums?|jumbos?|acoustic[- ]electrics?|flamencos?|resonators?|travel guitars?)\b/,
  },
  {
    slug: "drums-and-percussion",
    pattern:
      /\b(?:drums?|drum kits?|drum sets?|snares?|snare drums?|cymbals?|kick drums?|bass drums?|cajons?|djembes?|percussion|toms?|hi[- ]?hats?|bongos?|congas?|marimbas?|timpanis?|vibraphones?|xylophones?|gongs?|drum sticks?|drumheads?|drum heads?|practice pads?)\b/,
  },
  {
    slug: "dj-and-lighting-gear",
    pattern:
      /\b(?:djs?|dj controllers?|dj mixers?|dj interfaces?|cdjs?|turntables?|media players?|all[- ]in[- ]one dj|lighting|party lights?|disco lights?|smoke machines?|fog machines?|laser lights?|moving heads?)\b/,
  },
  {
    slug: "pro-audio",
    pattern:
      /\b(?:microphones?|\bmics?\b|audio interfaces?|interfaces?|studio monitors?|monitors?|pre-?amps?|preamps?|microphone preamps?|audio mixers?|mixers?|powered mixers?|compressors?|equalizers?|\beqs?\b|compressors? and limiters?|field recorders?|portable recorders?|recorders?|di boxes?|500 series|patch ?bays?|studio|portable pa|powered speakers?|passive speakers?|channel strips?|signal processors?|outboard)\b/,
  },
  {
    slug: "folk-instruments",
    pattern:
      /\b(?:ukuleles?|ukes?|banjos?|mandolins?|harmonicas?|accordions?|sit?ars?|ouds?|lap steels?|pedal steels?|dulcimers?|mandolas?|bouzoukis?|balalaikas?|guitarrones?|bajo quintos?|harmoniums?)\b/,
  },
  {
    slug: "home-audio",
    pattern:
      /\b(?:headphones?|headsets?|earbuds?|earphones?|bookshelf speakers?|floor speakers?|subwoofers?|soundbars?|receivers?|stereo systems?|hi[- ]?fi|home audio|home theater|record players?|phono preamps?|wireless speakers?|portable speakers?)\b/,
  },
];

function categoryByRules(text: string): string | null {
  for (const rule of CATEGORY_RULES) {
    if (rule.pattern.test(text)) return rule.slug;
  }
  return null;
}

/** Built-in category guess from the main product words (no AI needed). */
export function inferReverbCategory(request: string): string | null {
  const lower = request.toLowerCase();
  const core = lower.split(/[.;\n]/)[0] ?? lower;
  const beforeWith =
    core.split(/\b(?:with|including|includes?|plus|comes with|w\/)\b/)[0] ?? core;
  const text = beforeWith.trim();
  if (!text) return null;
  // "Fender Stratocaster, sunburst, hard case": the part before the first
  // comma names the product; later comma items are filters or extras.
  const head = text.split(",")[0]?.trim() ?? "";
  if (head && head !== text) {
    const headCategory = categoryByRules(head);
    if (headCategory) return headCategory;
  }
  return categoryByRules(text);
}

/** High-confidence subcategory guesses, only used when the AI is unavailable. */
export const REVERB_SUBCATEGORY_RULES: Array<{
  root: string;
  slug: string;
  pattern: RegExp;
}> = [
  { root: "keyboards-and-synths", slug: "drum-machines", pattern: /\bdrum machines?\b/ },
  { root: "keyboards-and-synths", slug: "grooveboxes", pattern: /\bgroovebox(?:es)?\b/ },
  { root: "keyboards-and-synths", slug: "samplers", pattern: /\bsamplers?\b/ },
  {
    root: "keyboards-and-synths",
    slug: "analog-synths",
    pattern: /\banalog(?:ue)? (?:synths?|synthesizers?)\b/,
  },
  {
    root: "keyboards-and-synths",
    slug: "digital-synths",
    pattern: /\bdigital (?:synths?|synthesizers?)\b/,
  },
  { root: "keyboards-and-synths", slug: "eurorack", pattern: /\beurorack\b/ },
  {
    root: "keyboards-and-synths",
    slug: "keyboard-synths",
    pattern: /\bkeyboard (?:synths?|synthesizers?)\b/,
  },
  {
    root: "effects-and-pedals",
    slug: "overdrive-and-boost",
    pattern: /\boverdrive pedals?\b|\boverdrive\b/,
  },
  { root: "effects-and-pedals", slug: "distortion", pattern: /\bdistortion\b/ },
  { root: "effects-and-pedals", slug: "fuzz", pattern: /\bfuzz\b/ },
  { root: "effects-and-pedals", slug: "delay", pattern: /\bdelay pedals?\b/ },
  { root: "effects-and-pedals", slug: "reverb", pattern: /\breverb pedals?\b/ },
  {
    root: "effects-and-pedals",
    slug: "chorus-and-vibrato",
    pattern: /\bchorus (?:pedals?|effect)\b/,
  },
  {
    root: "effects-and-pedals",
    slug: "amp-simulators",
    pattern: /\bamp sims?\b|\bamp simulators?\b/,
  },
  {
    root: "effects-and-pedals",
    slug: "multi-effect-unit",
    pattern: /\bmulti[- ]?effects?\b/,
  },
  {
    root: "electric-guitars",
    slug: "semi-hollow",
    pattern: /\bsemi[- ]?hollow\b/,
  },
  { root: "electric-guitars", slug: "hollow-body", pattern: /\bhollow[- ]?body\b/ },
  { root: "electric-guitars", slug: "solid-body", pattern: /\bsolid[- ]?body\b/ },
  { root: "electric-guitars", slug: "12-string", pattern: /\b12[- ]string\b/ },
  { root: "acoustic-guitars", slug: "12-string", pattern: /\b12[- ]string\b/ },
  { root: "acoustic-guitars", slug: "dreadnought", pattern: /\bdreadnought\b/ },
  { root: "acoustic-guitars", slug: "parlor", pattern: /\bparlor\b/ },
  { root: "acoustic-guitars", slug: "classical", pattern: /\bclassical guitars?\b/ },
  { root: "acoustic-guitars", slug: "jumbo", pattern: /\bjumbo\b/ },
  { root: "amps", slug: "guitar-combos", pattern: /\bguitar combos?\b/ },
  { root: "amps", slug: "guitar-heads", pattern: /\bguitar (?:amp )?heads?\b/ },
  { root: "amps", slug: "bass-combos", pattern: /\bbass combos?\b/ },
  { root: "amps", slug: "bass-heads", pattern: /\bbass (?:amp )?heads?\b/ },
  { root: "amps", slug: "guitar-cabinets", pattern: /\bguitar cabinets?\b/ },
  { root: "amps", slug: "bass-cabinets", pattern: /\bbass cabinets?\b/ },
  { root: "pro-audio", slug: "microphones", pattern: /\b(?:microphones?|\bmics?)\b/ },
  {
    root: "pro-audio",
    slug: "studio-monitors",
    pattern: /\bstudio monitors?\b/,
  },
  {
    root: "pro-audio",
    slug: "interfaces",
    pattern: /\baudio interfaces?\b/,
  },
  { root: "drums-and-percussion", slug: "cajons", pattern: /\bcajons?\b/ },
];

// ---------------------------------------------------------------------------
// Conditions
// ---------------------------------------------------------------------------

export type ReverbConditionKind = "new" | "used" | "b-stock" | "grade" | "other";

export interface ReverbConditionInfo {
  slug: string;
  label: string;
  kind: ReverbConditionKind;
  rank: number;
}

export const REVERB_CONDITIONS: ReverbConditionInfo[] = [
  { slug: "new", label: "Brand New", kind: "new", rank: 8 },
  { slug: "mint", label: "Mint", kind: "grade", rank: 7 },
  { slug: "excellent", label: "Excellent", kind: "grade", rank: 6 },
  { slug: "b-stock", label: "B-Stock", kind: "b-stock", rank: 5 },
  { slug: "very-good", label: "Very Good", kind: "grade", rank: 4 },
  { slug: "good", label: "Good", kind: "grade", rank: 3 },
  { slug: "fair", label: "Fair", kind: "grade", rank: 2 },
  { slug: "poor", label: "Poor", kind: "grade", rank: 1 },
  { slug: "non-functioning", label: "Non Functioning", kind: "other", rank: 0 },
  { slug: "used", label: "Used", kind: "used", rank: 0 },
];

/** Reverb's used-condition grades, best first. */
export const REVERB_GRADE_ORDER = [
  "mint",
  "excellent",
  "very-good",
  "good",
  "fair",
  "poor",
];

const CONDITION_BY_SLUG = new Map(
  REVERB_CONDITIONS.map((condition) => [condition.slug, condition]),
);

export function reverbCondition(
  slug: string | null | undefined,
): ReverbConditionInfo | null {
  if (!slug) return null;
  return CONDITION_BY_SLUG.get(slug) ?? null;
}

export function normalizeReverbCondition(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const key = value.trim().toLowerCase().replace(/[_\s]+/g, "-");
  const aliases: Record<string, string> = {
    new: "new",
    "brand-new": "new",
    brandnew: "new",
    bnib: "new",
    sealed: "new",
    used: "used",
    "pre-owned": "used",
    preowned: "used",
    "second-hand": "used",
    secondhand: "used",
    "b-stock": "b-stock",
    bstock: "b-stock",
    "b stock": "b-stock",
    mint: "mint",
    "like-new": "mint",
    "as-new": "mint",
    excellent: "excellent",
    "very-good": "very-good",
    verygood: "very-good",
    vg: "very-good",
    good: "good",
    fair: "fair",
    poor: "poor",
    "non-functioning": "non-functioning",
    nonfunctioning: "non-functioning",
    "not-working": "non-functioning",
  };
  return aliases[key] ?? null;
}

const CONDITION_EVIDENCE: Record<string, RegExp> = {
  new: /\b(?:brand[- ]new|bnib|new in box|sealed|unopened|unused|never used|new condition|new)\b/,
  used: /\b(?:used|pre[- ]?owned|pre[- ]?loved|second[- ]?hand)\b/,
  "b-stock": /\b(?:b[- ]?stock|factory seconds?|blemished?|blem\b|open[- ]box|refurb(?:ished)?)\b/,
  mint: /\b(?:mint(?!\s+(?:green|blue|cream|white|red|pink|purple|yellow|black|silver|gold|burst))|like[- ]new|as[- ]new|pristine|immaculate|flawless)\b/,
  excellent: /\b(?:excellent|near mint)\b/,
  "very-good": /\b(?:very good|vg\+?)\b/,
  good: /\bgood(?:\s+(?:condition|shape|nick|working order|or better|only)|-condition)\b/,
  fair: /\bfair\s+(?:condition|shape|or better)\b/,
  poor: /\bpoor\s+(?:condition|shape)\b/,
  "non-functioning":
    /\b(?:non[- ]?functioning|non[- ]?functional|not working|broken|for parts|project (?:guitar|bass|amp)|as[- ]is|dead)\b/,
};

/** True only when the shopper's words clearly support this condition. */
export function conditionEvidence(request: string, slug: string): boolean {
  const text = request.toLowerCase();
  if (slug === "new") {
    const strong =
      /\b(?:brand[- ]new|bnib|new in box|sealed|unopened|unused|never used|new condition)\b/.test(
        text,
      );
    if (!strong && /\blike[- ]new\b/.test(text)) return false;
    if (!strong && !/\bnew\b/.test(text)) return false;
    return true;
  }
  if (slug === "used") {
    const cleaned = text
      .replace(/\bnever used\b/g, " ")
      .replace(/\bnot used\b/g, " ");
    return /\b(?:used|pre[- ]?owned|pre[- ]?loved|second[- ]?hand)\b/.test(cleaned);
  }
  return CONDITION_EVIDENCE[slug]?.test(text) ?? false;
}

/**
 * Reverb takes one condition slug per search. "Grade or better" becomes a
 * small set of parallel searches. Mint..Poor are all used grades; "Brand New"
 * joins them unless the shopper asked for used gear only.
 */
export function conditionQuerySlugs(
  condition: string | null,
  orBetter: boolean,
  usedOnly: boolean,
): string[] {
  const info = reverbCondition(condition);
  if (!info) return [];
  if (info.kind !== "grade") return [info.slug];
  if (!orBetter) return [info.slug];
  const index = REVERB_GRADE_ORDER.indexOf(info.slug);
  if (index < 0) return [info.slug];
  const grades = REVERB_GRADE_ORDER.slice(0, index + 1);
  return usedOnly ? grades : ["new", ...grades];
}

export function reverbConditionRank(slug: string | null | undefined): number | null {
  const info = reverbCondition(slug);
  if (!info) return null;
  if (info.kind === "used") return 3;
  return info.rank;
}

export function reverbConditionLabel(slug: string | null | undefined): string | null {
  return reverbCondition(slug)?.label ?? null;
}

/** Human label for the condition filter, e.g. "Excellent or better (used)". */
export function conditionFilterLabel(
  condition: string | null,
  orBetter: boolean,
  usedOnly: boolean,
): string | null {
  const info = reverbCondition(condition);
  if (!info) return null;
  if (info.kind !== "grade") return info.label;
  if (!orBetter) return `${info.label} only`;
  return usedOnly ? `${info.label} or better (used)` : `${info.label} or better`;
}

// ---------------------------------------------------------------------------
// Brands
// ---------------------------------------------------------------------------

export interface ReverbBrand {
  name: string;
  aliases: string[];
}

export const REVERB_BRANDS: ReverbBrand[] = [
  { name: "Fender", aliases: ["fender"] },
  { name: "Squier", aliases: ["squier", "squire"] },
  { name: "Gibson", aliases: ["gibson"] },
  { name: "Epiphone", aliases: ["epiphone"] },
  { name: "PRS", aliases: ["prs", "paul reed smith"] },
  { name: "Ibanez", aliases: ["ibanez"] },
  { name: "Gretsch", aliases: ["gretsch"] },
  { name: "Martin", aliases: ["martin"] },
  { name: "Taylor", aliases: ["taylor"] },
  { name: "Yamaha", aliases: ["yamaha"] },
  { name: "Guild", aliases: ["guild"] },
  { name: "Rickenbacker", aliases: ["rickenbacker", "rickenbaker"] },
  { name: "ESP", aliases: ["esp"] },
  { name: "LTD", aliases: ["ltd"] },
  { name: "Jackson", aliases: ["jackson"] },
  { name: "Charvel", aliases: ["charvel"] },
  { name: "Schecter", aliases: ["schecter"] },
  { name: "Sterling", aliases: ["sterling"] },
  {
    name: "Music Man",
    aliases: ["music man", "musicman", "ernie ball music man", "ernie ball"],
  },
  { name: "Washburn", aliases: ["washburn"] },
  { name: "Kiesel", aliases: ["kiesel"] },
  { name: "Cort", aliases: ["cort"] },
  { name: "Danelectro", aliases: ["danelectro"] },
  { name: "Reverend", aliases: ["reverend"] },
  { name: "Suhr", aliases: ["suhr"] },
  { name: "Godin", aliases: ["godin"] },
  { name: "Seagull", aliases: ["seagull"] },
  { name: "Eastman", aliases: ["eastman"] },
  { name: "Alvarez", aliases: ["alvarez"] },
  { name: "Takamine", aliases: ["takamine"] },
  { name: "Ovation", aliases: ["ovation"] },
  { name: "Hohner", aliases: ["hohner"] },
  { name: "Harmony", aliases: ["harmony"] },
  { name: "Silvertone", aliases: ["silvertone"] },
  { name: "Airline", aliases: ["airline"] },
  { name: "Teisco", aliases: ["teisco"] },
  { name: "National", aliases: ["national"] },
  { name: "Dobro", aliases: ["dobro"] },
  { name: "Regal", aliases: ["regal"] },
  { name: "Marshall", aliases: ["marshall"] },
  { name: "Vox", aliases: ["vox"] },
  { name: "Orange", aliases: ["orange"] },
  { name: "Mesa Boogie", aliases: ["mesa boogie", "mesa/boogie", "mesa", "boogie"] },
  { name: "Peavey", aliases: ["peavey"] },
  { name: "Blackstar", aliases: ["blackstar"] },
  { name: "Line 6", aliases: ["line 6", "line6"] },
  { name: "EVH", aliases: ["evh"] },
  { name: "Friedman", aliases: ["friedman"] },
  { name: "Boss", aliases: ["boss"] },
  { name: "Roland", aliases: ["roland"] },
  { name: "Korg", aliases: ["korg"] },
  { name: "Moog", aliases: ["moog"] },
  { name: "Novation", aliases: ["novation"] },
  { name: "Arturia", aliases: ["arturia"] },
  { name: "Elektron", aliases: ["elektron"] },
  { name: "Akai", aliases: ["akai"] },
  { name: "Sequential", aliases: ["sequential", "dave smith"] },
  { name: "Behringer", aliases: ["behringer"] },
  { name: "Nord", aliases: ["nord"] },
  { name: "Casio", aliases: ["casio"] },
  { name: "Strymon", aliases: ["strymon"] },
  { name: "MXR", aliases: ["mxr"] },
  { name: "Dunlop", aliases: ["dunlop"] },
  { name: "Electro-Harmonix", aliases: ["electro harmonix", "electro-harmonix", "ehx"] },
  { name: "TC Electronic", aliases: ["tc electronic", "tc-electronics"] },
  { name: "Walrus Audio", aliases: ["walrus audio", "walrus"] },
  { name: "EarthQuaker Devices", aliases: ["earthquaker devices", "earthquaker", "eqd"] },
  { name: "Fulltone", aliases: ["fulltone"] },
  { name: "Way Huge", aliases: ["way huge"] },
  { name: "JHS", aliases: ["jhs"] },
  { name: "Wampler", aliases: ["wampler"] },
  { name: "Xotic", aliases: ["xotic"] },
  { name: "Zoom", aliases: ["zoom"] },
  { name: "Shure", aliases: ["shure"] },
  { name: "Sennheiser", aliases: ["sennheiser"] },
  { name: "AKG", aliases: ["akg"] },
  { name: "Rode", aliases: ["rode"] },
  { name: "Audio-Technica", aliases: ["audio technica", "audio-technica"] },
  { name: "Focusrite", aliases: ["focusrite"] },
  { name: "Universal Audio", aliases: ["universal audio"] },
  { name: "PreSonus", aliases: ["presonus"] },
  { name: "Audient", aliases: ["audient"] },
  { name: "Mackie", aliases: ["mackie"] },
  { name: "RME", aliases: ["rme"] },
  { name: "Tascam", aliases: ["tascam"] },
  { name: "Sony", aliases: ["sony"] },
  { name: "Tama", aliases: ["tama"] },
  { name: "Pearl", aliases: ["pearl"] },
  { name: "Ludwig", aliases: ["ludwig"] },
  { name: "Drum Workshop", aliases: ["drum workshop", "dw"] },
  { name: "Alesis", aliases: ["alesis"] },
  { name: "Zildjian", aliases: ["zildjian"] },
  { name: "Sabian", aliases: ["sabian"] },
  { name: "Meinl", aliases: ["meinl"] },
  { name: "Paiste", aliases: ["paiste"] },
];

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function phraseRegExp(phrase: string): RegExp {
  const body = escapeRegExp(phrase.trim().toLowerCase()).replace(/\s+/g, "\\s+");
  return new RegExp(`(?:^|[^a-z0-9])${body}(?:[^a-z0-9]|$)`, "i");
}

/** True when any name or alias of the brand appears as a whole phrase. */
export function brandMentioned(brandName: string, text: string): boolean {
  const brand = findBrandByName(brandName);
  if (!brand) return false;
  const lower = text.toLowerCase();
  return brand.aliases.some((alias) => phraseRegExp(alias).test(lower));
}

export function findBrandByName(
  value: string,
): ReverbBrand | null {
  const norm = value.trim().toLowerCase().replace(/\s+/g, " ");
  if (!norm) return null;
  for (const brand of REVERB_BRANDS) {
    if (brand.name.toLowerCase() === norm) return brand;
    if (brand.aliases.some((alias) => alias === norm)) return brand;
  }
  return null;
}

function orangeBrandAllowed(text: string): boolean {
  return /\b(?:amps?|amplifiers?|heads?|cabs?|cabinets?|combos?|rockerverb|tiny terror|crush|th ?30|or ?15|micro dark|dual dark|pedals?|orange rockerverb|orange crush|orange amp)\b/i.test(
    text,
  );
}

/** "Orange" is also a colour; only treat it as a brand around amp words. */
export function brandAllowedInText(brandName: string, text: string): boolean {
  return brandName !== "Orange" || orangeBrandAllowed(text);
}

/** First brand named in the text, in written order (for the fallback plan). */
export function findBrandInText(text: string): string | null {
  const lower = text.toLowerCase();
  let best: { name: string; index: number; length: number } | null = null;
  for (const brand of REVERB_BRANDS) {
    if (brand.name === "Orange" && !orangeBrandAllowed(text)) continue;
    for (const alias of brand.aliases) {
      const match = phraseRegExp(alias).exec(lower);
      if (!match) continue;
      const index = match.index + match[0].toLowerCase().indexOf(alias.replace(/\s+/g, " ").slice(0, 3));
      if (
        best === null ||
        index < best.index ||
        (index === best.index && alias.length > best.length)
      ) {
        best = { name: brand.name, index, length: alias.length };
      }
    }
  }
  return best?.name ?? null;
}

// ---------------------------------------------------------------------------
// Countries
// ---------------------------------------------------------------------------

export const REVERB_COUNTRIES: Record<string, { name: string; aliases: string[] }> = {
  US: {
    name: "United States",
    aliases: ["us", "usa", "u.s.", "u.s.a.", "united states", "america", "american"],
  },
  GB: {
    name: "United Kingdom",
    aliases: ["uk", "u.k.", "united kingdom", "england", "britain", "british", "scotland", "wales"],
  },
  CA: { name: "Canada", aliases: ["canada", "canadian"] },
  AU: { name: "Australia", aliases: ["australia", "australian", "aussie"] },
  DE: { name: "Germany", aliases: ["germany", "german", "deutschland"] },
  FR: { name: "France", aliases: ["france", "french"] },
  JP: { name: "Japan", aliases: ["japan", "japanese"] },
  IT: { name: "Italy", aliases: ["italy", "italian"] },
  ES: { name: "Spain", aliases: ["spain", "spanish"] },
  NL: { name: "Netherlands", aliases: ["netherlands", "dutch", "holland"] },
  SE: { name: "Sweden", aliases: ["sweden", "swedish"] },
  MX: { name: "Mexico", aliases: ["mexico", "mexican"] },
};

export function normalizeCountryCode(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim().toLowerCase().replace(/[^a-z]/g, "");
  if (!text) return null;
  for (const [code, info] of Object.entries(REVERB_COUNTRIES)) {
    if (code.toLowerCase() === text) return code;
    if (info.aliases.some((alias) => alias.replace(/[^a-z]/g, "") === text)) {
      return code;
    }
  }
  return null;
}

export function countryName(code: string | null | undefined): string | null {
  if (!code) return null;
  return REVERB_COUNTRIES[code]?.name ?? null;
}

/** True when the request names this country in any common form. */
export function countryMentioned(code: string, text: string): boolean {
  const info = REVERB_COUNTRIES[code];
  if (!info) return false;
  const lower = text.toLowerCase();
  return info.aliases.some((alias) => phraseRegExp(alias).test(lower));
}

const COUNTRY_ALTERNATION = Object.values(REVERB_COUNTRIES)
  .flatMap((info) => info.aliases)
  .sort((a, b) => b.length - a.length)
  .map((alias) => escapeRegExp(alias).replace(/\s+/g, "\\s+"))
  .join("|");

/** Built-in fallback: "US seller", "ships from Japan", "located in the UK". */
export function findLocatedCountry(request: string): string | null {
  const lower = request.toLowerCase();
  const match = new RegExp(
    `\\b(?:from|located in|based in|ships from|shipping from|sold from|shipped from)\\s+(?:the\\s+)?(${COUNTRY_ALTERNATION})\\b`,
  ).exec(lower);
  if (!match) return null;
  const context = lower.slice(Math.max(0, match.index - 12), match.index);
  // "Made in Japan" describes the model, not where the item ships from.
  if (/\bmade\s+in\s*$/.test(context)) return null;
  return normalizeCountryCode(match[1]);
}

/** Built-in fallback: "ships to US", "shipping to Canada". */
export function findShipsToCountry(request: string): string | null {
  const lower = request.toLowerCase();
  const match = new RegExp(
    `\\b(?:ships?|shipping|delivers?|delivery|postage)\\s+to\\s+(?:the\\s+)?(${COUNTRY_ALTERNATION})\\b`,
  ).exec(lower);
  return match ? normalizeCountryCode(match[1]) : null;
}

// ---------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------

/** Splits a phrase into lowercase alphanumeric tokens. */
export function planTokens(value: string): string[] {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

/** Loose singular/plural match used to compare shopper words with filters. */
export function wordVariants(word: string): string[] {
  const set = new Set<string>([word]);
  if (word.length >= 3) {
    if (word.endsWith("ies")) set.add(`${word.slice(0, -3)}y`);
    if (word.endsWith("es")) set.add(word.slice(0, -2));
    if (word.endsWith("s")) set.add(word.slice(0, -1));
    else {
      set.add(`${word}s`);
      set.add(`${word}es`);
      if (word.endsWith("y")) set.add(`${word.slice(0, -1)}ies`);
    }
  }
  return Array.from(set);
}

/** True when an excluded word/phrase occurs in the text (loose plurals). */
export function exclusionMatches(text: string, excluded: string): boolean {
  const tokens = planTokens(excluded);
  if (tokens.length === 0) return false;
  const lower = text.toLowerCase();
  const variants = tokens.map((token) => wordVariants(token).map(escapeRegExp));
  let pattern = "(?:^|[^a-z0-9])";
  for (let index = 0; index < variants.length; index += 1) {
    if (index > 0) pattern += "[\\s-]+";
    pattern += `(?:${variants[index].join("|")})`;
  }
  pattern += "(?:[^a-z0-9]|$)";
  return new RegExp(pattern, "i").test(lower);
}
