import { CircleAlert, LoaderCircle } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { href } from "../app/router.ts";
import { setChatOpen, useChat } from "../ai/chat.ts";
import { CalculationContext } from "../components/CalculationContext.tsx";
import { CompareBars, CompareLegend, ResistanceBudget } from "../components/Compare.tsx";
import { DiffPlan } from "../components/DiffPlan.tsx";
import { NewerContentNote } from "../components/NewerContent.tsx";
import { StepPlate } from "../components/StepPlate.tsx";
import { TogetherPanel } from "../components/TogetherPanel.tsx";
import { GOALS, STAGE_LABEL } from "../data/ranking.ts";
import { MAIN_STATS, addStats } from "../data/stats.ts";
import type { UpgradeStep } from "../data/types.ts";
import { useJourney } from "../state/journey.tsx";
import { EmptyCharacter } from "./EmptyCharacter.tsx";

// Wide enough for the steps and a side column (about 950px of page; an open chat takes 400px more).
const media = (query: string) => ({
  subscribe: (onChange: () => void) => {
    const list = window.matchMedia(query);
    list.addEventListener("change", onChange);
    return () => list.removeEventListener("change", onChange);
  },
  matches: () => window.matchMedia(query).matches,
});
const WIDE = media("(min-width: 960px)");
const WIDE_WITH_CHAT = media("(min-width: 1380px)");
const useWide = () => {
  const chat = useChat();
  const wide = useSyncExternalStore(WIDE.subscribe, WIDE.matches);
  const wideWithChat = useSyncExternalStore(WIDE_WITH_CHAT.subscribe, WIDE_WITH_CHAT.matches);
  return chat.open ? wideWithChat : wide;
};

export function PlanPage({ focusStep }: { focusStep: string | null }) {
  const j = useJourney();
  const wide = useWide();
  // undefined means "the next step", so it follows the plan as steps get done.
  const [chosen, setOpen] = useState<string | null | undefined>(focusStep ?? undefined);
  const open = chosen === undefined ? j.nextStepId : chosen;
  // Urgent check-up findings: mistakes no ranked step fixes (attributes, reservations, gems).
  const checkupUrgent = j.problems.filter((p) => p.id.startsWith("checkup-") && p.severity === "high");

  useEffect(() => {
    if (focusStep) setOpen(focusStep);
  }, [focusStep]);

  // New advice opens on its first step again. Not on arrival, which would close a #/plan?step= link.
  const adviceAt = useRef(j.advice?.at);
  useEffect(() => {
    if (adviceAt.current === j.advice?.at) return;
    adviceAt.current = j.advice?.at;
    setOpen(undefined);
  }, [j.advice?.at]);

  if (!j.character) return <EmptyCharacter />;
  const character = j.character;

  const target = j.target;
  const ranked = j.steps.filter((s) => s.source === "engine");
  const aiSteps = j.steps.filter((s) => s.source === "ai");
  const rank = j.ranking;

  // Each candidate is measured alone.
  const scenarios = j.steps.map((s) => s.measurement?.after ?? addStats(character.stats, s.effects));
  const scale = Object.fromEntries(
    MAIN_STATS.map((k) => [k, Math.max(target?.stats[k] ?? 0, character.stats[k] ?? 0, ...scenarios.map((scenario) => scenario[k] ?? 0))]),
  );

  const doneCount = j.done.filter((id) => j.steps.some((s) => s.id === id)).length;
  const allDone = j.steps.length > 0 && doneCount === j.steps.length;

  // Each change shows its own measurement.
  const beforeFor = (index: number) => j.steps[index]?.measurement?.before ?? character.stats;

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
      />
    );
  };

  // The best step stays visible even below an urgent check-up finding: the page is "your next steps".
  const firstVisible = ranked.find((step) => !j.done.includes(step.id));
  const urgent = checkupUrgent[0];
  const alternatives = ranked.filter((step) => step !== firstVisible);
  const goalLabel = j.goal === "balanced" ? "damage and toughness" : (GOALS.find((g) => g.id === j.goal)?.label.toLowerCase() ?? "");

  return (
    <div className={wide ? "page plan-layout" : "page page-narrow"}>
      <section className="plan plan-simple" aria-labelledby="plan-title">
        <h1 id="plan-title">Your next steps</h1>
        <p className="sr-only" role="status">
          {rank.status === "busy" ? "Path of Building is measuring upgrades." : `Path of Building measured ${rank.measured} changes`}
        </p>
        <NewerContentNote build={character} whose="Your character" />
        {target && <NewerContentNote build={target} whose="Your target" />}

        {urgent && (
          <section className="plate plan-first" aria-labelledby="checkup-note">
            <CircleAlert aria-hidden="true" />
            <div>
              <p className="plan-kicker">Fix this first</p>
              <h2 id="checkup-note">{urgent.title}</h2>
              <p>{urgent.detail}</p>
              <a className="btn btn-small" href={href("character", { checkup: "1" })}>
                {checkupUrgent.length > 1 ? `See all ${checkupUrgent.length} things to fix` : "See why on your character"}
              </a>
            </div>
          </section>
        )}
        {firstVisible && (
          <>
            <p className="plan-kicker">{urgent ? "Then your best upgrade" : "Your best upgrade"}</p>
            {renderStep(firstVisible, j.steps.indexOf(firstVisible))}
          </>
        )}

        {rank.status === "busy" && (
          <p className="engine-progress">
            <LoaderCircle aria-hidden="true" />
            {rank.stage ? `Measuring ${STAGE_LABEL[rank.stage]}…` : "Finding upgrades…"}
          </p>
        )}
        {rank.status === "done" && !ranked.length && (
          <p className="inline-note">
            {rank.failed.length
              ? "Some changes could not be measured. Review your character or compare with a guide."
              : "None of the tested changes improved this goal by at least 1%. Try another goal or compare with a guide."}
          </p>
        )}
        {rank.status === "done" && rank.failed.length > 0 && ranked.length > 0 && (
          <p className="inline-note">Path of Building could not measure {rank.failed.map((stage) => STAGE_LABEL[stage]).join(" or ")}.</p>
        )}

        {(doneCount > 0 || allDone) && (
          <div className="next-step" role="status">
            <p>
              <strong>{allDone ? "Every step is done" : `${doneCount} of ${j.steps.length} done`}</strong>
              <span>Refresh your character after changing it in the game.</span>
            </p>
            <a className="btn btn-small" href={href("profiles", { refresh: "1" })}>
              Refresh my character
            </a>
          </div>
        )}

        <details className="plan-disclosure" open={!!focusStep && focusStep !== firstVisible?.id}>
          <summary>
            {alternatives.length
              ? `${alternatives.length} more ${alternatives.length === 1 ? "upgrade" : "upgrades"} · ranked for ${goalLabel}`
              : `Ranked for ${goalLabel} · change goal`}
          </summary>
          <fieldset className="goal-toggle">
            <legend>Rank for</legend>
            <div className="segmented">
              {GOALS.map((g) => (
                <label key={g.id}>
                  <input type="radio" name="plan-goal" checked={j.goal === g.id} onChange={() => j.setGoal(g.id)} />
                  <span>{g.label}</span>
                </label>
              ))}
            </div>
          </fieldset>
          {alternatives.map((step) => renderStep(step, j.steps.indexOf(step)))}
        </details>
      </section>

      {/* On desktop this is a second column, open; on a phone it follows the steps, folded. */}
      <aside className="plan-side" aria-label="Ask and compare">
        <details className="plan-disclosure" open={wide || aiSteps.length > 0}>
          <summary>AI advice{aiSteps.length > 0 ? ` · ${aiSteps.length} suggested` : ""}</summary>
          <div className="plan-ask">
            <p>
              Ask the AI which of these steps to do first, or anything about the game. The chat stays open beside every page; anything it
              suggests is measured by Path of Building and appears here.
            </p>
            <button type="button" className="btn" onClick={() => setChatOpen(true)}>
              Open the AI chat
            </button>
          </div>
          {aiSteps.map((step) => renderStep(step, j.steps.indexOf(step)))}
        </details>

        <details className="plan-disclosure" open={wide || !!j.previewed}>
          <summary>
            {target ? "Compare builds" : "Character stats"}
            {j.previewed ? " · preview" : ""}
          </summary>
          <div className="plate compare-plate">
            <CompareBars you={j.current} target={target?.stats} preview={j.previewed} keys={MAIN_STATS} scale={scale} />
            <CompareLegend hasTarget={!!target} hasPreview={!!j.previewed} />
            <ResistanceBudget you={j.current} preview={j.previewed} gaps={character.resistanceGaps} previewGaps={j.previewGaps} />
          </div>
          <CalculationContext character={character} target={target} />
          <a className="btn btn-small" href={href("target")}>
            {target ? "Open target comparison" : "Compare with a guide"}
          </a>
        </details>

        {target && j.realDiff && (
          <details className="plan-disclosure">
            <summary>Everything {target.name} has that you don't</summary>
            <DiffPlan diff={j.realDiff} you={character} target={target} />
          </details>
        )}

        {rank.status === "done" && j.steps.filter((s) => s.change).length >= 2 && (
          <details className="plan-disclosure pob-tools">
            <summary>Try changes together in Path of Building</summary>
            <TogetherPanel key={`${character.id}|${target?.id ?? ""}`} steps={j.steps} />
          </details>
        )}
      </aside>
    </div>
  );
}
