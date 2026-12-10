import { useEffect, useRef, useState } from "react";
import { priceFor, type PriceAnswer } from "../data/prices.ts";
import { makePlan, type Plan, type StepKind } from "../tonight/plan.ts";
import { PriceTag } from "./Cards.tsx";
import { sendToChat } from "./Chat.tsx";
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
    setPrices([]);
    if (!saved) return;
    const names = [...saved.plan.sell, ...saved.plan.buy];
    if (names.length) priceFor(names).then(setPrices).catch(() => {});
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
      <div className="tonight">
        <p className="build-intro">Say how long you have and what you want. It plans the session from your character, your guide and today's prices.</p>
        <form
          className="tonight-ask"
          onSubmit={(e) => {
            e.preventDefault();
            void plan(request);
          }}
        >
          <label className="paste-label" htmlFor="tonight-request">
            What's tonight?
          </label>
          <div className="tonight-row">
            <input id="tonight-request" className="tonight-input" value={request} onChange={(e) => setRequest(e.target.value)} placeholder="An hour, I want currency" disabled={busy || !connected} />
            <button className="btn btn-primary" type="submit" disabled={busy || !connected || !request.trim()}>
              {busy ? "Planning…" : "Plan it"}
            </button>
          </div>
        </form>
        {connected ? (
          <div className="tonight-examples">
            {EXAMPLES.map((x) => (
              <button key={x} className="chip" disabled={busy} onClick={() => void plan(x)}>
                {x}
              </button>
            ))}
          </div>
        ) : (
          <p className="build-sub">Connect your AI in the Ask anything panel to make plans.</p>
        )}
        {error && (
          <p className="paste-error" role="alert">
            {error}
          </p>
        )}
      </div>
    );
  }

  const { plan: p } = saved;
  const done = saved.ticks.length;
  return (
    <div className="tonight">
      <div className="build-head">
        <div>
          <p className="build-name">{p.headline}</p>
          <p className="build-meta">
            “{saved.request}”{p.minutes ? ` · about ${p.minutes} minutes` : ""} · {done} of {p.steps.length} done
          </p>
        </div>
        <button className="link" onClick={() => update(undefined)}>
          New plan
        </button>
      </div>

      <ol className="tonight-steps">
        {p.steps.map((s, i) => {
          const ticked = saved.ticks.includes(i);
          return (
            <li key={i} className={`tonight-step${ticked ? " tonight-done" : ""}`}>
              <label>
                <input type="checkbox" checked={ticked} onChange={() => toggle(i)} />
                <span className="tonight-title">{s.title}</span>
                <span className="tonight-kind">{KIND_LABEL[s.kind]}</span>
                {s.minutes && <span className="passive-points">{s.minutes} min</span>}
              </label>
              {s.detail && <p className="passive-stats">{s.detail}</p>}
            </li>
          );
        })}
      </ol>

      {(p.sell.length > 0 || p.buy.length > 0) && (
        <div className="tonight-trade">
          {[
            ["Sell", p.sell],
            ["Buy", p.buy],
          ].map(([label, names]) =>
            (names as string[]).length ? (
              <div key={label as string}>
                <h2>{label as string}</h2>
                <div className="price-list">
                  {priced(names as string[]).map(({ n, p: price }) =>
                    price ? (
                      <PriceTag key={n} price={price} />
                    ) : (
                      <span key={n} className="price">
                        <span className="price-name">{n}</span>
                      </span>
                    ),
                  )}
                </div>
              </div>
            ) : null,
          )}
          {saved.league && <span className="credit">Prices from poe.ninja, {saved.league}{saved.lastLeague ? " (last league)" : ""}</span>}
        </div>
      )}

      {p.tip && <p className="tonight-tip">Tip: {p.tip}</p>}

      <div className="build-bar">
        {connected && (
          <button className="btn" onClick={() => sendToChat(`About tonight's plan (${p.steps.map((s) => s.title).join("; ")}): what should I watch out for, and what if I finish early?`)}>
            Ask about this plan
          </button>
        )}
        <span className="build-sub">Made {new Date(saved.made).toLocaleString()} · cost ${saved.cost < 0.001 ? saved.cost.toFixed(5) : saved.cost.toFixed(4)}</span>
      </div>
    </div>
  );
}
