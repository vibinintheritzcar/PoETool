// "Ask for advice" on the upgrade plan: a question goes to the player's chosen model, and every
// suggestion is measured by Path of Building before it joins the plan as a step.
import { Check, Circle, LoaderCircle, Sparkles, TriangleAlert } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { askForAdvice, type AdviceStage } from "../ai/advice.ts";
import {
  AI_PROVIDERS,
  PROVIDER_NAMES,
  AiError,
  FREE_ROUTER,
  costPerQuestion,
  listModels,
  useAi,
  type AiProvider,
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

function useModelInfo(provider: AiProvider, id: string, key: string | null): ModelInfo | null {
  const [info, setInfo] = useState<{ provider: AiProvider; model: ModelInfo } | null>(null);
  useEffect(() => {
    if (!key || (provider === "openrouter" && id === FREE_ROUTER.id)) return;
    let live = true;
    listModels(provider, key).then(
      (list) => {
        const model = list.find((m) => m.id === id);
        if (live) setInfo(model ? { provider, model } : null);
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [provider, id, key]);
  if (provider === "openrouter" && id === FREE_ROUTER.id) return FREE_ROUTER;
  return info?.provider === provider && info.model.id === id ? info.model : null;
}

export function AskPanel() {
  const j = useJourney();
  const ai = useAi();
  const [question, setQuestion] = useState(DEFAULT_QUESTION);
  const [stage, setStage] = useState<AdviceStage | null>(null);
  const [error, setError] = useState<{
    message: string;
    settings: boolean;
  } | null>(null);
  // With an answer on screen the form folds away, so the steps it added sit close below.
  const [asking, setAsking] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const model = useModelInfo(ai.provider, ai.model, ai.key);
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
          Ask what to do next, like “{DEFAULT_QUESTION}” AI suggests changes and Path of Building measures each one before it joins your
          plan. Use your own {PROVIDER_NAMES} key.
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
  ];

  const busy = stage !== null;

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
        provider: ai.provider,
        key: ai.key!,
        model: ai.model,
        structured: model?.structured ?? true,
        free: ai.free,
        question: q,
        character: c,
        target: j.target,
        problems: j.problems,
        realDiff: j.realDiff,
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
          <div className="ask-actions">
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? "Asking…" : "Ask"}
            </button>
            {busy && (
              <button type="button" className="btn btn-quiet" onClick={cancel}>
                Cancel
              </button>
            )}
            <span className="ask-cost">
              {modelName}
              {ai.provider === "opencode-go" ? `, ${AI_PROVIDERS[ai.provider]}` : model ? `, ${costPerQuestion(model)}` : ""}.{" "}
              <a href={href("ai")}>Change</a>
            </span>
          </div>
          {model?.training && <p className="ask-cost">This model can use the build summary and your question for training.</p>}
        </form>
      )}

      {busy && (
        <ol className="ask-stages" role="status" aria-live="polite">
          {STAGES.map((s) => {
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
          <p className="ask-meta">
            {advice.steps.length > 0
              ? `${advice.steps.length} ${advice.steps.length === 1 ? "change was" : "changes were"} measured in Path of Building and added to your plan below.${
                  advice.answeredBy && advice.answeredBy !== advice.model ? ` Answered by ${advice.answeredBy}.` : ""
                }`
              : "Path of Building couldn't apply any of the suggestions, so nothing was added. Ask again, or try another model."}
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
