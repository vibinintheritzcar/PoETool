// The item checker (D44): paste an item copied in the game and Path of Building measures it in place
// of each piece it could replace, on the current character. Nothing changes the build.
import { ArrowDown, ArrowUp, CircleAlert, LoaderCircle } from "lucide-react";
import { useState, type FormEvent } from "react";
import { href } from "../app/router.ts";
import { ItemCard } from "../components/ItemCard.tsx";
import type { WhatIfResult } from "../engine/protocol.ts";
import { effectsOf, percentChange } from "../data/measured.ts";
import { STATS, describeChange, formatStat } from "../data/stats.ts";
import type { StatKey, Stats } from "../data/types.ts";
import { useJourney } from "../state/journey.tsx";
import { EmptyCharacter } from "./EmptyCharacter.tsx";

const SHOWN: StatKey[] = ["dps", "life", "es", "toughness", "fire", "cold", "lightning", "chaos", "mana"];

interface SlotResult {
  slot: string;
  replaces?: string;
  before: Stats;
  after: Stats;
  effects: Stats;
  score: number;
  verdict: "better" | "worse" | "mixed" | "same";
}

function judge(before: Stats, effects: Stats): { score: number; verdict: SlotResult["verdict"] } {
  const keys = (Object.keys(effects) as StatKey[]).filter((k) => k !== "mana");
  const up = keys.some((k) => (effects[k] ?? 0) > 0);
  const down = keys.some((k) => (effects[k] ?? 0) < 0);
  let score = 0;
  for (const k of keys) score += STATS[k].percent ? (effects[k] ?? 0) / 2 : percentChange(before, effects, k);
  return { score, verdict: up && down ? "mixed" : up ? "better" : down ? "worse" : "same" };
}

const VERDICT: Record<SlotResult["verdict"], string> = {
  better: "An upgrade",
  worse: "A downgrade",
  mixed: "A trade-off",
  same: "No change to these numbers",
};

function resultsFrom(r: WhatIfResult): SlotResult[] {
  return (r.slots ?? [])
    .map((s) => {
      const { before, after, effects } = effectsOf({ before: r.before, after: s.after });
      return { slot: s.slot, replaces: s.replaces, before, after, effects, ...judge(before, effects) };
    })
    .sort((a, b) => b.score - a.score);
}

export function ItemCheckerPage() {
  const j = useJourney();
  const c = j.character;
  const [raw, setRaw] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ raw: string; data: WhatIfResult; slots: SlotResult[] } | null>(null);

  if (!c) return <EmptyCharacter />;
  const code = c.code;

  const check = async (event: FormEvent) => {
    event.preventDefault();
    if (!code || !raw.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const engine = await j.getEngine();
      const data = await engine.call("whatIf", code, { kind: "item", raw });
      setResult({ raw, data, slots: resultsFrom(data) });
    } catch (err) {
      setResult(null);
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const best = result?.slots[0];
  return (
    <div className="page itemcheck">
      <div className="pagehead">
        <h1>Item checker</h1>
        <p className="lede">
          Found an item? In the game, hover it and press <kbd>Ctrl</kbd>+<kbd>C</kbd>, then paste it here. Path of Building measures it in
          place of what you're wearing.
        </p>
      </div>

      {!code ? (
        <p className="empty">
          The example character can't be measured. <a href={href("start")}>Open your own character</a> to check items.
        </p>
      ) : (
        <form className="itemcheck-form" onSubmit={check}>
          <label htmlFor="item-text" className="sr-only">
            The item, copied from the game
          </label>
          <textarea
            id="item-text"
            className="field"
            rows={8}
            spellCheck={false}
            value={raw}
            onChange={(e) => setRaw(e.target.value)}
            placeholder={"Item Class: Helmets\nRarity: Rare\n…"}
          />
          <div className="itemcheck-actions">
            <button className="btn btn-primary" type="submit" disabled={busy || !raw.trim()}>
              {busy && <LoaderCircle aria-hidden="true" className="spin" />}
              {busy ? "Measuring…" : "Check item"}
            </button>
            {result && (
              <button
                type="button"
                className="btn btn-quiet"
                onClick={() => {
                  setRaw("");
                  setResult(null);
                }}
              >
                Clear
              </button>
            )}
          </div>
          {error && (
            <p className="field-error" role="alert">
              <CircleAlert aria-hidden="true" />
              {error}
            </p>
          )}
        </form>
      )}

      {result && best && (
        <section className="itemcheck-result" aria-live="polite" aria-labelledby="verdict">
          <div className="itemcheck-verdict">
            <h2 id="verdict" className={`verdict is-${best.verdict}`}>
              {VERDICT[best.verdict]}
              {result.slots.length > 1 && best.verdict !== "same" ? ` in your ${best.slot}` : ""}
            </h2>
            {(result.data.unknown?.length ?? 0) > 0 && (
              <p className="itemcheck-note">
                Path of Building doesn't understand {result.data.unknown!.length === 1 ? "this line" : "these lines"}, so{" "}
                {result.data.unknown!.length === 1 ? "it isn't" : "they aren't"} counted:{" "}
                {result.data.unknown!.map((l) => `“${l}”`).join(", ")}.
              </p>
            )}
            {result.data.item?.unidentified && <p className="itemcheck-note">The item is unidentified, so its modifiers aren't counted.</p>}
            {result.slots.map((s) => (
              <SlotRow key={s.slot} s={s} />
            ))}
          </div>
          <ItemCard
            request={{ kind: "change", change: { kind: "item", slot: best.slot, raw: result.raw } }}
            rarity={result.data.item?.rarity}
            label={<span>The item you pasted</span>}
            compareLabel={`Compared with your ${best.slot} in Path of Building`}
            fallback={<pre className="itemcheck-raw">{result.raw}</pre>}
          />
        </section>
      )}
    </div>
  );
}

function SlotRow({ s }: { s: SlotResult }) {
  const changed = SHOWN.filter((k) => s.effects[k] !== undefined);
  return (
    <div className="plate itemcheck-slot">
      <p className="itemcheck-slot-head">
        <strong>In place of your {s.slot}</strong>
        {s.replaces && <span> ({s.replaces})</span>}
      </p>
      {changed.length === 0 ? (
        <p className="itemcheck-none">None of your headline numbers change.</p>
      ) : (
        <ul className="itemcheck-stats">
          {changed.map((k) => {
            const d = s.effects[k] ?? 0;
            return (
              <li key={k} className={d > 0 ? "is-gain" : "is-loss"}>
                {d > 0 ? <ArrowUp aria-hidden="true" /> : <ArrowDown aria-hidden="true" />}
                <span className="itemcheck-stat">{STATS[k].plain}</span>
                <span className="itemcheck-num">
                  {formatStat(k, s.before[k])} → {formatStat(k, s.after[k])}
                </span>
                <span className="itemcheck-delta">{describeChange(k, s.before[k] ?? 0, s.after[k] ?? 0)}</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
