import { useState } from "react";
import { ItemParseError, parseItemText, type ParsedItem } from "../items/parse.ts";
import { ItemTooltip } from "./ItemTooltip.tsx";

/** Paste an item copied in game (Ctrl+C) and see it as a tooltip. */
export function PasteItem() {
  const [item, setItem] = useState<ParsedItem>();
  const [error, setError] = useState<string>();

  function read(text: string) {
    if (!text.trim()) {
      setItem(undefined);
      setError(undefined);
      return;
    }
    try {
      setItem(parseItemText(text));
      setError(undefined);
    } catch (e) {
      setItem(undefined);
      setError(e instanceof ItemParseError ? e.message : "Couldn't read that item.");
    }
  }

  return (
    <div className="paste">
      <label className="paste-label" htmlFor="paste-item">
        Try it: paste an item
      </label>
      <textarea
        id="paste-item"
        className="paste-box"
        rows={5}
        placeholder="In game, hover an item and press Ctrl+C, then paste here (Ctrl+V)."
        onChange={(e) => read(e.target.value)}
        spellCheck={false}
      />
      {error && (
        <p className="paste-error" role="alert">
          {error}
        </p>
      )}
      {item && (
        <div className="paste-result">
          <ItemTooltip item={item} />
          <p className="paste-next">The verdict (keep, sell or upgrade) and a price come next.</p>
        </div>
      )}
    </div>
  );
}
