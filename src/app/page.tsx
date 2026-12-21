import { Suspense } from "react";
import HomeClient from "@/components/HomeClient";
import { listPublicListings } from "@/lib/catalog";

const FEATURED_IDS = [
  "trek-domane-al2",
  "sony-a6000-kit",
  "breville-bambino-plus",
  "bose-qc45",
];

export default function HomePage() {
  const listings = listPublicListings();
  const byId = new Map(listings.map((listing) => [listing.id, listing]));
  const featured = FEATURED_IDS.map((id) => byId.get(id)).filter(
    (listing): listing is NonNullable<typeof listing> => Boolean(listing),
  );

  const bike = byId.get("trek-domane-al2") ?? listings[0];
  const audio = byId.get("bose-qc45") ?? listings[1] ?? listings[0];

  return (
    <Suspense
      fallback={
        <div className="page-loading">
          <span className="spinner" />
          Loading Haggle…
        </div>
      }
    >
      <HomeClient
        featured={featured}
        totalCount={listings.length}
        hero={{ bike, audio }}
      />
    </Suspense>
  );
}
