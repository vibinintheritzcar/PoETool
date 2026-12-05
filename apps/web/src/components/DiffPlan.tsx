import { Gem, Network, Shirt } from "lucide-react";
import { href } from "../app/router.ts";
import { diffIsEmpty, type GearChange, type RealDiff } from "../data/diff.ts";
import { pobSlot } from "../data/fromEngine.ts";
import { gearStepId } from "../data/ranking.ts";
import { useJourney } from "../state/journey.tsx";
import type { BuildView } from "../data/types.ts";
import { useTreeData } from "../tree/treeData.ts";

const list = (items: string[]) =>
  items.length <= 1 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;

const GEAR_ORDER: Record<GearChange["kind"], number> = { unique: 0, empty: 1, mods: 2 };

function GearRow({ change }: { change: GearChange }) {
  const { slot, yours, theirs, kind, lacking, extra, rolls } = change;
  // The ranked plan's measured step for this slot, when it has one.
  const steps = useJourney().steps;
  const step = steps.find((s) => s.id === gearStepId(pobSlot(slot)));
  return (
    <li className="diffrow">
      <p className="diffrow-title">{slot}</p>
      {kind === "unique" && (
        <p className="diffrow-text">
          Wear the unique <span className="r-unique">{theirs.name}</span> instead of your{" "}
          <span className={`r-${yours!.rarity}`}>{yours!.name}</span>, like your target.
        </p>
      )}
      {kind === "mods" && yours?.rarity === "unique" && theirs.rarity !== "unique" && (
        <p className="diffrow-text">
          You wear the unique <span className="r-unique">{yours.name}</span>. Your target uses a {theirs.rarity} {theirs.base} here, with
          the mods below.
        </p>
      )}
      {step && (
        <a className="btn btn-small" href={href("plan", { step: step.id })}>
          See it measured
        </a>
      )}
      {kind === "empty" && (
        <p className="diffrow-text">
          Nothing equipped. Your target has <span className={`r-${theirs.rarity}`}>{theirs.name}</span> ({theirs.base}).
        </p>
      )}
      {kind === "mods" && yours && yours.rarity !== "unique" && (yours.base !== theirs.base || yours.rarity !== theirs.rarity) && (
        <p className="diffrow-text">
          Your item: {yours.rarity} {yours.base}. Target item: {theirs.rarity} {theirs.base}.
        </p>
      )}
      {rolls.length > 0 && (
        <div className="parts parts-inline">
          <p className="parts-title">Different rolls</p>
          <ul className="part-lines">
            {rolls.map((roll) => (
              <li key={roll.theirs}>
                You: {roll.yours} · Target: {roll.theirs}
              </li>
            ))}
          </ul>
        </div>
      )}
      {extra.length > 0 && (
        <div className="parts parts-inline">
          <p className="parts-title">Only on your item</p>
          <ul className="part-lines">
            {extra.map((mod, index) => (
              <li key={index}>{mod}</li>
            ))}
          </ul>
        </div>
      )}
      {lacking.length > 0 && (
        <div className="parts parts-inline">
          <p className="parts-title">Only on the target item</p>
          <ul className="part-lines">
            {lacking.map((m, i) => (
              <li key={i}>{m}</li>
            ))}
          </ul>
        </div>
      )}
    </li>
  );
}

/** Part-by-part differences between your character and a real target build. */
export function DiffPlan({ diff, you, target }: { diff: RealDiff; you: BuildView; target: BuildView }) {
  const missing = diff.passives?.missing ?? [];
  const catalog = useTreeData(missing.length > 0);
  const tree = !you.treeVersion || you.treeVersion === catalog?.version ? catalog : null;
  const byId = tree ? new Map(tree.nodes.map((n) => [n.id, n])) : null;
  // Main-tree passives cost passive points; ascendancy passives come from trials, so they're listed apart.
  const known = byId ? missing.map((id) => byId.get(id)).filter((n) => n !== undefined) : [];
  const onTree = known.filter((n) => !n.a);
  const ascendancy = known.filter((n) => n.a && (n.k === "notable" || n.k === "keystone"));
  const sameAscendancy = !!you.ascendancy && you.ascendancy === target.ascendancy;
  const named = onTree
    .filter((n) => n.k === "notable" || n.k === "keystone")
    .sort((a, b) => (a.k === b.k ? a.n.localeCompare(b.n) : a.k === "keystone" ? -1 : 1));
  const extraIds = diff.passives?.extra ?? [];
  const extra = byId ? extraIds.filter((id) => byId.get(id) && !byId.get(id)!.a).length : extraIds.length;
  const gear = [...diff.gear].sort((a, b) => GEAR_ORDER[a.kind] - GEAR_ORDER[b.kind]);

  if (diffIsEmpty(diff)) {
    return (
      <div className="empty" style={{ paddingTop: "var(--s4)" }}>
        <h2>No differences found</h2>
        <p>POETool compared the target's equipped slots, skill and support names, and allocated passives.</p>
      </div>
    );
  }

  return (
    <div className="diffplan">
      <p className="section-lede">Compare the skill gems, passives and gear that POETool could read from both builds.</p>
      {!diff.gearCompared && <p className="inline-note">Gear comparison is unavailable for this pair.</p>}
      {diff.treeVersionMismatch && (
        <p className="inline-note">Open both builds with the same passive tree version in Path of Building to compare their passives.</p>
      )}
      {!diff.treeVersionMismatch && !diff.passives && <p className="inline-note">Passive comparison is unavailable for this pair.</p>}

      {diff.skills.length > 0 && (
        <section className="plate diffgroup" aria-labelledby="dg-gems">
          <h3 id="dg-gems">
            <Gem aria-hidden="true" strokeWidth={1.75} />
            Skill gems
            <span className="diffgroup-count">
              {diff.skills.length} {diff.skills.length === 1 ? "change" : "changes"}
            </span>
          </h3>
          <ul className="difflist">
            {diff.skills.map((c) => (
              <li key={c.skill} className="diffrow">
                <p className="diffrow-title">
                  {c.kind === "missing" ? `Add ${c.skill}` : `Change the supports on ${c.skill}`}
                  {c.main && <span className="tag">Main skill</span>}
                </p>
                {c.kind === "missing" ? (
                  <p className="diffrow-text">
                    Your target uses {c.skill}
                    {c.add.length ? ` with ${list(c.add)}` : ""}. You don't have it yet.
                  </p>
                ) : (
                  <ul className="swaplist">
                    {c.add.map((s) => (
                      <li key={`+${s}`} className="is-add">
                        Add {s}
                      </li>
                    ))}
                    {c.remove.map((s) => (
                      <li key={`-${s}`} className="is-remove">
                        Take out {s}
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
          <a className="btn btn-small" href={href("skills")}>
            Open your skills
          </a>
        </section>
      )}

      {(onTree.length > 0 || ascendancy.length > 0) && (
        <section className="plate diffgroup" aria-labelledby="dg-tree">
          <h3 id="dg-tree">
            <Network aria-hidden="true" strokeWidth={1.75} />
            Passive tree
            <span className="diffgroup-count">
              {onTree.length > 0
                ? `${onTree.length} ${onTree.length === 1 ? "passive" : "passives"} to add`
                : `${ascendancy.length} ascendancy`}
            </span>
          </h3>
          {onTree.length > 0 && (
            <p className="diffrow-text">
              Your target has {onTree.length} passives you don't
              {named.length ? ", including these notables and keystones:" : "."}
            </p>
          )}
          {named.length > 0 && (
            <ul className="namelist">
              {named.slice(0, 12).map((n) => (
                <li key={n.id} className={n.k === "keystone" ? "is-keystone" : ""}>
                  {n.n}
                </li>
              ))}
              {named.length > 12 && <li className="more">and {named.length - 12} more</li>}
            </ul>
          )}
          {ascendancy.length > 0 && sameAscendancy && (
            <>
              <p className="diffrow-text">Ascendancy passives your target takes and you don't (from the trials, not passive points):</p>
              <ul className="namelist">
                {ascendancy.map((n) => (
                  <li key={n.id}>{n.n}</li>
                ))}
              </ul>
            </>
          )}
          {ascendancy.length > 0 && !sameAscendancy && (
            <p className="diff-note">
              Your target is a {target.ascendancy ?? target.className} and you're a {you.ascendancy ?? you.className}, so its ascendancy
              passives don't carry over.
            </p>
          )}
          {extra > 0 && (
            <p className="diff-note">
              You also have {extra} {extra === 1 ? "passive" : "passives"} your target doesn't. Refunding passives costs gold, so add the
              missing ones first.
            </p>
          )}
          {onTree.length > 0 && (
            <a className="btn btn-primary" href={href("tree")}>
              <Network aria-hidden="true" />
              Show them on the tree
            </a>
          )}
        </section>
      )}

      {gear.length > 0 && (
        <section className="plate diffgroup" aria-labelledby="dg-gear">
          <h3 id="dg-gear">
            <Shirt aria-hidden="true" strokeWidth={1.75} />
            Gear
            <span className="diffgroup-count">
              {gear.length} {gear.length === 1 ? "slot" : "slots"}
            </span>
          </h3>
          <ul className="difflist">
            {gear.map((c) => (
              <GearRow key={c.slot} change={c} />
            ))}
          </ul>
          <a className="btn btn-small" href={href("gear")}>
            Open your gear
          </a>
        </section>
      )}
    </div>
  );
}
