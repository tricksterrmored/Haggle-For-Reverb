import Link from "next/link";
import { ArrowUpRight, MapPin, Star } from "lucide-react";
import {
  avatarStyle,
  budgetSuggestionForListing,
  initials,
  money,
} from "@/lib/format";
import type { PublicListing } from "@/lib/types";
import ProductArt from "./ProductArt";

function conditionClass(condition: string): string {
  return `condition-${condition.toLowerCase().replace(/\s+/g, "-")}`;
}

export default function ListingCard({ listing }: { listing: PublicListing }) {
  const want = `A ${listing.title} in ${listing.condition.toLowerCase()} condition`;
  const budget = budgetSuggestionForListing(listing.price);
  const href = `/?want=${encodeURIComponent(want)}&budget=${budget}`;

  return (
    <article className="listing-card">
      <div className="listing-media">
        <ProductArt art={listing.art} tone={listing.tone} />
        <span className={`condition-badge ${conditionClass(listing.condition)}`}>
          {listing.condition}
        </span>
        <span className="distance-badge">
          <MapPin size={11} strokeWidth={2.4} />
          {listing.distance.toFixed(1)} mi
        </span>
      </div>
      <div className="listing-body">
        <div className="listing-meta">
          <span>{listing.categoryLabel}</span>
          <span className="dot-sep">·</span>
          <span>{listing.location}</span>
        </div>
        <h3 className="listing-title">{listing.title}</h3>
        <div className="listing-price-row">
          <span className="listing-price">{money(listing.price)}</span>
          <span className="listing-ask-label">asking</span>
        </div>
        <div className="listing-seller">
          <span className="avatar avatar-sm" style={avatarStyle(listing.sellerName)}>
            {initials(listing.sellerName)}
          </span>
          <span>{listing.sellerName}</span>
          <span className="seller-rating">
            <Star size={12} fill="currentColor" strokeWidth={0} />
            {listing.sellerRating.toFixed(1)}
          </span>
        </div>
        <Link href={href} className="listing-cta">
          Let Haggle negotiate
          <ArrowUpRight size={15} strokeWidth={2.4} />
        </Link>
      </div>
    </article>
  );
}
