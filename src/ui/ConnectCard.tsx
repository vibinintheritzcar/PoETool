import { MessagesSquare } from "lucide-react";
import { useState } from "react";
import { looksLikeKey, saveKey, startConnect } from "../ai/openrouter.ts";
import { SUGGESTIONS } from "./Chat.tsx";

/** The chat panel before the AI is connected: what it can do, then how to hook up an OpenRouter account. */
export function ConnectCard({ error }: { error?: string }) {
  const [limit, setLimit] = useState(2);
  const [remember, setRemember] = useState(true);
  const [paste, setPaste] = useState(false);
  const [key, setKey] = useState("");

  return (
    <section className="pane connect" aria-labelledby="connect-title">
      <div className="pane-head">
        <h2 className="pane-title" id="connect-title">
          <MessagesSquare aria-hidden="true" />
          Ask anything
        </h2>
      </div>
      <div className="pane-body">
      <p className="connect-intro">Mechanics, prices, loot, your build: the chat looks things up on the wiki and poe.ninja for you. Try:</p>
      <ul className="connect-examples">
        {SUGGESTIONS.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ul>
      <h3>Connect AI (free models available)</h3>
      <p>
        This app connects to <a href="https://openrouter.ai" target="_blank" rel="noreferrer">OpenRouter</a> — one free login
        that gives you access to free AI models (no credit card needed) or pay-as-you-go models for pennies a week.
      </p>
      <ol className="connect-steps">
        <li>Click <strong>Connect with OpenRouter</strong> and sign in with Google, GitHub, or email.</li>
        <li>Once back here, open the chat gear icon to pick a <strong>free model</strong> (or keep the default).</li>
        <li>Your key stays in this browser only — our site never sees or stores it.</li>
      </ol>
      {error && (
        <p className="connect-error" role="alert">
          {error}
        </p>
      )}
      <label className="connect-row">
        Safety spend cap
        <select value={limit} onChange={(e) => setLimit(Number(e.target.value))}>
          {[1, 2, 5, 10].map((n) => (
            <option key={n} value={n}>
              ${n} max
            </option>
          ))}
        </select>
      </label>
      <p className="connect-hint">
        A hard limit you set on OpenRouter so this site can never spend more than this. Free models always cost $0 — you won&apos;t
        be charged unless you choose to add credit on OpenRouter.
      </p>
      <label className="connect-row connect-check">
        <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
        Stay connected on this device
      </label>
      <button className="btn btn-primary btn-wide" onClick={() => startConnect(limit, remember)}>
        Connect with OpenRouter
      </button>
      <p className="connect-small">
        You&apos;ll sign in on openrouter.ai and come straight back.{" "}
        <button className="link" onClick={() => setPaste((p) => !p)}>
          {paste ? "Hide" : "I already have a key"}
        </button>
      </p>
      {paste && (
        <form
          className="connect-paste"
          onSubmit={(e) => {
            e.preventDefault();
            if (looksLikeKey(key)) saveKey(key.trim(), remember);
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
