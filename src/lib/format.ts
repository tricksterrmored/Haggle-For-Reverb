import type { CSSProperties } from "react";

export function money(value: number): string {
  return `$${Math.round(value).toLocaleString("en-US")}`;
}

export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name;
}

export function initials(name: string): string {
  const parts = name
    .replace(/[^a-zA-Z\s]/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function clockTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function shortTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function dateLabel(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function relativeDay(timestamp: number): string {
  const then = new Date(timestamp);
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startThen = new Date(then.getFullYear(), then.getMonth(), then.getDate()).getTime();
  const days = Math.round((startToday - startThen) / 86_400_000);
  if (days <= 0) {
    return `Today, ${shortTime(timestamp)}`;
  }
  if (days === 1) return `Yesterday, ${shortTime(timestamp)}`;
  return dateLabel(timestamp);
}

export function budgetSuggestionForListing(price: number): number {
  // Close to the asking price so a single-listing mission can still reach a deal.
  return Math.max(10, Math.round((price * 0.95) / 5) * 5);
}

const AVATAR_PALETTE = [
  { bg: "#E7D8C9", fg: "#5A3A25" },
  { bg: "#D4E3D6", fg: "#245240" },
  { bg: "#E8D6DD", fg: "#5B2F43" },
  { bg: "#D6DFEC", fg: "#2A4161" },
  { bg: "#F0E0B8", fg: "#5A4215" },
  { bg: "#D9E2DA", fg: "#2E4B3C" },
  { bg: "#EFD5C8", fg: "#6A3520" },
  { bg: "#DED8EC", fg: "#433263" },
];

export function avatarColors(name: string): { bg: string; fg: string } {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) % 9973;
  }
  return AVATAR_PALETTE[hash % AVATAR_PALETTE.length];
}

export function avatarStyle(name: string): CSSProperties {
  const colors = avatarColors(name);
  return { backgroundColor: colors.bg, color: colors.fg };
}
