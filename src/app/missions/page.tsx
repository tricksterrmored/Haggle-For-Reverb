import type { Metadata } from "next";
import MissionsClient from "@/components/MissionsClient";

export const metadata: Metadata = {
  title: "My missions",
  description: "Follow your buying missions and see the deals Haggle found.",
};

export default function MissionsPage() {
  return <MissionsClient />;
}
