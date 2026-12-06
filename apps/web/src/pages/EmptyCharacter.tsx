import { href } from "../app/router.ts";
import { useJourney } from "../state/journey.tsx";

/** Shown on any page that needs a character before one is open. */
export function EmptyCharacter() {
  const j = useJourney();
  if (j.loading.character) {
    return (
      <div className="page">
        <div className="empty" role="status">
          <h2>Opening your character…</h2>
          <p>Path of Building's engine is calculating every stat. The first start takes a few seconds.</p>
        </div>
      </div>
    );
  }
  return (
    <div className="page">
      <div className="empty">
        <h2>Open your character first</h2>
        <p>Paste a Path of Building code to open your character.</p>
        <div style={{ display: "flex", gap: "var(--s2)", flexWrap: "wrap" }}>
          <a className="btn btn-primary" href={href("start")}>
            Open your character
          </a>
        </div>
      </div>
    </div>
  );
}

/** Closes the supporting views (gear, skills) with the journey's next step. */
export function NextToPlan() {
  return (
    <div className="next-step">
      <a className="btn btn-primary" href={href("plan")}>
        See my next upgrade
      </a>
    </div>
  );
}
