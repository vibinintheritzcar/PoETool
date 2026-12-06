// The crafting helper (D44): which modifiers an item can still gain, and what each would do for the
// current character, measured by Path of Building. Pick a piece you're wearing or paste one from the
// game. Nothing changes the build.
import { ArrowDown, ArrowUp, CircleAlert, LoaderCircle } from "lucide-react";
import { useState, type FormEvent } from "react";
import { href } from "../app/router.ts";
import type { CraftOption, WhatIfResult } from "../engine/protocol.ts";
import { effectsOf, percentChange } from "../data/measured.ts";
import { STATS, describeChange, formatStat } from "../data/stats.ts";
import type { StatKey, Stats } from "../data/types.ts";
import { useJourney } from "../state/journey.tsx";
import { EmptyCharacter } from "./EmptyCharacter.tsx";

const SHOWN: StatKey[] = ["dps", "toughness", "life", "es", "fire", "cold", "lightning", "chaos", "mana"];
const SLOTS = ["Weapon 1", "Weapon 2", "Helmet", "Body Armour", "Gloves", "Boots", "Amulet", "Ring 1", "Ring 2", "Belt"];
const PASTE = "paste";

interface Scored {
  option: CraftOption;
  before: Stats;
  after: Stats;
  effects: Stats;
  score: number;
}

/** The same weighing as the item checker: percent gains, with resistance points counted half. */
function score(before: Stats, effects: Stats): number {
  let s = 0;
  for (const k of Object.keys(effects) as StatKey[]) {
    if (k === "mana") continue;
    s += STATS[k].percent ? (effects[k] ?? 0) / 2 : percentChange(before, effects, k);
  }
  return s;
}

function rank(base: WhatIfResult["after"], options: CraftOption[]): Scored[] {
  return options
    .map((option) => {
      const m = effectsOf({ before: base, after: option.after });
      return { option, ...m, score: score(m.before, m.effects) };
    })
    .sort((a, b) => b.score - a.score);
}

export function CraftingPage() {
  const j = useJourney();
  const c = j.character;
  const gear = (c?.gear ?? []).filter((g) => SLOTS.includes(g.slot) && (g.rarity === "rare" || g.rarity === "magic"));
  const [source, setSource] = useState<string>("");
  const [raw, setRaw] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<WhatIfResult | null>(null);

  if (!c) return <EmptyCharacter />;
  const code = c.code;
  const chosen = source || gear[0]?.slot || PASTE;
  const pasting = chosen === PASTE;

  const check = async (event: FormEvent) => {
    event.preventDefault();
    if (!code || (pasting && !raw.trim())) return;
    setBusy(true);
    setError(null);
    try {
      const engine = await j.getEngine();
      setResult(await engine.call("whatIf", code, pasting ? { kind: "craft", raw } : { kind: "craft", slot: chosen }));
    } catch (err) {
      setResult(null);
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page itemcheck crafting">
      <div className="pagehead">
        <h1>Crafting helper</h1>
        <p className="lede">
          Pick an item, and Path of Building measures every modifier it could still gain on your character, so you know which ones are worth
          aiming for.
        </p>
      </div>

      {!code ? (
        <p className="empty">
          The example character can't be measured. <a href={href("start")}>Open your own character</a> to plan crafts.
        </p>
      ) : (
        <form className="itemcheck-form" onSubmit={check}>
          <label htmlFor="craft-source" className="craft-label">
            Item to craft on
          </label>
          <select
            id="craft-source"
            className="field field-select"
            value={chosen}
            onChange={(e) => {
              setSource(e.target.value);
              setResult(null);
              setError(null);
            }}
          >
            {gear.map((g) => (
              <option key={g.slot} value={g.slot}>
                Your {g.slot}: {g.name}
              </option>
            ))}
            <option value={PASTE}>An item from the game (paste it)</option>
          </select>
          {pasting && (
            <>
              <label htmlFor="craft-text" className="sr-only">
                The item, copied from the game
              </label>
              <textarea
                id="craft-text"
                className="field"
                rows={8}
                spellCheck={false}
                value={raw}
                onChange={(e) => setRaw(e.target.value)}
                placeholder={"In the game, hover the item and press Ctrl+C, then paste here.\n\nItem Class: Rings\nRarity: Rare\n…"}
              />
            </>
          )}
          <div className="itemcheck-actions">
            <button className="btn btn-primary" type="submit" disabled={busy || (pasting && !raw.trim())}>
              {busy && <LoaderCircle aria-hidden="true" className="spin" />}
              {busy ? "Measuring…" : "Show what it could gain"}
            </button>
          </div>
          {error && (
            <p className="field-error" role="alert">
              <CircleAlert aria-hidden="true" />
              {error}
            </p>
          )}
        </form>
      )}

      {result && <CraftResult r={result} />}
    </div>
  );
}

function CraftResult({ r }: { r: WhatIfResult }) {
  const craft = r.craft;
  const item = r.item;
  if (!craft || !item) return null;
  const normal = item.rarity === "NORMAL";
  return (
    <section className="mapcheck-result" aria-live="polite" aria-labelledby="craft-item">
      <h2 id="craft-item" className="craft-item">
        {item.name}
        <span>
          {item.base && item.base !== item.name ? `${item.base}, ` : ""}item level {item.itemLevel}
        </span>
      </h2>
      <p className="itemcheck-note">
        {item.fromSlot
          ? `Measured as your ${item.fromSlot}.`
          : `Measured in place of your ${r.slot}${r.replaces ? ` (${r.replaces})` : ""}, against the item as it is now.`}{" "}
        Each modifier is its best tier for this item level, at a middle roll.
      </p>
      {normal && (
        <p className="itemcheck-note">
          It's a normal item, with no modifiers yet. Make it magic or rare first; the lists show what each slot could hold.
        </p>
      )}
      <Side title="Prefixes" side={craft.prefixes} base={r.after} />
      <Side title="Suffixes" side={craft.suffixes} base={r.after} />
      {(r.unknown?.length ?? 0) > 0 && (
        <p className="itemcheck-note">
          POETool couldn't tell whether{" "}
          {r.unknown!.length === 1 ? "this line is a prefix or a suffix" : "these lines are prefixes or suffixes"}, so the free slots above
          may be one fewer: {r.unknown!.map((l) => `“${l}”`).join(", ")}.
        </p>
      )}
      <p className="mapcheck-fine">
        Path of Building's data doesn't include the game's odds of rolling each modifier, so this shows what's worth aiming for, not how
        likely you are to get it.
      </p>
    </section>
  );
}

function Side({ title, side, base }: { title: string; side: NonNullable<WhatIfResult["craft"]>["prefixes"]; base: WhatIfResult["after"] }) {
  const [all, setAll] = useState(false);
  const free = side.limit - side.used;
  const ranked = rank(base, side.options);
  const helpful = ranked.filter((s) => s.score > 0.05);
  const rest = ranked.filter((s) => s.score <= 0.05);
  return (
    <div className="craft-side">
      <h3 className="mapcheck-h">
        {title}: {side.used} of {side.limit} used
      </h3>
      {free <= 0 ? (
        <p className="itemcheck-none">No room for another {title === "Prefixes" ? "prefix" : "suffix"}.</p>
      ) : (
        <>
          {helpful.length === 0 ? (
            <p className="itemcheck-none">None of the {side.options.length} it could gain changes your numbers.</p>
          ) : (
            helpful.slice(0, all ? undefined : 5).map((s) => <OptionRow key={s.option.group} s={s} />)
          )}
          {helpful.length > 5 && (
            <button type="button" className="btn btn-small btn-quiet" aria-expanded={all} onClick={() => setAll((a) => !a)}>
              {all ? "Show the top 5" : `Show all ${helpful.length} that help`}
            </button>
          )}
          {rest.length > 0 && helpful.length > 0 && (
            <details className="craft-rest">
              <summary>{rest.length} more that don't change your numbers</summary>
              <ul>
                {rest.map((s) => (
                  <li key={s.option.group}>{s.option.lines.join(", ")}</li>
                ))}
              </ul>
            </details>
          )}
        </>
      )}
    </div>
  );
}

function OptionRow({ s }: { s: Scored }) {
  const changed = SHOWN.filter((k) => s.effects[k] !== undefined);
  const o = s.option;
  return (
    <div className="plate itemcheck-slot">
      <p className="itemcheck-slot-head">
        <strong>{o.lines.join(", ")}</strong>
        <span>
          {" "}
          ({o.ranges.join(", ")}
          {o.higher ? "; a better tier needs a higher item level" : ""})
        </span>
      </p>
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
    </div>
  );
}
