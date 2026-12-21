import type { Metadata } from "next";
import MarketplaceClient from "@/components/MarketplaceClient";
import { listPublicListings } from "@/lib/catalog";

export const metadata: Metadata = {
  title: "Marketplace",
  description:
    "Browse the demo classifieds board. Pick a listing and let Haggle negotiate with the seller for you.",
};

export default function MarketplacePage() {
  const listings = listPublicListings();
  return <MarketplaceClient listings={listings} />;
}
