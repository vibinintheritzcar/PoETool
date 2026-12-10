import { ClipboardPaste, History, Image, Keyboard, MessageCircleQuestion, ScanSearch, Search, Sparkles, TrendingDown, TrendingUp } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { judgeItem, type Verdict } from "../ai/verdict.ts";
import { findBase, loadItems } from "../data/gameData.ts";
import { formatPrice, onLeagueChange, priceFor, tradeLeague, type PriceAnswer } from "../data/prices.ts";
import { ItemParseError, parseItemText, type ParsedItem } from "../items/parse.ts";
import { CURRENCY, UNIQUE_BOOTS } from "../items/samples.ts";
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
        placeholder="Paste item text (Ctrl+V) — or press your overlay hotkey in-game"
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
  const [recent, setRecent] = useState<Result[]>([]);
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
    const next: Result = { text, item };
    setError(undefined);
    setResult(next);
    setRecent((prev) => [next, ...prev.filter((r) => r.text !== text)].slice(0, 5));
    const data = await loadItems().catch(() => undefined);
    const base = data ? findBase(data, item.name, item.baseType)?.[0] : undefined;
    // Only uniques, currency, gems and the like have market prices; rares are judged by the AI.
    const priceName = item.rarity === "Unique" && !item.unidentified ? item.name : item.rarity === "Currency" || item.rarity === "Gem" ? item.name : undefined;
    const [price, league] = await Promise.all([
      priceName ? priceFor([priceName]).then((p) => p[0]).catch(() => undefined) : undefined,
      tradeLeague().catch(() => "Standard"),
    ]);
    const q = tradeQueryFor(item, base);
    if (id === run.current) {
      const settled: Result = { text, item, price, trade: q ? tradeUrl(league, q) : undefined };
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
                In game, hover an item and press <span className="kbd-group"><kbd>Ctrl</kbd>+<kbd>C</kbd></span> (<span className="kbd-group"><kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>C</kbd></span> includes mod tiers), then paste below with <span className="kbd-group"><kbd>Ctrl</kbd>+<kbd>V</kbd></span>.
              </span>
            </li>
            <li>
              <Keyboard aria-hidden="true" />
              <span>
                Have the Windows overlay hotkey set? Just hover an item in game and press your hotkey to send it straight here.
              </span>
            </li>
            <li>
              <Sparkles aria-hidden="true" />
              <span>You get its game tooltip, live poe.ninja price, a trade search link, and (with AI connected) a character verdict.</span>
            </li>
          </ol>
          <PasteBox id="paste-item" rows={6} label="Paste an item" onText={onPaste} />
          {error && (
            <p className="paste-error" role="alert">
              {error}
            </p>
          )}
          <div className="loot-actions">
            <button className="btn btn-sm" onClick={() => void read(CURRENCY)}>
              Try sample currency
            </button>
            <button className="btn btn-sm" onClick={() => void read(UNIQUE_BOOTS)}>
              Try sample unique
            </button>
            <span>
              <Image aria-hidden="true" width={15} height={15} style={{ verticalAlign: "-3px", marginRight: 6 }} />
              Or {screenshotLink}
              {connected ? "" : " (needs AI connected)"}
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
            <p className="repaste-hint">
              Hover an item in game and press <span className="kbd-group"><kbd>Ctrl</kbd>+<kbd>C</kbd></span> then <span className="kbd-group"><kbd>Ctrl</kbd>+<kbd>V</kbd></span> here, or use your overlay hotkey.
            </p>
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
            "trade" in result && (
              <p className="v-meta">
                {priced
                  ? "No poe.ninja listings for this item right now (some unique categories go empty between leagues) — check Search trade below."
                  : "Rare and magic items don't have fixed poe.ninja prices — use Search trade or connect AI for a verdict."}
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
              title={connected ? "Send this item to Ask anything for a deeper explanation" : "Connect your AI on the right to ask about this item"}
              onClick={() => sendToChat(`Tell me more about this item for my character:\n\n${result.text}`)}
            >
              <MessageCircleQuestion aria-hidden="true" />
              {verdict ? "Explain verdict" : "Ask AI about item"}
            </button>
          </div>
          {verdict && verdict.cost > 0 && <p className="v-meta">AI cost ${verdict.cost.toFixed(5)}</p>}
        </div>
      </section>

      <section className="pane recent-pane" aria-labelledby="recent-title">
        <div className="pane-head">
          <h2 className="pane-title" id="recent-title">
            <History aria-hidden="true" />
            {recent.length > 1 ? "Recent items" : "Quick tips"}
          </h2>
          {recent.length > 1 && <span className="pane-sub">{recent.length} checked</span>}
        </div>
        <div className="pane-body">
          {recent.length > 1 ? (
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
          ) : (
            <ul className="loot-tips">
              <li>
                Press <span className="kbd-group"><kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>C</kbd></span> in game instead of <span className="kbd-group"><kbd>Ctrl</kbd>+<kbd>C</kbd></span> to include mod tiers (T1–T10) in the tooltip and AI verdict.
              </li>
              <li>
                Drop a full stash screenshot into the paste box (or {screenshotLink}) to spot the best drops at once.
              </li>
              <li>
                Want to test live prices right now?{" "}
                <button type="button" className="link" onClick={() => void read(CURRENCY)}>
                  Try an Exalted Orb
                </button>
                .
              </li>
            </ul>
          )}
        </div>
      </section>
      </div>
    </div>
  );
}
