import { useEffect, useRef, useState, type FormEvent } from "react";
import { href } from "../app/router.ts";
import { rankPassives, type PassiveObjective } from "../data/passiveRanking.ts";
import { formatStat } from "../data/stats.ts";
import { useJourney } from "../state/journey.tsx";

export function PassiveSuggestions({ code }: { code: string }) {
  const { getEngine } = useJourney();
  const [objective, setObjective] = useState<PassiveObjective>("dps");
  const [budget, setBudget] = useState(3);
  const [result, setResult] = useState<Awaited<ReturnType<typeof rankPassives>> | null>(null);
  const [status, setStatus] = useState<"idle" | "busy" | "error">("idle");
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  async function measure(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setStatus("busy");
    setResult(null);
    try {
      const engine = await getEngine();
      const measured = await rankPassives(engine, code, objective, budget, controller.signal);
      if (!controller.signal.aborted) {
        setResult(measured);
        setStatus("idle");
      }
    } catch {
      if (!controller.signal.aborted) setStatus("error");
    }
  }

  return (
    <section className="plate profiles-stack" aria-labelledby="passive-suggestions-title">
      <h2 className="section-title" id="passive-suggestions-title">Find your next passive</h2>
      <p>Path of Building measures nearby notables on your imported build and ranks them by gain per point.</p>
      <form className="openbox-actions" onSubmit={measure}>
        <label>
          Goal{" "}
          <select className="field field-select" value={objective} disabled={status === "busy"} onChange={(event) => {
            setObjective(event.target.value === "toughness" ? "toughness" : "dps");
            setResult(null);
          }}>
            <option value="dps">More damage</option>
            <option value="toughness">More toughness</option>
          </select>
        </label>
        <label>
          Points to plan for{" "}
          <select className="field field-select" value={budget} disabled={status === "busy"} onChange={(event) => {
            setBudget(Number(event.target.value));
            setResult(null);
          }}>
            {[1, 2, 3, 4, 5, 6].map((points) => <option key={points} value={points}>{points}</option>)}
          </select>
        </label>
        <button className="btn btn-primary" type="submit" disabled={status === "busy"}>Measure passives</button>
      </form>
      {status === "busy" && <p role="status">Measuring passive changes…</p>}
      {status === "error" && <p className="field-error" role="alert">Couldn't measure passives for this build. Try again.</p>}
      {result && (
        <>
          <p role="status">
            {result.options.length > 0 ? `Measured ${result.measured} options.` : "No measured improvement within these points. Try another goal or point budget."}
            {result.failed > 0 ? ` ${result.failed} options couldn't be measured.` : ""}
          </p>
          {result.options.length > 0 && (
            <ol>
              {result.options.map((option) => (
                <li className="passive-choice" key={option.id}>
                  <div>
                    <strong>{option.name}</strong>
                    <p>{formatStat(objective, option.before)} → {formatStat(objective, option.after)} · {option.cost} {option.cost === 1 ? "point" : "points"}</p>
                  </div>
                  <a className="btn btn-small" href={href("tree", { focus: String(option.id) })}>Show on tree</a>
                </li>
              ))}
            </ol>
          )}
        </>
      )}
    </section>
  );
}
