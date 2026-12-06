import { href } from "../app/router.ts";
import { ItemCard } from "../components/ItemCard.tsx";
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
          What you're wearing{c.source === "engine" ? ", as Path of Building shows it." : "."}{" "}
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
            const label = (
              <>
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
              </>
            );
            return (
              <li key={item.slot}>
                <ItemCard
                  request={{ kind: "item", slot: pobSlot(item.slot) }}
                  rarity={item.rarity}
                  label={label}
                  flagged={!!(flag || diff)}
                  compareLabel="What this item gives you in Path of Building"
                  fallback={
                    <div className={`item ${flag || diff ? "is-flagged" : ""}`}>
                      <p className="item-slot">{label}</p>
                      <p className={`item-name r-${item.rarity}`}>{item.name}</p>
                      {item.name !== item.base && <p className="item-base">{item.base}</p>}
                      <ul className="item-mods">
                        {item.mods.map((m, i) => (
                          <li key={i}>{m}</li>
                        ))}
                      </ul>
                    </div>
                  }
                />
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="empty">
          <h2>No gear to show</h2>
          <p>Path of Building couldn't list this build's items.</p>
        </div>
      )}
      <NextToPlan />
    </div>
  );
}
