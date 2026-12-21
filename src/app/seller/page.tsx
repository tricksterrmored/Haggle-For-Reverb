import type { Metadata } from "next";
import SellerClient from "@/components/SellerClient";

export const metadata: Metadata = {
  title: "Seller mode",
  description:
    "Play the seller against Haggle's AI buyer. Start a test chat, get an offer, and negotiate however you like.",
};

export default function SellerPage() {
  return <SellerClient />;
}
