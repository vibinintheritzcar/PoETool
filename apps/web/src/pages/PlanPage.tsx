import { Check, Circle, CircleAlert, Info, LoaderCircle, PartyPopper } from "lucide-react";
import { useEffect, useState } from "react";
import { href } from "../app/router.ts";
import { AskPanel } from "../components/AskPanel.tsx";
import { CompareBars, CompareLegend, ResistanceBudget } from "../components/Compare.tsx";
import { DiffPlan } from "../components/DiffPlan.tsx";
import { NewerContentNote } from "../components/NewerContent.tsx";
import { StepPlate } from "../components/StepPlate.tsx";
import { GOALS, STAGE_LABEL, type RankStage } from "../data/ranking.ts";
import { MAIN_STATS, addStats } from "../data/stats.ts";
import type { UpgradeStep } from "../data/types.ts";
import { useJourney } from "../state/journey.tsx";
import { EmptyCharacter } from "./EmptyCharacter.tsx";

const RANK_STAGES: RankStage[] = ["fixes", "gems", "passives", "gear"];

export function PlanPage({ focusStep }: { focusStep: string | null }) {
  const j = useJourney();
  // undefined means "the next step", so it follows the plan as steps get done.
  const [chosen, setOpen] = useState<string | null | undefined>(focusStep ?? undefined);
  const open = chosen === undefined ? j.nextStepId : chosen;
  // Urgent check-up findings: mistakes no ranked step fixes (attributes, reservations, gems).
  const checkupUrgent = j.problems.filter((p) => p.id.startsWith("checkup-") && p.severity === "high");

  useEffect(() => {
    if (focusStep) setOpen(focusStep);
  }, [focusStep]);

  // New advice opens on its first step again.
  useEffect(() => {
    setOpen(undefined);
  }, [j.advice?.at]);

  if (!j.character) return <EmptyCharacter />;
  const character = j.character;
  const real = character.source === "engine";

  // The example plan needs a target; a real character can ask for advice without one.
  if (!j.target && !real) {
    return (
      <div className="page">
        <div className="empty">
          <h2>Pick a target build first</h2>
          <p>The plan is the set of upgrades between your character and the build you're aiming for.</p>
          <a className="btn btn-primary" href={href("target")}>
            Choose a target
          </a>
        </div>
      </div>
    );
  }

  const target = j.target;
  const ranked = j.steps.filter((s) => s.source === "engine");
  const aiSteps = j.steps.filter((s) => s.source === "ai");
  const rank = j.ranking;

  // Each real candidate is measured alone. Only the example has a scripted combined result.
  const scenarios = j.planAvailable
    ? [addStats(character.stats, ...j.steps.map((s) => s.effects))]
    : j.steps.map((s) => s.measurement?.after ?? addStats(character.stats, s.effects));
  const scale = Object.fromEntries(
    MAIN_STATS.map((k) => [k, Math.max(target?.stats[k] ?? 0, character.stats[k] ?? 0, ...scenarios.map((scenario) => scenario[k] ?? 0))]),
  );

  const doneCount = j.done.filter((id) => j.steps.some((s) => s.id === id)).length;
  const allDone = j.steps.length > 0 && doneCount === j.steps.length;

  // Real changes use their original measurement. The example follows its scripted plan order.
  const doneSet = new Set(j.done);
  const beforeFor = (index: number) =>
    j.planAvailable
      ? addStats(character.stats, ...j.steps.slice(0, index).filter((s) => doneSet.has(s.id)).map((s) => s.effects))
      : (j.steps[index]?.measurement?.before ?? character.stats);

  const renderStep = (step: UpgradeStep, i: number) => {
    const isDone = j.done.includes(step.id);
    const state = isDone ? "done" : step.id === j.nextStepId ? "next" : "later";
    return (
      <StepPlate
        key={step.id}
        step={step}
        index={i + 1}
        state={state}
        open={open === step.id}
        onToggle={() => setOpen(open === step.id ? null : step.id)}
        previewing={j.preview === step.id}
        onPreview={(on) => j.setPreview(on ? step.id : null)}
        onDone={() => {
          j.toggleDone(step.id);
          if (!isDone) setOpen(undefined);
        }}
        onRemove={step.source === "ai" ? () => j.removeStep(step.id) : undefined}
        before={beforeFor(i)}
        exact={j.exact}
      />
    );
  };

  return (
    <div className="page">
      <div className="planpage">
        <section className="sticky compare-col" aria-labelledby="compare-title">
          <h2 className="section-title" id="compare-title">
            {target ? "How you compare" : "Your numbers"}
          </h2>
          <p className="section-lede">
            {target ? "The outline is the target build. The fill is you" : "The fill is you"}
            {j.previewed ? "; the highlight is what this step adds" : ""}.
          </p>
          <div className="plate compare-plate">
            <CompareBars you={j.current} target={target?.stats} preview={j.previewed} keys={MAIN_STATS} exact={j.exact} scale={scale} />
            <div className="wide-only">
              <ResistanceBudget you={j.current} preview={j.previewed} gaps={character.resistanceGaps} previewGaps={j.previewGaps} exact={j.exact} />
            </div>
            <CompareLegend hasTarget={!!target} hasPreview={!!j.previewed} />
          </div>
        </section>

        <section className="plan" aria-labelledby="plan-title">
          <div className="planhead">
            <div>
              <h2 className="section-title" id="plan-title" style={{ fontSize: "var(--fs-xl)" }}>
                {real ? "Your next steps" : "Upgrade plan"}
              </h2>
              {j.planAvailable && (
                <p className="section-lede" style={{ margin: 0 }}>
                  Ordered by impact: staying alive first, then damage. Start with the highlighted step.
                </p>
              )}
              {real && (
                <p className="section-lede" style={{ margin: 0 }}>
                  {rank.status === "busy"
                    ? "Path of Building is measuring changes on your character, one at a time. It takes a few seconds."
                    : `Path of Building measured ${rank.measured} changes on your character, one at a time. Best first; mark steps done as you go.`}
                </p>
              )}
            </div>
            {j.steps.length > 0 && (
              <p className="planhead-progress">
                <strong>{doneCount}</strong> of {j.steps.length} done
              </p>
            )}
          </div>

          <NewerContentNote build={character} whose="Your character" />
          {target && <NewerContentNote build={target} whose="Your target" />}
          {checkupUrgent.length > 0 && (
            <section className="newer-note" aria-labelledby="checkup-note">
              <CircleAlert aria-hidden="true" />
              <div>
                <h2 className="newer-note-title" id="checkup-note">
                  {checkupUrgent.length === 1 ? "One thing to fix first" : `${checkupUrgent.length} things to fix first`}
                </h2>
                <p>No single step below fixes these, and Path of Building's numbers assume they're fine:</p>
                <ul>
                  {checkupUrgent.map((p) => (
                    <li key={p.id}>{p.title}</li>
                  ))}
                </ul>
                <a className="btn btn-small" href={href("character")}>
                  See why on your character
                </a>
              </div>
            </section>
          )}
          {real && (
            <div className="goal-toggle">
              <span className="segmented-label" id="goal-label">
                Rank for
              </span>
              <div className="segmented" role="radiogroup" aria-labelledby="goal-label">
                {GOALS.map((g) => (
                  <button key={g.id} role="radio" aria-checked={j.goal === g.id} onClick={() => j.setGoal(g.id)}>
                    {g.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {allDone && (
            <div className="next-step" role="status" style={{ marginTop: 0 }}>
              <PartyPopper aria-hidden="true" style={{ width: 22, height: 22, color: "var(--mark)" }} />
              <p>
                <strong>Every step is done</strong>
                <span>
                  {real
                    ? "Paste your updated character so the numbers catch up, and Path of Building ranks the next steps from there."
                    : "Re-import your character to get a fresh plan from where you are now."}
                </span>
              </p>
            </div>
          )}

          {(j.planAvailable ? j.steps : ranked).map(renderStep)}

          {real && rank.status === "busy" && (
            <ol className="ask-stages rank-stages" role="status" aria-live="polite">
              {RANK_STAGES.map((s) => {
                const at = rank.stage ? RANK_STAGES.indexOf(rank.stage) : -1;
                const i = RANK_STAGES.indexOf(s);
                const state = i < at ? "done" : i === at ? "now" : "later";
                const Icon = state === "done" ? Check : state === "now" ? LoaderCircle : Circle;
                return (
                  <li key={s} className={`is-${state}`}>
                    <Icon aria-hidden="true" strokeWidth={2} />
                    <span>
                      Measuring {STAGE_LABEL[s]}
                      {state === "done" && <span className="sr-only">, done</span>}
                    </span>
                  </li>
                );
              })}
            </ol>
          )}
          {real && rank.status === "done" && ranked.length === 0 && (
            <p className="foot-note">
              <Info aria-hidden="true" />
              {rank.failed.length === 4
                ? "Path of Building couldn't measure changes for this build. The comparison below still works."
                : "No single change Path of Building tried gained at least 1% for this goal. Try another goal, or ask the AI below."}
            </p>
          )}
          {real && rank.status === "done" && rank.failed.length > 0 && rank.failed.length < 4 && (
            <p className="foot-note">
              <Info aria-hidden="true" />
              Path of Building couldn't measure {rank.failed.map((f) => STAGE_LABEL[f]).join(" or ")} for this build, so they're not ranked.
            </p>
          )}

          {real && <AskPanel />}
          {aiSteps.map((step) => renderStep(step, j.steps.indexOf(step)))}

          {j.planAvailable && (
            <>
              <AskPanel />
              <p className="foot-note">
                <Info aria-hidden="true" />
                Example plan. Real rankings come from Path of Building's engine once the upgrade engine lands.
              </p>
            </>
          )}

          {!j.planAvailable && target && j.realDiff && (
            <section className="plan-diff" aria-labelledby="diff-title">
              <h2 className="section-title" id="diff-title">
                Everything your target has
              </h2>
              <DiffPlan diff={j.realDiff} you={character} target={target} />
            </section>
          )}

          {!j.planAvailable && target && !j.realDiff && (
            <div className="empty" style={{ paddingTop: "var(--s4)" }}>
              <h2>Paste your target's code to compare part by part</h2>
              <p>
                The example target has numbers but no gear, gems or passives to compare with your character. Paste the
                Path of Building code of the guide you're following, and this page lists everything it has that you don't.
              </p>
              <a className="btn btn-primary" href={href("target")}>
                Change target
              </a>
            </div>
          )}

          {!target && (
            <div className="next-step">
              <p>
                <strong>Pick a target build</strong>
                <span>Compare with the build you're aiming for to see every gem, passive and item it has that you don't.</span>
              </p>
              <a className="btn btn-primary" href={href("target")}>
                Choose a target
              </a>
            </div>
          )}

          <div className="narrow-only">
            <ResistanceBudget you={j.current} preview={j.previewed} gaps={character.resistanceGaps} previewGaps={j.previewGaps} exact={j.exact} />
          </div>
        </section>
      </div>
    </div>
  );
}
