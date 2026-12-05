import { CircleAlert } from "lucide-react";
import { href } from "../app/router.ts";
import { SLOT_NAMES } from "../data/fromEngine.ts";
import type { BuildView } from "../data/types.ts";
import { useJourney } from "../state/journey.tsx";

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * Says what a build has that this PoB version doesn't know yet (newer game content, such as 1.0's
 * before PoB updates). PoB leaves those out without an error, so the numbers don't include them.
 */
export function NewerContentNote({ build, whose }: { build: BuildView; whose: "Your character" | "Your target" | "This build" }) {
  const newer = build.newer;
  if (!newer) return null;
  return (
    <section className="newer-note" aria-labelledby={`newer-${build.id}`}>
      <CircleAlert aria-hidden="true" />
      <div>
        <h2 className="newer-note-title" id={`newer-${build.id}`}>
          {whose} has things Path of Building {__POB_VERSION__} doesn't know yet
        </h2>
        <p>Path of Building leaves them out, so the numbers here don't include them:</p>
        <ul>
          {newer.items.map((item) => (
            <li key={`${item.slot}-${item.name}`}>
              <strong>{SLOT_NAMES[item.slot] ?? item.slot}:</strong> {item.name}
            </li>
          ))}
          {newer.gems.length > 0 && (
            <li>
              <strong>{newer.gems.length === 1 ? "Gem" : "Gems"}:</strong> {newer.gems.join(", ")}
            </li>
          )}
          {newer.passives > 0 && (
            <li>
              <strong>Passive tree:</strong> {plural(newer.passives, "passive", "passives")}
            </li>
          )}
        </ul>
        <p>This happens right after a game update. POETool updates the same day Path of Building does.</p>
      </div>
    </section>
  );
}

/** A small flag in the journey header, so the gear, skills and tree pages say it too. */
export function NewerContentTag() {
  const j = useJourney();
  const role = j.character?.newer ? "character" : j.target?.newer ? "target" : null;
  if (!role) return null;
  return (
    <a
      className="example-tag"
      href={href(role)}
      title={`Some of ${role === "character" ? "your character" : "the target build"} is newer than Path of Building ${__POB_VERSION__}, so the numbers leave it out.`}
    >
      <CircleAlert aria-hidden="true" />
      Not all in PoB yet
    </a>
  );
}
