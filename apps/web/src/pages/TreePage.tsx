import { useCallback, useMemo, useState } from "react";
import { href } from "../app/router.ts";
import { useJourney } from "../state/journey.tsx";
import { PassiveSearch } from "../tree/PassiveSearch.tsx";
import { TreeView, type TreeData } from "../tree/TreeView.tsx";

/** Shortest path of new passives from the allocated set to a target passive. */
function pathTo(data: TreeData, allocated: number[], target: number): number[] {
  const adj = new Map<number, number[]>();
  for (const [a, b] of data.links) {
    (adj.get(a) ?? adj.set(a, []).get(a)!).push(b);
    (adj.get(b) ?? adj.set(b, []).get(b)!).push(a);
  }
  const prev = new Map<number, number | null>();
  const queue = [...allocated];
  for (const id of allocated) prev.set(id, null);
  while (queue.length) {
    const cur = queue.shift()!;
    if (cur === target) break;
    for (const nb of adj.get(cur) ?? []) {
      if (!prev.has(nb)) {
        prev.set(nb, cur);
        queue.push(nb);
      }
    }
  }
  if (!prev.has(target)) return [];
  const path: number[] = [];
  for (let at: number | null | undefined = target; at != null && !allocated.includes(at); at = prev.get(at)) path.push(at);
  return path.reverse();
}

export function TreePage({ focus, guide = false }: { focus: number | null; guide?: boolean }) {
  const j = useJourney();
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<number | null>(null);
  const [data, setData] = useState<TreeData | null>(null);
  const onData = useCallback((d: TreeData) => setData(d), []);

  const displayed = guide ? j.target : j.character;
  const characterTreeVersion = displayed?.treeVersion;
  const matchesCatalog = !characterTreeVersion || characterTreeVersion === data?.version;
  const allocated = matchesCatalog ? (displayed?.allocated ?? null) : null;
  const passiveStep = guide
    ? undefined
    : j.steps.find((s) => s.kind === "passive" && (focus ? s.passiveTarget === focus : !j.done.includes(s.id)));
  const stepPath = useMemo(
    () => (data && allocated && passiveStep?.passiveTarget ? pathTo(data, allocated, passiveStep.passiveTarget) : []),
    [data, allocated, passiveStep?.passiveTarget],
  );
  // With a real target and no example step, highlight every passive the target has that you don't.
  const targetMissing = useMemo(() => {
    const missing = j.realDiff?.passives?.missing ?? [];
    if (!data || !matchesCatalog || !missing.length) return [];
    const onTree = new Set(data.nodes.map((n) => n.id));
    return missing.filter((id) => onTree.has(id));
  }, [data, j.realDiff, matchesCatalog]);
  const comparing = !guide && !stepPath.length && targetMissing.length > 0;
  const planned = comparing ? targetMissing : stepPath;
  const stepIndex = passiveStep ? j.steps.indexOf(passiveStep) + 1 : 0;
  const buildFocus = matchesCatalog ? (focus ?? (stepPath.length ? stepPath[stepPath.length - 1] : null)) : null;

  return (
    <div className="treepage">
      <div className="page">
        <TreeView
          allocated={allocated}
          planned={planned}
          focus={selected ?? buildFocus}
          plannedLabel={comparing ? "In your target build, not yours" : undefined}
          search={search}
          selectedSearchId={selected}
          onData={onData}
          pobTooltips={!guide && matchesCatalog && j.character?.source === "engine"}
        />
        <div className="tree-tools">
          <PassiveSearch
            search={search}
            onSearch={(value) => {
              setSearch(value);
              setSelected(null);
            }}
            allocated={allocated}
            selected={selected}
            onSelect={setSelected}
          />
          <p className="tree-legend">
            <span>
              <i className="dot dot-alloc" aria-hidden="true" /> Allocated
            </span>
            <span>
              <i className="dot dot-open" aria-hidden="true" /> Not allocated
            </span>
            {planned.length > 0 && (
              <span>
                <i className="dot dot-plan" aria-hidden="true" /> {comparing ? "In your target, not yours" : "Suggested by your plan"}
              </span>
            )}
          </p>
          {guide && (
            <p className="tree-plan">
              <strong>Target passive tree</strong>
              <a href={href("target")}>Back to the target</a>
            </p>
          )}
          {comparing && (
            <div className="tree-plan">
              <strong>
                {targetMissing.length} passives from {j.target?.name}
              </strong>
              <span>The highlighted passives are in your target build and not in yours. </span>
              <a href={href("plan")}>Back to the plan</a>
            </div>
          )}
          {passiveStep && stepPath.length > 0 && (
            <div className="tree-plan">
              <strong>
                Step {stepIndex}: {passiveStep.title}
              </strong>
              <span>The highlighted passives are the {stepPath.length} to take, in order from your tree. </span>
              <a href={href("plan", { step: passiveStep.id })}>Back to the plan</a>
            </div>
          )}
          {!j.character && (
            <div className="tree-plan" style={{ borderColor: "var(--line)" }}>
              <strong>No character open</strong>
              <span>Open your character to see your passives here. </span>
              <a href={href("start")}>Open your character</a>
            </div>
          )}
          {data && !matchesCatalog && (
            <p className="tree-plan">
              Your build uses tree {characterTreeVersion}. This view shows tree {data.version}. Open the build in Path of Building to see
              its allocations.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
