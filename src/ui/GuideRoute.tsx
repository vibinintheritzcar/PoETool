// The guide's passive route on the Tree tab (D15): a level slider that shows the guide's tree at
// that level next to the player's, and the next passives to take in order.
import { useEffect, useMemo, useState } from "react";
import type { Tree } from "../build/compare.ts";
import { buildFromCode } from "../build/load.ts";
import { versionView, type Build } from "../build/pob.ts";
import { useBuildState } from "../build/store.ts";
import type { TreeGraph } from "../tree/graph.ts";
import { draftsFromBuild } from "../tree/import.ts";
import { ascendancyPointsAt, buildRoute, guideAt, routeSteps } from "../tree/route.ts";
import { patchLoadout, updateTreeState, type Loadout } from "../tree/store.ts";
import { cachedGoals, rankGoals } from "../tree/routeGoals.ts";
import { getKey } from "../ai/openrouter.ts";
import { HelpTip } from "./HelpTip.tsx";

export interface GuideRouteProps {
  graph: TreeGraph;
  raw: Tree;
  guide: Loadout;
  mine: ReadonlySet<number>;
  level?: number;
  onNext: (next: ReadonlyMap<number, number>) => void;
  onPick: (id: number) => void;
  onHide: () => void;
}

/** The Build tab's guide, decoded: only the version the player follows (Build tab's Version switch). */
export function useGuideBuild(): Build | undefined {
  const { guide, version } = useBuildState();
  const code = guide?.code;
  const [build, setBuild] = useState<{ code: string; build: Build }>();
  useEffect(() => {
    if (!code) return;
    let live = true;
    buildFromCode(code)
      .then((b) => live && setBuild({ code, build: b }))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [code]);
  return useMemo(() => (build && build.code === code ? versionView(build.build, version) : undefined), [build, code, version]);
}

export function GuideRoute({ graph, raw, guide, mine, level: charLevel, onNext, onPick, onHide }: GuideRouteProps) {
  const build = useGuideBuild();
  const code = useBuildState().guide?.code;
  // PoB guides: the AI's goal order for this guide, if it was asked before (routeGoals.ts).
  const [asked, setAsked] = useState<{ code: string; ids: number[] }>();
  const goals = useMemo(() => (code ? (asked?.code === code ? asked.ids : cachedGoals(code)) : undefined), [code, asked]);
  const [ranking, setRanking] = useState<string>();
  const rank = async () => {
    if (!code || !build) return;
    setRanking("Asking the AI which notables come first…");
    try {
      const { ids } = await rankGoals(code, build, graph);
      setAsked({ code, ids });
      setRanking(undefined);
    } catch (e) {
      setRanking(e instanceof Error ? e.message : "The AI couldn't order it. Try again.");
    }
  };
  const route = useMemo(() => (build ? buildRoute(build, graph, goals) : undefined), [build, graph, goals]);
  const [level, setLevel] = useState<number>();
  const shown = level ?? charLevel ?? build?.stages[build.activeStage]?.level ?? 30;
  const at = useMemo(() => (build && route ? guideAt(route, build, graph, shown, mine, { nextCount: 80 }) : undefined), [build, route, graph, shown, mine]);

  // The guide loadout follows the slider: its passives at this level, its stage's ascendancy.
  useEffect(() => {
    if (!build || !at) return;
    const draft = draftsFromBuild(build, raw, "Guide")[at.stage];
    const keep = new Set(at.nodes);
    const pick = <T,>(o: Record<string, T> | undefined) => {
      const out = Object.fromEntries(Object.entries(o ?? {}).filter(([k]) => keep.has(Number(k))));
      return Object.keys(out).length ? out : undefined;
    };
    const name = `Guide · level ${shown}`;
    if (guide.name === name && guide.nodes.length === at.nodes.length && guide.nodes.every((id, i) => id === at.nodes[i])) return;
    updateTreeState((s) =>
      patchLoadout(s, guide.id, {
        name,
        nodes: at.nodes,
        // The stage's ascendancy passives in the guide's order, as many as the trials give by then.
        ascNodes: (draft?.ascNodes ?? guide.ascNodes).slice(0, ascendancyPointsAt(shown)),
        sets: pick(draft?.sets),
        attrs: pick(draft?.attrs),
        jewels: pick(draft?.jewels),
      }),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [build, at, shown]);

  const steps = useMemo(() => (at ? routeSteps(graph, at.next) : []), [graph, at]);
  useEffect(() => {
    // Every passive of a step carries the step's number on the tree.
    onNext(new Map(steps.flatMap((st, i) => st.ids.map((id) => [id, i + 1] as const))));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [steps]);
  useEffect(() => () => onNext(new Map()), [onNext]);

  if (!build || !route || !at) {
    return (
      <div className="guide-route" role="region" aria-label="Guide route">
        <p className="muted">{routeHint(build)}</p>
      </div>
    );
  }
  const stage = build.stages[at.stage];
  return (
    <div className="guide-route" role="region" aria-label="Guide route">
      <div className="guide-route-row">
        <label htmlFor="guide-level" className="guide-route-label">
          Guide at level
        </label>
        <input
          id="guide-level"
          type="range"
          min={1}
          max={100}
          value={shown}
          onChange={(e) => setLevel(Number(e.target.value))}
          aria-valuetext={`Level ${shown}`}
        />
        <input
          type="number"
          className="guide-route-num"
          min={1}
          max={100}
          value={shown}
          aria-label="Guide level"
          onChange={(e) => {
            const v = Math.round(Number(e.target.value));
            if (v >= 1 && v <= 100) setLevel(v);
          }}
        />
        {charLevel && shown !== charLevel && (
          <button type="button" className="link" onClick={() => setLevel(charLevel)}>
            My level ({charLevel})
          </button>
        )}
        <span className="muted">
          {stage?.title ? `${stage.title} · ` : ""}
          {at.used} of about {at.points} points
        </span>
        <HelpTip
          label="About the guide's route"
          text={
            route.given
              ? "The order comes from the guide: the author took the passives in this order. Move the slider to see the guide's tree at any level; the numbered rings are your next passives. Points are about right: quest points are counted as the campaign gives them."
              : "This guide has no order (Path of Building keeps only what's taken at each stage), so the order is worked out: the shortest paths, heading for one notable or keystone at a time, nearest first. With your AI key you can let the AI rank which ones come first, from their stats, the main skill and how maxroll guides for the same ascendancy order theirs. Treat it as a suggestion."
          }
        />
        <button type="button" className="link guide-route-hide" onClick={onHide}>
          Hide the guide
        </button>
      </div>
      {steps.length ? (
        <ol className="guide-route-next" aria-label="Next passives">
          {steps.map((st, i) => {
            const node = graph.nodes.get(st.goal);
            const via = st.ids.length - 1;
            return (
              <li key={st.goal}>
                <button type="button" className="guide-route-step" onClick={() => onPick(st.goal)} title="Show it on the tree">
                  <b>{i + 1}</b> {node?.name ?? st.goal}
                  <span className="muted">
                    {" "}
                    · level {st.level}
                    {via > 0 ? ` · via ${via} passive${via === 1 ? "" : "s"}` : ""}
                  </span>
                </button>
              </li>
            );
          })}
          {!route.given && (
            <li className="guide-route-guess">
              {goals ? (
                <span className="muted">order: shortest paths, goals ranked by the AI</span>
              ) : ranking ? (
                <span className="muted">{ranking}</span>
              ) : getKey() ? (
                <button type="button" className="link" onClick={rank} title="Once per guide, with your OpenRouter key; it also looks at maxroll guides for the same ascendancy">
                  Let the AI order the goals
                </button>
              ) : (
                <span className="muted">order worked out (nearest first)</span>
              )}
            </li>
          )}
        </ol>
      ) : (
        <p className="muted guide-route-done">You have every passive the guide takes.</p>
      )}
    </div>
  );
}

function routeHint(build: Build | undefined): string {
  return build ? "Reading the guide's route…" : "Loading your guide from the Build tab…";
}
