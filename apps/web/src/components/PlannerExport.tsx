import { Download } from "lucide-react";
import { useState } from "react";
import { href } from "../app/router.ts";
import type { BuildView } from "../data/types.ts";
import { useJourney } from "../state/journey.tsx";

/** A file name the game's folder accepts: letters, digits, spaces and dashes. */
const fileName = (name: string) => `${name.replace(/[^\w -]+/g, "").trim() || "build"}.build`;

/**
 * Downloads a build as a file for the game's own Build Planner (GGG's documented *.build format),
 * so a player can follow its gems and gear in the game. Passives aren't included (D28).
 */
export function PlannerExport({ build }: { build: BuildView }) {
  const j = useJourney();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!build.code) return null;

  const download = async () => {
    setBusy(true);
    setError(null);
    try {
      const engine = await j.getEngine();
      const json = await engine.call("plannerBuild", build.code!, { name: build.name });
      const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName(build.name);
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="planner-export" aria-labelledby="planner-title">
      <h2 className="section-title" id="planner-title">
        Follow it in the game
      </h2>
      <p className="section-lede">
        The game's Build Planner can show this build's skills, supports and gear while you play. Put the file in{" "}
        <code>Documents/My Games/Path of Exile 2/BuildPlanner</code>, then restart the game. The passive tree isn't included: follow it on
        the <a href={href("tree", { build: "target" })}>target passive tree</a>.
      </p>
      <button className="btn" onClick={download} disabled={busy}>
        <Download aria-hidden="true" />
        {busy ? "Preparing…" : "Download for the Build Planner"}
      </button>
      {error && <p className="together-error">Path of Building couldn't export it: {error}</p>}
    </section>
  );
}
