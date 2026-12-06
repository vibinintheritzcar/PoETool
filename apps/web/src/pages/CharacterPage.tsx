import { AlertTriangle, ChevronDown, CircleAlert } from "lucide-react";
import { useState } from "react";
import { href } from "../app/router.ts";
import { ResistanceBudget, SpiritBudget } from "../components/Compare.tsx";
import { NewerContentNote } from "../components/NewerContent.tsx";
import { MAIN_STATS, STATS, formatStat, label, pobName, resistanceGap } from "../data/stats.ts";
import type { BuildView, StatKey, Stats } from "../data/types.ts";
import { buildLine, useJourney } from "../state/journey.tsx";
import { EmptyCharacter } from "./EmptyCharacter.tsx";

const LIST: StatKey[] = ["dps", "toughness", "life", "es", "mana", "fire", "cold", "lightning", "chaos"];

function StatRow({ k, build, stats }: { k: StatKey; build: BuildView; stats: Stats }) {
  const [open, setOpen] = useState(false);
  const def = STATS[k];
  const v = stats[k];
  const gap = def.element && resistanceGap(def.element, v, build.resistanceGaps);
  const low = def.element !== "chaos" && gap !== undefined && gap >= 30;
  const breakdown = build.breakdowns?.[k];
  const id = `explain-${k}`;
  return (
    <li className="stat">
      <button className="stat-row" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}>
        <span className="stat-name">
          {label(k)}
          {pobName(k) && <small>Path of Building: {pobName(k)}</small>}
        </span>
        <span className={`stat-value ${low ? "is-low" : ""}`}>{formatStat(k, v)}</span>
        <ChevronDown aria-hidden="true" />
      </button>
      {open && (
        <div className="explain" id={id}>
          <p>{def.explain}</p>
          {breakdown && (
            <dl className="breakdown">
              {breakdown.map((line) => (
                <div key={line.label} className={line.total ? "is-total" : undefined}>
                  <dt>{line.label}</dt>
                  <dd className={line.negative ? "neg" : undefined}>{line.value}</dd>
                </div>
              ))}
            </dl>
          )}
          {!breakdown && <p className="explain-exact">Full breakdowns from Path of Building arrive in a later version.</p>}
        </div>
      )}
    </li>
  );
}

export function CharacterPage({ showCheckup = false }: { showCheckup?: boolean }) {
  const j = useJourney();
  const c = j.character;
  if (!c) return <EmptyCharacter />;

  return (
    <div className="page">
      <div className="pagehead">
        <h1>How {c.example ? "the example character" : "your character"} is doing</h1>
        <a className="btn btn-small" href={href("profiles")}>
          Paste or switch build
        </a>
      </div>
      <p className="verdict">{j.verdict}</p>
      <NewerContentNote build={c} whose="Your character" />
      <div className="openbox-actions character-actions">
        <a className="btn btn-primary" href={href("plan")}>
          See my next upgrade
        </a>
        <a className="btn btn-quiet" href={href("target")}>
          {j.target ? "See comparison" : "Compare with a guide"}
        </a>
      </div>
      {j.previous && (
        <details className="plan-disclosure" open>
          <summary>Since your last refresh</summary>
          <p className="section-lede">Each snapshot uses the calculation settings in its own build code.</p>
          <dl className="calculation-context">
            {MAIN_STATS.map((key) => (
              <div key={key}>
                <dt>{label(key)}</dt>
                <dd>
                  {formatStat(key, j.previous?.[key])} → {formatStat(key, j.current[key])}
                </dd>
              </div>
            ))}
          </dl>
        </details>
      )}

      <div className="charpage">
        <div>
          {j.problems.length > 0 && (
            <details className="plan-disclosure" open={showCheckup || j.problems.some((p) => p.severity === "high")}>
              <summary>
                Check-up · {j.problems.length} {j.problems.length === 1 ? "finding" : "findings"}
              </summary>
              <ul className="fixlist">
                {j.problems.map((p) => (
                  <li key={p.id} className={`fix sev-${p.severity}`}>
                    {p.severity === "high" ? <AlertTriangle aria-hidden="true" /> : <CircleAlert aria-hidden="true" />}
                    <span>
                      <span className="fix-title" style={{ display: "block" }}>
                        <span className="sr-only">{p.severity === "high" ? "Urgent: " : ""}</span>
                        {p.title}
                      </span>
                      <span className="fix-detail">{p.detail}</span>
                    </span>
                    {p.fixStep && j.steps.some((s) => s.id === p.fixStep) && (
                      <a className="btn btn-small" href={href("plan", { step: p.fixStep })}>
                        See the fix
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            </details>
          )}

          <section aria-labelledby="stats-title">
            <h2 className="section-title" id="stats-title">
              Your numbers
            </h2>
            <p className="section-lede">Open any number to see what it means and where it comes from.</p>
            <ul className="statlist">
              {LIST.map((k) => (
                <StatRow key={k} k={k} build={c} stats={j.current} />
              ))}
            </ul>
          </section>
        </div>

        <aside className="aside-stack" aria-label="Summary">
          <div className="plate">
            <p className="buildchip-role">
              {c.origin}
              {c.mainSkill ? `, main skill ${c.mainSkill}` : ""}
            </p>
            <p style={{ fontWeight: 700, fontSize: "var(--fs-l)", marginBottom: "var(--s4)" }}>
              {c.name}, {buildLine(c)}
            </p>
            <ResistanceBudget you={j.current} gaps={c.resistanceGaps} />
            {c.spirit && (
              <div style={{ marginTop: "var(--s5)" }}>
                <SpiritBudget used={c.spirit.used} total={c.spirit.total} />
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
