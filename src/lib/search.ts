import { LISTINGS } from "./catalog";
import { matchTokens } from "./parser";
import {
  CATEGORY_LABELS,
  CONDITION_RANK,
  type Brief,
  type SeedListing,
} from "./types";

export interface ScoredListing {
  listing: SeedListing;
  score: number;
  relevance: number;
}

export interface SearchOutcome {
  results: ScoredListing[];
  textMatchCount: number;
  relaxedMustHaves: boolean;
  relaxedCondition: boolean;
}

interface ListingIndex {
  listing: SeedListing;
  tokenSet: Set<string>;
  phrases: string[][];
}

const LISTING_INDEX: ListingIndex[] = LISTINGS.map((listing) => {
  const tags = listing.tags.map((tag) => matchTokens(tag));
  const titleTokens = matchTokens(listing.title);
  const categoryTokens = matchTokens(
    `${listing.categoryLabel} ${listing.category.replace("-", " ")}`,
  );
  const tokenSet = new Set<string>([
    ...tags.flat(),
    ...titleTokens,
    ...categoryTokens,
  ]);
  const phrases = tags.filter((tokens) => tokens.length > 1);
  return { listing, tokenSet, phrases };
});

function keywordRelevance(
  index: ListingIndex,
  queryTokens: Set<string>,
): number {
  if (queryTokens.size === 0) return 0;
  let hits = 0;
  for (const token of queryTokens) {
    if (index.tokenSet.has(token)) hits += 1;
  }
  if (hits === 0) return 0;
  let phraseMatches = 0;
  for (const phrase of index.phrases) {
    if (phrase.every((token) => queryTokens.has(token))) phraseMatches += 1;
  }
  return hits * 4 + Math.min(phraseMatches, 3) * 2;
}

function hasMustHaves(listing: SeedListing, mustHaves: string[]): boolean {
  if (mustHaves.length === 0) return true;
  return mustHaves.every((feature) =>
    listing.tags.some((tag) => {
      const normalizedTag = tag.toLowerCase();
      return (
        normalizedTag === feature ||
        normalizedTag.includes(feature) ||
        `${normalizedTag}s` === feature
      );
    }),
  );
}

function qualityScore(listing: SeedListing, budget: number): number {
  const conditionScore = listing.conditionRank * 1.6;
  const ratingScore = listing.sellerRating * 2;
  const freshness =
    listing.listedDays <= 7 ? 1.5 : listing.listedDays > 14 ? -0.5 : 0.5;
  const distanceScore = -listing.distance * 0.25;
  const salesScore = Math.min(2, listing.sellerSales / 30);
  const priceFit =
    listing.price <= budget
      ? 6 + Math.min(4, ((budget - listing.price) / budget) * 6)
      : Math.max(-2, 4 - ((listing.price - budget) / budget) * 8);
  return (
    conditionScore +
    ratingScore +
    freshness +
    distanceScore +
    salesScore +
    priceFit
  );
}

export function findMatches(brief: Brief): SearchOutcome {
  const queryTokens = new Set(
    brief.keywords.flatMap((keyword) => matchTokens(keyword)),
  );

  const inCategory = LISTING_INDEX.filter(
    (index) =>
      brief.category === "all" || index.listing.category === brief.category,
  );

  let afterText: Array<{ index: ListingIndex; relevance: number }>;
  if (queryTokens.size === 0) {
    afterText = inCategory.map((index) => ({ index, relevance: 0 }));
  } else {
    const scored = inCategory
      .map((index) => ({ index, relevance: keywordRelevance(index, queryTokens) }))
      .filter((entry) => entry.relevance > 0);

    if (scored.length === 0) {
      return {
        results: [],
        textMatchCount: 0,
        relaxedMustHaves: false,
        relaxedCondition: false,
      };
    }

    const topRelevance = Math.max(...scored.map((entry) => entry.relevance));
    afterText = scored.filter(
      (entry) => entry.relevance >= topRelevance - 3,
    );
  }

  const textMatchCount = afterText.length;

  let pool = afterText.map((entry) => entry.index.listing);
  let relaxedMustHaves = false;
  let relaxedCondition = false;

  if (brief.mustHaves.length > 0) {
    const filtered = pool.filter((listing) =>
      hasMustHaves(listing, brief.mustHaves),
    );
    if (filtered.length > 0) {
      pool = filtered;
    } else {
      relaxedMustHaves = true;
    }
  }

  if (brief.condition) {
    const neededRank = CONDITION_RANK[brief.condition];
    const filtered = pool.filter(
      (listing) => listing.conditionRank >= neededRank,
    );
    if (filtered.length > 0) {
      pool = filtered;
    } else {
      relaxedCondition = true;
    }
  }

  const relevanceById = new Map(
    afterText.map((entry) => [entry.index.listing.id, entry.relevance]),
  );

  const results: ScoredListing[] = pool
    .map((listing) => {
      const relevance = relevanceById.get(listing.id) ?? 0;
      return {
        listing,
        relevance,
        score: relevance + qualityScore(listing, brief.budget),
      };
    })
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (a.listing.price !== b.listing.price) {
        return a.listing.price - b.listing.price;
      }
      return a.listing.id.localeCompare(b.listing.id);
    });

  return { results, textMatchCount, relaxedMustHaves, relaxedCondition };
}

export function categoryLabelFor(id: string): string {
  return CATEGORY_LABELS[id as keyof typeof CATEGORY_LABELS] ?? "Everything";
}
