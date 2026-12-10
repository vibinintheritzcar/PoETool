import { useEffect, useState } from "react";
import { artUrl, findBase, loadItems, type ItemData } from "../data/gameData.ts";
import type { ParsedItem, ParsedMod } from "../items/parse.ts";
import { Markup } from "./Markup.tsx";
import "./tooltip.css";

const RARITY_CLASS: Record<string, string> = {
  Normal: "normal",
  Magic: "magic",
  Rare: "rare",
  Unique: "unique",
  Gem: "gem",
  Currency: "currency",
};

function useItemData() {
  const [data, setData] = useState<ItemData>();
  useEffect(() => {
    loadItems().then(setData).catch(() => {});
  }, []);
  return data;
}

function Requirements({ item }: { item: ParsedItem }) {
  const r = item.requirements;
  const parts = [
    r.level ? `Level ${r.level}` : undefined,
    r.str ? `${r.str} Str` : undefined,
    r.dex ? `${r.dex} Dex` : undefined,
    r.int ? `${r.int} Int` : undefined,
  ].filter(Boolean);
  if (!parts.length) return null;
  return (
    <p className="tt-line tt-dim">
      Requires <span className="tt-value">{parts.join(", ")}</span>
    </p>
  );
}

function ModLine({ mod }: { mod: ParsedMod }) {
  const detail = [mod.affix && (mod.affix === "prefix" ? "Prefix" : "Suffix"), mod.name && `"${mod.name}"`, mod.tier && `tier ${mod.tier}`]
    .filter(Boolean)
    .join(" · ");
  return (
    <p className={`tt-line tt-mod tt-mod-${mod.kind}`} title={detail || undefined}>
      <Markup text={mod.text} />
      {mod.tier ? <span className="tt-tier">T{mod.tier}</span> : null}
    </p>
  );
}

/** A tooltip for a pasted item (or a base type turned into one with baseToItem). */
export function ItemTooltip({ item }: { item: ParsedItem }) {
  const data = useItemData();
  const rarity = RARITY_CLASS[item.rarity] ?? "normal";
  const unique = item.rarity === "Unique" ? data?.uniques[item.name] : undefined;
  const base = data ? findBase(data, item.name, item.baseType) : undefined;
  const art = artUrl(unique?.art ?? base?.[1].art);
  const groups: ParsedMod[][] = [
    item.mods.filter((m) => m.kind === "enchant"),
    item.mods.filter((m) => m.kind === "rune"),
    item.mods.filter((m) => m.kind === "implicit"),
    item.mods.filter((m) => m.kind === "granted"),
    item.mods.filter((m) => !["enchant", "rune", "implicit", "granted"].includes(m.kind)),
  ].filter((g) => g.length);
  const flags = (["corrupted", "unidentified", "mirrored", "sanctified"] as const).filter((f) => item[f]);

  return (
    <article className={`tt tt-${rarity}`} aria-label={`${item.name}${item.baseType ? `, ${item.baseType}` : ""}`}>
      <header className="tt-head">
        <h3 className="tt-name">{item.name}</h3>
        {item.baseType && <p className="tt-base">{item.baseType}</p>}
      </header>
      <div className="tt-body">
        {art && (
          <img
            className="tt-art"
            src={art}
            alt=""
            loading="lazy"
            onError={(e) => (e.currentTarget.style.display = "none")}
          />
        )}
        {(item.itemClass || item.tags.length > 0) && (
          <p className="tt-line tt-dim">{item.tags.length ? item.tags.join(", ") : item.itemClass}</p>
        )}
        {item.properties.map((p) => (
          <p key={p.label} className="tt-line tt-dim">
            {p.label}: <span className={p.augmented ? "tt-augmented" : "tt-value"}>{p.value}</span>
          </p>
        ))}
        {item.sockets && <p className="tt-line tt-dim">Sockets: <span className="tt-value">{item.sockets}</span></p>}
        {(item.requirements.level || item.itemLevel) && <hr className="tt-sep" />}
        <Requirements item={item} />
        {item.itemLevel && (
          <p className="tt-line tt-dim">
            Item Level: <span className="tt-value">{item.itemLevel}</span>
          </p>
        )}
        {groups.map((group, i) => (
          <div key={i}>
            <hr className="tt-sep" />
            {group.map((mod, j) => (
              <ModLine key={j} mod={mod} />
            ))}
          </div>
        ))}
        {item.description.length > 0 && <hr className="tt-sep" />}
        {item.description.map((line, i) => (
          <p key={i} className="tt-line tt-desc">
            <Markup text={line} />
          </p>
        ))}
        {item.flavour.length > 0 && (
          <>
            <hr className="tt-sep" />
            {item.flavour.map((line, i) => (
              <p key={i} className="tt-line tt-flavour">
                {line}
              </p>
            ))}
          </>
        )}
        {flags.map((flag) => (
          <p key={flag} className={`tt-line tt-flag tt-flag-${flag}`}>
            {flag[0].toUpperCase() + flag.slice(1)}
          </p>
        ))}
      </div>
    </article>
  );
}
