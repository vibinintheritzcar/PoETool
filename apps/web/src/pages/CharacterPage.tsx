import { AlertTriangle, ChevronDown, CircleAlert } from "lucide-react";
import { useState } from "react";
import { href } from "../app/router.ts";
import { ResistanceBudget, SpiritBudget } from "../components/Compare.tsx";
import { NewerContentNote } from "../components/NewerContent.tsx";
import { STATS, formatStat, label, resistanceGap } from "../data/stats.ts";
import type { BuildView, StatKey, Stats } from "../data/types.ts";
import { buildLine, useJourney } from "../state/journey.tsx";
import { EmptyCharacter } from "./EmptyCharacter.tsx";

const LIST: StatKey[] = ["dps", "toughness", "life", "es", "mana", "fire", "cold", "lightning", "chaos"];

function StatRow({ k, build, stats, exact }: { k: StatKey; build: BuildView; stats: Stats; exact: boolean }) {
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
          {label(k, exact)}
          {exact && <small>{def.plain}</small>}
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
          {!breakdown && (
            <p className="explain-exact">Full breakdowns from Path of Building arrive in a later version.</p>
          )}
          <p className="explain-exact">
            Path of Building calls this <code>{def.pob}</code>.
          </p>
        </div>
      )}
    </li>
  );
}

export function CharacterPage() {
  const j = useJourney();
  const c = j.character;
  if (!c) return <EmptyCharacter />;

  return (
    <div className="page">
      <div className="pagehead">
        <h1>How {c.example ? "the example character" : "your character"} is doing</h1>
        <a className="btn btn-small" href={href("profiles")}>Paste or switch build</a>
      </div>
      <p className="verdict">{j.verdict}</p>
      <NewerContentNote build={c} whose="Your character" />

      <div className="charpage">
        <div>
          {j.problems.length > 0 && (
            <section aria-labelledby="fix-title" style={{ marginBottom: "var(--s7)" }}>
              <h2 className="section-title" id="fix-title">
                Things to fix
              </h2>
              <p className="section-lede">Most urgent first.</p>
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
            </section>
          )}

          <section aria-labelledby="stats-title">
            <h2 className="section-title" id="stats-title">
              Your numbers
            </h2>
            <p className="section-lede">Open any number to see what it means and where it comes from.</p>
            <ul className="statlist">
              {LIST.map((k) => (
                <StatRow key={k} k={k} build={c} stats={j.current} exact={j.exact} />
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
            <ResistanceBudget you={j.current} gaps={c.resistanceGaps} exact={j.exact} />
            {c.spirit && (
              <div style={{ marginTop: "var(--s5)" }}>
                <SpiritBudget used={c.spirit.used} total={c.spirit.total} />
              </div>
            )}
          </div>

          <div className="next-step">
            <p>
              <strong>{j.target ? "Next: your upgrade plan" : "Next: pick a build to aim for"}</strong>
              <span>
                {j.target
                  ? `Compared with ${j.target.name}, step by step.`
                  : "Paste a guide's build and see how far away it is. No guide? Your plan works without one."}
              </span>
            </p>
            <a className="btn btn-primary" href={href(j.target ? "plan" : "target")}>
              {j.target ? "See the plan" : "Choose a target"}
            </a>
            {!j.target && (
              <a className="btn btn-quiet" href={href("plan")}>
                Skip to my plan
              </a>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
