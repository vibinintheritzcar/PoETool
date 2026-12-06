// AI advice settings: connect OpenRouter (or paste a key), pick a model, and see what gets sent.
import { KeyRound, LoaderCircle, TriangleAlert } from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  FREE_KEY_LIMIT,
  FREE_ROUTER,
  RECOMMENDED_FREE,
  costPerQuestion,
  finishConnect,
  forgetKey,
  keyInfo,
  listModels,
  questionCost,
  saveKey,
  setModel,
  shownModels,
  startConnect,
  useAi,
  type KeyInfo,
  type ModelInfo,
} from "../ai/openrouter.ts";
import { href } from "../app/router.ts";
import { ModelChecklist } from "../components/ModelChecklist.tsx";
import { useJourney } from "../state/journey.tsx";

const LIMITS = [2, 5, 10, 20];
const usd = (v: number) => `$${v.toFixed(2)}`;
const preferredBudgetModel = (model: ModelInfo) => {
  const label = `${model.id} ${model.name}`.toLowerCase();
  return label.includes("deepseek") || ["muse", "spark", "1.3", "contributor"].every((part) => label.includes(part));
};

export function AiPage({ code, state }: { code: string | null; state: string | null }) {
  const j = useJourney();
  const ai = useAi();
  const [limit, setLimit] = useState(5);
  const [pasted, setPasted] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<KeyInfo | "error" | null>(null);
  const [models, setModels] = useState<ModelInfo[] | null>(null);
  const [modelsError, setModelsError] = useState(false);

  // Back from OpenRouter with ?code=…: exchange it for the key, then tidy the address.
  useEffect(() => {
    if (!code) return;
    let live = true;
    setBusy(true);
    finishConnect(code, state ?? "")
      .catch((err: unknown) => live && setError(err instanceof Error ? err.message : String(err)))
      .finally(() => {
        if (!live) return;
        setBusy(false);
        window.location.replace(href("ai"));
      });
    return () => {
      live = false;
    };
  }, [code, state]);

  useEffect(() => {
    if (!ai.key) {
      setInfo(null);
      return;
    }
    let live = true;
    setInfo(null);
    keyInfo(ai.key).then(
      (i) => live && setInfo(i),
      (err: unknown) => {
        if (!live) return;
        setInfo("error");
        setError(err instanceof Error ? err.message : String(err));
      },
    );
    return () => {
      live = false;
    };
  }, [ai.key]);

  useEffect(() => {
    let live = true;
    listModels().then(
      (models) => live && setModels(models),
      () => live && setModelsError(true),
    );
    return () => {
      live = false;
    };
  }, []);

  const { free, budget, paid, current } = useMemo(() => {
    // The picker shows the models ticked in the checklist below (the recommended free ones by default).
    const all = shownModels(models ?? [], ai).filter((m) => m.id !== FREE_ROUTER.id);
    const freeModels = all.filter((m) => m.free && m.id !== FREE_ROUTER.id);
    const recommended = RECOMMENDED_FREE.slice(1).flatMap(({ id }) => freeModels.filter((model) => model.id === id));
    const free = [FREE_ROUTER, ...recommended, ...freeModels.filter((model) => !recommended.includes(model))];
    const byCost = all.filter((m) => !m.free).sort((a, b) => questionCost(a) - questionCost(b));
    const featured = byCost.filter(preferredBudgetModel);
    const other = byCost.filter((m) => !preferredBudgetModel(m));
    const budget = [...featured, ...other.filter((m) => questionCost(m) < 0.01)];
    const paid = other.filter((m) => questionCost(m) >= 0.01);
    return { free, budget, paid, current: [...free, ...byCost].find((m) => m.id === ai.model) };
  }, [models, ai]);

  const connect = async () => {
    setError(null);
    setBusy(true);
    try {
      await startConnect(ai.free ? FREE_KEY_LIMIT : limit);
    } catch (err) {
      setBusy(false);
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const save = (e: FormEvent) => {
    e.preventDefault();
    const key = pasted.trim();
    if (!/^sk-or-/.test(key)) {
      setError("That doesn't look like an OpenRouter key. They start with sk-or-.");
      return;
    }
    try {
      saveKey(key);
      setError(null);
      setPasted("");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const why = RECOMMENDED_FREE.find((r) => r.id === ai.model)?.why;
  const canAsk = j.character?.source === "engine";

  return (
    <div className="page aipage">
      <div className="pagehead">
        <h1>AI advice</h1>
        <p className="lede">
          Ask what to do next for your build, or anything about the game, like where to farm. Build suggestions are measured by Path of
          Building before they're added to your plan; general answers are marked as unchecked. Use your own OpenRouter key.
        </p>
      </div>

      {busy && code && (
        <p className="engine-progress" role="status">
          <LoaderCircle aria-hidden="true" />
          <span>Finishing the connection to OpenRouter…</span>
        </p>
      )}

      {error && (
        <p className="field-error ai-error" role="alert">
          <TriangleAlert aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}

      <section className="plate ai-section" aria-labelledby="ai-model-title">
        <h2 className="section-title" id="ai-model-title">
          Model
        </h2>
        <p className="ai-credit">Free models work without credit. Paid models use your OpenRouter balance.</p>
        {modelsError && <p className="ai-credit">Couldn't load OpenRouter's model list.</p>}
        <label className="sr-only" htmlFor="ai-model">
          Model
        </label>
        <select
          id="ai-model"
          className="field field-select ai-model"
          value={ai.model}
          disabled={!models && !modelsError}
          onChange={(event) => {
            const model = [...free, ...budget, ...paid].find((model) => model.id === event.target.value);
            if (model) setModel(model);
          }}
        >
          {!current && (
            <option value={ai.model} disabled>
              {!models && !modelsError ? "Loading models…" : `${ai.model} (unavailable)`}
            </option>
          )}
          {(
            [
              ["Free models", free],
              ["Low-cost models", budget],
              ["Other paid models", paid],
            ] as const
          ).map(
            ([label, group]) =>
              group.length > 0 && (
                <optgroup key={label} label={label}>
                  {group.map((model) => (
                    <option key={model.id} value={model.id}>
                      {model.name}
                      {!model.free ? `, ${costPerQuestion(model)}` : ""}
                    </option>
                  ))}
                </optgroup>
              ),
          )}
        </select>
        {current && <p className="ai-credit">{why ?? `${current.name}, ${costPerQuestion(current)}.`}</p>}
        {models && <ModelChecklist models={models} ai={ai} />}
      </section>

      <section className="plate ai-section" aria-labelledby="ai-key-title">
        <h2 className="section-title" id="ai-key-title">
          Your OpenRouter key
        </h2>

        {ai.key ? (
          <div className="ai-connected">
            <p className="ai-keyline">
              <KeyRound aria-hidden="true" strokeWidth={1.75} />
              <span>Key added for this tab. It stays when you reload and goes when you close the tab.</span>
            </p>
            <p className="ai-credit">
              {info === null
                ? "Checking credit…"
                : info === "error"
                  ? "Couldn't check this key's credit."
                  : info.remaining !== null && info.limit !== null
                    ? `${usd(info.remaining)} left of this key's ${usd(info.limit)} limit.`
                    : `${usd(info.usage)} used so far. This key has no spending limit; you can set one on OpenRouter.`}
            </p>
            <div className="ai-actions">
              <button
                type="button"
                className="btn"
                onClick={() => {
                  forgetKey();
                  setError(null);
                }}
              >
                Forget this key
              </button>
              <a className="btn btn-quiet" href="https://openrouter.ai/settings/keys" target="_blank" rel="noreferrer">
                Manage keys on OpenRouter
              </a>
            </div>
            <p className="ai-credit">Forgetting removes the key from this tab. Use OpenRouter to revoke it.</p>
          </div>
        ) : (
          <div className="ai-connect">
            <div className="ai-option">
              <p>
                <strong>Sign in with OpenRouter</strong>
                <span>
                  {ai.free
                    ? "Sign in to OpenRouter, or create a free account. It makes a key just for POETool with a $1 spending cap."
                    : "Sign in to OpenRouter, or create an account and add credit. It makes a key just for POETool, capped at the limit you pick."}
                </span>
              </p>
              <div className="ai-row">
                {!ai.free && (
                  <label className="ai-limit">
                    <span>Spending limit</span>
                    <select className="field field-select" value={limit} onChange={(e) => setLimit(Number(e.target.value))}>
                      {LIMITS.map((l) => (
                        <option key={l} value={l}>
                          {usd(l)}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <button type="button" className="btn btn-primary" onClick={connect} disabled={busy}>
                  Connect with OpenRouter
                </button>
              </div>
            </div>

            <form className="ai-option" onSubmit={save}>
              <p>
                <strong>Or paste a key</strong>
                <span>
                  Create one at{" "}
                  <a href="https://openrouter.ai/settings/keys" target="_blank" rel="noreferrer">
                    openrouter.ai/settings/keys
                  </a>
                  {ai.free ? ". Free models work without credit." : " and give it a credit limit."}
                </span>
              </p>
              <div className="ai-row">
                <label className="sr-only" htmlFor="ai-key">
                  OpenRouter key
                </label>
                <input
                  id="ai-key"
                  className="field"
                  type="password"
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="sk-or-v1-…"
                  value={pasted}
                  onChange={(e) => setPasted(e.target.value)}
                />
                <button type="submit" className="btn" disabled={!pasted.trim()}>
                  Save key
                </button>
              </div>
            </form>

            <p className="ai-credit">Your key is kept in this tab only: it stays when you reload and goes when you close the tab.</p>
          </div>
        )}
      </section>

      <section className="feedback-facts" aria-labelledby="ai-sent-title">
        <h2 className="section-title" id="ai-sent-title">
          What gets sent
        </h2>
        <ul>
          <li>
            Your character's level, class, numbers, skills, gear mods and passives, the steps Path of Building ranked for you, the same for
            your target build if you picked one, and your question.
          </li>
          <li>Your key goes only to OpenRouter.</li>
          <li>OpenRouter can pass your request to the company running the model, whose privacy terms apply.</li>
          <li>AI can be wrong. Path of Building checks the numbers, not whether a change suits how you play.</li>
        </ul>
      </section>

      {ai.key && (
        <div className="next-step" style={{ maxWidth: 760 }}>
          <p>
            <strong>{canAsk ? "Ask on your upgrade plan" : "Open your character"}</strong>
            <span>
              {canAsk
                ? "The question box is at the top of the plan, and the steps it suggests appear right below it."
                : "AI advice works on a character opened from a Path of Building code."}
            </span>
          </p>
          <a className="btn btn-primary" href={href(canAsk ? "plan" : "start")}>
            {canAsk ? "Go to the plan" : "Open your character"}
          </a>
        </div>
      )}
    </div>
  );
}
