// "Ask for advice" on the upgrade plan: the player's chosen model explains which of Path of Building's
// ranked steps to do first for their question (D30). New suggestions are opt-in and measured first.
import { Check, Circle, LoaderCircle, Sparkles, TriangleAlert } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { askForAdvice, type AdviceStage } from "../ai/advice.ts";
import {
  AiError,
  FREE_ROUTER,
  costPerQuestion,
  listModels,
  readModelResults,
  setModel,
  shownModels,
  useAi,
  type ModelInfo,
} from "../ai/openrouter.ts";
import { href } from "../app/router.ts";
import { useJourney } from "../state/journey.tsx";

const DEFAULT_QUESTION = "What should I do next to get stronger?";
const STAGES: AdviceStage[] = ["context", "model", "check"];

function stageText(stage: AdviceStage, model: string) {
  if (stage === "context") return "Reading your build's options in Path of Building";
  if (stage === "model") return `Waiting for ${model}'s answer`;
  return "Measuring each suggestion in Path of Building";
}

/** OpenRouter's live model list, once there's a key. */
function useModels(key: string | null): ModelInfo[] {
  const [models, setModels] = useState<ModelInfo[]>([]);
  useEffect(() => {
    if (!key) return;
    let live = true;
    listModels().then(
      (list) => {
        if (live) setModels(list);
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [key]);
  return models;
}

const RESULT_NOTE: Record<string, string> = {
  busy: "busy last time",
  empty: "empty last time",
  limit: "limit reached",
  format: "bad format last time",
};

export function AskPanel() {
  const j = useJourney();
  const ai = useAi();
  const [question, setQuestion] = useState(DEFAULT_QUESTION);
  const [suggest, setSuggest] = useState(false);
  const [stage, setStage] = useState<AdviceStage | null>(null);
  const [error, setError] = useState<{
    message: string;
    settings: boolean;
  } | null>(null);
  // With an answer on screen the form folds away, so the steps it added sit close below.
  const [asking, setAsking] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const models = useModels(ai.key);
  const model = ai.model === FREE_ROUTER.id ? FREE_ROUTER : (models.find((m) => m.id === ai.model) ?? null);
  const choices = shownModels(models, ai);
  const results = readModelResults();
  const modelName = model?.name.replace(/^[^:]+:\s*/, "") ?? ai.model;

  useEffect(() => () => abortRef.current?.abort(), []);

  const c = j.character;
  if (!c) return null;

  if (c.source !== "engine" || !c.code) {
    return (
      <section className="plate ask" aria-labelledby="ask-title">
        <h2 className="section-title" id="ask-title">
          <Sparkles className="ask-icon" aria-hidden="true" strokeWidth={2} />
          Ask for advice
        </h2>
        <p className="ask-text">AI advice works on your own character: open it from a Path of Building code, then ask what to do next.</p>
      </section>
    );
  }

  if (!ai.key || !ai.model) {
    return (
      <section className="plate ask" aria-labelledby="ask-title">
        <h2 className="section-title" id="ask-title">
          <Sparkles className="ask-icon" aria-hidden="true" strokeWidth={2} />
          Ask for advice
        </h2>
        <p className="ask-text">
          Ask about your build, like “{DEFAULT_QUESTION}”, or about the game, like where to farm at your level. For your build, AI explains
          which of Path of Building's ranked steps to do first. Use your own OpenRouter key; free models work.
        </p>
        <a className="btn btn-primary" href={href("ai")}>
          Set up AI advice
        </a>
      </section>
    );
  }

  const quick = [
    DEFAULT_QUESTION,
    ...(j.problems.some((p) => ["fire", "cold", "lightning"].includes(p.id)) ? ["How do I fix my resistances?"] : []),
    "How do I get more damage?",
    "How do I survive longer?",
    ...(j.target ? [`How do I get closer to ${j.target.name}?`] : []),
    "Where should I farm at my level?",
    "What should I craft or buy next?",
  ];

  const busy = stage !== null;
  // The model explains Path of Building's ranked steps (D30), so it waits for the ranking.
  const ranked = j.steps.filter((s) => s.source === "engine");
  const ranking = j.ranking.status === "busy";

  const ask = async (e: FormEvent) => {
    e.preventDefault();
    const q = question.trim() || DEFAULT_QUESTION;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setError(null);
    setStage("context");
    try {
      const result = await askForAdvice({
        key: ai.key!,
        model: ai.model,
        // Until the model list loads, JSON mode: every model accepts it, and a schema rules out JSON-only ones like Gemma.
        structured: model?.structured ?? false,
        free: ai.free,
        reasoning: model?.reasoning ?? ai.model === FREE_ROUTER.id,
        question: q,
        character: c,
        target: j.target,
        problems: j.problems,
        realDiff: j.realDiff,
        ranked,
        suggest,
        engine: await j.getEngine(),
        pobVersion: j.bootInfo?.pobVersion,
        signal: controller.signal,
        onStage: setStage,
      });
      if (!controller.signal.aborted) {
        j.setAdvice(result);
        setAsking(false);
      }
    } catch (err) {
      if (controller.signal.aborted) return;
      setError({
        message: err instanceof Error ? err.message : String(err),
        settings: err instanceof AiError && err.fix === "settings",
      });
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setStage(null);
      }
    }
  };

  const cancel = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStage(null);
  };

  const advice = j.advice;
  const showForm = !advice || asking || busy;

  return (
    <section className="plate ask" aria-labelledby="ask-title">
      <h2 className="section-title" id="ask-title">
        <Sparkles className="ask-icon" aria-hidden="true" strokeWidth={2} />
        Ask for advice
      </h2>
      {showForm && (
        <form className="ask-form" onSubmit={ask}>
          <label className="sr-only" htmlFor="ask-question">
            Your question
          </label>
          <textarea
            id="ask-question"
            className="field"
            rows={2}
            value={question}
            maxLength={500}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !busy) ask(e);
            }}
          />
          <div className="ask-quick" role="group" aria-label="Common questions">
            {quick.map((q) => (
              <button
                key={q}
                type="button"
                className="btn btn-small"
                aria-pressed={question === q}
                onClick={() => setQuestion(q)}
                disabled={busy}
              >
                {q}
              </button>
            ))}
          </div>
          <label className="ask-suggest">
            <input type="checkbox" checked={suggest} onChange={(e) => setSuggest(e.target.checked)} disabled={busy} />
            Also suggest changes Path of Building didn't rank
          </label>
          <div className="ask-actions">
            <button type="submit" className="btn btn-primary" disabled={busy || ranking}>
              {busy ? "Asking…" : ranking ? "Waiting for the ranking…" : "Ask"}
            </button>
            {busy && (
              <button type="button" className="btn btn-quiet" onClick={cancel}>
                Cancel
              </button>
            )}
            <label className="ask-model">
              <span className="sr-only">Model</span>
              <select
                className="field field-select"
                value={ai.model}
                disabled={busy}
                onChange={(e) => {
                  const next = choices.find((m) => m.id === e.target.value);
                  if (next) setModel(next);
                }}
              >
                {!choices.some((m) => m.id === ai.model) && <option value={ai.model}>{modelName}</option>}
                {choices.map((m) => {
                  const last = results[m.id];
                  const note = last ? (last.ok ? "worked last time" : (RESULT_NOTE[last.note ?? ""] ?? "failed last time")) : "";
                  return (
                    <option key={m.id} value={m.id}>
                      {m.name.replace(/^[^:]+:\s*/, "")}
                      {m.free ? "" : `, ${costPerQuestion(m)}`}
                      {note ? ` (${note})` : ""}
                    </option>
                  );
                })}
              </select>
            </label>
            <a className="ask-cost" href={href("ai")}>
              More models
            </a>
          </div>
        </form>
      )}

      {busy && (
        <ol className="ask-stages" role="status" aria-live="polite">
          {(suggest ? STAGES : STAGES.slice(0, 2)).map((s) => {
            const at = STAGES.indexOf(stage);
            const i = STAGES.indexOf(s);
            const state = i < at ? "done" : i === at ? "now" : "later";
            const Icon = state === "done" ? Check : state === "now" ? LoaderCircle : Circle;
            return (
              <li key={s} className={`is-${state}`}>
                <Icon aria-hidden="true" strokeWidth={2} />
                <span>
                  {stageText(s, modelName)}
                  {state === "done" && <span className="sr-only">, done</span>}
                </span>
              </li>
            );
          })}
        </ol>
      )}

      {error && (
        <p className="field-error ask-error" role="alert">
          <TriangleAlert aria-hidden="true" />
          <span>
            {error.message}
            {error.settings && (
              <>
                {" "}
                <a href={href("ai")}>Open AI advice settings</a>
              </>
            )}
          </span>
        </p>
      )}

      {advice && !busy && (
        <div className="ask-result">
          <p className="ask-asked">You asked: {advice.question}</p>
          {advice.answer && <p className="ask-answer">{advice.answer}</p>}
          {advice.general && (
            <p className="ask-general">
              General game advice from the AI. Path of Building can't check it, and game details change with patches, so double-check
              anything important in game.
            </p>
          )}
          {!!advice.explained?.length && (
            <ol className="ask-order" aria-label="Ranked steps in the suggested order">
              {advice.explained.map((e) => (
                <li key={e.stepId}>
                  {j.steps.some((s) => s.id === e.stepId) ? (
                    <a href={href("plan", { step: e.stepId })}>{e.title}</a>
                  ) : (
                    <strong>{e.title}</strong>
                  )}
                  {e.why && <span>{e.why}</span>}
                </li>
              ))}
            </ol>
          )}
          <p className="ask-meta">
            {advice.steps.length > 0
              ? `${advice.steps.length} new ${advice.steps.length === 1 ? "change was" : "changes were"} measured in Path of Building and added to your plan below.`
              : advice.leftOut.length > 0
                ? "Path of Building couldn't apply any of the new suggestions, so none were added."
                : advice.explained?.length
                  ? "Every step above was measured by Path of Building."
                  : "Ask again, or try another model."}
            {advice.answeredBy && advice.answeredBy !== advice.model ? ` Answered by ${advice.answeredBy}.` : ""}
          </p>
          {advice.leftOut.length > 0 && (
            <details className="ask-leftout">
              <summary>
                {advice.leftOut.length} {advice.leftOut.length === 1 ? "suggestion" : "suggestions"} left out
              </summary>
              <ul>
                {advice.leftOut.map((l) => (
                  <li key={l.title}>
                    <strong>{l.title}.</strong> {l.reason}
                  </li>
                ))}
              </ul>
            </details>
          )}
          <div className="ask-after">
            {!asking && (
              <button type="button" className="btn btn-small" onClick={() => setAsking(true)}>
                Ask another question
              </button>
            )}
            <button type="button" className="btn btn-quiet btn-small" onClick={() => j.setAdvice(null)}>
              Clear this advice
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
