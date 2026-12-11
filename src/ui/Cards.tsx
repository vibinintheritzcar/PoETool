import { ExternalLink, TrendingDown, TrendingUp } from "lucide-react";
import { useEffect, useState } from "react";
import type { Card } from "../ai/tools.ts";
import { loadItems, type ItemData } from "../data/gameData.ts";
import { formatPrice, type PriceAnswer } from "../data/prices.ts";
import { loadWikiUniques, type WikiUnique } from "../data/wikiSnapshot.ts";
import { baseToItem, uniqueToItem } from "../items/baseItem.ts";
import { ItemTooltip } from "./ItemTooltip.tsx";
import { SkillTooltip } from "./SkillTooltip.tsx";

export function PriceTag({ price }: { price: PriceAnswer }) {
  const title = `${price.divine} divine · ${price.exalted} exalted · ${price.league}${price.listings ? ` · ${price.listings} listed` : ""}`;
  return (
    <span className={`price${price.thin ? " price-thin" : ""}`} title={title}>
      {price.url ? (
        <a className="price-name" href={price.url} target="_blank" rel="noreferrer" title={`${price.name} on poe.ninja`}>
          {price.name}
        </a>
      ) : (
        <span className="price-name">{price.name}</span>
      )}
      <span className="price-value">{price.name === "Divine Orb" ? `${Math.round(price.exalted)} ex` : formatPrice(price)}</span>
      {price.change !== undefined && Math.abs(price.change) >= 1 && (
        <span className={price.change > 0 ? "price-up" : "price-down"}>
          {price.change > 0 ? <TrendingUp size={12} aria-hidden="true" /> : <TrendingDown size={12} aria-hidden="true" />}
          {Math.abs(Math.round(price.change))}%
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

/** A unique's tooltip from the wiki snapshot, for when nobody pasted one. */
export function UniqueCard({ name }: { name: string }) {
  const [data, setData] = useState<ItemData>();
  const [wiki, setWiki] = useState<WikiUnique>();
  useEffect(() => {
    loadItems().then(setData).catch(() => {});
    loadWikiUniques()
      .then((u) => setWiki(u[name]))
      .catch(() => {});
  }, [name]);
  if (!data || !wiki) return null;
  const base = wiki.base ? data.bases[wiki.base] : undefined;
  return <ItemTooltip item={uniqueToItem(name, wiki, base, base ? data.classes[base.c] : wiki.class)} />;
}

export function CardView({ card }: { card: Card }) {
  switch (card.kind) {
    case "gem":
      return <SkillTooltip name={card.name} level={card.level} />;
    case "base":
      return <BaseCard name={card.name} />;
    case "unique":
      return <UniqueCard name={card.name} />;
    case "prices":
      return (
        <div className="price-list">
          {card.prices.map((p) => (
            <PriceTag key={p.name} price={p} />
          ))}
          {card.prices.length === 1 && card.prices[0].url ? (
            <a className="credit credit-link" href={card.prices[0].url} target="_blank" rel="noreferrer">
              Prices from poe.ninja
              <ExternalLink size={12} aria-hidden="true" />
            </a>
          ) : (
            <span className="credit">Prices from poe.ninja{card.prices.some((p) => p.url) ? ": click a name to open it there" : ""}</span>
          )}
        </div>
      );
    case "trade":
    case "link":
      return (
        <a className="btn btn-sm" href={card.url} target="_blank" rel="noreferrer">
          {card.label}
          <ExternalLink size={14} aria-hidden="true" />
        </a>
      );
    case "wiki":
      return (
        <a className="source" href={card.url} target="_blank" rel="noreferrer">
          Wiki: {card.title}
          <ExternalLink size={12} aria-hidden="true" />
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
