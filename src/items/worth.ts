// How the Loot tab words an item's price: per item, with the player's stack total.
import { formatPrice, type PriceAnswer } from "../data/prices.ts";

/** A price in short: "4 ex", "2.3 div"; a Divine Orb in exalted, since that's what it's traded for. */
export const priceText = (p: PriceAnswer) => (p.name === "Divine Orb" ? `${Math.round(p.exalted)} ex` : formatPrice(p));

/** "Stack Size: 7/20" in the copied text: how many the player holds. */
export function stackSize(text: string): number | undefined {
  const m = text.match(/^Stack Size:\s*([\d,.\s]+)\//m);
  const n = m ? Number(m[1].replace(/[,.\s]/g, "")) : NaN;
  return Number.isFinite(n) && n > 1 ? n : undefined;
}

/** The price line under the verdict: per item, with the stack's total when there is one. */
export function worthText(p: PriceAnswer, stack?: number): string {
  if (p.name === "Exalted Orb") return `1 ex each: Exalted Orbs are what prices are counted in${stack ? ` · your ${stack} = ${stack} ex` : ""}`;
  const each = priceText(p);
  if (!stack) return `Worth ${each}`;
  const total = formatPrice({ divine: p.divine * stack, exalted: p.exalted * stack });
  return `Worth ${each} each · your ${stack} ≈ ${total}`;
}
