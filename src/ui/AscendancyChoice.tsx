import { nodeNeeds, pickedVariant, type AscendancyNode, type AscendancyTree } from "../ascendancies/data.ts";

/**
 * A node's choice (Master at Arms' Lessons in War: one of three skills) and what a style notable
 * waits on. Shown in the node details on the Ascendancies and Tree tabs.
 */
export function AscendancyChoice({
  tree,
  node,
  allocated,
  onPick,
}: {
  tree: AscendancyTree;
  node: AscendancyNode;
  allocated: ReadonlySet<number>;
  onPick: (variantId: number | undefined) => void;
}) {
  const needs = nodeNeeds(tree, node, allocated);
  if (node.variants?.length) {
    const taken = allocated.has(node.id);
    const picked = pickedVariant(node, allocated);
    return (
      <div className="asc-choice">
        <p className="asc-choice-label">{taken ? (picked ? "Your skill (change any time):" : "Pick a skill: each one opens its own notables.") : "Take it, then pick one skill: each opens its own notables."}</p>
        <div className="asc-choice-options" role="group" aria-label={`${node.name} choice`}>
          {node.variants.map((v) => (
            <button
              key={v.id}
              type="button"
              className="chip"
              aria-pressed={picked === v.id}
              disabled={!taken}
              onClick={() => onPick(picked === v.id ? undefined : v.id)}
            >
              {v.name}
            </button>
          ))}
        </div>
      </div>
    );
  }
  if (!needs) return null;
  return (
    <p className={`asc-choice-needs${needs.met ? " is-met" : ""}`}>
      {needs.met ? "Opened by " : "Needs "}
      <strong>{needs.names.join(" or ")}</strong>
      {needs.met ? "." : `: take ${needs.owner?.name ?? "its choice node"} and pick it there.`}
    </p>
  );
}
