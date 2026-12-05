// AI advice settings: connect OpenRouter (or paste a key), pick a model, and see what gets sent.
import { KeyRound, LoaderCircle, TriangleAlert } from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  FREE_KEY_LIMIT,
  FREE_ROUTER,
  RECOMMENDED_FREE,
  RECOMMENDED_PAID,
  costPerQuestion,
  finishConnect,
  forgetKey,
  keyInfo,
  listModels,
  saveKey,
  setFree,
  setModel,
  setRemember,
  startConnect,
  useAi,
  type KeyInfo,
  type ModelInfo,
} from "../ai/openrouter.ts";
import { href, navigate } from "../app/router.ts";
import { useJourney } from "../state/journey.tsx";

const LIMITS = [2, 5, 10, 20];
const usd = (v: number) => `$${v.toFixed(2)}`;
/** Free models already say "(free)" in their names; paid ones get their price per question. */
const optionLabel = (m: ModelInfo) => (m.free ? m.name : `${m.name}, ${costPerQuestion(m)}`);

export function AiPage({ code, state }: { code: string | null; state: string | null }) {
  const j = useJourney();
  const ai = useAi();
  const [limit, setLimit] = useState(5);
  const [remember, setRememberChoice] = useState(true);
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
        navigate("ai");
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
    listModels().then(setModels, () => setModelsError(true));
  }, []);

  const picks = ai.free ? RECOMMENDED_FREE : RECOMMENDED_PAID;
  const { recommended, others, current } = useMemo(() => {
    const all = models ?? [];
    // Free mode lists only free models (plus OpenRouter's free router); paid mode only paid ones.
    const pool = ai.free ? [FREE_ROUTER, ...all.filter((m) => m.free)] : all.filter((m) => !m.free);
    const rec = picks.map((r) => ({ ...r, model: pool.find((m) => m.id === r.id) })).filter((r) => r.model);
    const recIds = new Set(rec.map((r) => r.id));
    return { recommended: rec, others: pool.filter((m) => !recIds.has(m.id)), current: pool.find((m) => m.id === ai.model) };
  }, [models, ai.model, ai.free, picks]);

  const connect = async () => {
    setError(null);
    setBusy(true);
    try {
      await startConnect(ai.free ? FREE_KEY_LIMIT : limit, remember);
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
    setError(null);
    saveKey(key, remember);
    setPasted("");
  };

  const why = picks.find((r) => r.id === ai.model)?.why;
  const canAsk = j.character?.source === "engine";

  return (
    <div className="page aipage">
      <div className="pagehead">
        <h1>AI advice</h1>
        <p className="lede">
          Ask what to do next and get steps for your upgrade plan. AI suggests the changes, and Path of Building measures each one before it's
          added. It runs on OpenRouter with your own account: free models cost nothing, and paid ones give better answers for a few cents.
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
        <div className="segmented ai-mode" role="radiogroup" aria-label="Free or paid models">
          <button role="radio" aria-checked={ai.free} onClick={() => setFree(true)}>
            Free models
          </button>
          <button role="radio" aria-checked={!ai.free} onClick={() => setFree(false)}>
            Paid models
          </button>
        </div>
        {ai.free ? (
          <ul className="ai-notes">
            <li>No credit needed: a free OpenRouter account is enough.</li>
            <li>OpenRouter allows 20 free questions a minute and 50 a day, or 1,000 a day once you've bought $10 of credit.</li>
            <li>
              Free models give simpler answers, and some only work if you allow them in your{" "}
              <a href="https://openrouter.ai/settings/privacy" target="_blank" rel="noreferrer">
                OpenRouter privacy settings
              </a>
              .
            </li>
          </ul>
        ) : (
          <p className="ai-credit">Better answers, paid from your OpenRouter credit at OpenRouter's prices. You choose the spending limit.</p>
        )}
        {modelsError ? (
          <p className="ai-credit">Couldn't load OpenRouter's model list. Using {ai.model}.</p>
        ) : (
          <>
            <label className="sr-only" htmlFor="ai-model">
              Model
            </label>
            <select id="ai-model" className="field field-select ai-model" value={ai.model} onChange={(e) => setModel(e.target.value)} disabled={!models}>
              {!models && <option value={ai.model}>Loading models…</option>}
              {models && !current && <option value={ai.model}>{ai.model} (not available now)</option>}
              {recommended.length > 0 && (
                <optgroup label="Recommended">
                  {recommended.map((r) => (
                    <option key={r.id} value={r.id}>
                      {optionLabel(r.model!)}
                    </option>
                  ))}
                </optgroup>
              )}
              {others.length > 0 && (
                <optgroup label={ai.free ? "All free models" : "All paid models"}>
                  {others.map((m) => (
                    <option key={m.id} value={m.id}>
                      {optionLabel(m)}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
            {current && <p className="ai-credit">{why ?? `${current.name}: ${costPerQuestion(current)}.`}</p>}
          </>
        )}
      </section>

      <section className="plate ai-section" aria-labelledby="ai-key-title">
        <h2 className="section-title" id="ai-key-title">
          {ai.key ? "Connected to OpenRouter" : "Your OpenRouter key"}
        </h2>

        {ai.key ? (
          <div className="ai-connected">
            <p className="ai-keyline">
              <KeyRound aria-hidden="true" strokeWidth={1.75} />
              <span>
                Key ending in <strong>{ai.key.slice(-4)}</strong>,{" "}
                {ai.remember ? "remembered on this device." : "kept until you close or reload this page."}
              </span>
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
            <label className="checkrow">
              <input type="checkbox" checked={ai.remember} onChange={(e) => setRemember(e.target.checked)} />
              <span>
                Remember the key on this device
                <small>Anyone who uses this browser profile could ask with it.</small>
              </span>
            </label>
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
          </div>
        ) : (
          <div className="ai-connect">
            <div className="ai-option">
              <p>
                <strong>Sign in with OpenRouter</strong>
                <span>
                  {ai.free
                    ? "Sign in to OpenRouter, or create a free account. It makes a key just for POETool, capped at $1, so nothing can be charged even if you add credit later."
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
                  {ai.free ? "; free models work without credit." : " and give it a credit limit."}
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

            <label className="checkrow">
              <input type="checkbox" checked={remember} onChange={(e) => setRememberChoice(e.target.checked)} />
              <span>
                Remember the key on this device
                <small>Otherwise you connect again on your next visit. Anyone who uses this browser profile could ask with a remembered key.</small>
              </span>
            </label>
          </div>
        )}
      </section>

      <section className="feedback-facts" aria-labelledby="ai-sent-title">
        <h2 className="section-title" id="ai-sent-title">
          What gets sent
        </h2>
        <ul>
          <li>
            Your character's level, class, numbers, skills, gear mods and passives, the same for your target build if you picked one, and your
            question.
          </li>
          <li>Nothing else from this browser. The key goes only to openrouter.ai.</li>
          <li>OpenRouter passes the request to the company that runs the model; their privacy terms apply.</li>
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
