import { useEffect, useState, useRef } from "react";
import type { StageChoice } from "../engine/protocol.ts";
import type { BuildView } from "../data/types.ts";
import { useJourney } from "../state/journey.tsx";

/**
 * A guide with several stages (levelling trees, PoB loadouts) picks which one is the target.
 * PoB makes the stage active and the target reopens with it, like a paste (D29).
 */
export function StagePicker({ build, yourLevel }: { build: BuildView; yourLevel?: number }) {
  const j = useJourney();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const change = useRef<AbortController | null>(null);
  useEffect(() => () => change.current?.abort(), [build.code]);
  const stages = build.stages;
  if (!stages || !build.code) return null;

  // PoB loadouts when the guide has them; otherwise its passive trees.
  const options: { label: string; value: string; choice: StageChoice; active: boolean }[] = stages.loadouts.length
    ? stages.loadouts.map((name) => ({ label: name, value: `l:${name}`, choice: { loadout: name }, active: name === stages.activeTitle }))
    : stages.specs.map((s) => ({ label: s.title, value: `s:${s.id}`, choice: { spec: s.id }, active: s.id === stages.activeSpec }));
  if (options.length < 2) return null;
  const current = options.find((o) => o.active)?.value ?? options[0]!.value;

  const choose = async (value: string) => {
    const option = options.find((o) => o.value === value);
    if (!option || option.active) return;
    change.current?.abort();
    const request = new AbortController();
    change.current = request;
    setBusy(true);
    setError(null);
    try {
      const engine = await j.getEngine();
      const code = await engine.call("chooseStage", build.code!, option.choice);
      if (!request.signal.aborted) await j.importCode("target", code);
    } catch (err) {
      if (!request.signal.aborted) setError(err instanceof Error ? err.message : String(err));
    } finally {
      if (change.current === request) setBusy(false);
    }
  };

  return (
    <div className="stage-picker">
      <label htmlFor="stage-select">
        <strong>This guide has {options.length} stages.</strong> Compare with the one nearest your level{yourLevel ? ` (${yourLevel})` : ""}
        :
      </label>
      <select id="stage-select" className="field" value={current} disabled={busy} onChange={(e) => void choose(e.target.value)}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      {busy && <span className="stage-busy">Opening that stage…</span>}
      {error && <p className="together-error">{error}</p>}
    </div>
  );
}
