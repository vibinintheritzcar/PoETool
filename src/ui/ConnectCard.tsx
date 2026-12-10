import { MessagesSquare, X } from "lucide-react";
import { useState } from "react";
import { DEFAULT_MODEL, FREE_DEFAULT_MODEL, looksLikeKey, saveKey, setModel, startConnect } from "../ai/openrouter.ts";
import { SUGGESTIONS } from "./Chat.tsx";
import { HelpTip } from "./HelpTip.tsx";

/**
 * The chat panel before the AI is connected: quiet controls with "?" hover popovers for details.
 * In the overlay (verdictsOnly) there's no chat, so it only asks to connect for verdicts.
 */
export function ConnectCard({ error, verdictsOnly = false, onClose }: { error?: string; verdictsOnly?: boolean; onClose?: () => void }) {
  const [limit, setLimit] = useState(2);
  const [freeFirst, setFreeFirst] = useState(true);
  const [remember, setRemember] = useState(true);
  const [paste, setPaste] = useState(false);
  const [key, setKey] = useState("");

  function applyPreferredModel() {
    setModel(freeFirst ? FREE_DEFAULT_MODEL : DEFAULT_MODEL);
  }

  return (
    <section className="pane connect" aria-labelledby="connect-title">
      <div className="pane-head">
        <h2 className="pane-title" id="connect-title">
          <MessagesSquare aria-hidden="true" />
          {verdictsOnly ? "Connect AI for verdicts" : "Ask anything"}
        </h2>
        <div className="pane-tools">
          <HelpTip
            align="right"
            label={verdictsOnly ? "What is OpenRouter?" : "About Ask anything"}
            text={
              verdictsOnly
                ? "OpenRouter is one free login for AI models (including free models — no credit card needed). Your key stays in this browser only."
                : "Looks up poe.ninja prices, the PoE2 wiki, gems, ascendancies, and your build guide. Uses your own OpenRouter account — free models are available."
            }
          />
          {onClose && (
            <button className="icon-btn" onClick={onClose} aria-label="Close the chat" title="Close">
              <X aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
      <div className="pane-body">
        {!verdictsOnly && (
          <>
            <ul className="connect-examples">
              {SUGGESTIONS.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
            <div className="connect-heading">
              <h3>Connect AI</h3>
              <HelpTip
                align="right"
                label="What is OpenRouter?"
                text="OpenRouter is one free login for AI models (including free models — no credit card needed). Your key stays in this browser only; this site never sees it."
              />
            </div>
          </>
        )}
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
              text="A hard safety limit on OpenRouter for this site only. Free models always cost $0 — you won't be charged unless you choose to add credit on OpenRouter."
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
        <label className="connect-row connect-check">
          <input type="checkbox" checked={freeFirst} onChange={(e) => setFreeFirst(e.target.checked)} />
          Start with a free model ($0)
        </label>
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
        <p className="connect-small">
          Free models available ·{" "}
          <button className="link" onClick={() => setPaste((p) => !p)}>
            {paste ? "Hide key input" : "Paste an API key"}
          </button>
        </p>
        {paste && (
          <form
            className="connect-paste"
            onSubmit={(e) => {
              e.preventDefault();
              if (looksLikeKey(key)) {
                applyPreferredModel();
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
        )}
      </div>
    </section>
  );
}
