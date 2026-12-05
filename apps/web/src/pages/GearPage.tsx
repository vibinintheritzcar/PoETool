import { href } from "../app/router.ts";
import { HoverDetails } from "../components/PobTooltip.tsx";
import { pobSlot } from "../data/fromEngine.ts";
import { useJourney } from "../state/journey.tsx";
import { EmptyCharacter, NextToPlan } from "./EmptyCharacter.tsx";

export function GearPage() {
  const j = useJourney();
  const c = j.character;
  if (!c) return <EmptyCharacter />;

  const flagged = new Map<string, { index: number; id: string }>();
  j.steps.forEach((s, i) => {
    if (s.kind === "gear" && s.touches && !j.done.includes(s.id)) flagged.set(s.touches, { index: i + 1, id: s.id });
  });

  const differs = new Set((j.realDiff?.gear ?? []).map((g) => g.slot));

  return (
    <div className="page">
      <div className="pagehead">
        <h1>Gear</h1>
        <p className="lede">
          What you're wearing{c.source === "engine" ? ". Point at or tap an item for Path of Building's full details." : "."}{" "}
          {j.realDiff
            ? "Items that differ from your target are marked."
            : flagged.size
              ? "Items your upgrade plan replaces are highlighted."
              : ""}
        </p>
      </div>
      {c.gear ? (
        <ul className="gearlist">
          {c.gear.map((item) => {
            const flag = flagged.get(item.slot);
            const diff = differs.has(item.slot);
            return (
              <li key={item.slot}>
                <HoverDetails request={{ kind: "item", slot: pobSlot(item.slot) }} className={`item ${flag || diff ? "is-flagged" : ""}`}>
                  <p className="item-slot">
                    <span>{item.slot}</span>
                    {flag && (
                      <a href={href("plan", { step: flag.id })}>
                        <b>Replace in step {flag.index}</b>
                      </a>
                    )}
                    {diff && (
                      <a href={href("plan")}>
                        <b>Differs from your target</b>
                      </a>
                    )}
                  </p>
                  <p className={`item-name r-${item.rarity}`}>{item.name}</p>
                  {item.name !== item.base && <p className="item-base">{item.base}</p>}
                  <ul className="item-mods">
                    {item.mods.map((m, i) => (
                      <li key={i}>{m}</li>
                    ))}
                  </ul>
                </HoverDetails>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="empty">
          <h2>No gear to show</h2>
          <p>Path of Building couldn't list this build's items. The example character shows how this page works.</p>
        </div>
      )}
      <NextToPlan />
    </div>
  );
}
