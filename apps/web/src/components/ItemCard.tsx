// An item drawn the way the game shows it: a header in the rarity's colour, then PoB's own tooltip
// text (properties, requirements, modifiers, corruption, flavour text), centred. The text comes
// from Path of Building (host.lua's `tooltip`), so it's what desktop PoB shows; the picture is the
// game's, from RePoE (data/itemArt.ts), at the bottom as poe.ninja shows it. PoB's comparison
// with the equipped item ("Equipping this item… will give you") folds away under the card.
import type { ReactNode } from "react";
import type { TooltipLine, TooltipRequest } from "../engine/protocol.ts";
import { useItemArt } from "../data/itemArt.ts";
import { Lines, plain, usePobTooltip } from "./PobTooltip.tsx";

const COMPARE = /^(Equipping|Removing) this item/;

/** Splits PoB's item tooltip into the name, the item's own text, and the comparison. */
export function splitItemTooltip(lines: TooltipLine[]) {
  const firstSep = lines.findIndex((l) => l.separator);
  const head = firstSep < 0 ? lines.slice(0, 1) : lines.slice(0, firstSep);
  const rest = lines.slice(head.length);
  const at = rest.findIndex((l) => !l.separator && COMPARE.test(plain(l.text ?? "")));
  const body = (at < 0 ? rest : rest.slice(0, at))
    .filter((l, i, all) => !(l.separator && (i === 0 || i === all.length - 1)))
    // The game writes "Requires: Level 65, 91 Dex"; PoB leaves out the colon.
    .map((l) => (l.text && /^Requires /.test(plain(l.text)) ? { ...l, text: l.text.replace("Requires ", "Requires: ") } : l));
  const compare = at < 0 ? [] : rest.slice(at);
  return { head, body, compare };
}

export function ItemCard({
  request,
  rarity,
  fallback,
  mark,
  label,
  compareLabel = "What it changes in Path of Building",
  flagged = false,
}: {
  request: TooltipRequest | null;
  /** NORMAL, MAGIC, RARE, UNIQUE or RELIC, for the colours before PoB's tooltip arrives. */
  rarity?: string;
  /** Shown while PoB builds the tooltip, and when the build has no PoB code. */
  fallback: ReactNode;
  /** A modifier line to highlight (the one a step adds). */
  mark?: string;
  /** A small label over the card, like the slot. */
  label?: ReactNode;
  compareLabel?: string;
  /** Outlined: the plan changes this item, or it differs from the target. */
  flagged?: boolean;
}) {
  const tooltip = usePobTooltip(request, true);
  const art = useItemArt(tooltip?.item);
  const tone = (tooltip?.header ?? rarity ?? "NORMAL").toLowerCase();
  if (!tooltip) return <>{fallback}</>;
  const { head, body, compare } = splitItemTooltip(tooltip.lines);
  const marked = mark ? (text: string) => text === mark.trim() : undefined;
  return (
    <div className={`item-card tone-${tone}${flagged ? " is-flagged" : ""}`}>
      {label && <div className="item-card-label">{label}</div>}
      <div className="item-card-head">
        <Lines lines={head} />
      </div>
      <div className="item-card-body pob-tooltip">
        <Lines lines={body} mark={marked} />
        {art && <img className="item-card-art" src={art} alt="" loading="lazy" decoding="async" />}
      </div>
      {compare.length > 0 && (
        <details className="item-card-compare">
          <summary>{compareLabel}</summary>
          <div className="pob-tooltip">
            <Lines lines={compare} />
          </div>
        </details>
      )}
    </div>
  );
}
