import { Coins, Lightbulb, ListChecks, MoonStar } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { formatPrice, onLeagueChange, priceFor, type PriceAnswer } from "../data/prices.ts";
import { makePlan, type Plan, type StepKind } from "../tonight/plan.ts";
import { sendToChat } from "./Chat.tsx";
import { openChat } from "./ChatDock.tsx";
import { HelpTip } from "./HelpTip.tsx";
import { useConnected } from "./useAi.ts";

interface Saved {
  request: string;
  plan: Plan;
  made: string;
  cost: number;
  league?: string;
  lastLeague: boolean;
  ticks: number[];
}

const KEY = "ec.tonight";
const EXAMPLES = ["An hour, I want currency", "30 minutes before bed, anything useful", "2 hours, push through the next act", "I want to try a pinnacle boss tonight"];
const KIND_LABEL: Record<StepKind, string> = { run: "Run", sell: "Sell", buy: "Buy", craft: "Craft", do: "Do" };

function load(): Saved | undefined {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "null") as Saved | null;
    return s?.plan ? { ...s, ticks: Array.isArray(s.ticks) ? s.ticks : [] } : undefined;
  } catch {
    return undefined;
  }
}

function save(s: Saved | undefined) {
  if (s) localStorage.setItem(KEY, JSON.stringify(s));
  else localStorage.removeItem(KEY);
}

/** "I have an hour, what should I do?": a session plan as a checklist, with prices. */
export function TonightPanel() {
  const connected = useConnected();
  const [saved, setSaved] = useState<Saved | undefined>(load);
  const [request, setRequest] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [prices, setPrices] = useState<PriceAnswer[]>([]);
  const abort = useRef<AbortController>(undefined);

  useEffect(() => () => abort.current?.abort(), []);
  useEffect(() => {
    let generation = 0;
    const refresh = () => {
      const request = ++generation;
      setPrices([]);
      if (!saved) return;
      const names = [...saved.plan.sell, ...saved.plan.buy];
      if (names.length) {
        priceFor(names).then((quotes) => {
          if (request === generation) setPrices(quotes);
        }).catch(() => {});
      }
    };
    refresh();
    const unsubscribe = onLeagueChange(refresh);
    return () => {
      generation++;
      unsubscribe();
    };
  }, [saved?.made]);

  function update(s: Saved | undefined) {
    save(s);
    setSaved(s);
  }

  async function plan(text: string) {
    if (!text.trim() || busy) return;
    abort.current?.abort();
    const ctrl = new AbortController();
    abort.current = ctrl;
    setBusy(true);
    setError(undefined);
    try {
      const r = await makePlan(text, ctrl.signal);
      update({ request: text, plan: r.plan, made: new Date().toISOString(), cost: r.cost, league: r.league, lastLeague: r.lastLeague, ticks: [] });
      setRequest("");
    } catch (e) {
      if (!ctrl.signal.aborted) setError(e instanceof Error ? e.message : "Couldn't make a plan.");
    } finally {
      if (abort.current === ctrl) setBusy(false);
    }
  }

  const toggle = (i: number) => saved && update({ ...saved, ticks: saved.ticks.includes(i) ? saved.ticks.filter((t) => t !== i) : [...saved.ticks, i] });
  const priced = (names: string[]) => names.map((n) => ({ n, p: prices.find((p) => p.name.toLowerCase() === n.toLowerCase()) }));

  if (!saved || busy) {
    return (
      <section className="pane start-pane" aria-labelledby="tonight-title">
        <div className="pane-head">
          <h2 className="pane-title" id="tonight-title">
            <MoonStar aria-hidden="true" />
            Session plan
          </h2>
          <div className="pane-tools">
            <HelpTip
              align="right"
              label="How Session plan works"
              text="Type how long you have and what you want (currency, levels, bosses). Builds a timed checklist from your character, build guide, and poe.ninja prices."
            />
          </div>
        </div>
        <div className="pane-body">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void plan(request);
            }}
          >
            <label className="sr-only" htmlFor="tonight-request">
              Session goal
            </label>
            <div className="ask-row">
              <input id="tonight-request" className="field" value={request} onChange={(e) => setRequest(e.target.value)} placeholder="An hour, I want currency" disabled={busy || !connected} />
              <button className="btn btn-primary" type="submit" disabled={busy || !connected || !request.trim()}>
                {busy ? "Planning…" : "Plan it"}
              </button>
            </div>
          </form>
          {connected ? (
            <div className="examples">
              {EXAMPLES.map((x) => (
                <button key={x} className="chip" disabled={busy} onClick={() => void plan(x)}>
                  {x}
                </button>
              ))}
            </div>
          ) : (
            <p className="hint">
              <button type="button" className="link" onClick={openChat}>
                Connect AI
              </button>{" "}
              in the chat to generate a plan.
            </p>
          )}
          {error && (
            <p className="paste-error" role="alert">
              {error}
            </p>
          )}
        </div>
      </section>
    );
  }

  const { plan: p } = saved;
  const done = saved.ticks.length;
  const trade = [
    ["Sell", p.sell],
    ["Buy", p.buy],
  ] as const;
  return (
    <>
      <section className="pane plan-head" aria-labelledby="plan-title">
        <div className="pane-body">
          <div>
            <h2 className="plan-title" id="plan-title">
              {p.headline}
            </h2>
            <p className="plan-meta">
              “{saved.request}”{p.minutes ? ` · about ${p.minutes} minutes` : ""} ·{" "}
              <button className="link link-quiet" onClick={() => update(undefined)}>
                New plan
              </button>
            </p>
          </div>
          <div className="progress">
            <span>
              {done} of {p.steps.length} done
            </span>
            <div className="progress-bar" role="progressbar" aria-valuemin={0} aria-valuemax={p.steps.length} aria-valuenow={done} aria-label="Steps done">
              <span style={{ width: `${p.steps.length ? (done / p.steps.length) * 100 : 0}%` }} />
            </div>
          </div>
        </div>
      </section>

      <div className="plan-grid">
        <section className="pane" aria-labelledby="plan-steps">
          <div className="pane-head">
            <h2 className="pane-title" id="plan-steps">
              <ListChecks aria-hidden="true" />
              Checklist
            </h2>
          </div>
          <ol className="list">
            {p.steps.map((s, i) => {
              const ticked = saved.ticks.includes(i);
              const next = !ticked && p.steps.findIndex((_, j) => !saved.ticks.includes(j)) === i;
              return (
                <li key={i} className={`row-card plan-step${ticked ? " row-card-done" : ""}${next ? " row-card-next" : ""}`}>
                  <label>
                    <input type="checkbox" checked={ticked} onChange={() => toggle(i)} aria-label={`Done: ${s.title}`} />
                    <span className="row-name">{s.title}</span>
                    <span className={`tag${next ? " tag-gold" : ""}`}>{KIND_LABEL[s.kind]}</span>
                    {s.minutes && <span className="plan-min">{s.minutes} min</span>}
                  </label>
                  {s.detail && <p className="row-text">{s.detail}</p>}
                </li>
              );
            })}
          </ol>
        </section>

        <div className="plan-side">
          {(p.sell.length > 0 || p.buy.length > 0) && (
            <section className="pane" aria-labelledby="plan-trade">
              <div className="pane-head">
                <h2 className="pane-title" id="plan-trade">
                  <Coins aria-hidden="true" />
                  Trade
                </h2>
              </div>
              {trade.map(([label, names]) =>
                names.length ? (
                  <div key={label} className="trade-group">
                    <h3>{label}</h3>
                    <ul className="trade-list">
                      {priced([...names]).map(({ n, p: price }) => (
                        <li key={n}>
                          <span>{n}</span>
                          {price ? (
                            <span className="price-value" title={`${price.divine} divine · ${price.exalted} exalted${price.listings ? ` · ${price.listings} listed` : ""}`}>
                              {price.name === "Divine Orb" ? `${Math.round(price.exalted)} ex` : formatPrice(price)}
                            </span>
                          ) : (
                            <span className="muted">no price</span>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null,
              )}
              {prices[0] && (
                <p className="credit trade-credit">
                  Prices from poe.ninja, {prices[0].league}
                  {prices[0].lastLeague ? " (last league)" : ""}
                </p>
              )}
            </section>
          )}
          {p.tip && (
            <p className="tip">
              <Lightbulb aria-hidden="true" />
              <span>{p.tip}</span>
            </p>
          )}
          <div className="plan-foot">
            {connected && (
              <button className="btn btn-sm" onClick={() => sendToChat(`About tonight's plan (${p.steps.map((s) => s.title).join("; ")}): what should I watch out for, and what if I finish early?`)}>
                Ask about this plan
              </button>
            )}
            <span>
              Made {new Date(saved.made).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })} ·{" "}
              {saved.cost > 0 ? `cost $${saved.cost < 0.001 ? saved.cost.toFixed(5) : saved.cost.toFixed(4)}` : "free"}
            </span>
          </div>
        </div>
      </div>
    </>
  );
}
