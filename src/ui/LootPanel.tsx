import { useEffect, useRef, useState } from "react";
import { judgeItem, type Verdict } from "../ai/verdict.ts";
import { findBase, loadItems } from "../data/gameData.ts";
import { priceFor, tradeLeague, type PriceAnswer } from "../data/prices.ts";
import { ItemParseError, parseItemText, type ParsedItem } from "../items/parse.ts";
import { tradeQueryFor, tradeUrl } from "../items/trade.ts";
import { PriceTag } from "./Cards.tsx";
import { imageToDataUrl, sendToChat } from "./Chat.tsx";
import { ItemTooltip } from "./ItemTooltip.tsx";
import { useConnected } from "./useAi.ts";

const VERDICT_LABEL: Record<Verdict["verdict"], string> = {
  equip: "Equip it",
  keep: "Keep it",
  sell: "Sell it",
  salvage: "Salvage it",
  vendor: "Vendor it",
};

interface Result {
  text: string;
  item: ParsedItem;
  price?: PriceAnswer;
  trade?: string;
}

/** The overlay app (overlay/) sends copied items to its page with this event. */
export const OVERLAY_ITEM_EVENT = "ec-overlay-item";

/**
 * Paste an item (Ctrl+C in game): tooltip, market price, trade link, and the AI's verdict.
 * In the overlay (compact) there's no paste box: items arrive from the tray app's hotkey.
 */
export function LootPanel({ compact = false }: { compact?: boolean }) {
  const connected = useConnected();
  const [result, setResult] = useState<Result>();
  const [error, setError] = useState<string>();
  const [verdict, setVerdict] = useState<Verdict>();
  const [judging, setJudging] = useState(false);
  const [verdictError, setVerdictError] = useState<string>();
  const run = useRef(0);

  async function read(text: string) {
    const id = ++run.current;
    setJudging(false);
    setVerdict(undefined);
    setVerdictError(undefined);
    if (!text.trim()) {
      setResult(undefined);
      setError(undefined);
      return;
    }
    let item: ParsedItem;
    try {
      item = parseItemText(text);
    } catch (e) {
      setResult(undefined);
      setError(e instanceof ItemParseError ? e.message : "Couldn't read that item.");
      return;
    }
    setError(undefined);
    setResult({ text, item });
    const data = await loadItems().catch(() => undefined);
    const base = data ? findBase(data, item.name, item.baseType)?.[0] : undefined;
    // Only uniques, currency, gems and the like have market prices; rares are judged by the AI.
    const priceName = item.rarity === "Unique" && !item.unidentified ? item.name : item.rarity === "Currency" || item.rarity === "Gem" ? item.name : undefined;
    const [price, league] = await Promise.all([
      priceName ? priceFor([priceName]).then((p) => p[0]).catch(() => undefined) : undefined,
      tradeLeague().catch(() => "Standard"),
    ]);
    const q = tradeQueryFor(item, base);
    if (id === run.current) setResult({ text, item, price, trade: q ? tradeUrl(league, q) : undefined });
  }

  async function judge(r: Result) {
    const id = run.current;
    setJudging(true);
    setVerdictError(undefined);
    try {
      const v = await judgeItem(r.text, r.price);
      if (id === run.current) setVerdict(v);
    } catch (e) {
      if (id === run.current) setVerdictError(e instanceof Error ? e.message : String(e));
    } finally {
      if (id === run.current) setJudging(false);
    }
  }

  // Ask for a verdict as soon as the price lookup has settled, if the AI is connected.
  const ready = result && "trade" in result;
  useEffect(() => {
    if (ready && connected && !verdict && !judging) void judge(result);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, connected]);

  async function screenshot(file: File | undefined | null) {
    if (!file?.type.startsWith("image/")) return;
    sendToChat("Look at the items in this screenshot. For each one worth mentioning, say keep, sell, salvage or equip for my character, and why. Check prices for uniques and currency.", await imageToDataUrl(file));
  }

  useEffect(() => {
    if (!compact) return;
    const onItem = (e: Event) => void read(String((e as CustomEvent<string>).detail ?? ""));
    window.addEventListener(OVERLAY_ITEM_EVENT, onItem);
    return () => window.removeEventListener(OVERLAY_ITEM_EVENT, onItem);
  });

  if (compact && !result && !error) return null;

  return (
    <div className="loot">
      {!compact && (
        <>
          <label className="paste-label" htmlFor="paste-item">
            Paste an item
          </label>
          <textarea
            id="paste-item"
            className="paste-box"
            rows={5}
            placeholder="In game, hover an item and press Ctrl+C (or Ctrl+Alt+C for mod tiers), then paste here."
            onChange={(e) => void read(e.target.value)}
            onPaste={(e) => {
              const file = [...e.clipboardData.files].find((f) => f.type.startsWith("image/"));
              if (file) {
                e.preventDefault();
                void screenshot(file);
              }
            }}
            spellCheck={false}
          />
          <p className="loot-or">
            Or{" "}
            <label className="link">
              send a stash screenshot to the chat
              <input type="file" accept="image/*" hidden onChange={(e) => void screenshot(e.target.files?.[0])} />
            </label>
            {connected ? "" : " (needs the AI connected)"}.
          </p>
        </>
      )}
      {error && (
        <p className="paste-error" role="alert">
          {error}
        </p>
      )}
      {result && (
        <div className="loot-result">
          <ItemTooltip item={result.item} />
          <div className="loot-side">
            {verdict && (
              <div className={`verdict verdict-${verdict.verdict}`}>
                <p className="verdict-label">{VERDICT_LABEL[verdict.verdict]}</p>
                <p className="verdict-headline">{verdict.headline}</p>
                <ul>
                  {verdict.reasons.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
                {verdict.cost > 0 && <p className="msg-meta">cost ${verdict.cost.toFixed(5)}</p>}
              </div>
            )}
            {judging && <p className="verdict-wait">Judging this for your character…</p>}
            {verdictError && (
              <p className="paste-error" role="alert">
                {verdictError}{" "}
                <button className="link" onClick={() => judge(result)}>
                  Try again
                </button>
              </p>
            )}
            {!connected && <p className="verdict-wait">Connect the AI {compact ? "(below)" : "(right)"} to get a keep, sell or equip verdict.</p>}
            {result.price && (
              <div className="price-list">
                <PriceTag price={result.price} />
                <span className="credit">Price from poe.ninja</span>
              </div>
            )}
            {"trade" in result && !result.price && ["Unique", "Currency", "Gem"].includes(result.item.rarity) && (
              <p className="verdict-wait">No market price for this one.</p>
            )}
            {result.trade && (
              <a className="btn btn-trade" href={result.trade} target="_blank" rel="noreferrer">
                Search trade ↗
              </a>
            )}
            {connected && (
              <button className="link" onClick={() => sendToChat(`Tell me more about this item for my character:\n\n${result.text}`)}>
                Ask the chat about it
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
