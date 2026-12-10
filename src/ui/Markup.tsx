import { useEffect, useState } from "react";
import { loadKeywords, type Keyword } from "../data/gameData.ts";
import { plainText, splitMarkup } from "../items/markup.ts";

let keywordsCache: Record<string, Keyword> | undefined;

/** The game's glossary, loaded once. Empty until it arrives. */
export function useKeywords(): Record<string, Keyword> {
  const [keywords, setKeywords] = useState(keywordsCache ?? {});
  useEffect(() => {
    if (keywordsCache) return;
    loadKeywords()
      .then((k) => {
        keywordsCache = k;
        setKeywords(k);
      })
      .catch(() => {});
  }, []);
  return keywords;
}

/** Game text with its [Keyword|text] markup: keywords get their glossary entry on hover, rolled
 * ranges like (10-19) are dimmed. */
export function Markup({ text }: { text: string }) {
  const keywords = useKeywords();
  return (
    <>
      {splitMarkup(text).map((piece, i) => {
        if (piece.kind === "range") return <span key={i} className="tt-range">{piece.text}</span>;
        if (piece.kind === "keyword") {
          const def = keywords[piece.id]?.def;
          return def ? (
            <span key={i} className="tt-keyword" title={`${keywords[piece.id].term}: ${plainText(def)}`}>
              {piece.text}
            </span>
          ) : (
            <span key={i}>{piece.text}</span>
          );
        }
        return <span key={i}>{piece.text}</span>;
      })}
    </>
  );
}
