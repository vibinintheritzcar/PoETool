import { Check, Copy, Layers, LoaderCircle } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { ApplyResult } from "../engine/protocol.ts";
import { effectsOf, percentChange } from "../data/measured.ts";
import { compound } from "../data/ranking.ts";
import type { UpgradeStep } from "../data/types.ts";
import { useJourney } from "../state/journey.tsx";

const pct = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : "±"}${Math.abs(Math.round(n))}%`;
const RES = ["fire", "cold", "lightning", "chaos"] as const;
const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/**
 * Several plan steps applied together in Path of Building: one combined measurement (never the sum
 * of separate ones), and the changed build as a PoB code to take back to Path of Building.
 */
export function TogetherPanel({ steps }: { steps: UpgradeStep[] }) {
  const j = useJourney();
  const code = j.character?.code;
  const appliable = useMemo(() => steps.filter((s) => s.change), [steps]);
  const [chosen, setChosen] = useState<Set<string>>(() => new Set());
  const [result, setResult] = useState<{ ids: string; r: ApplyResult } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [showCode, setShowCode] = useState(false);

  // A new plan starts with a fresh selection.
  const planKey = appliable.map((s) => s.id).join("|");
  useEffect(() => {
    setChosen(new Set());
    setResult(null);
    setError(null);
    setShowCode(false);
  }, [planKey]);

  if (!code || appliable.length < 2) return null;
  const picked = appliable.filter((s) => chosen.has(s.id));
  const ids = picked.map((s) => s.id).join("|");
  const current = result && result.ids === ids ? result.r : null;
  const changes = picked.flatMap((step) => (step.change ? [step.change] : []));
  const slots = changes.flatMap((change) => ("slot" in change ? [change.slot] : []));
  const gems = changes.filter((change) => change.kind === "gem");
  const tooManySupports = (j.character?.skills ?? []).some(
    (group) => group.supports.length + gems.filter((change) => change.skill === group.skill && !change.remove).length > 5,
  );
  const swaps = gems.flatMap((change) => (change.remove ? [`${change.skill}|${change.remove}`] : []));
  const conflict = new Set(slots).size !== slots.length || new Set(swaps).size !== swaps.length || tooManySupports;

  const toggle = (id: string) => {
    setChosen((c) => {
      const next = new Set(c);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const measure = async () => {
    setBusy(true);
    setError(null);
    try {
      const engine = await j.getEngine();
      const r = await engine.call(
        "apply",
        code,
        picked.map((s) => s.change!),
      );
      setResult({ ids, r });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    if (!current) return;
    try {
      await navigator.clipboard.writeText(current.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setShowCode(true);
    }
  };

  const summary = current ? effectsOf(current) : null;
  const lines: string[] = [];
  if (summary) {
    const { before, effects } = summary;
    for (const [k, label] of [
      ["dps", "damage"],
      ["toughness", "toughness"],
      ["life", "life"],
      ["es", "energy shield"],
    ] as const) {
      const p = percentChange(before, effects, k);
      if (Math.abs(p) >= 0.5) lines.push(`${pct(p)} ${label}`);
    }
    for (const k of RES) {
      const d = effects[k] ?? 0;
      if (Math.abs(d) >= 0.5) lines.push(`${d > 0 ? "+" : "−"}${Math.abs(Math.round(d))}% ${k} resistance`);
    }
  }

  return (
    <section className="plate together" aria-labelledby="together-title">
      <h2 className="section-title" id="together-title">
        <Layers className="ask-icon" aria-hidden="true" strokeWidth={2} />
        Try them together
      </h2>
      <p className="ask-text">
        Each step above was measured alone. Choose several, and Path of Building measures them together, then gives you the changed build to
        open in Path of Building.
      </p>
      {j.pairs.map((p) => {
        const extra = (k: "dps" | "ehp") => p.together[k] - compound(p.alone[0][k], p.alone[1][k]);
        const [key, label] = extra("dps") >= extra("ehp") ? (["dps", "damage"] as const) : (["ehp", "toughness"] as const);
        return (
          <div key={p.ids.join("|")} className="together-pair">
            <p>
              <strong>Better together:</strong> {p.titles[0]} and {lowerFirst(p.titles[1])} add {pct(p.together[key])} {label} together.
              Alone they add {pct(p.alone[0][key])} and {pct(p.alone[1][key])}, which would make about{" "}
              {pct(compound(p.alone[0][key], p.alone[1][key]))}.
            </p>
            <button className="btn btn-small" onClick={() => setChosen(new Set(p.ids))}>
              Choose these two
            </button>
          </div>
        );
      })}
      <fieldset className="together-steps">
        <legend className="sr-only">Steps to try together</legend>
        {appliable.map((s) => (
          <label key={s.id} className="together-step">
            <input type="checkbox" checked={chosen.has(s.id)} onChange={() => toggle(s.id)} />
            <span>
              {s.title} <span className="together-alone">alone {s.headline}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <div className="ask-actions">
        <button className="btn" onClick={measure} disabled={busy || picked.length === 0 || conflict}>
          {busy ? <LoaderCircle className="together-spin" aria-hidden="true" /> : <Check aria-hidden="true" />}
          {busy ? "Measuring…" : `Measure ${picked.length} together`}
        </button>
      </div>
      {conflict && <p role="status">Choose changes that fit in separate slots or available support sockets.</p>}
      {error && (
        <p className="together-error" role="alert">
          Path of Building couldn't apply these together: {error}
        </p>
      )}
      {current && (
        <div className="ask-result" aria-live="polite">
          <p className="together-total">
            <strong>Together:</strong> {lines.length ? lines.join(", ") : "no change measured"}.
          </p>
          {current.skipped.length > 0 && (
            <ul className="together-skipped">
              {current.skipped.map((sk) => (
                <li key={sk.index}>
                  Left out: {picked[sk.index - 1]?.title ?? "a step"}. {sk.reason}
                </li>
              ))}
            </ul>
          )}
          <div className="ask-after">
            <button className="btn btn-primary" onClick={copy}>
              <Copy aria-hidden="true" />
              {copied ? "Copied" : "Copy PoB code with these changes"}
            </button>
          </div>
          {showCode && (
            <label>
              Path of Building code <textarea className="field" readOnly value={current.code} onFocus={(e) => e.target.select()} />
            </label>
          )}
          <p className="foot-note together-howto">
            In Path of Building, open <strong>Import/Export Build</strong>, paste the code under Build Sharing, and import it as a new
            build. Your own build stays as it was.
          </p>
        </div>
      )}
    </section>
  );
}
