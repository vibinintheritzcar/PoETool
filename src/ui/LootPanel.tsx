import { ClipboardPaste, Image, MessageCircleQuestion, ScanSearch, Search, Sparkles, TrendingDown, TrendingUp } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { judgeItem, type Verdict } from "../ai/verdict.ts";
import { findBase, loadItems } from "../data/gameData.ts";
import { formatPrice, onLeagueChange, priceFor, tradeLeague, type PriceAnswer } from "../data/prices.ts";
import { ItemParseError, parseItemText, type ParsedItem } from "../items/parse.ts";
import { UNIQUE_BOOTS } from "../items/samples.ts";
import { tradeQueryFor, tradeUrl } from "../items/trade.ts";
import { imageToDataUrl, sendToChat } from "./Chat.tsx";
import { ItemTooltip } from "./ItemTooltip.tsx";
import { useConnected } from "./useAi.ts";

/** The word stamped on the tooltip and set large in the verdict panel. */
const VERDICT_WORD: Record<Verdict["verdict"], string> = {
  equip: "Equip",
  keep: "Keep",
  sell: "Sell",
  salvage: "Salvage",
  vendor: "Vendor",
};

interface Result {
  text: string;
  item: ParsedItem;
  price?: PriceAnswer;
  trade?: string;
}

const priceText = (p: PriceAnswer) => (p.name === "Divine Orb" ? `${Math.round(p.exalted)} ex` : formatPrice(p));

function PasteBox({ id, rows, label, onText }: { id: string; rows: number; label: string; onText: (text: string, file?: File) => void }) {
  return (
    <>
      <label className="sr-only" htmlFor={id}>
        {label}
      </label>
      <textarea
        id={id}
        className="paste-box"
        rows={rows}
        placeholder="Paste an item here (Ctrl+V)"
        onChange={(e) => onText(e.target.value)}
        onPaste={(e) => {
          const file = [...e.clipboardData.files].find((f) => f.type.startsWith("image/"));
          if (file) {
            e.preventDefault();
            onText("", file);
          }
        }}
        spellCheck={false}
      />
    </>
  );
}

/** Paste an item (Ctrl+C in game): its tooltip with the verdict stamped on it, the price and a trade link. */
export function LootPanel() {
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
      setError(undefined);
      return;
    }
    let item: ParsedItem;
    try {
      item = parseItemText(text);
    } catch (e) {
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

  // Re-check price and trade link when the player switches leagues in the top bar.
  useEffect(() => {
    if (!result?.text) return;
    return onLeagueChange(() => void read(result.text));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result?.text]);
  const ready = result && "trade" in result;
  useEffect(() => {
    if (ready && connected && !verdict && !judging) void judge(result);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, connected, result?.text]);

  async function screenshot(file: File | undefined | null) {
    if (!file?.type.startsWith("image/")) return;
    sendToChat("Look at the items in this screenshot. For each one worth mentioning, say keep, sell, salvage or equip for my character, and why. Check prices for uniques and currency.", await imageToDataUrl(file));
  }

  const onPaste = (text: string, file?: File) => (file ? void screenshot(file) : void read(text));
  const screenshotLink = (
    <label className="link">
      send a stash screenshot to the chat
      <input type="file" accept="image/*" hidden onChange={(e) => void screenshot(e.target.files?.[0])} />
    </label>
  );

  if (!result) {
    return (
      <section className="pane loot-start" aria-labelledby="loot-start-title">
        <div className="pane-head">
          <h2 className="pane-title" id="loot-start-title">
            <ScanSearch aria-hidden="true" />
            Check an item
          </h2>
        </div>
        <div className="pane-body">
          <p className="lead">Keep it, sell it, salvage it, or is it an upgrade for you?</p>
          <ol className="steps-list">
            <li>
              <ClipboardPaste aria-hidden="true" />
              <span>
                In game, hover an item and press <kbd>Ctrl</kbd> <kbd>C</kbd> (<kbd>Ctrl</kbd> <kbd>Alt</kbd> <kbd>C</kbd> shows mod tiers).
              </span>
            </li>
            <li>
              <Sparkles aria-hidden="true" />
              <span>Paste it below: you get its tooltip, a verdict for your character, the price and a trade search.</span>
            </li>
          </ol>
          <PasteBox id="paste-item" rows={6} label="Paste an item" onText={onPaste} />
          {error && (
            <p className="paste-error" role="alert">
              {error}
            </p>
          )}
          <div className="loot-actions">
            <button className="btn btn-sm" onClick={() => void read(UNIQUE_BOOTS)}>
              Try a sample item
            </button>
            <span>
              <Image aria-hidden="true" width={15} height={15} style={{ verticalAlign: "-3px", marginRight: 6 }} />
              Or {screenshotLink}
              {connected ? "" : " (needs the AI connected)"}
            </span>
          </div>
        </div>
      </section>
    );
  }

  const kind = verdict?.verdict;
  const stamp = verdict ? `${VERDICT_WORD[verdict.verdict]}${result.price ? ` · ${priceText(result.price)}` : ""}` : undefined;
  const priced = ["Unique", "Currency", "Gem"].includes(result.item.rarity);

  return (
    <div className="loot">
      <section className="pane item-pane" aria-labelledby="item-title">
        <div className="pane-head">
          <h2 className="pane-title" id="item-title">
            <ScanSearch aria-hidden="true" />
            Inspected item
          </h2>
        </div>
        <div className="pane-body">
          <div className={`stamped${kind ? ` v-${kind}` : ""}`}>
            {stamp && (
              <span className="stamp" key={stamp}>
                {stamp}
              </span>
            )}
            <ItemTooltip item={result.item} />
          </div>
          <div className="repaste">
            <PasteBox id="paste-item" rows={2} label="Paste another item" onText={onPaste} />
            {error && (
              <p className="paste-error" role="alert">
                {error}
              </p>
            )}
          </div>
        </div>
      </section>

      <section className={`pane verdict-pane${kind ? ` v-${kind}` : ""}`} aria-labelledby="verdict-title" aria-live="polite">
        <div className="pane-head">
          <h2 className="pane-title" id="verdict-title">
            <span className={`dot${judging ? " dot-busy" : ""}`} aria-hidden="true" />
            Verdict
          </h2>
        </div>
        <div className="pane-body">
          <div className="v-row">
            {verdict ? (
              <p className="v-word">{VERDICT_WORD[verdict.verdict]}</p>
            ) : (
              <p className="v-word v-word-wait">{judging ? "Judging for your character…" : connected ? (verdictError ? "No verdict" : "Waiting for the price…") : "Price only"}</p>
            )}
            {result.price && <span className="v-price">{priceText(result.price)}</span>}
          </div>

          {verdict && (
            <>
              <p className="v-headline">{verdict.headline}</p>
              {verdict.reasons.length > 0 && (
                <ul className="v-reasons">
                  {verdict.reasons.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
              )}
            </>
          )}
          {verdictError && (
            <p className="paste-error" role="alert">
              {verdictError}{" "}
              <button className="link" onClick={() => judge(result)}>
                Try again
              </button>
            </p>
          )}
          {!connected && <p className="v-headline">Connect your AI (right) for a keep, sell or equip verdict made for your character.</p>}

          {result.price ? (
            <dl className="tiles">
              {result.price.change !== undefined && (
                <div className="tile">
                  <dt>7 days</dt>
                  <dd className={result.price.change >= 0 ? "up" : "down"}>
                    {result.price.change >= 0 ? <TrendingUp aria-hidden="true" /> : <TrendingDown aria-hidden="true" />}
                    {result.price.change >= 0 ? "Up" : "Down"} {Math.abs(Math.round(result.price.change))}%
                  </dd>
                  <small>{result.price.divine >= 1 ? `${Math.round(result.price.exalted).toLocaleString()} exalted each` : `${result.price.divine.toFixed(result.price.divine >= 0.1 ? 2 : 3)} divine each`}</small>
                </div>
              )}
              {result.price.listings !== undefined && (
                <div className="tile">
                  <dt>Listed</dt>
                  <dd>{result.price.listings.toLocaleString()}</dd>
                  <small>{result.price.thin ? "Few listed: check trade" : result.price.lastLeague ? `${result.price.league}, last league` : result.price.league}</small>
                </div>
              )}
            </dl>
          ) : (
            "trade" in result && priced && <p className="v-meta">No market price for this one on poe.ninja.</p>
          )}

          <div className="v-actions">
            {result.trade ? (
              <a className="btn btn-primary" href={result.trade} target="_blank" rel="noreferrer">
                <Search aria-hidden="true" />
                Search trade
              </a>
            ) : (
              <button className="btn btn-primary" disabled>
                <Search aria-hidden="true" />
                {"trade" in result ? "No trade search" : "Finding trade…"}
              </button>
            )}
            <button className="btn" disabled={!connected} onClick={() => sendToChat(`Tell me more about this item for my character:\n\n${result.text}`)}>
              <MessageCircleQuestion aria-hidden="true" />
              Ask why
            </button>
          </div>
          {verdict && verdict.cost > 0 && <p className="v-meta">AI cost ${verdict.cost.toFixed(5)}</p>}
        </div>
      </section>
    </div>
  );
}
