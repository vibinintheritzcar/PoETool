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
        <p>Everything here is about your character, so start by opening it. You can also look around with the example.</p>
        <div style={{ display: "flex", gap: "var(--s2)", flexWrap: "wrap" }}>
          <a className="btn btn-primary" href={href("start")}>
            Open your character
          </a>
          <button
            className="btn"
            onClick={() => {
              j.loadExample("character");
              j.loadExample("target");
            }}
          >
            Use the example
          </button>
        </div>
      </div>
    </div>
  );
}

/** Closes the supporting views (gear, skills) with the journey's next step. */
export function NextToPlan() {
  const j = useJourney();
  return (
    <div className="next-step" style={{ maxWidth: 640 }}>
      <p>
        <strong>{j.target ? "Next: your upgrade plan" : "Next: pick a build to aim for"}</strong>
        <span>{j.target ? `What ${j.target.name} has that you don't, and where to start.` : "Paste a guide's build and see how far away it is."}</span>
      </p>
      <a className="btn btn-primary" href={href(j.target ? "plan" : "target")}>
        {j.target ? "See the plan" : "Choose a target"}
      </a>
    </div>
  );
}
