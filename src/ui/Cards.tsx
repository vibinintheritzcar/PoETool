import { useEffect, useState } from "react";
import type { Card } from "../ai/tools.ts";
import { loadItems, type ItemData } from "../data/gameData.ts";
import { formatPrice, type PriceAnswer } from "../data/prices.ts";
import { baseToItem } from "../items/baseItem.ts";
import { ItemTooltip } from "./ItemTooltip.tsx";
import { SkillTooltip } from "./SkillTooltip.tsx";

export function PriceTag({ price }: { price: PriceAnswer }) {
  const title = `${price.divine} divine · ${price.exalted} exalted · ${price.league}${price.listings ? ` · ${price.listings} listed` : ""}`;
  return (
    <span className={`price${price.thin ? " price-thin" : ""}`} title={title}>
      <span className="price-name">{price.name}</span>
      <span className="price-value">{price.name === "Divine Orb" ? `${Math.round(price.exalted)} ex` : formatPrice(price)}</span>
      {price.change !== undefined && Math.abs(price.change) >= 1 && (
        <span className={price.change > 0 ? "price-up" : "price-down"}>
          {price.change > 0 ? "▲" : "▼"} {Math.abs(Math.round(price.change))}%
        </span>
      )}
      {price.lastLeague && <span className="price-note">last league</span>}
      {price.thin && <span className="price-note">few listed</span>}
    </span>
  );
}

function BaseCard({ name }: { name: string }) {
  const [data, setData] = useState<ItemData>();
  useEffect(() => {
    loadItems().then(setData).catch(() => {});
  }, []);
  const base = data?.bases[name];
  return base && data ? <ItemTooltip item={baseToItem(name, base, data.classes[base.c])} /> : null;
}

export function CardView({ card }: { card: Card }) {
  switch (card.kind) {
    case "gem":
      return <SkillTooltip name={card.name} level={card.level} />;
    case "base":
      return <BaseCard name={card.name} />;
    case "prices":
      return (
        <div className="price-list">
          {card.prices.map((p) => (
            <PriceTag key={p.name} price={p} />
          ))}
          <span className="credit">Prices from poe.ninja</span>
        </div>
      );
    case "trade":
      return (
        <a className="btn btn-trade" href={card.url} target="_blank" rel="noreferrer">
          {card.label} ↗
        </a>
      );
    case "wiki":
      return (
        <a className="source" href={card.url} target="_blank" rel="noreferrer">
          Wiki: {card.title} ↗
        </a>
      );
  }
}

/** Cards from one answer, with repeats (same wiki page, same gem) dropped. */
export function CardList({ cards }: { cards: Card[] }) {
  const seen = new Set<string>();
  const unique = cards.filter((c) => {
    const k = JSON.stringify(c);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  if (!unique.length) return null;
  return (
    <div className="cards">
      {unique.map((c, i) => (
        <CardView key={i} card={c} />
      ))}
    </div>
  );
}
