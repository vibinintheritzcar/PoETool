// Which OpenRouter models appear in the model pickers. The list is OpenRouter's live catalogue, so
// it's always current; each model shows what happened the last time it was asked on this device.
import { useMemo, useState } from "react";
import {
  FREE_ROUTER,
  RECOMMENDED_FREE,
  RECOMMENDED_PAID,
  costPerQuestion,
  questionCost,
  readModelResults,
  setShownModels,
  shownModels,
  type AiState,
  type ModelInfo,
} from "../ai/openrouter.ts";

const NOTE: Record<string, string> = {
  busy: "busy",
  empty: "sent an empty answer",
  limit: "free limit reached",
  format: "answered in the wrong format",
  error: "failed",
};

function ago(at: number): string {
  const minutes = Math.round((Date.now() - at) / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  return hours < 24 ? `${hours} h ago` : `${Math.round(hours / 24)} d ago`;
}

export function ModelChecklist({ models, ai }: { models: ModelInfo[]; ai: AiState }) {
  const [filter, setFilter] = useState("");
  const [freeOnly, setFreeOnly] = useState(false);
  const results = readModelResults();
  const shown = new Set(shownModels(models, ai).map((m) => m.id));

  const list = useMemo(() => {
    const recommended = new Set([...RECOMMENDED_FREE, ...RECOMMENDED_PAID].map((r) => r.id));
    const all = [FREE_ROUTER, ...models.filter((m) => m.id !== FREE_ROUTER.id)];
    const q = filter.trim().toLowerCase();
    return all
      .filter((m) => (!freeOnly || m.free) && (!q || `${m.id} ${m.name}`.toLowerCase().includes(q)))
      .sort((a, b) => Number(recommended.has(b.id)) - Number(recommended.has(a.id)) || questionCost(a) - questionCost(b));
  }, [models, filter, freeOnly]);

  const toggle = (id: string, on: boolean) => {
    const next = new Set(shown);
    if (on) next.add(id);
    else if (id !== ai.model) next.delete(id);
    setShownModels([...next]);
  };

  return (
    <details className="model-checklist">
      <summary>Choose which models appear in the picker ({shown.size} shown)</summary>
      <p className="ai-credit">
        This is OpenRouter's current list, so new models show up here by themselves. Free models are shared by everyone and come and go; the
        note beside each one says how it did the last time you asked on this device.
      </p>
      <div className="model-checklist-tools">
        <label className="sr-only" htmlFor="model-filter">
          Search models
        </label>
        <input
          id="model-filter"
          className="field"
          type="search"
          placeholder="Search models"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
        <label className="model-checklist-free">
          <input type="checkbox" checked={freeOnly} onChange={(e) => setFreeOnly(e.target.checked)} /> Free only
        </label>
        <button type="button" className="btn btn-quiet btn-small" onClick={() => setShownModels(null)}>
          Reset to recommended
        </button>
      </div>
      <ul className="model-checklist-list">
        {list.map((m) => {
          const last = results[m.id];
          return (
            <li key={m.id}>
              <label>
                <input
                  type="checkbox"
                  checked={shown.has(m.id)}
                  disabled={m.id === ai.model}
                  onChange={(e) => toggle(m.id, e.target.checked)}
                />
                <span>
                  <strong>{m.name}</strong>
                  <span className="model-meta">
                    {m.free ? "free" : costPerQuestion(m)}
                    {m.structured ? "" : " · JSON only"}
                    {m.id === ai.model ? " · in use" : ""}
                    {last && (
                      <span className={last.ok ? "model-ok" : "model-bad"}>
                        {" "}
                        · {last.ok ? "worked" : (NOTE[last.note ?? ""] ?? "failed")} {ago(last.at)}
                      </span>
                    )}
                  </span>
                </span>
              </label>
            </li>
          );
        })}
        {!list.length && <li className="ai-credit">No models match.</li>}
      </ul>
    </details>
  );
}
