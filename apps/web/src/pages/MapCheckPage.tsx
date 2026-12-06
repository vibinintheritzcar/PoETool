// The map mod check (D44): paste a waystone copied in the game and Path of Building measures each of
// its mods against the current character, then all of them together. Nothing changes the build.
import { ArrowDown, ArrowUp, CircleAlert, LoaderCircle } from "lucide-react";
import { useState, type FormEvent } from "react";
import { href } from "../app/router.ts";
import type { WhatIfResult } from "../engine/protocol.ts";
import { STATS, describeChange, formatStat } from "../data/stats.ts";
import { statsFromEngine } from "../data/fromEngine.ts";
import type { StatKey } from "../data/types.ts";
import { useJourney } from "../state/journey.tsx";
import { EmptyCharacter } from "./EmptyCharacter.tsx";

type EngineStats = Record<string, number | undefined>;

const SHOWN: StatKey[] = ["toughness", "dps", "fire", "cold", "lightning", "chaos", "life", "es"];

/** Numbers the map check adds to the usual ones: the biggest hit of each type, and life regeneration. */
const EXTRA = [
  { key: "PhysicalMaximumHitTaken", label: "Biggest physical hit you survive" },
  { key: "FireMaximumHitTaken", label: "Biggest fire hit you survive" },
  { key: "ColdMaximumHitTaken", label: "Biggest cold hit you survive" },
  { key: "LightningMaximumHitTaken", label: "Biggest lightning hit you survive" },
  { key: "ChaosMaximumHitTaken", label: "Biggest chaos hit you survive" },
  { key: "LifeRegenRecovery", label: "Life regeneration per second" },
] as const;

interface Change {
  label: string;
  before: string;
  after: string;
  delta: string;
  /** Percent change: negative is worse for the player. */
  pct: number;
}

const round = (n: number) => Math.round(n).toLocaleString("en-US");
const pctOf = (before: number, after: number) => ((after - before) / Math.max(Math.abs(before), 1)) * 100;

/** What moved between two measurements, worst first. */
function changes(before: EngineStats, after: EngineStats): Change[] {
  const b = statsFromEngine(before);
  const a = statsFromEngine(after);
  const out: Change[] = [];
  for (const k of SHOWN) {
    const x = b[k] ?? 0;
    const y = a[k] ?? 0;
    if (Math.abs(y - x) < 0.5) continue;
    out.push({
      label: STATS[k].plain,
      before: formatStat(k, b[k]),
      after: formatStat(k, a[k]),
      delta: describeChange(k, x, y),
      pct: STATS[k].percent ? (y - x) * 2 : pctOf(x, y),
    });
  }
  for (const { key, label } of EXTRA) {
    const x = before[key];
    const y = after[key];
    if (x === undefined || y === undefined || !Number.isFinite(x) || !Number.isFinite(y)) continue;
    const pct = pctOf(x, y);
    if (Math.abs(pct) < 1) continue;
    out.push({ label, before: round(x), after: round(y), delta: `${pct > 0 ? "+" : "−"}${Math.abs(Math.round(pct))}%`, pct });
  }
  return out.sort((p, q) => p.pct - q.pct);
}

/** How much worse the hardest-hitting number gets, in percent (0 when nothing gets worse). */
const hurt = (list: Change[]) => Math.max(0, ...list.map((c) => -c.pct));

type Verdict = "dangerous" | "harder" | "fine";
// POETool's judgement, said on the page: how far toughness or the biggest hit you survive falls.
const verdictOf = (list: Change[]): Verdict => {
  const defence = list.filter((c) => c.label === STATS.toughness.plain || c.label.startsWith("Biggest"));
  const worst = hurt(defence);
  return worst >= 40 ? "dangerous" : worst >= 15 ? "harder" : "fine";
};
const VERDICT: Record<Verdict, { text: string; tone: string }> = {
  dangerous: { text: "Dangerous for your character", tone: "is-worse" },
  harder: { text: "Harder than usual, but you can run it", tone: "is-mixed" },
  fine: { text: "Comfortable for your character", tone: "is-better" },
};

export function MapCheckPage() {
  const j = useJourney();
  const c = j.character;
  const [raw, setRaw] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<WhatIfResult | null>(null);

  if (!c) return <EmptyCharacter />;
  const code = c.code;

  const check = async (event: FormEvent) => {
    event.preventDefault();
    if (!code || !raw.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const engine = await j.getEngine();
      setResult(await engine.call("whatIf", code, { kind: "map", raw }));
    } catch (err) {
      setResult(null);
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page itemcheck mapcheck">
      <div className="pagehead">
        <h1>Map check</h1>
        <p className="lede">
          Before you run a waystone, hover it in the game and press <kbd>Ctrl</kbd>+<kbd>C</kbd>, then paste it here. Path of Building
          measures what each mod does to your character.
        </p>
      </div>

      {!code ? (
        <p className="empty">
          The example character can't be measured. <a href={href("start")}>Open your own character</a> to check waystones.
        </p>
      ) : (
        <form className="itemcheck-form" onSubmit={check}>
          <label htmlFor="map-text" className="sr-only">
            The waystone, copied from the game
          </label>
          <textarea
            id="map-text"
            className="field"
            rows={8}
            spellCheck={false}
            value={raw}
            onChange={(e) => setRaw(e.target.value)}
            placeholder={"Item Class: Waystones\nRarity: Rare\n…"}
          />
          <div className="itemcheck-actions">
            <button className="btn btn-primary" type="submit" disabled={busy || !raw.trim()}>
              {busy && <LoaderCircle aria-hidden="true" className="spin" />}
              {busy ? "Measuring…" : "Check waystone"}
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

      {result && <MapResult r={result} />}
    </div>
  );
}

function MapResult({ r }: { r: WhatIfResult }) {
  const mods = r.mods ?? [];
  const measured = mods.filter((m) => m.kind === "measured" && m.after).map((m) => ({ m, list: changes(r.before, m.after!) }));
  measured.sort((a, b) => hurt(b.list) - hurt(a.list));
  const together = r.together ? changes(r.before, r.together) : [];
  const verdict = verdictOf(together);
  const slower = mods.filter((m) => m.kind === "slower");
  const notes = mods.filter((m) => m.kind === "note");
  const rewards = mods.filter((m) => m.kind === "reward");
  const unknown = mods.filter((m) => m.kind === "unknown");
  const curse = mods.some((m) => m.curse && m.kind === "measured");
  const map = r.map;

  return (
    <section className="mapcheck-result" aria-live="polite" aria-labelledby="verdict">
      <p className="mapcheck-name">
        {map?.name ?? "Waystone"}
        {map?.tier ? `, tier ${map.tier}` : ""}
        {map?.corrupted ? ", corrupted" : ""}
      </p>
      {map?.unidentified || mods.length === 0 ? (
        <p className="itemcheck-note">
          {map?.unidentified
            ? "The waystone is unidentified, so its mods are hidden. Identify it in the game, copy it again and paste it here."
            : "This waystone has no mods, so nothing changes for your character."}
        </p>
      ) : (
        <>
          <h2 id="verdict" className={`verdict ${measured.length ? VERDICT[verdict].tone : ""}`}>
            {measured.length ? VERDICT[verdict].text : "Path of Building can't measure these mods"}
          </h2>
          {together.length > 0 && (
            <div className="plate itemcheck-slot">
              <p className="itemcheck-slot-head">
                <strong>All the measured mods together</strong>
              </p>
              <ChangeList list={together} />
            </div>
          )}

          {measured.length > 0 && (
            <>
              <h3 className="mapcheck-h">Each mod on its own, worst first</h3>
              {measured.map(({ m, list }) => (
                <div key={m.line} className="plate itemcheck-slot">
                  <p className="itemcheck-slot-head">
                    <strong>{m.line}</strong>
                  </p>
                  {list.length === 0 ? <p className="itemcheck-none">None of these numbers change.</p> : <ChangeList list={list} />}
                </div>
              ))}
              {curse && (
                <p className="itemcheck-note">Path of Building counts a map's curse at its lowest level. The real one may be stronger.</p>
              )}
            </>
          )}

          {(slower.length > 0 || notes.length > 0) && (
            <>
              <h3 className="mapcheck-h">Also on this waystone</h3>
              <ul className="mapcheck-notes">
                {slower.map((m) => (
                  <li key={m.line}>
                    <strong>{m.line}</strong>
                    <span>Monsters take about {m.amount}% longer to kill. Your damage is the same.</span>
                  </li>
                ))}
                {notes.map((m) => (
                  <li key={m.line}>
                    <strong>{m.line}</strong>
                    <span>{m.note} Path of Building doesn't measure this.</span>
                  </li>
                ))}
              </ul>
            </>
          )}

          {rewards.length > 0 && (
            <>
              <h3 className="mapcheck-h">Rewards</h3>
              <ul className="mapcheck-notes">
                {rewards.map((m) => (
                  <li key={m.line}>
                    <span>{m.line}</span>
                  </li>
                ))}
              </ul>
            </>
          )}

          {unknown.length > 0 && (
            <p className="itemcheck-note">
              POETool doesn't know {unknown.length === 1 ? "this line" : "these lines"} yet, so{" "}
              {unknown.length === 1 ? "it isn't" : "they aren't"} counted: {unknown.map((m) => `“${m.line}”`).join(", ")}.
            </p>
          )}
          <p className="mapcheck-fine">
            Numbers are Path of Building's, for your character as it is set up there. POETool calls a waystone dangerous when your toughness
            or the biggest hit you survive falls by 40% or more, and harder than usual from 15%.
          </p>
        </>
      )}
    </section>
  );
}

function ChangeList({ list }: { list: Change[] }) {
  return (
    <ul className="itemcheck-stats">
      {list.map((c) => (
        <li key={c.label} className={c.pct > 0 ? "is-gain" : "is-loss"}>
          {c.pct > 0 ? <ArrowUp aria-hidden="true" /> : <ArrowDown aria-hidden="true" />}
          <span className="itemcheck-stat">{c.label}</span>
          <span className="itemcheck-num">
            {c.before} → {c.after}
          </span>
          <span className="itemcheck-delta">{c.delta}</span>
        </li>
      ))}
    </ul>
  );
}
