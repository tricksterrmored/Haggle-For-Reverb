"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Search, Sparkles, X } from "lucide-react";
import type { PublicListing } from "@/lib/types";
import ListingCard from "./ListingCard";

const CATEGORY_ORDER = [
  "bikes",
  "cameras",
  "audio",
  "espresso",
  "gaming",
  "home-office",
  "tech",
] as const;

type SortMode = "featured" | "price-asc" | "price-desc" | "distance";

export default function MarketplaceClient({ listings }: { listings: PublicListing[] }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string>("all");
  const [sort, setSort] = useState<SortMode>("featured");

  const categories = useMemo(() => {
    return CATEGORY_ORDER.map((id) => {
      const sample = listings.find((listing) => listing.category === id);
      return {
        id,
        label: sample?.categoryLabel ?? id,
        count: listings.filter((listing) => listing.category === id).length,
      };
    }).filter((entry) => entry.count > 0);
  }, [listings]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const result = listings.filter((listing) => {
      if (category !== "all" && listing.category !== category) return false;
      if (!needle) return true;
      const haystack = [
        listing.title,
        listing.description,
        listing.sellerName,
        listing.location,
        listing.categoryLabel,
        ...listing.tags,
      ]
        .join(" ")
        .toLowerCase();
      return needle
        .split(/\s+/)
        .filter(Boolean)
        .every((word) => haystack.includes(word));
    });

    if (sort === "price-asc") {
      return [...result].sort((a, b) => a.price - b.price);
    }
    if (sort === "price-desc") {
      return [...result].sort((a, b) => b.price - a.price);
    }
    if (sort === "distance") {
      return [...result].sort((a, b) => a.distance - b.distance);
    }
    return result;
  }, [listings, query, category, sort]);

  const hasFilters = query.trim().length > 0 || category !== "all";

  function clearFilters() {
    setQuery("");
    setCategory("all");
  }

  return (
    <div className="page marketplace-page">
      <div className="container">
        <header className="page-head">
          <div>
            <span className="eyebrow">
              <Sparkles size={14} strokeWidth={2.2} />
              Demo classifieds board
            </span>
            <h1>The marketplace</h1>
            <p>
              Local listings, realistic sellers, and room to negotiate. Pick
              anything that catches your eye and Haggle will handle the back-and-forth.
            </p>
          </div>
          <Link href="/#composer" className="btn btn-primary page-head-cta">
            <Sparkles size={17} />
            Start a custom mission
          </Link>
        </header>

        <section className="market-toolbar panel" aria-label="Marketplace filters">
          <div className="search-box">
            <Search size={17} aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search bikes, cameras, sellers…"
              aria-label="Search listings"
            />
            {query && (
              <button
                type="button"
                className="search-clear"
                onClick={() => setQuery("")}
                aria-label="Clear search"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div className="cat-pills" role="group" aria-label="Categories">
            <button
              type="button"
              className={`cat-pill ${category === "all" ? "active" : ""}`}
              onClick={() => setCategory("all")}
            >
              All
              <span>{listings.length}</span>
            </button>
            {categories.map((entry) => (
              <button
                key={entry.id}
                type="button"
                className={`cat-pill ${category === entry.id ? "active" : ""}`}
                onClick={() => setCategory(entry.id)}
              >
                {entry.label}
                <span>{entry.count}</span>
              </button>
            ))}
          </div>
        </section>

        <div className="market-summary">
          <p>
            Showing <strong>{filtered.length}</strong> of {listings.length} listings
            {category !== "all" && (
              <>
                {" "}
                in <strong>{categories.find((entry) => entry.id === category)?.label}</strong>
              </>
            )}
            {query.trim() && (
              <>
                {" "}
                for “<strong>{query.trim()}</strong>”
              </>
            )}
          </p>
          <label className="sort-control">
            <span>Sort by</span>
            <select
              value={sort}
              onChange={(event) => setSort(event.target.value as SortMode)}
              aria-label="Sort listings"
            >
              <option value="featured">Featured</option>
              <option value="price-asc">Price: low to high</option>
              <option value="price-desc">Price: high to low</option>
              <option value="distance">Nearest first</option>
            </select>
          </label>
        </div>

        {filtered.length > 0 ? (
          <div className="market-grid market-grid-full">
            {filtered.map((listing) => (
              <ListingCard key={listing.id} listing={listing} />
            ))}
          </div>
        ) : (
          <div className="empty-state panel">
            <span className="empty-icon">
              <Search size={24} />
            </span>
            <h2>Nothing matches that search.</h2>
            <p>
              Try a different word, a broader category, or clear the filters to
              see everything on the board.
            </p>
            <button type="button" className="btn btn-secondary" onClick={clearFilters}>
              Clear filters
            </button>
          </div>
        )}

        {hasFilters && filtered.length > 0 && (
          <div className="market-end">
            <button type="button" className="text-link as-button" onClick={clearFilters}>
              Clear filters
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
