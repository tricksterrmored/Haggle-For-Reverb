import {
  CATEGORY_LABELS,
  type Brief,
  type CategoryId,
  type ConditionPref,
} from "./types";

const TOKEN_SYNONYMS: Record<string, string> = {
  bicycles: "bike",
  bikes: "bike",
  cycling: "bike",
  bicycling: "bike",
  headphone: "headphones",
  headset: "headphones",
  headsets: "headphones",
  canceling: "cancelling",
  canceled: "cancelling",
  laptops: "laptop",
  cameras: "camera",
  consoles: "console",
  desks: "desk",
  chairs: "chair",
  monitors: "monitor",
  ipads: "ipad",
  iphones: "iphone",
  macbooks: "macbook",
  earbud: "earbuds",
  phones: "phone",
  smartphone: "phone",
  smartphones: "phone",
  computers: "computer",
  games: "game",
  controllers: "controller",
  batteries: "battery",
  cables: "cable",
  pedals: "pedal",
};

const STOP_WORDS = new Set([
  "a", "an", "the", "i", "im", "id", "ill", "ive", "want", "wanna", "need",
  "needs", "needed", "looking", "look", "for", "to", "buy", "buying", "get",
  "getting", "purchase", "purchasing", "please", "would", "like", "love",
  "prefer", "preferably", "find", "help", "me", "my", "mine", "we", "us",
  "our", "with", "without", "and", "or", "but", "of", "in", "on", "at",
  "near", "around", "under", "below", "over", "above", "max", "maximum",
  "budget", "price", "prices", "pay", "spend", "spending", "up", "about",
  "some", "any", "used", "preowned", "secondhand", "second", "hand", "good",
  "great", "excellent", "bad", "fair", "new", "brand", "mint", "pristine",
  "immaculate", "condition", "conditions", "shape", "working", "fully",
  "nice", "clean", "cheap", "cheaper", "affordable", "deal", "deals",
  "ideally", "maybe", "can", "could", "you", "your", "it", "its", "is",
  "are", "be", "been", "that", "this", "those", "these", "from", "seller",
  "sellers", "local", "locally", "pickup", "pick", "only", "ready", "ride",
  "area", "town", "city", "one", "thing", "things", "something", "stuff",
  "marketplace", "classifieds", "listing", "listings", "post", "sell",
  "selling", "sale", "available", "still", "really", "very", "super", "just",
  "also", "if", "so", "than", "then", "as", "by", "off", "out", "not", "no",
  "dont", "interested", "interest", "person", "people", "he", "she", "they",
  "them", "his", "her", "their", "what", "whats", "which", "who", "how",
  "when", "where", "why", "best", "top", "quality", "option", "options",
  "something", "anything", "everything", "guarantee", "guaranteed", "work",
  "works", "fast", "quickly", "soon", "today", "week", "weekend", "dollar",
  "dollars", "buck", "bucks", "usd", "spending", "low", "lower", "high",
  "higher", "little", "bit", "pretty", "quite", "such", "into", "onto",
  "have", "has", "had", "having", "do", "does", "did", "will", "should",
]);

const CATEGORY_RULES: Array<{
  category: Exclude<CategoryId, "all">;
  patterns: RegExp[];
}> = [
  {
    category: "bikes",
    patterns: [
      /\b(road bike|road bicycle|gravel bike|commuter bike|racing bike|bike|bicycle|cycling)\b/,
      /\b(trek domane|specialized allez|cannondale caad|giant contend|domane|allez|caad)\b/,
    ],
  },
  {
    category: "cameras",
    patterns: [
      /\b(camera|cameras|mirrorless|dslr|photography|vlogging camera|point and shoot)\b/,
      /\b(sony a\d|fujifilm|fuji x|canon eos|olympus om|lumix|x-t30|a6000)\b/,
    ],
  },
  {
    category: "espresso",
    patterns: [
      /\b(espresso|coffee machine|coffee maker|latte machine|cappuccino machine|barista)\b/,
      /\b(breville|gaggia|delonghi|dedica|bambino|barista express)\b/,
    ],
  },
  {
    category: "audio",
    patterns: [
      /\b(headphones?|headset|earbuds|earphones|airpods|noise[- ]?cancel+ing|active noise|anc)\b/,
      /\b(airpods max|sony wh|bose qc|quietcomfort|sennheiser|momentum)\b/,
    ],
  },
  {
    category: "gaming",
    patterns: [
      /\b(ps5|playstation|xbox|nintendo|switch|console|gaming|steam deck|video game)\b/,
      /\b(dualsense|series x|switch oled)\b/,
    ],
  },
  {
    category: "home-office",
    patterns: [
      /\b(standing desk|sit stand|office chair|desk chair|ergonomic chair|monitor|herman miller|aeron|steelcase|flexispot|uplift|idasen|home office)\b/,
      /\b(desk|chair)\b/,
    ],
  },
  {
    category: "tech",
    patterns: [
      /\b(macbook|laptop|ipad|tablet|iphone|smartphone|phone|computer|apple)\b/,
      /\b(m1|m2|pencil)\b/,
    ],
  },
];

const CONDITION_WORDS = new Set([
  "like", "new", "brand", "mint", "pristine", "immaculate", "sealed",
  "unopened", "condition", "excellent", "good", "great", "fair", "decent",
  "shape", "better", "or", "than",
]);

const FEATURE_WORDS: Array<{ name: string; pattern: RegExp }> = [
  { name: "charger", pattern: /\bchargers?\b/ },
  { name: "box", pattern: /\bbox\b/ },
  { name: "case", pattern: /\bcases?\b/ },
  { name: "lens", pattern: /\blens(es)?\b/ },
  { name: "controller", pattern: /\bcontrollers?\b/ },
  { name: "pedal", pattern: /\bpedals?\b/ },
  { name: "battery", pattern: /\bbatter(y|ies)\b/ },
  { name: "cable", pattern: /\bcables?\b/ },
  { name: "warranty", pattern: /\bwarranty\b/ },
  { name: "receipt", pattern: /\breceipt\b/ },
  { name: "dock", pattern: /\bdock\b/ },
  { name: "pencil", pattern: /\bpencils?\b/ },
  { name: "tamper", pattern: /\btamper\b/ },
  { name: "portafilter", pattern: /\bportafilter\b/ },
  { name: "game", pattern: /\bgames?\b/ },
  { name: "keyboard", pattern: /\bkeyboard\b/ },
  { name: "bag", pattern: /\bbags?\b/ },
  { name: "cover", pattern: /\bcovers?\b/ },
];

function normalize(input: string): string {
  return input
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function canonicalToken(token: string): string {
  return TOKEN_SYNONYMS[token] ?? token;
}

/** Tokenizes listing tags, titles and descriptions for matching. */
export function matchTokens(input: string): string[] {
  const base = normalize(input)
    .split(" ")
    .filter(Boolean)
    .map(canonicalToken);
  return addJoinedModelTokens(base);
}

function addJoinedModelTokens(tokens: string[]): string[] {
  const out = [...tokens];
  for (let i = 0; i < tokens.length - 1; i += 1) {
    const first = tokens[i];
    const second = tokens[i + 1];
    const joined = `${first}${second}`;
    if (
      first.length <= 2 &&
      second.length <= 5 &&
      joined.length <= 8 &&
      /\d/.test(joined)
    ) {
      out.push(joined);
    }
  }
  return out;
}

function stripNumbersAndBudget(raw: string): string {
  return raw
    .replace(/\$\s?\d[\d,]*(?:\.\d+)?/g, " ")
    .replace(/\b\d[\d,]*(?:\.\d+)?\s*(?:usd|dollars?|bucks)\b/g, " ")
    .replace(/\b\d[\d,]*(?:\.\d+)?\b/g, " ")
    .replace(/\b(?:usd|dollars?|bucks)\b/g, " ");
}

function extractBudgetFromText(raw: string): number | null {
  const patterns = [
    /(?:budget(?:\s+is|\s+of|:)?|max(?:imum)?(?:\s+budget)?|up to|at most|no more than|under|below|less than|around|about|for)\s*\$?\s*(\d[\d,]*(?:\.\d+)?)/i,
    /\$\s?(\d[\d,]*(?:\.\d+)?)/,
  ];
  for (const pattern of patterns) {
    const match = raw.match(pattern);
    if (match) {
      const value = Number(match[1].replace(/,/g, ""));
      if (Number.isFinite(value) && value > 0) return Math.round(value);
    }
  }
  return null;
}

function detectCondition(lower: string): ConditionPref {
  if (/\b(like new|brand new|mint|pristine|immaculate|new condition|unopened|sealed|never used|barely used)\b/.test(lower)) {
    return "Like new";
  }
  if (/\b(excellent|immaculate|flawless)\b/.test(lower)) {
    return "Excellent";
  }
  if (
    /\b(?:in\s+)?(?:good|great|decent|nice)\s+(?:condition|shape|nick|working order)\b/.test(lower) ||
    /\b(?:good|great)\s+(?:condition|shape)\b/.test(lower)
  ) {
    return "Good";
  }
  return null;
}

function detectCategory(lower: string): CategoryId {
  let best: CategoryId = "all";
  let bestScore = 0;
  for (const rule of CATEGORY_RULES) {
    const score = rule.patterns.reduce(
      (total, pattern) => total + (pattern.test(lower) ? 1 : 0),
      0,
    );
    if (score > bestScore) {
      best = rule.category;
      bestScore = score;
    }
  }
  return best;
}

function detectMustHaves(lower: string): string[] {
  const found = new Set<string>();
  const clauses = lower.split(/[.,;!?]/);
  const trigger = /\b(with|including|includes?|comes with|must have|must include|needs? to include|has)\b/;
  for (const clause of clauses) {
    if (!trigger.test(clause)) continue;
    for (const feature of FEATURE_WORDS) {
      if (feature.pattern.test(clause)) found.add(feature.name);
    }
  }
  return Array.from(found);
}

function queryTokens(raw: string): string[] {
  const withoutNumbers = stripNumbersAndBudget(raw.toLowerCase());
  const normalized = normalize(withoutNumbers);
  const base = normalized
    .split(" ")
    .filter(Boolean)
    .map(canonicalToken)
    .filter((token) => !STOP_WORDS.has(token))
    .filter((token) => !CONDITION_WORDS.has(token));
  const tokens = addJoinedModelTokens(base);
  return Array.from(new Set(tokens)).slice(0, 12);
}

function detectItem(category: CategoryId, lower: string, keywords: string[]): string {
  switch (category) {
    case "bikes":
      return "Road bike";
    case "cameras":
      return "Mirrorless camera";
    case "espresso":
      return "Espresso machine";
    case "audio":
      return /\b(noise[- ]?cancel|anc)\b/.test(lower)
        ? "Noise-cancelling headphones"
        : "Headphones";
    case "gaming": {
      if (/\b(ps5|playstation)\b/.test(lower)) return "PS5 console";
      if (/\bxbox\b/.test(lower)) return "Xbox console";
      if (/\b(nintendo|switch)\b/.test(lower)) return "Nintendo Switch";
      return "Gaming console";
    }
    case "home-office": {
      if (/\bchair\b/.test(lower)) {
        return /\b(office|ergonomic|desk|gaming)\b/.test(lower)
          ? "Office chair"
          : "Chair";
      }
      if (/\bmonitor\b/.test(lower)) return "Monitor";
      if (/\bdesk\b/.test(lower)) {
        return /\b(standing|sit stand|adjustable|electric)\b/.test(lower)
          ? "Standing desk"
          : "Desk";
      }
      return "Home office gear";
    }
    case "tech": {
      if (/\bmacbook\b/.test(lower)) return "MacBook laptop";
      if (/\b(laptop|computer)\b/.test(lower)) return "Laptop";
      if (/\b(ipad|tablet)\b/.test(lower)) return "Tablet";
      if (/\biphone\b/.test(lower)) return "iPhone";
      if (/\b(phone|smartphone)\b/.test(lower)) return "Smartphone";
      return "Tech";
    }
    default: {
      const words = keywords.filter((word) => !/^\d+$/.test(word)).slice(0, 4);
      if (words.length === 0) return "Something good";
      const phrase = words.join(" ");
      return phrase.charAt(0).toUpperCase() + phrase.slice(1);
    }
  }
}

function summarise(brief: Omit<Brief, "summary">): string {
  const parts = [brief.item];
  parts.push(
    brief.condition
      ? `${brief.condition} condition or better`
      : "Any condition",
  );
  parts.push(`up to ${brief.budget.toLocaleString("en-US")}`);
  return parts.join(" · ");
}

export function parseRequest(request: string, budgetInput: number): Brief {
  const raw = request.trim().replace(/\s+/g, " ");
  const lower = raw.toLowerCase();
  const budget =
    Number.isFinite(budgetInput) && budgetInput > 0
      ? Math.round(budgetInput)
      : (extractBudgetFromText(lower) ?? 100);

  const category = detectCategory(lower);
  const condition = detectCondition(lower);
  const mustHaves = detectMustHaves(lower);
  const keywords = queryTokens(raw);
  const item = detectItem(category, lower, keywords);

  const core: Omit<Brief, "summary"> = {
    item,
    category,
    categoryLabel: CATEGORY_LABELS[category],
    keywords,
    condition,
    mustHaves,
    budget,
    raw,
  };

  return { ...core, summary: summarise(core) };
}

export function extractBudget(request: string): number | null {
  return extractBudgetFromText(request);
}

export { CONDITION_WORDS };
