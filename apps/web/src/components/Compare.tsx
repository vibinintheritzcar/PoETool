import { Biohazard, Flame, Snowflake, TriangleAlert, Zap } from "lucide-react";
import { RESIST_CAP, RESISTS, STATS, formatStat, label } from "../data/stats.ts";
import type { StatKey, Stats } from "../data/types.ts";

const ELEMENT_ICON = { fire: Flame, cold: Snowflake, lightning: Zap, chaos: Biohazard } as const;
const ELEMENT_SHORT = { fire: "Fire", cold: "Cold", lightning: "Lightning", chaos: "Chaos" } as const;

interface CompareProps {
  you: Stats;
  target?: Stats;
  /** You after the previewed step; the difference draws in the highlighter. */
  preview?: Stats | null;
  keys: StatKey[];
  exact: boolean;
  /** One fixed full-bar value per stat across every stage, so a preview never rescales the target's outline. */
  scale?: Stats;
}

/** Target as the outline, you as the fill, both on one fixed scale per stat. */
export function CompareBars({ you, target, preview, keys, exact, scale }: CompareProps) {
  return (
    <div className="compare">
      {keys.map((key) => {
        const a = you[key] ?? 0;
        const t = target?.[key];
        const p = preview?.[key];
        const max = Math.max(scale?.[key] ?? 0, a, t ?? 0, p ?? 0, 1);
        const gain = p !== undefined && p !== a ? p - a : 0;
        const pct = (v: number) => `${Math.max(0, Math.min(100, (v / max) * 100))}%`;
        return (
          <div className="crow" key={key}>
            <span className="crow-label">
              {!exact && STATS[key].short ? (
                <>
                  <span className="cl-long">{label(key, exact)}</span>
                  <span className="cl-short" aria-hidden="true">
                    {STATS[key].short}
                  </span>
                </>
              ) : (
                label(key, exact)
              )}
            </span>
            <span className="crow-value">
              <strong>{formatStat(key, a)}</strong>
              {gain !== 0 && p !== undefined && (
                <>
                  {" "}
                  → <span className="to">{formatStat(key, p)}</span>
                </>
              )}
              {t !== undefined && <span className="crow-of"> of {formatStat(key, t)}</span>}
            </span>
            <div
              className="track"
              role="img"
              aria-label={`${label(key, exact)}: ${formatStat(key, a)}${t !== undefined ? ` of the target's ${formatStat(key, t)}` : ""}${gain ? `, ${formatStat(key, p)} with this step` : ""}`}
            >
              {t !== undefined && <span className="track-target" style={{ width: pct(t) }} />}
              <span className="track-you" style={{ width: pct(Math.min(a, p ?? a)) }} />
              <span
                className={`track-gain ${gain < 0 ? "is-loss" : ""}`}
                style={{ left: pct(Math.min(a, p ?? a)), width: gain ? pct(Math.abs(gain)) : "0%" }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function CompareLegend({ hasTarget, hasPreview }: { hasTarget: boolean; hasPreview: boolean }) {
  return (
    <p className="compare-legend">
      {hasTarget && (
        <span>
          <i className="lg lg-target" aria-hidden="true" /> Target build
        </span>
      )}
      <span>
        <i className="lg lg-you" aria-hidden="true" /> You now
      </span>
      {hasPreview && (
        <span>
          <i className="lg lg-gain" aria-hidden="true" /> This step adds
        </span>
      )}
    </p>
  );
}

/** Resistances against the 75% cap: what's left is always visible. */
export function ResistanceBudget({ you, preview, exact }: { you: Stats; preview?: Stats | null; exact: boolean }) {
  return (
    <div className="resbudget">
      <div className="res-head">
        <b>Resistances</b>
        <span>The cap is {RESIST_CAP}%</span>
      </div>
      <div className="res">
        {RESISTS.map((key) => {
          const el = STATS[key].element!;
          const Icon = ELEMENT_ICON[el];
          const v = you[key] ?? 0;
          const p = preview?.[key];
          const changed = p !== undefined && Math.round(p) !== Math.round(v);
          const shown = changed ? p! : v;
          const gap = RESIST_CAP - shown;
          // Red only for the urgent ones, matching "Things to fix": 30% or more under the cap.
          const low = !changed && key !== "chaos" && gap >= 30;
          const note = changed
            ? `was ${formatStat(key, v)}`
            : gap <= 0
              ? "At the cap"
              : key === "chaos" && v < 0
                ? "Below zero"
                : low
                  ? `${Math.round(gap)}% to go, fix first`
                  : `${Math.round(gap)}% to go`;
          return (
            <div key={key} className={`rescell ${low ? "is-low" : ""} ${changed ? "is-gain" : ""}`}>
              <span className="rescell-name" style={{ "--el": `var(--${el})` } as React.CSSProperties}>
                <Icon aria-hidden="true" strokeWidth={2} />
                <span>{exact ? STATS[key].pob.replace(" Resistance", "") : ELEMENT_SHORT[el]}</span>
                {low && <TriangleAlert className="rescell-warn" aria-label="Urgent" strokeWidth={2.25} />}
              </span>
              <span className="rescell-value">
                {changed ? <span className="to">{formatStat(key, p)}</span> : formatStat(key, v)}
              </span>
              <span className="rescell-note">{note}</span>
              <span className="capbar" style={{ color: `var(--${el})` }} aria-hidden="true">
                <span style={{ width: `${Math.max(0, Math.min(100, (shown / RESIST_CAP) * 100))}%` }} />
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function SpiritBudget({ used, total }: { used: number; total: number }) {
  const cells = 10;
  const on = Math.round((used / Math.max(total, 1)) * cells);
  const left = total - used;
  return (
    <div className="budget">
      <div className="budget-top">
        <b>Spirit</b>
        <span>
          {used} of {total} used, {left > 0 ? `${left} free` : "none free"}
        </span>
      </div>
      <div className="budget-cells" role="img" aria-label={`${used} of ${total} spirit used`}>
        {Array.from({ length: cells }, (_, i) => (
          <i key={i} className={i < on ? "on" : ""} />
        ))}
      </div>
    </div>
  );
}
