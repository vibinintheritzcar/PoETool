import { ArrowRight, Gem, Network, Shirt, TrendingUp } from "lucide-react";
import { useState } from "react";
import { POE_NINJA_URL } from "../app/links.ts";
import { href, navigate } from "../app/router.ts";
import { ResistanceBudget } from "../components/Compare.tsx";
import { CalculationContext } from "../components/CalculationContext.tsx";
import { ImportBox } from "../components/ImportBox.tsx";
import { NewerContentNote } from "../components/NewerContent.tsx";
import { PlannerExport } from "../components/PlannerExport.tsx";
import { StagePicker } from "../components/StagePicker.tsx";
import { summarizeDiff } from "../data/diff.ts";
import { MAIN_STATS, formatStat, label } from "../data/stats.ts";
import type { StatKey, Stats } from "../data/types.ts";
import { useJourney } from "../state/journey.tsx";
import { EmptyCharacter } from "./EmptyCharacter.tsx";

/** You on the left, the target on the right, the stat names on the centre line. */
function Mirror({ you, target, keys }: { you: Stats; target: Stats; keys: StatKey[] }) {
  return (
    <div className="mirror" role="table" aria-label="You compared with the target build">
      <div className="mirror-head" role="row">
        <span role="columnheader">You</span>
        <span role="columnheader" style={{ textAlign: "center" }}>
          Stat
        </span>
        <span role="columnheader">Target</span>
      </div>
      {keys.map((k) => {
        const a = you[k];
        const t = target[k];
        const max = Math.max(Math.abs(a ?? 0), Math.abs(t ?? 0), 1);
        return (
          <div className="mirror-row" role="row" key={k}>
            <span className="mirror-side left" role="cell">
              {a !== undefined && <i className="bar" style={{ width: `${(Math.max(a, 0) / max) * 70}%` }} aria-hidden="true" />}
              <b>{formatStat(k, a)}</b>
            </span>
            <span className="mirror-name" role="rowheader">
              {label(k)}
            </span>
            <span className="mirror-side right" role="cell">
              {t !== undefined && <i className="bar" style={{ width: `${(Math.max(t, 0) / max) * 70}%` }} aria-hidden="true" />}
              <b>{formatStat(k, t)}</b>
            </span>
          </div>
        );
      })}
    </div>
  );
}

function TargetPicker() {
  return (
    <div className="page">
      <div className="pagehead">
        <h1>Pick a build to aim for</h1>
        <p className="lede">
          A target is the build you're working towards, usually a guide you're following. POETool compares it with your character and works
          out the upgrades in between.
        </p>
      </div>
      <div className="start" style={{ paddingTop: 0 }}>
        <div>
          <ImportBox
            role="target"
            label="Paste the target build's code"
            hint="Guides usually link a Path of Building code. Open the link, copy the code and paste it here."
            submitLabel="Set as target"
            onDone={() => navigate("target")}
          />
          <div className="alt-options">
            <div className="alt">
              <TrendingUp aria-hidden="true" strokeWidth={1.75} />
              <span>
                <strong>Find a target on poe.ninja</strong>
                <span>Choose a build there, copy its Path of Building code and paste it above.</span>
              </span>
              <a className="btn" href={POE_NINJA_URL} target="_blank" rel="noreferrer">
                Open poe.ninja
              </a>
            </div>
            <div className="alt">
              <ArrowRight aria-hidden="true" strokeWidth={1.75} />
              <span>
                <strong>No target yet?</strong>
                <span>Your plan still ranks the best upgrades for your character. Add a target later.</span>
              </span>
              <a className="btn" href={href("plan")}>
                Skip to my plan
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function TargetPage() {
  const j = useJourney();
  const [replacing, setReplacing] = useState(false);
  if (!j.character) return <EmptyCharacter />;
  if (!j.target) return <TargetPicker />;
  const t = j.target;
  const shownDiff = j.realDiff ? summarizeDiff(j.realDiff) : null;

  return (
    <div className="page">
      <div className="pagehead">
        <h1>How far you are from {t.name}</h1>
        <button className="btn btn-small" onClick={() => setReplacing(true)} hidden={replacing}>
          Change target
        </button>
        <p className="lede">
          {t.origin}, level {t.level} {t.ascendancy ?? t.className}
          {t.mainSkill ? ` using ${t.mainSkill}` : ""}.
        </p>
      </div>
      {replacing ? (
        <section className="plate replace-target" aria-label="Replace target">
          <ImportBox
            role="target"
            label="Paste the target build's code"
            hint="Your current comparison stays open until the new build loads."
            submitLabel="Set as target"
            onDone={() => setReplacing(false)}
          />
          <button className="btn btn-quiet" disabled={j.loading.target} onClick={() => setReplacing(false)}>
            Cancel
          </button>
          <button
            className="btn btn-quiet"
            disabled={j.loading.target}
            onClick={() => {
              j.clear("target");
              setReplacing(false);
            }}
          >
            Remove target
          </button>
        </section>
      ) : (
        <StagePicker build={t} yourLevel={j.character.level} />
      )}
      <NewerContentNote build={t} whose="This build" />

      <div className="targetpage">
        <section className="plate" aria-labelledby="mirror-title">
          <h2 className="section-title" id="mirror-title">
            Side by side
          </h2>
          <p className="section-lede">Your bars are filled; the target's are outlined.</p>
          <Mirror you={j.current} target={t.stats} keys={[...MAIN_STATS, "mana"]} />
          <CalculationContext character={j.character} target={t} />
          <div style={{ marginTop: "var(--s5)" }}>
            <ResistanceBudget you={j.current} gaps={j.character.resistanceGaps} />
          </div>
        </section>

        <aside className="aside-stack" aria-label="What's different">
          {shownDiff ? (
            <section aria-labelledby="diff-title">
              <h2 className="section-title" id="diff-title">
                What's different
              </h2>
              <p className="section-lede">Gear, gems and passives in the imported builds.</p>
              <div className="diffs" style={{ gridTemplateColumns: "1fr" }}>
                {(
                  [
                    ["Gear", Shirt, shownDiff.gear],
                    ["Skill gems", Gem, shownDiff.gems],
                    ["Passive tree", Network, shownDiff.passives],
                  ] as const
                ).map(([title, Icon, d]) => (
                  <div className="diff" key={title}>
                    <p className="diff-head">
                      <Icon aria-hidden="true" />
                      {title}
                    </p>
                    <p>{d.summary}</p>
                    <ul>
                      {d.items.map((i) => (
                        <li key={i}>{i}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </section>
          ) : (
            <p className="inline-note" style={{ marginTop: 0 }}>
              Path of Building couldn't read this target's gear, gems or passives, so they can't be compared part by part.
            </p>
          )}
          <PlannerExport build={t} />
          <div className="next-step">
            <p>
              <strong>Next: your upgrade plan</strong>
              <span>
                {j.realDiff ? "What the target has that you don't, and where to start." : "The steps that close this gap fastest."}
              </span>
            </p>
            <a className="btn btn-primary" href={href("plan")}>
              See the plan
            </a>
          </div>
        </aside>
      </div>
    </div>
  );
}
