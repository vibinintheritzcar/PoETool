import { Gem, Network, Shirt, TrendingUp } from "lucide-react";
import { href, navigate } from "../app/router.ts";
import { ResistanceBudget } from "../components/Compare.tsx";
import { ImportBox } from "../components/ImportBox.tsx";
import { summarizeDiff } from "../data/diff.ts";
import { MAIN_STATS, formatStat, label } from "../data/stats.ts";
import type { StatKey, Stats } from "../data/types.ts";
import { useJourney } from "../state/journey.tsx";
import { EmptyCharacter } from "./EmptyCharacter.tsx";

/** You on the left, the target on the right, the stat names on the centre line. */
function Mirror({ you, target, keys, exact }: { you: Stats; target: Stats; keys: StatKey[]; exact: boolean }) {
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
        const a = you[k] ?? 0;
        const t = target[k] ?? 0;
        const max = Math.max(Math.abs(a), Math.abs(t), 1);
        return (
          <div className="mirror-row" role="row" key={k}>
            <span className="mirror-side left" role="cell">
              <i className="bar" style={{ width: `${(Math.max(a, 0) / max) * 70}%` }} aria-hidden="true" />
              <b>{formatStat(k, a)}</b>
            </span>
            <span className="mirror-name" role="rowheader">
              {label(k, exact)}
            </span>
            <span className="mirror-side right" role="cell">
              <i className="bar" style={{ width: `${(Math.max(t, 0) / max) * 70}%` }} aria-hidden="true" />
              <b>{formatStat(k, t)}</b>
            </span>
          </div>
        );
      })}
    </div>
  );
}

function TargetPicker() {
  const j = useJourney();
  return (
    <div className="page">
      <div className="pagehead">
        <h1>Pick a build to aim for</h1>
        <p className="lede">
          A target is the build you're working towards, usually a guide you're following. POETool compares it with your
          character and works out the upgrades in between.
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
                <strong>Browse popular builds</strong>
                <span>Ladder builds from poe.ninja, filtered to your class. Coming in a later version.</span>
              </span>
              <button className="btn" disabled>
                Browse
              </button>
            </div>
            <div className="alt">
              <Gem aria-hidden="true" strokeWidth={1.75} />
              <span>
                <strong>Use the example target</strong>
                <span>Infernalist Fireball, a level 90 guide build.</span>
              </span>
              <button className="btn" onClick={() => j.loadExample("target")}>
                Use example
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function TargetPage() {
  const j = useJourney();
  if (!j.character) return <EmptyCharacter />;
  if (!j.target) return <TargetPicker />;
  const t = j.target;
  const shownDiff = j.diff ?? (j.realDiff ? summarizeDiff(j.realDiff, j.character) : null);

  return (
    <div className="page">
      <div className="pagehead">
        <h1>How far you are from {t.name}</h1>
        <button className="btn btn-small" onClick={() => j.clear("target")} style={{ marginBottom: 4 }}>
          Change target
        </button>
        <p className="lede">
          {t.origin}, level {t.level} {t.ascendancy ?? t.className}
          {t.mainSkill ? ` using ${t.mainSkill}` : ""}.
        </p>
      </div>

      <div className="targetpage">
        <section className="plate" aria-labelledby="mirror-title">
          <h2 className="section-title" id="mirror-title">
            Side by side
          </h2>
          <p className="section-lede">Your bars are filled; the target's are outlined.</p>
          <Mirror you={j.current} target={t.stats} keys={[...MAIN_STATS, "mana"]} exact={j.exact} />
          <div style={{ marginTop: "var(--s5)" }}>
            <ResistanceBudget you={j.current} exact={j.exact} />
          </div>
        </section>

        <aside className="aside-stack" aria-label="What's different">
          {shownDiff ? (
            <section aria-labelledby="diff-title">
              <h2 className="section-title" id="diff-title">
                What's different
              </h2>
              <p className="section-lede">Where the gap comes from.</p>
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
              Paste the target's Path of Building code to compare gear, gems and passives part by part. The example target only has numbers.
            </p>
          )}
          <div className="next-step">
            <p>
              <strong>Next: your upgrade plan</strong>
              <span>{j.realDiff ? "What the target has that you don't, and where to start." : "The steps that close this gap fastest."}</span>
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
