/**
 * Variety helpers for simulated practice sellers. The AI writes the seller's
 * messages when it is available; these moves only shape the scripted fallback
 * lines and the price holds used when the AI is busy or offline.
 */
export type SellerTactic =
  | "plain"
  | "firm"
  | "competing"
  | "deadline"
  | "budget-probe"
  | "lowball"
  | "impatient"
  | "as-is"
  | "fees"
  | "off-platform";

const FIRST_ROUND_TACTICS: SellerTactic[] = [
  "plain",
  "plain",
  "firm",
  "competing",
  "deadline",
  "budget-probe",
  "lowball",
  "as-is",
  "fees",
  "off-platform",
];

const LATER_ROUND_TACTICS: SellerTactic[] = [
  "plain",
  "plain",
  "firm",
  "competing",
  "deadline",
  "budget-probe",
  "lowball",
  "impatient",
  "as-is",
  "fees",
  "off-platform",
];

function hashString(value: string): number {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) >>> 0;
  }
  return hash;
}

function pick<T>(items: T[], seed: string): T {
  return items[hashString(seed) % items.length];
}

/**
 * Picks a seller move for a simulated counter. The choice is stable for a
 * conversation and avoids repeating the previous move twice in a row.
 */
export function pickSellerTactic(input: {
  seed: string;
  round: number;
  lastTactic?: SellerTactic | null;
}): SellerTactic {
  const base = input.round <= 1 ? FIRST_ROUND_TACTICS : LATER_ROUND_TACTICS;
  const deck = base.filter((tactic) => tactic !== input.lastTactic);
  return pick(deck, `${input.seed}:tactic:${input.round}`);
}
