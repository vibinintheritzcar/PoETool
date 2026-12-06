// The AI chat, beside every page (D38). Ask about your build or the game at any time; the model
// picker is in its header. For your build, the model explains which of Path of Building's ranked
// steps to do first (D30), and any new suggestion is measured before it joins the plan. General
// answers are labelled as unchecked (D37). Settings (key, which models to list) live on the AI page.
import { Check, Circle, LoaderCircle, Settings2, Sparkles, SquarePen, TriangleAlert, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { askForAdvice, askGeneral, type AdviceStage } from "../ai/advice.ts";
import { addTurn, clearChat, historyFor, setChatOpen, updateTurn, useChat, type ChatTurn } from "../ai/chat.ts";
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

const RESULT_NOTE: Record<string, string> = {
  busy: "busy last time",
  empty: "empty last time",
  limit: "limit reached",
  format: "bad format last time",
};

function stageText(stage: AdviceStage, model: string) {
  if (stage === "context") return "Reading your build in Path of Building";
  if (stage === "model") return `Waiting for ${model}`;
  return "Measuring each suggestion in Path of Building";
}

/** OpenRouter's live model list (public, so it loads without a key). */
function useModels(): ModelInfo[] {
  const [models, setModels] = useState<ModelInfo[]>([]);
  useEffect(() => {
    let live = true;
    listModels().then(
      (list) => live && setModels(list),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, []);
  return models;
}

const shortName = (name: string) => name.replace(/^[^:]+:\s*/, "");

/** Below this width the chat slides over the page instead of sitting beside it (app.css). */
const OVERLAY = "(max-width: 1179px)";
const overlaid = () => window.matchMedia(OVERLAY).matches;

export function ChatDock() {
  const j = useJourney();
  const ai = useAi();
  const chat = useChat();
  const models = useModels();
  const [question, setQuestion] = useState("");
  const [suggest, setSuggest] = useState(false);
  const [busy, setBusy] = useState<{ turn: string; stage: AdviceStage } | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const c = j.character;
  const withBuild = c?.source === "engine" && !!c.code;
  const characterId = withBuild ? c.id : "";
  const model = ai.model === FREE_ROUTER.id ? FREE_ROUTER : (models.find((m) => m.id === ai.model) ?? null);
  const modelName = shortName(model?.name ?? ai.model);
  const choices = shownModels(models, ai);
  const results = readModelResults();
  const ranked = j.steps.filter((s) => s.source === "engine");
  const ranking = withBuild && j.ranking.status === "busy";
  // This character's conversation, and questions asked with no character open.
  const turns = chat.turns.filter((t) => t.characterId === characterId || t.characterId === "");

  useEffect(() => () => abortRef.current?.abort(), []);
  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight });
  }, [turns.length, busy?.stage, chat.open]);
  useEffect(() => {
    if (!chat.open) return;
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && overlaid() && setChatOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [chat.open]);

  const send = async (text: string) => {
    const q = text.trim() || DEFAULT_QUESTION;
    if (!ai.key || busy || ranking) return;
    const id = `${Date.now()}`;
    const history = historyFor(chat.turns, characterId);
    addTurn({ id, question: q, at: Date.now(), characterId });
    setQuestion("");
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setBusy({ turn: id, stage: withBuild ? "context" : "model" });
    const common = {
      key: ai.key,
      model: ai.model,
      // Until the model list loads, JSON mode: every model accepts it, and a schema rules out JSON-only ones.
      structured: model?.structured ?? false,
      free: ai.free,
      reasoning: model?.reasoning ?? ai.model === FREE_ROUTER.id,
      question: q,
      history,
      signal: controller.signal,
    };
    try {
      const result =
        withBuild && c
          ? await askForAdvice({
              ...common,
              character: c,
              target: j.target,
              problems: j.problems,
              realDiff: j.realDiff,
              ranked,
              suggest,
              engine: await j.getEngine(),
              pobVersion: j.bootInfo?.pobVersion,
              onStage: (stage) => setBusy({ turn: id, stage }),
            })
          : await askGeneral(common);
      if (controller.signal.aborted) return;
      updateTurn(id, { result });
      // Build answers order the plan's steps or add new ones, so the plan shows them too.
      if (withBuild && (result.steps.length > 0 || (result.explained?.length ?? 0) > 0)) j.setAdvice(result);
    } catch (err) {
      if (controller.signal.aborted) {
        updateTurn(id, { error: { message: "You stopped this question.", settings: false } });
        return;
      }
      updateTurn(id, {
        error: { message: err instanceof Error ? err.message : String(err), settings: err instanceof AiError && err.fix === "settings" },
      });
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setBusy(null);
      }
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void send(question);
  };

  const quick = withBuild
    ? [
        DEFAULT_QUESTION,
        ...(j.problems.some((p) => ["fire", "cold", "lightning"].includes(p.id)) ? ["How do I fix my resistances?"] : []),
        "How do I survive longer?",
        ...(j.target ? [`How do I get closer to ${j.target.name}?`] : []),
        "Where should I farm at my level?",
        "What should I craft or buy next?",
      ]
    : ["How does crafting work in Path of Exile 2?", "What should a new player farm first?", "How do I pick a build for the campaign?"];

  return (
    <>
      {/* Opened from Ask AI in the site header (D44). */}
      <aside
        id="chat"
        className="chat"
        aria-labelledby="chat-title"
        hidden={!chat.open}
        onClick={(e) => {
          // A link in the chat (AI settings, a plan step) leads to a page. Where the chat covers the
          // page, close it so that page is what you see; beside the page it stays open.
          if (overlaid() && e.target instanceof Element && e.target.closest("a[href]")) setChatOpen(false);
        }}
      >
        <header className="chat-head">
          <h2 id="chat-title" className="chat-title">
            <Sparkles aria-hidden="true" strokeWidth={2} />
            Ask AI
          </h2>
          <div className="chat-head-actions">
            {turns.length > 0 && (
              <button type="button" className="btn btn-quiet btn-icon" onClick={clearChat} disabled={!!busy} title="New conversation">
                <SquarePen aria-hidden="true" />
                <span className="sr-only">New conversation</span>
              </button>
            )}
            <a className="btn btn-quiet btn-icon" href={href("ai")} title="AI settings">
              <Settings2 aria-hidden="true" />
              <span className="sr-only">AI settings</span>
            </a>
            <button type="button" className="btn btn-quiet btn-icon" onClick={() => setChatOpen(false)} title="Close the chat">
              <X aria-hidden="true" />
              <span className="sr-only">Close the chat</span>
            </button>
          </div>
        </header>

        {ai.key && (
          <label className="chat-model">
            <span>Model</span>
            <select
              className="field field-select"
              value={ai.model}
              disabled={!!busy}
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
                    {shortName(m.name)}
                    {m.free ? ", free" : `, ${costPerQuestion(m)}`}
                    {note ? ` (${note})` : ""}
                  </option>
                );
              })}
            </select>
          </label>
        )}

        <div className="chat-log" ref={logRef} aria-live="polite">
          {!ai.key ? (
            <div className="chat-intro">
              <p>
                Ask about your build, like “{DEFAULT_QUESTION}”, or about the game, like where to farm or what to craft. For your build, the
                AI explains which of Path of Building's measured steps to do first.
              </p>
              <p className="ai-credit">
                AI is optional: everything else in POETool works without it. It needs your own OpenRouter account and key; free models work,
                and cheap ones cost under a cent a question.
              </p>
              <a className="btn btn-primary" href={href("ai")}>
                Set up AI
              </a>
            </div>
          ) : turns.length === 0 ? (
            <div className="chat-intro">
              <p>
                {withBuild
                  ? `Ask anything about ${c?.name ?? "your build"} or the game. Build answers use Path of Building's measured steps.`
                  : "Ask anything about the game. Open your character to get answers about your build."}
              </p>
              <div className="chat-quick" role="group" aria-label="Common questions">
                {quick.map((q) => (
                  <button key={q} type="button" className="btn btn-small" onClick={() => void send(q)} disabled={ranking}>
                    {q}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            turns.map((t) => (
              <Turn key={t.id} turn={t} busy={busy?.turn === t.id ? busy.stage : null} suggest={suggest} modelName={modelName} />
            ))
          )}
        </div>

        {ai.key && (
          <form className="chat-compose" onSubmit={submit}>
            <label className="sr-only" htmlFor="chat-question">
              Your question
            </label>
            <textarea
              id="chat-question"
              ref={inputRef}
              className="field"
              rows={2}
              value={question}
              maxLength={500}
              placeholder={withBuild ? DEFAULT_QUESTION : "Ask about the game"}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void send(question);
                }
              }}
            />
            <div className="chat-compose-row">
              {withBuild && (
                <label className="ask-suggest">
                  <input type="checkbox" checked={suggest} onChange={(e) => setSuggest(e.target.checked)} disabled={!!busy} />
                  Also suggest changes Path of Building didn't rank
                </label>
              )}
              {busy ? (
                <button type="button" className="btn" onClick={() => abortRef.current?.abort()}>
                  Stop
                </button>
              ) : (
                <button type="submit" className="btn btn-primary" disabled={ranking}>
                  {ranking ? "Waiting for the ranking…" : "Ask"}
                </button>
              )}
            </div>
          </form>
        )}
      </aside>
    </>
  );
}

function Turn({ turn, busy, suggest, modelName }: { turn: ChatTurn; busy: AdviceStage | null; suggest: boolean; modelName: string }) {
  const j = useJourney();
  const r = turn.result;
  return (
    <div className="chat-turn">
      <p className="chat-q">{turn.question}</p>
      <div className="chat-a">
        {busy ? (
          <ol className="ask-stages" role="status">
            {(suggest ? STAGES : STAGES.slice(0, 2))
              .filter((s) => turn.characterId || s === "model")
              .map((s) => {
                const at = STAGES.indexOf(busy);
                const i = STAGES.indexOf(s);
                const state = i < at ? "done" : i === at ? "now" : "later";
                const Icon = state === "done" ? Check : state === "now" ? LoaderCircle : Circle;
                return (
                  <li key={s} className={`is-${state}`}>
                    <Icon aria-hidden="true" strokeWidth={2} />
                    <span>{stageText(s, modelName)}</span>
                  </li>
                );
              })}
          </ol>
        ) : turn.error ? (
          <p className="field-error ask-error" role="alert">
            <TriangleAlert aria-hidden="true" />
            <span>
              {turn.error.message}
              {turn.error.settings && (
                <>
                  {" "}
                  <a href={href("ai")}>Open AI settings</a>
                </>
              )}
            </span>
          </p>
        ) : r ? (
          <>
            {r.answer && <p className="ask-answer">{r.answer}</p>}
            {r.general && (
              <p className="ask-general">General game advice. Path of Building can't check it, and details change with patches.</p>
            )}
            {!!r.explained?.length && (
              <ol className="ask-order" aria-label="Measured steps in the suggested order">
                {r.explained.map((e) => (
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
            {(r.steps.length > 0 || r.leftOut.length > 0) && (
              <p className="ask-meta">
                {r.steps.length > 0 ? (
                  <>
                    {r.steps.length} new {r.steps.length === 1 ? "change was" : "changes were"} measured and added to{" "}
                    <a href={href("plan")}>your plan</a>.
                  </>
                ) : (
                  "Path of Building couldn't apply any of the new suggestions, so none were added."
                )}
              </p>
            )}
            {r.leftOut.length > 0 && (
              <details className="ask-leftout">
                <summary>
                  {r.leftOut.length} {r.leftOut.length === 1 ? "suggestion" : "suggestions"} left out
                </summary>
                <ul>
                  {r.leftOut.map((l) => (
                    <li key={l.title}>
                      <strong>{l.title}.</strong> {l.reason}
                    </li>
                  ))}
                </ul>
              </details>
            )}
            <p className="chat-by">Answered by {shortName(r.answeredBy ?? r.model)}</p>
          </>
        ) : (
          <p className="ai-credit">This question was interrupted. Ask it again.</p>
        )}
      </div>
    </div>
  );
}
