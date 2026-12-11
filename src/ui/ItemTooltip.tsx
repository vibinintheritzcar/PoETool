import { ExternalLink } from "lucide-react";
import { useEffect, useState } from "react";
import { artUrl, findBase, loadItems, loadModTiers, type ItemData } from "../data/gameData.ts";
import { formatRanges, modTiers, type ModTier } from "../items/modTiers.ts";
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

/** Tiers worked out for a plain Ctrl+C paste; the data loads only for magic and rare items without the game's tiers. */
function useModTiers(item: ParsedItem) {
  const [tiers, setTiers] = useState<Map<number, ModTier>>();
  const wanted = (item.rarity === "Magic" || item.rarity === "Rare") && !item.unidentified && !item.mods.some((m) => m.tier !== undefined || m.affix);
  useEffect(() => {
    setTiers(undefined);
    if (!wanted) return;
    let live = true;
    loadModTiers()
      .then((data) => live && setTiers(modTiers(data, item)))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [item, wanted]);
  return tiers;
}

function Requirements({ item }: { item: ParsedItem }) {
  const r = item.requirements;
  const attrs: { labelBefore?: string; value: string; labelAfter?: string }[] = [];
  if (r.level) attrs.push({ labelBefore: "Level ", value: String(r.level) });
  if (r.str) attrs.push({ value: String(r.str), labelAfter: " Str" });
  if (r.dex) attrs.push({ value: String(r.dex), labelAfter: " Dex" });
  if (r.int) attrs.push({ value: String(r.int), labelAfter: " Int" });
  if (!attrs.length) return null;
  return (
    <p className="tt-line tt-dim">
      Requires:{" "}
      {attrs.map((a, i) => (
        <span key={i}>
          {i > 0 ? ", " : null}
          {a.labelBefore}
          <span className="tt-value">{a.value}</span>
          {a.labelAfter}
        </span>
      ))}
    </p>
  );
}

/** Ornate side filigree crest for the item header, tinted via currentColor (--tt-accent). */
export function HeaderCrest({ side }: { side: "l" | "r" }) {
  return (
    <svg className={`tt-crest tt-crest-${side}`} viewBox="0 0 36 52" fill="none" aria-hidden="true">
      <path
        d="M1 2 C10 2, 16 8, 22 16 C27 22, 31 24, 34 26 C31 28, 27 30, 22 36 C16 44, 10 50, 1 50"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <path
        d="M1 8 C9 9, 15 15, 19 21 C22 24, 25 25, 28 26 C25 27, 22 28, 19 31 C15 37, 9 43, 1 44"
        stroke="currentColor"
        strokeWidth="1.1"
        opacity="0.72"
      />
      <path
        d="M5 18 C11 19, 14 22, 18 26 C14 30, 11 33, 5 34 C9 29, 9 23, 5 18 Z"
        fill="currentColor"
        opacity="0.28"
        stroke="currentColor"
        strokeWidth="1"
      />
      <circle cx="10" cy="26" r="2.2" fill="currentColor" opacity="0.85" />
    </svg>
  );
}

function ModLine({ mod, worked }: { mod: ParsedMod; worked?: ModTier }) {
  if (worked) {
    const range = formatRanges(worked.ranges);
    const title = `${worked.affix === "prefix" ? "Prefix" : "Suffix"} · tier ${worked.tier} of ${worked.of} (T1 is the best)${range ? ` · rolls ${range}` : ""}`;
    return (
      <p className={`tt-line tt-mod tt-mod-${mod.kind}`} title={title}>
        <Markup text={mod.text} />
        <span className="tt-tier">
          T{worked.tier}
          {range ? <span className="tt-roll"> · {range}</span> : null}
        </span>
      </p>
    );
  }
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
export function ItemTooltip({ item, showModPool = false }: { item: ParsedItem; showModPool?: boolean }) {
  const data = useItemData();
  const tiers = useModTiers(item);
  const rarity = RARITY_CLASS[item.rarity] ?? "normal";
  const unique = item.rarity === "Unique" ? data?.uniques[item.name] : undefined;
  const base = data ? findBase(data, item.name, item.baseType) : undefined;
  const modPoolBase = showModPool && ["Normal", "Magic", "Rare", "Unique"].includes(item.rarity)
    ? item.baseType ?? (item.rarity === "Normal" || item.unidentified ? item.name : base?.[0])
    : undefined;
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
        <HeaderCrest side="l" />
        <h3 className="tt-name">{item.name}</h3>
        {item.baseType && <p className="tt-base">{item.baseType}</p>}
        <HeaderCrest side="r" />
      </header>
      <div className="tt-body">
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
              <ModLine key={j} mod={mod} worked={tiers?.get(item.mods.indexOf(mod))} />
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
        {art && (
          <div className="tt-art-wrap">
            <img
              className="tt-art"
              src={art}
              alt=""
              loading="lazy"
              onError={(e) => {
                const wrap = e.currentTarget.parentElement;
                if (wrap) wrap.style.display = "none";
              }}
            />
          </div>
        )}
        {modPoolBase && (
          <a
            className="link link-quiet tt-mod-pool"
            href={`https://poe2db.tw/us/${encodeURIComponent(modPoolBase.replace(/['’]/g, "").replace(/\s+/g, "_"))}`}
            target="_blank"
            rel="noreferrer"
          >
            View mod pool
            <ExternalLink size={14} aria-hidden="true" />
          </a>
        )}
      </div>
    </article>
  );
}
