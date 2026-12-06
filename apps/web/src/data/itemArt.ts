// Item pictures (D39, D41): copied from RePoE by tools/pipeline/item-art.mjs into
// public/item-art/, with index.json mapping unique and base type names to files. Served by the
// site itself. Art © Grinding Gear Games.
import { useEffect, useState } from "react";

interface ArtIndex {
  bases: Record<string, string>;
  uniques: Record<string, string>;
}

let loading: Promise<ArtIndex | null> | null = null;
let loaded: ArtIndex | null = null;

function loadIndex(): Promise<ArtIndex | null> {
  loading ??= fetch(`${import.meta.env.BASE_URL}item-art/index.json`)
    .then((r) => (r.ok ? (r.json() as Promise<ArtIndex>) : null))
    .then((index) => (loaded = index))
    .catch(() => null);
  return loading;
}

/** The picture's URL: a unique's (or relic's) own picture, otherwise its base type's. */
export function itemArtUrl(index: ArtIndex | null, item: { name: string; base?: string; rarity?: string } | undefined): string | null {
  if (!index || !item) return null;
  const unique = item.rarity === "UNIQUE" || item.rarity === "RELIC" ? index.uniques[item.name] : undefined;
  const path = unique ?? (item.base ? index.bases[item.base] : undefined);
  return path ? `${import.meta.env.BASE_URL}item-art/${path}.webp` : null;
}

/** The picture for an item, once the index has loaded (null without one). */
export function useItemArt(item: { name: string; base?: string; rarity?: string } | undefined): string | null {
  const [index, setIndex] = useState<ArtIndex | null>(loaded);
  useEffect(() => {
    if (index || !item) return;
    let live = true;
    void loadIndex().then((i) => live && setIndex(i));
    return () => {
      live = false;
    };
  }, [index, item]);
  return itemArtUrl(index, item);
}
