import { Check, GitBranch, Link2, MessageCircleQuestion, RotateCcw, Sparkles } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  ascendancySlug,
  findAscendancy,
  findAscendancyBySlug,
  formatPatch,
  groupByClass,
  loadAscendancies,
  nodeNeeds,
  pickVariant,
  pointsSpent,
  slugFromHash,
  toggleAscendancyNode,
  type AscendancyData,
  type AscendancyNode,
  type AscendancyTree,
} from "../ascendancies/data.ts";
import { useCharacter } from "../character/store.ts";
import { loadTreeArt, type TreeArt } from "../tree/art.ts";
import { AscendancyChoice } from "./AscendancyChoice.tsx";
import { sendToChat } from "./Chat.tsx";
import { loadPlans, PLANS_EVENT, updatePlans } from "../ascendancies/plans.ts";

const MAX_POINTS = 8;
function pickDefault(data: AscendancyData, charAsc?: string): string {
  const fromHash = findAscendancyBySlug(data.ascendancies, slugFromHash(window.location.hash));
  if (fromHash) return fromHash.name;
  if (charAsc) {
    const match = findAscendancy(data.ascendancies, charAsc);
    if (match) return match.name;
  }
  const firstNew = data.ascendancies.find((a) => a.isNew);
  if (firstNew) return firstNew.name;
  const firstChanged = data.ascendancies.find((a) => a.changedNotables > 0);
  return firstChanged?.name ?? data.ascendancies[0]?.name ?? "";
}

function NodeInspector({
  node,
  patch,
  prevPatch,
  tree,
  allocated,
  onPick,
}: {
  node?: AscendancyNode;
  patch: string;
  prevPatch?: string;
  tree: AscendancyTree;
  allocated: ReadonlySet<number>;
  onPick: (nodeId: number, variantId: number | undefined) => void;
}) {
  if (!node) {
    return (
      <div className="asc-inspector asc-inspector-empty">
        <p className="muted">Hover or click any node on the tree to inspect its stats and patch changes.</p>
      </div>
    );
  }

  return (
    <div className="asc-inspector">
      <div className="asc-inspector-head">
        <h3 className="asc-node-title">{node.name}</h3>
        <div className="asc-badges">
          <span className="tag">{node.kind === "x" ? "Start" : node.kind === "n" ? "Notable" : "Small"}</span>
          {node.change === "new" && <span className="tag tag-gold">New in {patch}</span>}
          {node.change === "reworked" && <span className="tag tag-gold">Reworked in {patch}</span>}
        </div>
      </div>

      {node.stats.length > 0 ? (
        <ul className="asc-stats">
          {node.stats.map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ul>
      ) : (
        <p className="muted asc-stats-empty">Ascendancy starting node (free).</p>
      )}

      <AscendancyChoice tree={tree} node={node} allocated={allocated} onPick={(v) => onPick(node.id, v)} />

      {node.change === "reworked" && node.prevStats && node.prevStats.length > 0 && (
        <div className="asc-prev">
          <span className="asc-prev-label">Previously ({prevPatch || "prior patch"})</span>
          <ul className="asc-prev-stats">
            {node.prevStats.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** A notable's icon cut from the passive tree's atlas (RePoE has no ascendancy icons), as a data URL. */
const iconCache = new Map<string, string>();
function notableIcon(art: TreeArt, id: number): string | undefined {
  const cell = art.map.icons[String(id)];
  if (cell === undefined) return undefined;
  const key = `${art.map.version}:${id}`;
  let url = iconCache.get(key);
  if (!url) {
    const size = art.map.cell;
    const c = document.createElement("canvas");
    c.width = c.height = size;
    c.getContext("2d")!.drawImage(art.lit, (cell % art.map.cols) * size, Math.floor(cell / art.map.cols) * size, size, size, 0, 0, size, size);
    url = c.toDataURL("image/png");
    iconCache.set(key, url);
  }
  return url;
}

function TreeCanvas({
  tree,
  allocated,
  selectedId,
  onHover,
  onClickNode,
}: {
  tree: AscendancyTree;
  allocated: ReadonlySet<number>;
  selectedId?: number;
  onHover: (id: number | undefined) => void;
  onClickNode: (id: number) => void;
}) {
  const byId = useMemo(() => new Map(tree.nodes.map((n) => [n.id, n])), [tree]);
  const [art, setArt] = useState<TreeArt>();
  useEffect(() => {
    let live = true;
    loadTreeArt().then((a) => live && setArt(a), () => {});
    return () => {
      live = false;
    };
  }, []);

  // Deduplicate undirected edges so each connection renders once.
  const edges = useMemo(() => {
    const out: [AscendancyNode, AscendancyNode][] = [];
    const seen = new Set<string>();
    for (const a of tree.nodes) {
      for (const to of a.links) {
        const key = a.id < to ? `${a.id}-${to}` : `${to}-${a.id}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const b = byId.get(to);
        if (b) out.push([a, b]);
      }
    }
    return out;
  }, [tree, byId]);

  return (
    <div className="asc-canvas-wrap">
      <svg className="asc-svg" viewBox="-40 -25 1080 1050" role="img" aria-label={`${tree.name} ascendancy passive tree`}>
        <defs>
          <clipPath id="asc-notable-clip">
            <circle r="24" />
          </clipPath>
        </defs>
        <g className="asc-edges">
          {edges.map(([a, b]) => {
            const active = allocated.has(a.id) && allocated.has(b.id);
            return (
              <line
                key={`${a.id}-${b.id}`}
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                className={active ? "asc-edge asc-edge-on" : "asc-edge"}
              />
            );
          })}
        </g>

        <g className="asc-nodes">
          {tree.nodes.map((n) => {
            const isStart = n.kind === "x";
            const isNotable = n.kind === "n";
            const isOn = isStart || allocated.has(n.id);
            const isSelected = selectedId === n.id;
            const r = isStart ? 30 : isNotable ? 28 : 16;
            const iconSrc = isNotable && art ? notableIcon(art, n.id) : undefined;
            const showIcon = Boolean(iconSrc);

            return (
              <g
                key={n.id}
                transform={`translate(${n.x}, ${n.y})`}
                className={`asc-node asc-node-${n.kind}${isOn ? " asc-node-on" : ""}${isSelected ? " asc-node-sel" : ""}${n.change ? ` asc-node-${n.change}` : ""}`}
                role="button"
                tabIndex={0}
                aria-label={`${n.name}${isNotable ? " (notable)" : ""}${isOn && !isStart ? ", allocated" : ""}`}
                aria-pressed={isStart ? undefined : isOn}
                onMouseEnter={() => onHover(n.id)}
                onMouseLeave={() => onHover(undefined)}
                onFocus={() => onHover(n.id)}
                onClick={() => onClickNode(n.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onClickNode(n.id);
                  }
                }}
              >
                <title>{`${n.name}\n${n.stats.join("\n")}`}</title>
                {isSelected && <circle r={r + 8} className="asc-ring-sel" />}
                {isStart ? (
                  <rect x={-22} y={-22} width={44} height={44} rx={4} transform="rotate(45)" className="asc-shape" />
                ) : (
                  <circle r={r} className="asc-shape" />
                )}
                {showIcon && (
                  <image
                    href={iconSrc}
                    x={-24}
                    y={-24}
                    width={48}
                    height={48}
                    clipPath="url(#asc-notable-clip)"
                    preserveAspectRatio="xMidYMid slice"
                    className={isOn ? "asc-node-img asc-node-img-on" : "asc-node-img"}
                  />
                )}
                {isNotable && <circle r={r - 3} className="asc-inner-ring" />}
                {n.change && <circle cx={r - 3} cy={-(r - 3)} r={7} className={`asc-dot asc-dot-${n.change}`} />}
                {(isNotable || isStart) && (
                  <text y={isStart ? -(r + 12) : r + 21} textAnchor="middle" className="asc-label">
                    {n.name.length > 20 ? `${n.name.slice(0, 18)}…` : n.name}
                  </text>
                )}
              </g>
            );
          })}
        </g>
      </svg>
    </div>
  );
}

/** Browse every PoE2 ascendancy tree, inspect what changed since the last patch, and plan an 8-point path. */
export function AscendanciesPanel() {
  const char = useCharacter();
  const [data, setData] = useState<AscendancyData>();
  const [error, setError] = useState<string>();
  const [onlyChanged, setOnlyChanged] = useState(false);
  const [selectedName, setSelectedName] = useState<string>("");
  const [hoveredId, setHoveredId] = useState<number>();
  const [focusedId, setFocusedId] = useState<number>();
  const [plans, setPlans] = useState<Record<string, number[]>>(loadPlans);
  const [copied, setCopied] = useState(false);

  // Plans saved elsewhere (a sync link, the overlay bridge, another tab) show here at once, and
  // every change below starts from what's saved, so this tab never saves an old copy over them.
  useEffect(() => {
    const reload = (e: Event) => {
      if (e instanceof StorageEvent && e.key !== null && e.key !== "ec.ascendancies") return;
      setPlans(loadPlans());
    };
    window.addEventListener(PLANS_EVENT, reload);
    window.addEventListener("storage", reload);
    return () => {
      window.removeEventListener(PLANS_EVENT, reload);
      window.removeEventListener("storage", reload);
    };
  }, []);
  const setPlan = (name: string, ids: number[]) => setPlans(updatePlans((saved) => ({ ...saved, [name]: ids })));

  useEffect(() => {
    if (!data) return;
    const onHash = () => {
      const hit = findAscendancyBySlug(data.ascendancies, slugFromHash(window.location.hash));
      if (hit) setSelectedName(hit.name);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, [data]);

  useEffect(() => {
    loadAscendancies()
      .then((d) => {
        setData(d);
        setSelectedName((prev) => prev || pickDefault(d, char.ascendancy));
      })
      .catch((e: Error) => setError(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const visibleTrees = useMemo(() => {
    if (!data) return [];
    return onlyChanged ? data.ascendancies.filter((a) => a.isNew || a.changedNotables > 0) : data.ascendancies;
  }, [data, onlyChanged]);

  const groups = useMemo(() => groupByClass(visibleTrees), [visibleTrees]);

  const activeTree = useMemo(() => {
    if (!data) return undefined;
    return data.ascendancies.find((a) => a.name === selectedName) ?? visibleTrees[0] ?? data.ascendancies[0];
  }, [data, selectedName, visibleTrees]);

  const allocated = useMemo(() => {
    if (!activeTree) return new Set<number>();
    const startId = activeTree.nodes.find((n) => n.kind === "x")?.id;
    const saved = plans[activeTree.name] ?? [];
    const set = new Set<number>(saved);
    if (startId !== undefined) set.add(startId);
    return set;
  }, [activeTree, plans]);

  if (error) {
    return (
      <section className="pane">
        <div className="pane-head">
          <h2 className="pane-title">
            <GitBranch aria-hidden="true" />
            Ascendancies
          </h2>
        </div>
        <div className="pane-body">
          <p className="error">{error}</p>
        </div>
      </section>
    );
  }

  if (!data || !activeTree) {
    return (
      <section className="pane">
        <div className="pane-head">
          <h2 className="pane-title">
            <GitBranch aria-hidden="true" />
            Ascendancies
          </h2>
        </div>
        <div className="pane-body">
          <p className="muted">Loading ascendancy trees…</p>
        </div>
      </section>
    );
  }

  const patch = formatPatch(data.version);
  const prevPatch = formatPatch(data.prevVersion);
  const changedCount = data.ascendancies.filter((a) => a.isNew || a.changedNotables > 0).length;
  const spent = pointsSpent(activeTree, allocated);

  const notables = activeTree.nodes
    .filter((n) => n.kind === "n")
    .sort((a, b) => Number(Boolean(b.change)) - Number(Boolean(a.change)) || a.name.localeCompare(b.name));

  const inspectId = hoveredId ?? focusedId ?? notables.find((n) => n.change)?.id ?? notables[0]?.id;
  const inspected = activeTree.nodes.find((n) => n.id === inspectId);

  function selectAscendancy(name: string) {
    setSelectedName(name);
    setHoveredId(undefined);
    setFocusedId(undefined);
    setCopied(false);
    window.history.replaceState(null, "", `#/ascendancies/${ascendancySlug(name)}`);
  }

  function copyShareLink() {
    if (!activeTree) return;
    const url = `${window.location.origin}${window.location.pathname}#/ascendancies/${ascendancySlug(activeTree.name)}`;
    navigator.clipboard?.writeText(url).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }).catch(() => {});
  }

  function clickNode(id: number) {
    if (!activeTree) return;
    setFocusedId(id);
    const next = toggleAscendancyNode(activeTree, allocated, id, MAX_POINTS);
    setPlan(activeTree.name, [...next]);
  }

  function pickChoice(nodeId: number, variantId: number | undefined) {
    if (!activeTree) return;
    const next = pickVariant(activeTree, allocated, nodeId, variantId);
    setPlan(activeTree.name, [...next]);
  }

  function resetPlan() {
    if (!activeTree) return;
    setPlan(activeTree.name, []);
  }

  return (
    <div className="asc-page">
      <section className="pane asc-picker" aria-labelledby="asc-picker-title">
        <div className="pane-head">
          <div>
            <h2 className="pane-title" id="asc-picker-title">
              <GitBranch aria-hidden="true" />
              Ascendancy trees
            </h2>
            <p className="pane-sub">
              Patch {patch}
              {prevPatch ? ` · ${changedCount} new or reworked vs ${prevPatch}` : ""}
            </p>
          </div>
          <div className="pane-tools">
            <button
              type="button"
              className={`btn btn-sm${!onlyChanged ? " btn-primary" : ""}`}
              onClick={() => setOnlyChanged(false)}
              aria-pressed={!onlyChanged}
            >
              All ({data.ascendancies.length})
            </button>
            {prevPatch && (
              <button
                type="button"
                className={`btn btn-sm${onlyChanged ? " btn-primary" : ""}`}
                onClick={() => setOnlyChanged(true)}
                aria-pressed={onlyChanged}
              >
                Updated in {patch} ({changedCount})
              </button>
            )}
          </div>
        </div>

        <div className="pane-body asc-classes">
          {groups.map(({ className, trees }) => (
            <div key={className} className="asc-class-row">
              <span className="asc-class-name">{className}</span>
              <div className="asc-class-list">
                {trees.map((t) => {
                  const isActive = t.name === activeTree.name;
                  return (
                    <button
                      key={t.name}
                      type="button"
                      className={`asc-pill${isActive ? " asc-pill-active" : ""}`}
                      onClick={() => selectAscendancy(t.name)}
                      aria-pressed={isActive}
                    >
                      <span>{t.name}</span>
                      {t.isNew ? (
                        <span className="asc-pill-badge">New</span>
                      ) : t.changedNotables > 0 ? (
                        <span className="asc-pill-count" title={`${t.changedNotables} ${t.changedNotables === 1 ? "notable" : "notables"} updated in ${patch}`}>
                          {t.changedNotables}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </section>

      <div className="asc-grid">
        <section className="pane asc-tree-pane" aria-labelledby="asc-active-title">
          <div className="pane-head">
            <div>
              <h2 className="pane-title" id="asc-active-title">
                <Sparkles aria-hidden="true" />
                {activeTree.name}
              </h2>
              <p className="pane-sub">
                {activeTree.className} · {spent} / {MAX_POINTS} points
                {activeTree.isNew ? ` · New in ${patch}` : activeTree.changedNotables > 0 ? ` · ${activeTree.changedNotables} updated` : ""}
              </p>
            </div>
            <div className="pane-tools">
              {spent > 0 && (
                <button type="button" className="btn btn-sm" onClick={resetPlan}>
                  <RotateCcw size={14} aria-hidden="true" />
                  Reset
                </button>
              )}
              <button type="button" className="btn btn-sm" onClick={copyShareLink} title="Copy link to this ascendancy">
                {copied ? <Check size={14} aria-hidden="true" /> : <Link2 size={14} aria-hidden="true" />}
                {copied ? "Copied" : "Link"}
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() =>
                  sendToChat(
                    `Summarize ${activeTree.name} in patch ${patch}: what are its best notables, what changed from ${prevPatch || "before"}, and what builds suit it?`,
                  )
                }
              >
                <MessageCircleQuestion size={14} aria-hidden="true" />
                Ask AI
              </button>
            </div>
          </div>

          <div className="pane-body">
            <TreeCanvas
              tree={activeTree}
              allocated={allocated}
              selectedId={inspectId}
              onHover={setHoveredId}
              onClickNode={clickNode}
            />
            <div className="asc-legend">
              <span>
                <i className="asc-swatch asc-swatch-on" /> Allocated
              </span>
              <span>
                <i className="asc-swatch asc-swatch-reworked" /> Reworked in {patch}
              </span>
              <span>
                <i className="asc-swatch asc-swatch-new" /> New in {patch}
              </span>
              <span className="asc-legend-hint">Click any node to allocate its path (max 8 pts)</span>
            </div>
          </div>
        </section>

        <section className="pane asc-detail-pane" aria-labelledby="asc-notables-title">
          <div className="pane-head">
            <div>
              <h2 className="pane-title" id="asc-notables-title">
                Notables &amp; changes
              </h2>
              <p className="pane-sub">{notables.length} notables</p>
            </div>
          </div>

          <div className="pane-body asc-detail-body">
            <NodeInspector node={inspected} patch={patch} prevPatch={prevPatch} tree={activeTree} allocated={allocated} onPick={pickChoice} />

            <div className="asc-notable-list">
              {notables.map((n) => {
                const isOn = allocated.has(n.id);
                const isSel = inspectId === n.id;
                return (
                  <button
                    key={n.id}
                    type="button"
                    className={`row-card asc-notable-card${isOn ? " row-card-next" : ""}${isSel ? " asc-notable-sel" : ""}`}
                    onMouseEnter={() => setHoveredId(n.id)}
                    onMouseLeave={() => setHoveredId(undefined)}
                    onClick={() => clickNode(n.id)}
                  >
                    <div className="asc-notable-top">
                      <strong>{n.name}</strong>
                      <div className="asc-badges">
                        {n.change === "new" && <span className="tag tag-gold">New</span>}
                        {n.change === "reworked" && <span className="tag tag-gold">Reworked</span>}
                        {isOn && <span className="tag">Taken</span>}
                        {!isOn && n.needs && !nodeNeeds(activeTree, n, allocated)?.met && (
                          <span className="tag">Needs {nodeNeeds(activeTree, n, allocated)?.names.join(" or ")}</span>
                        )}
                      </div>
                    </div>
                    <ul className="asc-notable-stats">
                      {n.stats.map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ul>
                  </button>
                );
              })}

              {activeTree.removed && activeTree.removed.length > 0 && (
                <div className="asc-removed">
                  <p className="asc-prev-label">Removed in {patch}</p>
                  {activeTree.removed.map((r) => (
                    <div key={r.name} className="row-card row-card-done asc-removed-card">
                      <strong>{r.name}</strong>
                      <ul className="asc-notable-stats">
                        {r.stats.map((s, i) => (
                          <li key={i}>{s}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
