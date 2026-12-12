import { MessagesSquare, X } from "lucide-react";
import { useEffect, useState } from "react";
import { DEFAULT_MODEL, FREE_ALLOWANCE, FREE_DEFAULT_MODEL, looksLikeKey, saveKey, setFreeOnly, setModel, startConnect } from "../ai/openrouter.ts";
import { getPendingQuestion, Greeting, setPendingQuestion, SUGGESTIONS } from "./Chat.tsx";
import { HelpTip } from "./HelpTip.tsx";

/**
 * The chat panel before the AI is connected. It looks like the chat it becomes: the helper's
 * greeting and questions to try, with the connect button where the message box will be. A question
 * picked now is answered once connected.
 */
export function ConnectCard({ error, verdictsOnly = false, onClose }: { error?: string; verdictsOnly?: boolean; onClose?: () => void }) {
  if (verdictsOnly) return <ConnectForVerdicts error={error} />;
  return <ChatPreview error={error} onClose={onClose} />;
}

function ChatPreview({ error, onClose }: { error?: string; onClose?: () => void }) {
  const [pending, setPending] = useState(getPendingQuestion);
  const pick = (q: string | undefined) => {
    setPendingQuestion(q);
    setPending(q);
  };
  // "Ask why" and the like, sent before connecting, wait here too.
  useEffect(() => {
    const on = (e: Event) => pick((e as CustomEvent<{ text: string }>).detail.text);
    window.addEventListener("ec-chat-send", on);
    return () => window.removeEventListener("ec-chat-send", on);
  }, []);

  return (
    <section className="pane chat chat-preview" aria-labelledby="connect-title">
      <div className="pane-head">
        <h2 className="pane-title" id="connect-title">
          <MessagesSquare aria-hidden="true" />
          Ask anything
        </h2>
        <div className="pane-tools">
          <HelpTip
            align="right"
            label="About Ask anything"
            text="Looks up poe.ninja prices, the PoE2 wiki, gems, ascendancies, and your build guide. Uses your own OpenRouter account: free models are available."
          />
          {onClose && (
            <button className="icon-btn" onClick={onClose} aria-label="Close the chat" title="Close">
              <X aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
      <div className="chat-log">
        <Greeting />
        {pending ? (
          <>
            <div className="msg msg-user">
              <p>{pending}</p>
            </div>
            <div className="msg msg-assistant">
              <p>Connect AI below and I'll answer that straight away.</p>
              <p className="msg-meta">
                <button type="button" className="link link-quiet" onClick={() => pick(undefined)}>
                  Ask something else
                </button>
              </p>
            </div>
          </>
        ) : (
          <div className="chat-suggest" aria-label="Suggested questions">
            {SUGGESTIONS.map((q) => (
              <button key={q} type="button" className="chip" onClick={() => pick(q)}>
                {q}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="chat-input chat-connect">
        <ConnectControls error={error} />
      </div>
    </section>
  );
}

/** The connect button, with its settings folded away under "Options". */
function ConnectControls({ error }: { error?: string }) {
  const [limit, setLimit] = useState(0);
  const [freeFirst, setFreeFirst] = useState(true);
  const [remember, setRemember] = useState(true);
  const [paste, setPaste] = useState(false);
  const [key, setKey] = useState("");
  const preferModel = () => setModel(freeFirst || limit === 0 ? FREE_DEFAULT_MODEL : DEFAULT_MODEL);

  return (
    <>
      <p className="chat-connect-lead">
        <strong>Connect AI to start chatting.</strong> Free models, no credit card. Your key stays in this browser.
      </p>
      {error && (
        <p className="connect-error" role="alert">
          {error}
        </p>
      )}
      <button
        className="btn btn-primary btn-wide"
        onClick={() => {
          preferModel();
          void startConnect(limit, remember);
        }}
      >
        Connect with OpenRouter
      </button>
      <p className="connect-small connect-allowance">{FREE_ALLOWANCE}</p>
      <details className="chat-connect-options">
        <summary>Options</summary>
        <div className="chat-connect-grid">
          <div className="connect-row">
            <span className="connect-label">
              Spend cap
              <HelpTip
                align="right"
                label="What is the spend cap?"
                text="The most this site can ever spend from your OpenRouter account. Free models only: just free models, and nothing can be charged. Pick a dollar amount to also use paid models."
              />
            </span>
            <select value={limit} onChange={(e) => setLimit(Number(e.target.value))} aria-label="Spend cap">
              {[0, 1, 2, 5, 10].map((n) => (
                <option key={n} value={n}>
                  {n === 0 ? "Free models only" : `$${n} max`}
                </option>
              ))}
            </select>
          </div>
          {limit > 0 && (
            <label className="connect-row connect-check">
              <input type="checkbox" checked={freeFirst} onChange={(e) => setFreeFirst(e.target.checked)} />
              Start with a free model ($0)
            </label>
          )}
          <label className="connect-row connect-check">
            <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
            Stay connected on this device
          </label>
          {paste ? (
            <>
            <form
              className="connect-paste"
              onSubmit={(e) => {
                e.preventDefault();
                if (looksLikeKey(key)) {
                  preferModel();
                  setFreeOnly(limit === 0);
                  saveKey(key.trim(), remember);
                }
              }}
            >
              <input
                className="field"
                type="password"
                autoComplete="off"
                placeholder="sk-or-…"
                value={key}
                onChange={(e) => setKey(e.target.value)}
                aria-label="OpenRouter key"
              />
              <button className="btn" disabled={!looksLikeKey(key)}>
                Use key
              </button>
            </form>
            {limit === 0 && <p className="connect-small">A pasted key keeps the spend limit it has on openrouter.ai. "Free models only" here means this site only sends to models priced at $0 right now; give the key a limit on openrouter.ai to be sure.</p>}
            </>
          ) : (
            <button type="button" className="link connect-small" onClick={() => setPaste(true)}>
              I have an OpenRouter key to paste
            </button>
          )}
        </div>
      </details>
    </>
  );
}

/** The overlay has no chat, so it only asks to connect for verdicts. */
function ConnectForVerdicts({ error }: { error?: string }) {
  const [limit, setLimit] = useState(0);
  const [freeFirst, setFreeFirst] = useState(true);
  const [remember, setRemember] = useState(true);
  const [paste, setPaste] = useState(false);
  const [key, setKey] = useState("");

  function applyPreferredModel() {
    setModel(freeFirst || limit === 0 ? FREE_DEFAULT_MODEL : DEFAULT_MODEL);
  }

  return (
    <section className="pane connect" aria-labelledby="connect-title">
      <div className="pane-head">
        <h2 className="pane-title" id="connect-title">
          <MessagesSquare aria-hidden="true" />
          Connect AI for verdicts
        </h2>
        <div className="pane-tools">
          <HelpTip
            align="right"
            label="What is OpenRouter?"
            text="OpenRouter is one free login for AI models (including free models — no credit card needed). Your key stays in this browser only."
          />
        </div>
      </div>
      <div className="pane-body">
        {error && (
          <p className="connect-error" role="alert">
            {error}
          </p>
        )}
        <div className="connect-row">
          <span className="connect-label">
            Spend cap
            <HelpTip
              align="right"
              label="What is the spend cap?"
              text="The most this site can ever spend from your OpenRouter account. Free models only: just free models, and nothing can be charged. Pick a dollar amount to also use paid models."
            />
          </span>
          <select value={limit} onChange={(e) => setLimit(Number(e.target.value))} aria-label="Spend cap">
            {[1, 2, 5, 10].map((n) => (
              <option key={n} value={n}>
                ${n} max
              </option>
            ))}
          </select>
        </div>
        {limit > 0 && (
          <label className="connect-row connect-check">
            <input type="checkbox" checked={freeFirst} onChange={(e) => setFreeFirst(e.target.checked)} />
            Start with a free model ($0)
          </label>
        )}
        <label className="connect-row connect-check">
          <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
          Stay connected on this device
        </label>
        <button
          className="btn btn-primary btn-wide"
          onClick={() => {
            applyPreferredModel();
            void startConnect(limit, remember);
          }}
        >
          Connect with OpenRouter
        </button>
        <p className="connect-small connect-allowance">{FREE_ALLOWANCE}</p>
        <p className="connect-small">
          Free models available ·{" "}
          <button className="link" onClick={() => setPaste((p) => !p)}>
            {paste ? "Hide key input" : "Paste an API key"}
          </button>
        </p>
        {paste && (
          <>
          <form
            className="connect-paste"
            onSubmit={(e) => {
              e.preventDefault();
              if (looksLikeKey(key)) {
                applyPreferredModel();
                setFreeOnly(limit === 0);
                saveKey(key.trim(), remember);
              }
            }}
          >
            <input
              className="field"
              type="password"
              autoComplete="off"
              placeholder="sk-or-…"
              value={key}
              onChange={(e) => setKey(e.target.value)}
              aria-label="OpenRouter key"
            />
            <button className="btn" disabled={!looksLikeKey(key)}>
              Use key
            </button>
          </form>
          {limit === 0 && <p className="connect-small">A pasted key keeps the spend limit it has on openrouter.ai. "Free models only" here means this site only sends to models priced at $0 right now; give the key a limit on openrouter.ai to be sure.</p>}
          </>
        )}
      </div>
    </section>
  );
}
