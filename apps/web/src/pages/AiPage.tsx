// AI advice settings: connect OpenRouter (or paste a key), pick a model, and see what gets sent.
import { KeyRound, LoaderCircle, TriangleAlert } from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  AI_PROVIDERS,
  ENABLED_PROVIDERS,
  PROVIDER_NAMES,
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
  setProvider,
  startConnect,
  useAi,
  type KeyInfo,
  type ModelInfo,
  type AiProvider,
} from "../ai/openrouter.ts";
import { href } from "../app/router.ts";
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
  const isGo = ai.provider === "opencode-go";
  const providerName = AI_PROVIDERS[ai.provider];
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
    if (!ai.key || isGo) {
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
  }, [ai.key, isGo]);

  useEffect(() => {
    let live = true;
    setModels(null);
    setModelsError(false);
    listModels(ai.provider, isGo ? ai.key : null).then(
      (models) => live && setModels(models),
      () => live && setModelsError(true),
    );
    return () => {
      live = false;
    };
  }, [ai.provider, ai.key, isGo]);

  const { free, budget, paid, current } = useMemo(() => {
    const all = models ?? [];
    const freeModels = all.filter((m) => m.free && m.id !== FREE_ROUTER.id);
    const recommended = RECOMMENDED_FREE.slice(1).flatMap(({ id }) => freeModels.filter((model) => model.id === id));
    const free = isGo ? [] : [FREE_ROUTER, ...recommended, ...freeModels.filter((model) => !recommended.includes(model))];
    const byCost = all.filter((m) => !m.free).sort((a, b) => questionCost(a) - questionCost(b));
    const featured = byCost.filter(preferredBudgetModel);
    const other = byCost.filter((m) => !preferredBudgetModel(m));
    const budget = [...featured, ...other.filter((m) => questionCost(m) < 0.01)];
    const paid = other.filter((m) => questionCost(m) >= 0.01);
    return { free, budget, paid, current: [...free, ...byCost].find((m) => m.id === ai.model) };
  }, [models, ai.model, isGo]);

  function chooseProvider(provider: AiProvider) {
    if (provider === ai.provider) return;
    setError(null);
    setPasted("");
    setModels(null);
    setModelsError(false);
    setProvider(provider);
  }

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
    if (!isGo && !/^sk-or-/.test(key)) {
      setError("That doesn't look like an OpenRouter key. They start with sk-or-.");
      return;
    }
    if (isGo && (!key || /\s/.test(key) || key.startsWith("sk-or-"))) {
      setError("Paste an API key from the OpenCode Console.");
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
          Ask what to do next and get steps for your upgrade plan. AI suggests the changes, and Path of Building measures each one before
          it's added. Use your own {PROVIDER_NAMES} key.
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
          {ENABLED_PROVIDERS.length > 1 ? "Provider and model" : "Model"}
        </h2>
        {ENABLED_PROVIDERS.length > 1 && (
          <div className="segmented ai-mode" aria-label="AI provider" role="group">
            {ENABLED_PROVIDERS.map((provider) => (
              <button key={provider} aria-pressed={ai.provider === provider} disabled={busy} onClick={() => chooseProvider(provider)}>
                {AI_PROVIDERS[provider]}
              </button>
            ))}
          </div>
        )}
        {isGo ? (
          <p className="ai-credit">Go models use your subscription allowance. Use OpenRouter for free models in POETool.</p>
        ) : (
          <p className="ai-credit">Free models work without credit. Paid models use your OpenRouter balance.</p>
        )}
        {modelsError && <p className="ai-credit">Couldn't load {providerName}'s model list.</p>}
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
              {!models && !modelsError ? "Loading models…" : ai.model ? `${ai.model} (unavailable)` : "Choose a Go model"}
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
                      {!model.free && !isGo ? `, ${costPerQuestion(model)}` : ""}
                    </option>
                  ))}
                </optgroup>
              ),
          )}
        </select>
        {current && !isGo && <p className="ai-credit">{why ?? `${current.name}, ${costPerQuestion(current)}.`}</p>}
        {current?.training && <p className="ai-credit">This model can use the build summary and your question for training.</p>}
      </section>

      <section className="plate ai-section" aria-labelledby="ai-key-title">
        <h2 className="section-title" id="ai-key-title">
          Your {providerName} key
        </h2>

        {ai.key ? (
          <div className="ai-connected">
            <p className="ai-keyline">
              <KeyRound aria-hidden="true" strokeWidth={1.75} />
              <span>Key added for this tab. Reloading or closing it clears the key.</span>
            </p>
            {!isGo && (
              <p className="ai-credit">
                {info === null
                  ? "Checking credit…"
                  : info === "error"
                    ? "Couldn't check this key's credit."
                    : info.remaining !== null && info.limit !== null
                      ? `${usd(info.remaining)} left of this key's ${usd(info.limit)} limit.`
                      : `${usd(info.usage)} used so far. This key has no spending limit; you can set one on OpenRouter.`}
              </p>
            )}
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
              <a
                className="btn btn-quiet"
                href={isGo ? "https://opencode.ai/console" : "https://openrouter.ai/settings/keys"}
                target="_blank"
                rel="noreferrer"
              >
                Manage keys on {providerName}
              </a>
            </div>
          </div>
        ) : (
          <div className="ai-connect">
            {!isGo && (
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
            )}

            <form className="ai-option" onSubmit={save}>
              <p>
                <strong>{isGo ? "Paste an API key" : "Or paste a key"}</strong>
                <span>
                  Create one at{" "}
                  <a href={isGo ? "https://opencode.ai/console" : "https://openrouter.ai/settings/keys"} target="_blank" rel="noreferrer">
                    {isGo ? "OpenCode Console" : "openrouter.ai/settings/keys"}
                  </a>
                  {isGo
                    ? " with restricted permissions and Models set to Request."
                    : ai.free
                      ? ". Free models work without credit."
                      : " and give it a credit limit."}
                </span>
              </p>
              <div className="ai-row">
                <label className="sr-only" htmlFor="ai-key">
                  {providerName} key
                </label>
                <input
                  id="ai-key"
                  className="field"
                  type="password"
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder={isGo ? "oc_sk_…" : "sk-or-v1-…"}
                  value={pasted}
                  onChange={(e) => setPasted(e.target.value)}
                />
                <button type="submit" className="btn" disabled={!pasted.trim()}>
                  Save key
                </button>
              </div>
            </form>

            <p className="ai-credit">Keys are kept in this tab until you reload or close it.</p>
          </div>
        )}
      </section>

      <section className="feedback-facts" aria-labelledby="ai-sent-title">
        <h2 className="section-title" id="ai-sent-title">
          What gets sent
        </h2>
        <ul>
          <li>
            Your character's level, class, numbers, skills, gear mods and passives, the same for your target build if you picked one, and
            your question.
          </li>
          <li>Your key goes only to {providerName}.</li>
          <li>{providerName} can pass your request to the company running the model, whose privacy terms apply.</li>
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
