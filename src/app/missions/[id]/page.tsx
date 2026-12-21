import type { Metadata } from "next";
import MissionRoom from "@/components/MissionRoom";

export const metadata: Metadata = {
  title: "Negotiation room",
  description:
    "Watch Haggle negotiate with sellers in real time and approve the best deal.",
};

export default function MissionPage() {
  return <MissionRoom />;
}
