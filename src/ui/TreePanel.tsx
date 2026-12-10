// The Tree tab: the whole passive tree to explore and plan on, with named loadouts saved in this
// browser, PoB imports and a side-by-side comparison of two loadouts.
import {
  Copy,
  Download,
  GitCompare,
  LocateFixed,
  Maximize2,
  MessageCircleQuestion,
  Minus,
  Network,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Sigma,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { loadAscendancies, pointsSpent, toggleAscendancyNode, type AscendancyData, type AscendancyNode } from "../ascendancies/data.ts";
import type { Tree } from "../build/compare.ts";
import { buildFromCode, codeFromPaste, loadTree } from "../build/load.ts";
import { PobError } from "../build/pob.ts";
import { useBuildState } from "../build/store.ts";
import { useCharacter } from "../character/store.ts";
import {
  buildGraph,
  canTake,
  CLASSES,
  classStart,
  compareSets,
  formatStat,
  KIND_LABEL,
  pathTo,
  pointsUsed,
  refund,
  refundSet,
  searchNodes,
  statLines,
  sumStats,
  totalPoints,
  allocate,
  type PassiveNode,
  type TreeData,
  type TreeGraph,
  type WalkContext,
} from "../tree/graph.ts";
import { loadTreeArt, type TreeArt } from "../tree/art.ts";
import { buildName, draftsFromBuild, type LoadoutDraft } from "../tree/import.ts";
import {
  activeLoadout,
  addLoadout,
  compareLoadout,
  deleteLoadout,
  duplicateLoadout,
  patchLoadout,
  renameLoadout,
  selectLoadout,
  setCompare,
  updateTreeState,
  useTreeState,
  type Loadout,
} from "../tree/store.ts";
import { sendToChat } from "./Chat.tsx";
import { HelpTip } from "./HelpTip.tsx";
import { HeaderCrest } from "./ItemTooltip.tsx";
import { Markup } from "./Markup.tsx";
import { TreeCanvas, type TreeCanvasHandle } from "./TreeCanvas.tsx";
import "./tooltip.css";

const ASC_POINTS = 8;

const matchClass = (name: string | undefined) => CLASSES.find((c) => c.toLowerCase() === name?.trim().toLowerCase());

/** A passive drawn as the game's tooltip. */
function PassiveTooltip({ name, kind, stats, note }: { name: string; kind: string; stats: string[]; note?: string }) {
  const label = kind === "asc" ? "Ascendancy" : (KIND_LABEL[kind as keyof typeof KIND_LABEL] ?? "Passive");
  return (
    <article className={`tt tt-passive tt-passive-${kind}`} aria-label={name}>
      <header className="tt-head">
        <HeaderCrest side="l" />
        <h3 className="tt-name">{name}</h3>
        {label !== name && <p className="tt-base">{label}</p>}
        <HeaderCrest side="r" />
      </header>
      <div className="tt-body">
        {stats.length ? (
          stats.map((s, i) => (
            <p key={i} className="tt-line tt-mod">
              <Markup text={s} />
            </p>
          ))
        ) : (
          <p className="tt-line tt-dim">No stats</p>
        )}
        {note && (
          <>
            <hr className="tt-sep" />
            <p className="tt-line tt-dim">{note}</p>
          </>
        )}
      </div>
    </article>
  );
}

/** Paste a PoB code or pobb.in link (or take the Build tab's) and import its trees as loadouts. */
function ImportBox({ tree, onDone }: { tree: Tree; onDone: (message: string) => void }) {
  const build = useBuildState();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [drafts, setDrafts] = useState<LoadoutDraft[]>();

  async function read(code: string, source?: string, label?: string) {
    setBusy(true);
    setError(undefined);
    try {
      const got = source ? { code, source } : await codeFromPaste(code);
      const b = await buildFromCode(got.code);
      const list = draftsFromBuild(b, tree, label ? `${label} (${buildName(b)})`.slice(0, 60) : buildName(b), got.source ?? source);
      if (list.length === 1) finish(list);
      else setDrafts(list);
    } catch (e) {
      setError(e instanceof PobError ? e.message : "Couldn't read that build. Copy the code again from Path of Building or pobb.in.");
    } finally {
      setBusy(false);
    }
  }

  function finish(list: LoadoutDraft[]) {
    updateTreeState((s) => list.reduce((acc, { dropped: _dropped, ...d }) => addLoadout(acc, d), s));
    const dropped = list.reduce((n, d) => n + d.dropped, 0);
    onDone(
      `Imported ${list.length === 1 ? `"${list[0].name}"` : `${list.length} loadouts`}.${dropped ? ` ${dropped} passive${dropped === 1 ? "" : "s"} from another patch skipped.` : ""}`,
    );
  }

  return (
    <div className="tree-import">
      {drafts ? (
        <>
          <p className="tree-import-q">This build has {drafts.length} trees. Which do you want?</p>
          <div className="tree-chips">
            {drafts.map((d, i) => (
              <button key={i} type="button" className="chip" onClick={() => finish([d])}>
                {d.name.split(" · ").pop()} <span className="tree-chip-n">{d.nodes.length}</span>
              </button>
            ))}
            <button type="button" className="btn btn-sm" onClick={() => finish(drafts)}>
              All {drafts.length}
            </button>
            <button type="button" className="btn btn-sm" onClick={() => setDrafts(undefined)}>
              Back
            </button>
          </div>
        </>
      ) : (
        <>
          <label className="sr-only" htmlFor="tree-import-text">
            PoB code or pobb.in link
          </label>
          <div className="tree-import-row">
            <input
              id="tree-import-text"
              className="field"
              placeholder="Paste a PoB code or pobb.in link"
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && text.trim()) void read(text);
              }}
              autoFocus
            />
            <button type="button" className="btn btn-primary" disabled={!text.trim() || busy} onClick={() => void read(text)}>
              {busy ? "Reading…" : "Import"}
            </button>
          </div>
          {(build.guide || build.own) && (
            <div className="tree-chips">
              <span className="tree-import-from">From the Build tab:</span>
              {build.guide && (
                <button type="button" className="chip" disabled={busy} onClick={() => void read(build.guide!.code, build.guide!.source ?? "Build tab guide", "Guide")}>
                  Your guide
                </button>
              )}
              {build.own && (
                <button type="button" className="chip" disabled={busy} onClick={() => void read(build.own!.code, "Build tab: your PoB", "My PoB")}>
                  Your PoB
                </button>
              )}
            </div>
          )}
        </>
      )}
      {error && (
        <p className="paste-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

/** What's only in A, only in B, in both, and the stats that differ. */
function ComparePane({ graph, a, b, loadouts }: { graph: TreeGraph; a: Loadout; b?: Loadout; loadouts: Loadout[] }) {
  const [all, setAll] = useState(false);
  const cmp = useMemo(() => (b ? compareSets(graph, a.nodes, b.nodes) : undefined), [graph, a, b]);
  const others = loadouts.filter((l) => l.id !== a.id);
  const rows = cmp ? (all ? cmp.stats : cmp.stats.slice(0, 10)) : [];
  const nums = (vals: number[], i: number) => Math.round((vals[i] ?? 0) * 100) / 100;

  return (
    <section className="pane tree-compare" aria-labelledby="tree-compare-title">
      <div className="pane-head">
        <h2 className="pane-title" id="tree-compare-title">
          <GitCompare aria-hidden="true" />
          Compare
        </h2>
        <div className="pane-tools">
          <label className="sr-only" htmlFor="tree-compare-with">
            Compare with
          </label>
          <select id="tree-compare-with" className="tree-select" value={b?.id ?? ""} onChange={(e) => updateTreeState((s) => setCompare(s, e.target.value || undefined))} disabled={!others.length}>
            <option value="">{others.length ? "Compare with…" : "No other loadout"}</option>
            {others.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="pane-body">
        {!b || !cmp ? (
          <p className="muted tree-empty">{others.length ? "Pick another loadout to see the passives only in each and how their stats differ." : "Duplicate or import a second loadout to compare the two."}</p>
        ) : (
          <>
            <ul className="tree-cmp-legend">
              <li>
                <span className="tree-swatch tree-swatch-a" aria-hidden="true" />
                <span className="tree-cmp-name">Only in {a.name}</span>
                <b>{pointsUsed(graph, cmp.onlyA)}</b>
              </li>
              <li>
                <span className="tree-swatch tree-swatch-b" aria-hidden="true" />
                <span className="tree-cmp-name">Only in {b.name}</span>
                <b>{pointsUsed(graph, cmp.onlyB)}</b>
              </li>
              <li>
                <span className="tree-swatch tree-swatch-both" aria-hidden="true" />
                <span className="tree-cmp-name">In both</span>
                <b>{pointsUsed(graph, cmp.both)}</b>
              </li>
            </ul>
            {a.className !== b.className && <p className="muted tree-note">These start from different classes ({a.className ?? "none"} and {b.className ?? "none"}).</p>}
            {(cmp.notablesA.length > 0 || cmp.notablesB.length > 0) && (
              <div className="tree-cmp-notables">
                {[
                  { side: "a", list: cmp.notablesA, name: a.name },
                  { side: "b", list: cmp.notablesB, name: b.name },
                ].map(({ side, list, name }) => (
                  <div key={side}>
                    <h3 className="tree-mini-title">
                      <span className={`tree-swatch tree-swatch-${side}`} aria-hidden="true" />
                      Notables only in {name}
                    </h3>
                    {list.length ? (
                      <ul className="tree-name-list">
                        {list.map((n) => (
                          <li key={n.id} title={n.stats.join("\n")}>
                            {n.name}
                            {n.kind === "k" && <span className="tag">Keystone</span>}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="muted tree-note">None</p>
                    )}
                  </div>
                ))}
              </div>
            )}
            {rows.length > 0 ? (
              <>
                <h3 className="tree-mini-title">Stat differences</h3>
                <ul className="tree-stat-diff">
                  {rows.map((r) => {
                    let i = 0;
                    const parts = r.template.split(/(\+?#)/);
                    return (
                      <li key={r.template}>
                        {parts.map((part, k) => {
                          if (part !== "#" && part !== "+#") return <span key={k}>{part}</span>;
                          const at = i++;
                          return (
                            <span key={k} className="tree-ab">
                              <span className="tree-a">{nums(r.a, at)}</span>
                              <span className="tree-slash">/</span>
                              <span className="tree-b">{nums(r.b, at)}</span>
                            </span>
                          );
                        })}
                      </li>
                    );
                  })}
                </ul>
                {cmp.stats.length > 10 && (
                  <button type="button" className="link tree-more" onClick={() => setAll(!all)}>
                    {all ? "Show fewer" : `Show all ${cmp.stats.length}`}
                  </button>
                )}
              </>
            ) : (
              <p className="muted tree-note">Their passives give the same stats.</p>
            )}
          </>
        )}
      </div>
    </section>
  );
}

/** Everything the active loadout gives, added up. */
function TotalsPane({ graph, loadout, ascNodes }: { graph: TreeGraph; loadout: Loadout; ascNodes: AscendancyNode[] }) {
  const keystones = loadout.nodes.map((id) => graph.nodes.get(id)).filter((n): n is PassiveNode => n?.kind === "k");
  const totals = useMemo(() => {
    const lines = [...statLines(graph, loadout.nodes.filter((id) => graph.nodes.get(id)?.kind !== "k")), ...ascNodes.flatMap((n) => n.stats)];
    return [...sumStats(lines)].map(([t, v]) => formatStat(t, v)).sort((x, y) => x.localeCompare(y));
  }, [graph, loadout, ascNodes]);
  return (
    <section className="pane tree-totals" aria-labelledby="tree-totals-title">
      <div className="pane-head">
        <h2 className="pane-title" id="tree-totals-title">
          <Sigma aria-hidden="true" />
          What it gives
        </h2>
        <span className="pane-sub">{totals.length ? `${totals.length} stats` : "Nothing yet"}</span>
        <div className="pane-tools">
          <button
            type="button"
            className="icon-btn"
            title="Ask the chat about this tree"
            aria-label="Ask the chat about this tree"
            onClick={() => sendToChat(`Look at my passive tree loadout "${loadout.name}". What's it good at, what's it missing, and what should I take next?`)}
          >
            <MessageCircleQuestion aria-hidden="true" />
          </button>
        </div>
      </div>
      <div className="pane-body">
        {keystones.length > 0 && (
          <ul className="tree-keystones">
            {keystones.map((k) => (
              <li key={k.id}>
                <b>{k.name}</b>
                {k.stats.map((s, i) => (
                  <span key={i}>{s}</span>
                ))}
              </li>
            ))}
          </ul>
        )}
        {totals.length ? (
          <ul className="tree-total-list">
            {totals.map((t) => (
              <li key={t}>
                <Markup text={t} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted tree-empty">Take some passives and their stats add up here.</p>
        )}
      </div>
    </section>
  );
}

export function TreePanel() {
  const char = useCharacter();
  const state = useTreeState();
  const [graph, setGraph] = useState<TreeGraph>();
  const [raw, setRaw] = useState<Tree>();
  const [ascData, setAscData] = useState<AscendancyData>();
  const [error, setError] = useState<string>();
  const canvas = useRef<TreeCanvasHandle>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<{ id: number; x: number; y: number }>();
  const [picked, setPicked] = useState<number>();
  const [query, setQuery] = useState("");
  const [importOpen, setImportOpen] = useState(false);
  const [renaming, setRenaming] = useState<string>();
  const [toast, setToast] = useState<string>();
  const [art, setArt] = useState<TreeArt>();

  useEffect(() => {
    Promise.all([loadTree(), loadAscendancies()])
      .then(([t, a]) => {
        setRaw(t.nodes);
        setGraph(buildGraph(t as unknown as TreeData));
        setAscData(a);
      })
      .catch(() => setError("Couldn't load the passive tree. Check your connection and reload."));
    // The game's icons and frames follow; the tree works with plain shapes until then.
    loadTreeArt()
      .then(setArt)
      .catch(() => {});
  }, []);

  // A first visit gets one loadout, started from the character's class.
  useEffect(() => {
    if (graph && !state.loadouts.length) {
      updateTreeState((s) => (s.loadouts.length ? s : addLoadout(s, { name: "My tree", className: matchClass(char.class), ascendancy: char.ascendancy })));
    }
  }, [graph, state.loadouts.length, char.class, char.ascendancy]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(undefined), 4000);
    return () => window.clearTimeout(t);
  }, [toast]);

  const active = activeLoadout(state);
  const other = compareLoadout(state);
  const className = matchClass(active?.className);
  const start = graph ? classStart(graph, className) : undefined;
  const ascTrees = useMemo(() => ascData?.ascendancies.filter((a) => a.className === className) ?? [], [ascData, className]);
  const ascTree = ascTrees.find((a) => a.name === active?.ascendancy);
  const ascStart = ascTree?.nodes.find((n) => n.kind === "x")?.id;
  const ctx: WalkContext | undefined = start !== undefined ? { start, ascendancy: ascTree?.name } : undefined;

  const allocated = useMemo(() => new Set(active?.nodes ?? []), [active]);
  const ascAllocated = useMemo(() => {
    const s = new Set(active?.ascNodes ?? []);
    if (ascStart !== undefined) s.add(ascStart);
    return s;
  }, [active, ascStart]);

  const target = hover?.id ?? picked;
  const preview = useMemo(() => {
    if (!graph || !ctx || target === undefined || !graph.nodes.has(target) || other) return {};
    if (allocated.has(target)) return { remove: new Set(refundSet(graph, allocated, ctx, target)) };
    const path = pathTo(graph, allocated, ctx, target);
    return path ? { add: new Set(path) } : { unreachable: true };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [graph, ctx?.start, ctx?.ascendancy, target, allocated, other]);

  const matchList = useMemo(() => (graph ? searchNodes(graph, query) : []), [graph, query]);
  const matches = useMemo(() => new Set(matchList), [matchList]);
  const compare = useMemo(() => {
    if (!graph || !active || !other) return undefined;
    const c = compareSets(graph, active.nodes, other.nodes);
    return { onlyA: new Set(c.onlyA), onlyB: new Set(c.onlyB), both: new Set(c.both) };
  }, [graph, active, other]);

  if (error) {
    return (
      <section className="pane">
        <div className="pane-body">
          <p className="error">{error}</p>
        </div>
      </section>
    );
  }
  if (!graph || !raw || !ascData || !active) {
    return (
      <section className="pane tree-pane">
        <div className="pane-head">
          <h2 className="pane-title">
            <Network aria-hidden="true" />
            Passive tree
          </h2>
        </div>
        <div className="pane-body">
          <p className="muted">Loading the passive tree…</p>
        </div>
      </section>
    );
  }

  const used = pointsUsed(graph, active.nodes);
  const level = char.level;
  const total = totalPoints(level ?? 100, state.questPoints);
  const ascUsed = ascTree ? pointsSpent(ascTree, ascAllocated) : 0;
  const save = (change: Partial<Loadout>) => updateTreeState((s) => patchLoadout(s, active.id, change));
  const ascNode = (id: number) => ascTree?.nodes.find((n) => n.id === id);

  function act(id: number) {
    if (!graph || !active) return;
    const asc = ascNode(id);
    if (asc && ascTree) {
      if (asc.kind === "x") return;
      const next = toggleAscendancyNode(ascTree, ascAllocated, id, ASC_POINTS);
      if (next.size === ascAllocated.size && !ascAllocated.has(id)) setToast(`That needs more than ${ASC_POINTS} ascendancy points.`);
      save({ ascNodes: [...next].filter((x) => x !== ascStart) });
      return;
    }
    if (!ctx) {
      setToast("Pick a class first: the tree starts from your class.");
      return;
    }
    if (allocated.has(id)) {
      save({ nodes: [...refund(graph, allocated, ctx, id)] });
      return;
    }
    const path = pathTo(graph, allocated, ctx, id);
    if (!path) {
      const n = graph.nodes.get(id);
      setToast(n?.lock ? `Only the ${n.lock} can take ${n.name}.` : n?.kind === "c" ? "That's another class's start." : "Can't reach that from your class start.");
      return;
    }
    save({ nodes: [...allocate(graph, allocated, ctx, id)] });
  }

  function changeClass(next: string) {
    if (active!.nodes.length && !window.confirm("Changing class clears this loadout's passives. Change it?")) return;
    save({ className: next || undefined, ascendancy: undefined, nodes: [], ascNodes: [] });
  }

  function changeAscendancy(next: string) {
    // Nodes only the old ascendancy could take go, with anything that hung on them.
    let nodes = new Set(active!.nodes);
    if (start !== undefined) {
      const nctx = { start, ascendancy: next };
      for (const id of [...nodes]) if (nodes.has(id) && !canTake(graph!, id, nctx)) nodes = refund(graph!, nodes, { start, ascendancy: active!.ascendancy }, id);
    }
    save({ ascendancy: next || undefined, ascNodes: [], nodes: [...nodes] });
  }

  // What the tooltip or the tap card shows.
  const shown = target !== undefined ? (graph.nodes.get(target) ?? ascNode(target)) : undefined;
  const shownMain = target !== undefined ? graph.nodes.get(target) : undefined;
  const shownAsc = target !== undefined && !shownMain ? ascNode(target) : undefined;
  let note: string | undefined;
  if (shownMain) {
    if (other) note = compare?.both.has(shownMain.id) ? "In both loadouts" : compare?.onlyA.has(shownMain.id) ? `Only in ${active.name}` : compare?.onlyB.has(shownMain.id) ? `Only in ${other.name}` : undefined;
    else if (shownMain.kind === "c") note = shownMain.id === start ? "Your class start" : "Another class's start";
    else if (allocated.has(shownMain.id)) note = `Click to refund${preview.remove && preview.remove.size > 1 ? ` (${preview.remove.size} points)` : ""}`;
    else if (preview.add) note = `Click to take: ${preview.add.size} point${preview.add.size === 1 ? "" : "s"}`;
    else if (shownMain.lock) note = `Only the ${shownMain.lock} can take this`;
    else if (!ctx) note = "Pick a class to start allocating";
  } else if (shownAsc) {
    note = shownAsc.kind === "x" ? "Ascendancy start (free)" : ascAllocated.has(shownAsc.id) ? "Click to refund" : "Click to take (shortest path)";
  }

  const stageBox = stageRef.current?.getBoundingClientRect();
  const tipStyle = hover && stageBox
    ? {
        left: hover.x > stageBox.width - 360 ? undefined : hover.x + 18,
        right: hover.x > stageBox.width - 360 ? stageBox.width - hover.x + 18 : undefined,
        top: Math.min(hover.y + 18, Math.max(stageBox.height - 220, 8)),
      }
    : undefined;

  const topMatches = matchList
    .map((id) => graph.nodes.get(id)!)
    .sort((x, y) => "knjas".indexOf(x.kind) - "knjas".indexOf(y.kind) || x.name.localeCompare(y.name))
    .filter((n, i, list) => list.findIndex((m) => m.name === n.name) === i)
    .slice(0, 24);

  return (
    <div className="tree-page">
      <section className="pane tree-pane" aria-labelledby="tree-title">
        <div className="pane-head">
          <h2 className="pane-title" id="tree-title">
            <Network aria-hidden="true" />
            Passive tree
          </h2>
          <span className={`pane-sub tree-points${used > total ? " tree-over" : ""}`} title={`Level ${level ?? 100} gives ${Math.max((level ?? 100) - 1, 0)} points, plus ${state.questPoints} from quests`}>
            {used} / {total} points{level ? "" : " at level 100"}
            {ascTree ? ` · ascendancy ${ascUsed} / ${ASC_POINTS}` : ""}
          </span>
          <div className="pane-tools">
            <HelpTip
              align="right"
              label="How the passive tree works"
              text="Drag to move, scroll or pinch to zoom. Click a passive to take it and the shortest path to it; click a taken one to refund it and anything that hung on it. Points come from your character's level plus quest points."
            />
          </div>
        </div>

        <div className="tree-bar">
          <div className="tree-group tree-loadouts">
            {renaming !== undefined ? (
              <input
                className="field tree-rename"
                aria-label="Loadout name"
                value={renaming}
                autoFocus
                maxLength={60}
                onChange={(e) => setRenaming(e.target.value)}
                onBlur={() => {
                  if (renaming.trim()) updateTreeState((s) => renameLoadout(s, active.id, renaming));
                  setRenaming(undefined);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                  if (e.key === "Escape") setRenaming(undefined);
                }}
              />
            ) : (
              <>
                <label className="sr-only" htmlFor="tree-loadout">
                  Loadout
                </label>
                <select id="tree-loadout" className="tree-select tree-select-main" value={active.id} onChange={(e) => updateTreeState((s) => selectLoadout(s, e.target.value))}>
                  {state.loadouts.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </select>
              </>
            )}
            <button type="button" className="icon-btn" title="New loadout" aria-label="New loadout" onClick={() => updateTreeState((s) => addLoadout(s, { name: "Loadout", className, ascendancy: active.ascendancy }))}>
              <Plus aria-hidden="true" />
            </button>
            <button type="button" className="icon-btn" title="Rename" aria-label="Rename loadout" onClick={() => setRenaming(active.name)}>
              <Pencil aria-hidden="true" />
            </button>
            <button type="button" className="icon-btn" title="Duplicate" aria-label="Duplicate loadout" onClick={() => updateTreeState((s) => duplicateLoadout(s, active.id))}>
              <Copy aria-hidden="true" />
            </button>
            <button
              type="button"
              className="icon-btn"
              title="Delete"
              aria-label="Delete loadout"
              onClick={() => {
                if (window.confirm(`Delete "${active.name}"? This can't be undone.`)) updateTreeState((s) => deleteLoadout(s, active.id));
              }}
            >
              <Trash2 aria-hidden="true" />
            </button>
            <button type="button" className="icon-btn" title="Import from Path of Building" aria-label="Import from Path of Building" aria-expanded={importOpen} onClick={() => setImportOpen(!importOpen)}>
              <Download aria-hidden="true" />
            </button>
          </div>

          <div className="tree-group">
            <label className="sr-only" htmlFor="tree-class">
              Class
            </label>
            <select id="tree-class" className="tree-select" value={className ?? ""} onChange={(e) => changeClass(e.target.value)}>
              <option value="">Class…</option>
              {CLASSES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <label className="sr-only" htmlFor="tree-asc">
              Ascendancy
            </label>
            <select id="tree-asc" className="tree-select" value={ascTree?.name ?? ""} disabled={!ascTrees.length} onChange={(e) => changeAscendancy(e.target.value)}>
              <option value="">Ascendancy…</option>
              {ascTrees.map((a) => (
                <option key={a.name}>{a.name}</option>
              ))}
            </select>
          </div>

          <div className="tree-group tree-search">
            <Search className="tree-search-icon" aria-hidden="true" />
            <label className="sr-only" htmlFor="tree-search">
              Search passives
            </label>
            <input id="tree-search" className="field" type="search" placeholder="Search: ignite, sword, life…" value={query} onChange={(e) => setQuery(e.target.value)} />
            {query && <span className="tree-search-count">{matchList.length}</span>}
          </div>
        </div>

        {importOpen && (
          <ImportBox
            tree={raw}
            onDone={(m) => {
              setImportOpen(false);
              setToast(m);
            }}
          />
        )}

        {query && topMatches.length > 0 && (
          <div className="tree-chips tree-matches" aria-label="Search results">
            {topMatches.map((n) => (
              <button
                key={n.id}
                type="button"
                className={`chip${allocated.has(n.id) ? " chip-on" : ""}`}
                onClick={() => {
                  canvas.current?.focus(n.id, 0.3);
                  setPicked(n.id);
                }}
              >
                {n.name}
              </button>
            ))}
          </div>
        )}

        <div className="tree-stage" ref={stageRef}>
          <TreeCanvas
            ref={canvas}
            graph={graph}
            start={start}
            ascendancy={ascTree}
            art={art}
            allocated={allocated}
            ascAllocated={ascAllocated}
            previewAdd={preview.add}
            previewRemove={preview.remove}
            matches={matches}
            compare={compare}
            hovered={hover?.id}
            selected={picked}
            ascendancyLocked={(id) => {
              const n = graph.nodes.get(id);
              return !!n?.lock && n.lock !== ascTree?.name;
            }}
            onHover={(id, at) => setHover(id !== undefined && at ? { id, ...at } : undefined)}
            onPick={(id, pointer) => {
              if (id === undefined) return setPicked(undefined);
              if (pointer !== "mouse" && picked !== id) return setPicked(id);
              act(id);
              if (pointer === "mouse") setPicked(undefined);
            }}
          />
          <div className="tree-zoom">
            <button type="button" className="icon-btn" title="Zoom in" aria-label="Zoom in" onClick={() => canvas.current?.zoomBy(1.4)}>
              <Plus aria-hidden="true" />
            </button>
            <button type="button" className="icon-btn" title="Zoom out" aria-label="Zoom out" onClick={() => canvas.current?.zoomBy(1 / 1.4)}>
              <Minus aria-hidden="true" />
            </button>
            <button type="button" className="icon-btn" title="Show the whole tree" aria-label="Show the whole tree" onClick={() => canvas.current?.fit()}>
              <Maximize2 aria-hidden="true" />
            </button>
            <button type="button" className="icon-btn" title="Go to your class start" aria-label="Go to your class start" disabled={start === undefined} onClick={() => start !== undefined && canvas.current?.focus(start, 0.18)}>
              <LocateFixed aria-hidden="true" />
            </button>
            <button
              type="button"
              className="icon-btn"
              title="Refund everything"
              aria-label="Refund everything in this loadout"
              disabled={!active.nodes.length && !active.ascNodes.length}
              onClick={() => {
                if (window.confirm(`Refund every passive in "${active.name}"?`)) save({ nodes: [], ascNodes: [] });
              }}
            >
              <RotateCcw aria-hidden="true" />
            </button>
          </div>

          {hover && shown && tipStyle && (
            <div className="tree-tip" style={tipStyle}>
              <PassiveTooltip name={shown.name} kind={shownAsc ? "asc" : shownMain!.kind} stats={shown.stats} note={note} />
            </div>
          )}

          {!hover && picked !== undefined && shown && (
            <div className="tree-card" role="dialog" aria-label={shown.name}>
              <button type="button" className="icon-btn tree-card-close" aria-label="Close" onClick={() => setPicked(undefined)}>
                <X aria-hidden="true" />
              </button>
              <PassiveTooltip name={shown.name} kind={shownAsc ? "asc" : shownMain!.kind} stats={shown.stats} note={note} />
              {!other && (shownAsc ? shownAsc.kind !== "x" : shownMain && shownMain.kind !== "c") && (
                <button
                  type="button"
                  className="btn btn-primary btn-wide"
                  disabled={!!shownMain && !allocated.has(shownMain.id) && !preview.add}
                  onClick={() => {
                    act(picked);
                    setPicked(undefined);
                  }}
                >
                  {(shownMain ? allocated.has(shownMain.id) : ascAllocated.has(picked))
                    ? "Refund"
                    : shownMain && !preview.add
                      ? "Can't reach this"
                      : `Take${preview.add ? ` (${preview.add.size} point${preview.add.size === 1 ? "" : "s"})` : ""}`}
                </button>
              )}
            </div>
          )}

          {toast && (
            <div className="tree-toast" role="status">
              {toast}
            </div>
          )}
        </div>

        <div className="tree-legend">
          {other ? (
            <>
              <span>
                <i aria-hidden="true" className="tree-swatch tree-swatch-a" /> Only in {active.name}
              </span>
              <span>
                <i aria-hidden="true" className="tree-swatch tree-swatch-b" /> Only in {other.name}
              </span>
              <span>
                <i aria-hidden="true" className="tree-swatch tree-swatch-both" /> Both
              </span>
            </>
          ) : (
            <>
              <span>
                <i aria-hidden="true" className="tree-swatch tree-swatch-a" /> Taken
              </span>
              <span>
                <i aria-hidden="true" className="tree-swatch tree-swatch-path" /> Path to take
              </span>
              <span>
                <i aria-hidden="true" className="tree-swatch tree-swatch-refund" /> Refund
              </span>
            </>
          )}
          <span className="tree-legend-quest">
            <label htmlFor="tree-quest">Quest points</label>
            <select id="tree-quest" className="tree-select tree-select-sm" value={state.questPoints} onChange={(e) => updateTreeState((s) => ({ ...s, questPoints: Number(e.target.value) }))}>
              {Array.from({ length: 25 }, (_, i) => (
                <option key={i} value={i}>
                  {i}
                </option>
              ))}
            </select>
          </span>
        </div>
      </section>

      <div className="tree-lower">
        <ComparePane graph={graph} a={active} b={other} loadouts={state.loadouts} />
        <TotalsPane graph={graph} loadout={active} ascNodes={ascTree?.nodes.filter((n) => n.kind !== "x" && ascAllocated.has(n.id)) ?? []} />
      </div>
    </div>
  );
}
