import { useState } from "react";
import { looksLikeKey, saveKey, startConnect } from "../ai/openrouter.ts";
import { SUGGESTIONS } from "./Chat.tsx";

/**
 * The chat panel before the AI is connected: what it can do, then how to hook up an OpenRouter
 * account. In the overlay (verdictsOnly) there's no chat, so it only asks to connect for verdicts.
 */
export function ConnectCard({ error, verdictsOnly = false }: { error?: string; verdictsOnly?: boolean }) {
  const [limit, setLimit] = useState(2);
  const [remember, setRemember] = useState(true);
  const [paste, setPaste] = useState(false);
  const [key, setKey] = useState("");

  return (
    <section className="connect" aria-label={verdictsOnly ? "Connect your AI" : "Ask anything"}>
      {verdictsOnly ? (
        <h2>Connect your AI for verdicts</h2>
      ) : (
        <>
          <h2>Ask anything</h2>
          <p className="connect-intro">Mechanics, prices, loot, your build: the chat looks things up on the wiki and poe.ninja for you. Try:</p>
          <ul className="connect-examples">
            {SUGGESTIONS.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
          <h3>Connect your AI to start</h3>
        </>
      )}
      <p>
        The AI runs on your own <a href="https://openrouter.ai" target="_blank" rel="noreferrer">OpenRouter</a> account, so you
        decide what it costs. A typical answer costs well under a cent; a dollar lasts most players weeks.
      </p>
      {error && (
        <p className="connect-error" role="alert">
          {error}
        </p>
      )}
      <label className="connect-row">
        Spend limit for this site
        <select value={limit} onChange={(e) => setLimit(Number(e.target.value))}>
          {[1, 2, 5, 10].map((n) => (
            <option key={n} value={n}>
              ${n}
            </option>
          ))}
        </select>
      </label>
      <label className="connect-row connect-check">
        <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
        Stay connected on this device
      </label>
      <button className="btn btn-primary" onClick={() => startConnect(limit, remember)}>
        Connect with OpenRouter
      </button>
      <p className="connect-small">
        You sign in on openrouter.ai and come straight back. Your key stays in this browser: our site never sees it.{" "}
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
    </section>
  );
}
