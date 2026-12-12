import { ExternalLink, History, Image, MessageCircleQuestion, ScanSearch, Search, TrendingDown, TrendingUp } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { overlayWindow } from "../overlay/app.ts";
import { CreditError, pickFreeModel } from "../ai/openrouter.ts";
import { BRIDGE_LINK_EVENT, isBridgeLinked, setBridgeLinked } from "../sync/bridge.ts";
import { judgeItem, type Verdict } from "../ai/verdict.ts";
import { priceText, stackSize, worthText } from "../items/worth.ts";
import { findBase, loadItems } from "../data/gameData.ts";
import { onLeagueChange, priceFor, tradeLeague, type PriceAnswer } from "../data/prices.ts";
import { ItemParseError, parseItemText, type ParsedItem } from "../items/parse.ts";
import { CURRENCY, UNIQUE_BOOTS } from "../items/samples.ts";
import { tradeQueryFor, tradeUrl } from "../items/trade.ts";
import { imageToDataUrl, sendToChat } from "./Chat.tsx";
import { noteLastItem } from "../report/send.ts";
import { HelpTip } from "./HelpTip.tsx";
import { ItemTooltip } from "./ItemTooltip.tsx";
import { useConnected } from "./useAi.ts";
import { openChat } from "./ChatDock.tsx";

/** The overlay app (overlay/) sends copied items to its page with this event. */
export const OVERLAY_ITEM_EVENT = "ec-overlay-item";

/** The word stamped on the tooltip and set large in the verdict panel. */
const VERDICT_WORD: Record<Verdict["verdict"], string> = {
  equip: "Equip",
  keep: "Keep",
  sell: "Sell",
  salvage: "Salvage",
  vendor: "Vendor",
};

/** What each verdict means, in plain words, under the big word. */
const VERDICT_MEANING: Record<Verdict["verdict"], string> = {
  equip: "Wear it: it's an upgrade for your character now.",
  keep: "Hold on to it: useful later, for crafting, or for another build.",
  sell: "Trade it to another player: it's worth listing.",
  salvage: "Not worth selling: break it down at a salvage bench for its parts.",
  vendor: "Not worth trading: sell it to a vendor for gold.",
};

interface Result {
  text: string;
  item: ParsedItem;
  price?: PriceAnswer;
  priceUnavailable?: boolean;
  trade?: string;
}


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
          const file = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith("image/"));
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

/**
 * Paste an item (Ctrl+C in game): its tooltip with the verdict stamped on it, the price and a trade link.
 * In the Windows overlay (compact) there's no paste box: items arrive from the tray app's hotkey.
 */
export function LootPanel({ compact = false }: { compact?: boolean }) {
  const connected = useConnected();
  const [result, setResult] = useState<Result>();
  const [recent, setRecent] = useState<Result[]>([]);
  const [error, setError] = useState<string>();
  const [verdict, setVerdict] = useState<Verdict>();
  const [judging, setJudging] = useState(false);
  const [verdictError, setVerdictError] = useState<{ text: string; credit?: boolean }>();
  const run = useRef(0);

  async function read(text: string) {
    noteLastItem(text);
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
    const next: Result = { text, item };
    setError(undefined);
    setResult(next);
    setRecent((prev) => [next, ...prev.filter((r) => r.text !== text)].slice(0, 5));
    const data = await loadItems().catch(() => undefined);
    const base = data ? findBase(data, item.name, item.baseType)?.[0] : undefined;
    // Only uniques, currency, gems and the like have market prices; rares are judged by the AI.
    const priceName = item.rarity === "Unique" && !item.unidentified ? item.name : item.rarity === "Currency" || item.rarity === "Gem" ? item.name : undefined;
    const [price, league] = await Promise.all([
      priceName ? priceFor([priceName]).then((p) => p[0]).catch(() => null) : undefined,
      tradeLeague().catch(() => "Standard"),
    ]);
    const q = tradeQueryFor(item, base);
    if (id === run.current) {
      const settled: Result = { text, item, price: price ?? undefined, priceUnavailable: price === null, trade: q ? tradeUrl(league, q) : undefined };
      setResult(settled);
      setRecent((prev) => prev.map((r) => (r.text === text ? settled : r)));
    }
  }

  async function judge(r: Result) {
    const id = run.current;
    setJudging(true);
    setVerdictError(undefined);
    try {
      const v = await judgeItem(r.text, r.price);
      if (id === run.current) setVerdict(v);
    } catch (e) {
      if (id === run.current) {
        setVerdictError({ text: e instanceof Error ? e.message : String(e), credit: e instanceof CreditError });
      }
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

  // Receive hotkeyed items from the Tauri tray app (both in #/overlay and beamed via localhost bridge).
  useEffect(() => {
    const onItem = (e: Event) => void read(String((e as CustomEvent<string>).detail ?? ""));
    window.addEventListener(OVERLAY_ITEM_EVENT, onItem);
    if (!compact) return () => window.removeEventListener(OVERLAY_ITEM_EVENT, onItem);
    const onWindowPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
      const text = e.clipboardData?.getData("text");
      if (text) void read(text);
    };
    window.addEventListener("paste", onWindowPaste);
    return () => {
      window.removeEventListener(OVERLAY_ITEM_EVENT, onItem);
      window.removeEventListener("paste", onWindowPaste);
    };
  });

  useEffect(() => {
    if (!compact) return;
    const m = /[?&]sample=(currency|unique)\b/i.exec(window.location.hash + window.location.search);
    if (m) void read(m[1].toLowerCase() === "currency" ? CURRENCY : UNIQUE_BOOTS);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [compact]);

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

  if (compact && !result && !error) return null;

  if (!result) {
    if (compact) {
      return error ? (
        <p className="paste-error" role="alert">
          {error}
        </p>
      ) : null;
    }
    return (
      <section className="pane loot-start" aria-labelledby="loot-start-title">
        <div className="pane-head">
          <h2 className="pane-title" id="loot-start-title">
            <ScanSearch aria-hidden="true" />
            Check an item
          </h2>
          <div className="pane-tools">
            <HelpTip
              align="right"
              label="How to check items"
              text="Hover an item in game and press Ctrl+C (or Ctrl+Alt+C for mod tiers), then paste here with Ctrl+V. The optional desktop companion (a Windows app) does the copying for you with one hotkey and shows the answer over the game."
            />
          </div>
        </div>
        <div className="pane-body">
          <PasteBox id="paste-item" rows={5} label="Paste an item" onText={onPaste} />
          {error && (
            <p className="paste-error" role="alert">
              {error}
            </p>
          )}
          <div className="loot-actions">
            <button className="btn btn-sm" onClick={() => void read(CURRENCY)}>
              Try currency
            </button>
            <button className="btn btn-sm" onClick={() => void read(UNIQUE_BOOTS)}>
              Try unique
            </button>
            <span>
              <Image aria-hidden="true" width={15} height={15} style={{ verticalAlign: "-3px", marginRight: 6 }} />
              {screenshotLink}
            </span>
          </div>
          <OverlayLink />
        </div>
      </section>
    );
  }

  const kind = verdict?.verdict;
  // The stamp is the verdict alone: "Keep · 1 ex" read as "keep 1 exalted".
  const stamp = verdict ? VERDICT_WORD[verdict.verdict] : undefined;
  const stack = stackSize(result.text);
  const worth = result.price ? worthText(result.price, stack) : undefined;
  const priced = ["Unique", "Currency", "Gem"].includes(result.item.rarity);

  const missingQuote = result.priceUnavailable ? "Market prices unavailable" : "No poe.ninja quote";

  // Compact Tooltip-First layout for the Windows overlay (#/overlay, docs/design/overlay.jpg).
  if (compact) {
    return (
      <div className="overlay-loot">
        {error && (
          <p className="paste-error" role="alert">
            {error}
          </p>
        )}
        <div className={`stamped${kind ? ` v-${kind}` : ""}`}>
          {stamp && (
            <span className="stamp" key={stamp}>
              {stamp}
            </span>
          )}
          <ItemTooltip item={result.item} />
        </div>
        <section className={`pane verdict-pane overlay-verdict${kind ? ` v-${kind}` : ""}`} aria-live="polite">
          <div className="pane-body">
            <p className="overlay-v-label">Verdict</p>
            <div className="v-row">
              {verdict ? (
                <p className="v-word overlay-v-word">{VERDICT_WORD[verdict.verdict]}</p>
              ) : (
                <p className="v-word overlay-v-word v-word-wait">
                  {judging ? "Judging…" : connected ? (verdictError ? "No verdict" : "Checking…") : "Price only"}
                </p>
              )}
            </div>
            {verdict && <p className="v-meaning">{VERDICT_MEANING[verdict.verdict]}</p>}
            {worth && <p className="v-worth">{worth}</p>}
            {verdict && <p className="v-headline">{verdict.headline}</p>}
            {verdictError && (
              <p className="paste-error" role="alert">
                {verdictError.text}{" "}
                {verdictError.credit && (
                  <>
                    <button className="link" onClick={() => void pickFreeModel().then(() => judge(result))}>
                      Switch to free &amp; retry
                    </button>
                    {" · "}
                  </>
                )}
                <button className="link" onClick={() => judge(result)}>
                  Try again
                </button>
              </p>
            )}
            {!result.price && "trade" in result && priced && <p className="v-meta">{missingQuote}</p>}
            <div className="v-actions">
              {result.trade ? (
                <a className="btn btn-primary" href={result.trade} target="_blank" rel="noreferrer">
                  <Search aria-hidden="true" />
                  Search trade
                </a>
              ) : (
                <button className="btn btn-primary" disabled>
                  <Search aria-hidden="true" />
                  {"trade" in result ? "No trade" : "Finding…"}
                </button>
              )}
              <a className="btn" href="https://poe2.ritzcar.dev/" target="_blank" rel="noreferrer">
                <ExternalLink aria-hidden="true" />
                Full app
              </a>
            </div>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="loot">
      <section className="pane item-pane" aria-labelledby="item-title">
        <div className="pane-head">
          <h2 className="pane-title" id="item-title">
            <ScanSearch aria-hidden="true" />
            Inspected item
          </h2>
          <div className="pane-tools">
            <HelpTip
              align="right"
              label="How to paste items"
              text="In game: Ctrl+C (or Ctrl+Alt+C for mod tiers), then Ctrl+V below. With the optional desktop companion, one hotkey does the copying for you. You can also drop a stash screenshot."
            />
          </div>
        </div>
        <div className="pane-body">
          <div className={`stamped${kind ? ` v-${kind}` : ""}`}>
            {stamp && (
              <span className="stamp" key={stamp}>
                {stamp}
              </span>
            )}
            <ItemTooltip item={result.item} showModPool />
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

      <div className="loot-right">
      <section className={`pane verdict-pane${kind ? ` v-${kind}` : ""}`} aria-labelledby="verdict-title" aria-live="polite">
        <div className="pane-head">
          <h2 className="pane-title" id="verdict-title">
            <span className={`dot${judging ? " dot-busy" : ""}`} aria-hidden="true" />
            Verdict
          </h2>
          <div className="pane-tools">
            <HelpTip
              align="right"
              label="About verdicts and prices"
              text="The big word is what to do with the item: Equip (wear it now), Keep (hold for later or crafting), Sell (trade to a player), Salvage (break it down) or Vendor (sell to an NPC). The price under it is what one sells for on poe.ninja, in exalted (ex) or divine (div) orbs, for the selected league. Connect AI in the chat (bottom-right button) to get the verdict for your character."
            />
          </div>
        </div>
        <div className="pane-body">
          <div className="v-row">
            {verdict ? (
              <p className="v-word">{VERDICT_WORD[verdict.verdict]}</p>
            ) : (
              <p className="v-word v-word-wait">{judging ? "Judging…" : connected ? (verdictError ? "No verdict" : "Checking price…") : "Price only"}</p>
            )}
          </div>
          {verdict && <p className="v-meaning">{VERDICT_MEANING[verdict.verdict]}</p>}
          {worth && <p className="v-worth">{worth}</p>}
          {!connected && (
            <p className="v-connect">
              Want Equip, Keep, Sell or Salvage advice for your character?{" "}
              <button type="button" className="link" onClick={openChat}>
                Turn on the free AI helper
              </button>
            </p>
          )}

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
              {verdictError.text}{" "}
              {verdictError.credit && (
                <>
                  <button
                    className="link"
                    onClick={() => void pickFreeModel().then(() => judge(result))}
                  >
                    Switch to a free model &amp; retry
                  </button>
                  {" · "}
                </>
              )}
              <button className="link" onClick={() => judge(result)}>
                Try again
              </button>
            </p>
          )}

          {result.price ? (
            <>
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
                  <small>{result.price.thin ? "Few listed" : result.price.lastLeague ? `${result.price.league} · last league` : result.price.league}</small>
                </div>
              )}
            </dl>
            {result.price.url && (
              <a className="v-source" href={result.price.url} target="_blank" rel="noreferrer">
                Prices from poe.ninja
                <ExternalLink aria-hidden="true" />
              </a>
            )}
            </>
          ) : (
            "trade" in result && (
              <p className="v-meta v-meta-row">
                <span>{priced ? missingQuote : "No fixed market price"}</span>
                <HelpTip
                  align="left"
                  label="Why is there no price?"
                  text={
                    priced
                      ? "Some unique categories go empty on poe.ninja between leagues or for very rare/new uniques. Use Search trade below."
                      : "Rare and magic items depend on their exact mod rolls, so poe.ninja doesn't price them. Use Search trade or connect AI."
                  }
                />
              </p>
            )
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
            <button
              className="btn"
              disabled={!connected}
              title={connected ? "Send this item to Ask anything" : "Connect AI in the chat (bottom-right button) to ask about this item"}
              onClick={() => sendToChat(`Tell me more about this item for my character:\n\n${result.text}`)}
            >
              <MessageCircleQuestion aria-hidden="true" />
              {verdict ? "Explain verdict" : "Ask AI about item"}
            </button>
          </div>
          {verdict && verdict.cost > 0 && <p className="v-meta">AI cost ${verdict.cost.toFixed(5)}</p>}
        </div>
      </section>

      {recent.length > 1 && (
        <section className="pane recent-pane" aria-labelledby="recent-title">
          <div className="pane-head">
            <h2 className="pane-title" id="recent-title">
              <History aria-hidden="true" />
              Recent items
            </h2>
            <span className="pane-sub">{recent.length} checked</span>
          </div>
          <div className="pane-body">
            <div className="recent-list">
              {recent.map((r) => {
                const isCur = r.text === result.text;
                return (
                  <button
                    key={r.text}
                    type="button"
                    className={`row-card recent-row${isCur ? " row-card-next" : ""}`}
                    onClick={() => void read(r.text)}
                  >
                    <span className={`gear-name r-${r.item.rarity.toLowerCase()}`}>{r.item.name}</span>
                    <span className="recent-price">{r.price ? priceText(r.price) : r.item.baseType ?? r.item.rarity}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      )}
      </div>
    </div>
  );
}

const COMPANION_DOWNLOAD = "https://github.com/vibinintheritzcar/PoETool/releases/latest";

// Introduces the optional desktop companion (the Windows overlay app) and lets a browser tab receive
// its items. The link is off until the player asks, because Chrome asks for local network access
// the first time a site reaches the companion on this PC.
function OverlayLink() {
  const [linked, setLinked] = useState(isBridgeLinked);
  useEffect(() => {
    const on = () => setLinked(isBridgeLinked());
    window.addEventListener(BRIDGE_LINK_EVENT, on);
    return () => window.removeEventListener(BRIDGE_LINK_EVENT, on);
  }, []);
  // Already inside the desktop companion's window.
  if (overlayWindow()) return null;
  return (
    <p className="overlay-link">
      {linked ? (
        <>
          Items you hotkey in the desktop companion also open here.{" "}
          <button type="button" className="link link-quiet" onClick={() => setBridgeLinked(false)}>
            Unlink
          </button>
        </>
      ) : (
        <>
          <span className="overlay-intro">
            Rather not alt-tab? The optional <strong>desktop companion</strong> for Windows copies the item with one hotkey and shows the
            answer over the game.{" "}
          </span>
          <span className="overlay-intro-mobile">Optional Windows companion. </span>
          <a className="link" href={COMPANION_DOWNLOAD} target="_blank" rel="noreferrer">
            Download it
          </a>
          {" · "}
          <button
            type="button"
            className="link"
            onClick={() => setBridgeLinked(true)}
            title="Chrome will ask once to let this site connect to the companion on your PC: allow it."
          >
            Have it? Send its items here too
          </button>
        </>
      )}
    </p>
  );
}
