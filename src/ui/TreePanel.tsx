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
  Undo2,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { formatPatch, loadAscendancies, nodeNeeds, pickVariant, pointsSpent, toggleAscendancyNode, type AscendancyData, type AscendancyNode } from "../ascendancies/data.ts";
import type { Tree } from "../build/compare.ts";
import { buildFromCode, codeFromPaste, loadTree } from "../build/load.ts";
import { PobError } from "../build/pob.ts";
import { useBuildState } from "../build/store.ts";
import { useCharacter } from "../character/store.ts";
import {
  allocateIn,
  ATTRIBUTES,
  buildGraph,
  canTake,
  CLASSES,
  classStart,
  compareSets,
  formatStat,
  isGlobal,
  KIND_LABEL,
  nodeStats,
  pathTo,
  pointSplit,
  pointsUsed,
  refund,
  refundSet,
  searchNodes,
  sumStats,
  totalPoints,
  type AllocMode,
  type Attribute,
  type PassiveNode,
  type TreeData,
  type TreeGraph,
  type WalkContext,
} from "../tree/graph.ts";
import { isJewel, jewelLines, jewelRadii, parseJewel, treeStatLines } from "../tree/jewels.ts";
import { parseItemText } from "../items/parse.ts";
import { loadTreeArt, type TreeArt } from "../tree/art.ts";
import { exportLoadouts, importLoadouts } from "../tree/backup.ts";
import { buildName, draftsFromBuild, listMissing, missingPassives, type LoadoutDraft } from "../tree/import.ts";
import {
  activeLoadout,
  addLoadout,
  followCharacter,
  compareLoadout,
  compareLoadoutStats,
  deleteLoadout,
  duplicateLoadout,
  getTreeState,
  patchLoadout,
  renameLoadout,
  selectLoadout,
  setCompare,
  attrsOf,
  setsOf,
  toRecord,
  updateTreeState,
  useTreeState,
  type Loadout,
  GUIDE_SOURCE,
} from "../tree/store.ts";
import { CampaignPane } from "./CampaignPane.tsx";
import { sendToChat } from "./Chat.tsx";
import { HelpTip } from "./HelpTip.tsx";
import { GuideRoute } from "./GuideRoute.tsx";
import { AscendancyChoice } from "./AscendancyChoice.tsx";
import { HeaderCrest } from "./ItemTooltip.tsx";
import { Markup } from "./Markup.tsx";
import { TreeCanvas, type TreeCanvasHandle } from "./TreeCanvas.tsx";
import "./tooltip.css";

const ASC_POINTS = 8;
const SET_NAME = ["Main tree", "Weapon set I", "Weapon set II"];
const RARITY_COLOR: Record<string, string> = { normal: "#d4d0c8", magic: "#8888ff", rare: "#e7c94b", unique: "#c8763a" };

const matchClass = (name: string | undefined) => CLASSES.find((c) => c.toLowerCase() === name?.trim().toLowerCase());

/** A passive drawn as the game's tooltip. */
function PassiveTooltip({ name, kind, stats, note, base }: { name: string; kind: string; stats: string[]; note?: string; base?: string }) {
  const label = base ?? (kind === "asc" ? "Ascendancy" : (KIND_LABEL[kind as keyof typeof KIND_LABEL] ?? "Passive"));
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
function ImportBox({ tree, treeVersion, ascendancies, onDone }: { tree: Tree; ascendancies: AscendancyData["ascendancies"]; treeVersion: string; onDone: (message: string) => void }) {
  const build = useBuildState();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [drafts, setDrafts] = useState<LoadoutDraft[]>();
  const backupInput = useRef<HTMLInputElement>(null);
  const madeFor = useRef<{ version: string; nodes: Tree }>(undefined);

  async function read(code: string, source?: string, label?: string) {
    setBusy(true);
    setError(undefined);
    try {
      const got = source ? { code, source } : await codeFromPaste(code);
      const b = await buildFromCode(got.code);
      const list = draftsFromBuild(b, tree, label ? `${label} (${buildName(b)})`.slice(0, 60) : buildName(b), got.source ?? source);
      // A build from another patch: name what this tree lost, from the tree it was made for.
      if (list.some((d) => d.dropped) && b.treeVersion && b.treeVersion !== treeVersion) {
        const old = await loadTree(b.treeVersion).catch(() => undefined);
        madeFor.current = old && old.version === b.treeVersion ? { version: old.version, nodes: old.nodes } : undefined;
      } else madeFor.current = undefined;
      if (list.length === 1) finish(list);
      else setDrafts(list);
    } catch (e) {
      setError(e instanceof PobError ? e.message : "Couldn't read that build. Copy the code again from Path of Building or pobb.in.");
    } finally {
      setBusy(false);
    }
  }

  function finish(list: LoadoutDraft[]) {
    updateTreeState((s) => list.reduce((acc, { dropped: _dropped, droppedIds: _ids, ...d }) => addLoadout(acc, d), s));
    const missing = missingPassives([...new Set(list.flatMap((d) => d.droppedIds))], tree, madeFor.current?.nodes);
    const from = madeFor.current ? `this ${formatPatch(madeFor.current.version)} build` : "this build";
    onDone(
      `Imported ${list.length === 1 ? `"${list[0].name}"` : `${list.length} loadouts`}.${
        missing.length
          ? ` ${missing.length} passive${missing.length === 1 ? "" : "s"} from ${from} ${missing.length === 1 ? "isn't" : "aren't"} in the ${formatPatch(treeVersion)} tree and ${missing.length === 1 ? "was" : "were"} left out: ${listMissing(missing)}.${madeFor.current ? ` Switch Patch to ${formatPatch(madeFor.current.version)} to see it as made.` : ""}`
          : ""
      }`,
    );
  }

  function downloadBackup() {
    const state = getTreeState();
    const blob = new Blob([exportLoadouts(state, treeVersion)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "exile-companion-loadouts.json";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function readBackup(file: File) {
    setBusy(true);
    setError(undefined);
    try {
      const json = await file.text();
      let message = "";
      updateTreeState((state) => {
        const result = importLoadouts(state, json, tree, treeVersion, ascendancies);
        message = `Imported ${result.count} loadout${result.count === 1 ? "" : "s"}.`;
        if (result.previousPatch) message += " This backup is from a different patch.";
        if (result.skipped) message += ` Skipped ${result.skipped} unavailable passive${result.skipped === 1 ? "" : "s"}.`;
        return result.state;
      }, true);
      onDone(message);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't read the loadout backup.");
    } finally {
      setBusy(false);
    }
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
            PoB code, pobb.in link or maxroll link
          </label>
          <div className="tree-import-row">
            <input
              id="tree-import-text"
              className="field"
              placeholder="Paste a PoB code, pobb.in or maxroll link"
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && text.trim() && !busy) void read(text);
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
          <div className="tree-chips">
            <button type="button" className="btn btn-sm" disabled={busy} onClick={() => backupInput.current?.click()}>
              Import backup
            </button>
            <button type="button" className="btn btn-sm" disabled={busy} onClick={downloadBackup}>
              Export all loadouts
            </button>
            <input
              ref={backupInput}
              type="file"
              accept=".json,application/json"
              hidden
              onChange={(e) => {
                const file = e.currentTarget.files?.[0];
                e.currentTarget.value = "";
                if (file) void readBackup(file);
              }}
            />
          </div>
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
  const groups = useMemo(() => (b ? compareLoadoutStats(graph, a, b) : []), [graph, a, b]);
  const others = loadouts.filter((l) => l.id !== a.id);
  const statCount = groups.reduce((count, { stats }) => count + stats.length, 0);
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
            {groups.length > 0 ? (
              <>
                <h3 className="tree-mini-title">Stat differences</h3>
                {groups.map(({ mode, stats }) => (
                  <div key={mode}>
                    <h4 className="tree-mini-title">{mode === 0 ? SET_NAME[mode] : `${SET_NAME[mode]} only`}</h4>
                    <ul className="tree-stat-diff">
                      {(all ? stats : stats.slice(0, 10)).map((r) => {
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
                  </div>
                ))}
                {groups.some(({ stats }) => stats.length > 10) && (
                  <button type="button" className="link tree-more" onClick={() => setAll(!all)}>
                    {all ? "Show fewer" : `Show all ${statCount}`}
                  </button>
                )}
              </>
            ) : (
              <p className="muted tree-note">Their main tree and weapon set passives give the same stats.</p>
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
  const { totals, setTotals, jewelNotes } = useMemo(() => {
    const sets = setsOf(loadout);
    const attrs = attrsOf(loadout);
    const add = (lines: string[]) => [...sumStats(lines)].map(([t, v]) => formatStat(t, v)).sort((x, y) => x.localeCompare(y));
    const main = loadout.nodes.filter((id) => !sets.has(id) && graph.nodes.get(id)?.kind !== "k");
    // Jewels add their own mods once, and change the passives in their radius wherever those are.
    const opts = { attrs, jewels: loadout.jewels, allocated: loadout.nodes };
    const tree = treeStatLines(graph, main, { ...opts, own: true });
    return {
      totals: add([...tree.lines, ...ascNodes.flatMap((n) => n.stats)]),
      setTotals: ([1, 2] as const).map((set) => add(treeStatLines(graph, loadout.nodes.filter((id) => sets.get(id) === set), opts).lines)),
      jewelNotes: tree.notes,
    };
  }, [graph, loadout, ascNodes]);
  const statCount = totals.length + setTotals[0].length + setTotals[1].length;
  return (
    <section className="pane tree-totals" aria-labelledby="tree-totals-title">
      <div className="pane-head">
        <h2 className="pane-title" id="tree-totals-title">
          <Sigma aria-hidden="true" />
          What it gives
        </h2>
        <span className="pane-sub">{statCount ? `${statCount} stats` : keystones.length ? undefined : "Nothing yet"}</span>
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
        {totals.length > 0 && (
          <ul className="tree-total-list">
            {totals.map((t) => (
              <li key={t}>
                <Markup text={t} />
              </li>
            ))}
          </ul>
        )}
        {jewelNotes.map((n) => (
          <p key={n} className="muted tree-note">
            {n}
          </p>
        ))}
        {!statCount && !keystones.length && <p className="muted tree-empty">Take some passives and their stats add up here.</p>}
        {setTotals.map(
          (list, i) =>
            list.length > 0 && (
              <div key={i} className="tree-set-totals">
                <h3 className="tree-mini-title">
                  <span className={`tree-swatch tree-swatch-set${i + 1}`} aria-hidden="true" />
                  {SET_NAME[i + 1]} adds
                </h3>
                <ul className="tree-total-list">
                  {list.map((t) => (
                    <li key={t}>
                      <Markup text={t} />
                    </li>
                  ))}
                </ul>
              </div>
            ),
        )}
      </div>
    </section>
  );
}

/** Paste a jewel (Ctrl+C in game) into a taken socket, or take it out. */
function JewelBox({ name, onSave, onRemove }: { name?: string; onSave: (text: string) => void; onRemove: () => void }) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string>();
  if (name) {
    return (
      <button type="button" className="btn btn-sm btn-wide" onClick={onRemove}>
        Take out {name}
      </button>
    );
  }
  function save(raw: string) {
    try {
      const item = parseItemText(raw);
      if (!isJewel(item)) return setError("That isn't a jewel. Hover a jewel in game and press Ctrl+C.");
      onSave(raw);
      setText("");
      setError(undefined);
    } catch {
      setError("Couldn't read that. Hover a jewel in game, press Ctrl+C, then paste here.");
    }
  }
  return (
    <div className="tree-jewel">
      <label className="sr-only" htmlFor="tree-jewel-text">
        Paste a jewel
      </label>
      <textarea
        id="tree-jewel-text"
        className="field tree-jewel-text"
        rows={2}
        placeholder="Paste a jewel here (Ctrl+C on it in game)"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onPaste={(e) => {
          const t = e.clipboardData?.getData("text") ?? "";
          if (t.trim()) {
            e.preventDefault();
            setText(t);
            save(t);
          }
        }}
      />
      {text.trim() && (
        <button type="button" className="btn btn-sm" onClick={() => save(text)}>
          Socket it
        </button>
      )}
      {error && (
        <p className="paste-error" role="alert">
          {error}
        </p>
      )}
    </div>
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
  const [refundUndo, setRefundUndo] = useState<{ before: Loadout; updated: string }>();
  const [routeNext, setRouteNext] = useState<ReadonlyMap<number, number>>(new Map());
  const onRouteNext = useCallback((next: ReadonlyMap<number, number>) => setRouteNext(next), []);

  // Which patch's tree: the newest unless the player switched to the one before.
  const [versions, setVersions] = useState<{ newest: string; all: string[] }>();
  const wanted = state.treeVersion;
  useEffect(() => {
    let live = true;
    loadTree(wanted)
      .then(async (t) => {
        const newest = await loadTree();
        const older = t.version === newest.version ? undefined : t.version;
        const a = await loadAscendancies(older);
        if (!live) return;
        setVersions({ newest: newest.version, all: newest.versions ?? [newest.version] });
        setRaw(t.nodes);
        setGraph(buildGraph(t as unknown as TreeData));
        setAscData(a);
        // The game's icons and frames follow; the tree works with plain shapes until then.
        setArt(undefined);
        loadTreeArt(older)
          .then((art) => live && setArt(art))
          .catch(() => {});
      })
      .catch(() => live && setError("Couldn't load the passive tree. Check your connection and reload."));
    return () => {
      live = false;
    };
  }, [wanted]);
  const shownVersion = graph ? (versions && wanted && versions.all.includes(wanted) ? wanted : versions?.newest) : undefined;
  const playable = useMemo(() => CLASSES.filter((c) => !ascData || ascData.ascendancies.some((a) => a.className === c)), [ascData]);

  // A first visit gets one loadout, started from the character's class.
  useEffect(() => {
    if (graph && !state.loadouts.length) {
      updateTreeState((s) => (s.loadouts.length ? s : addLoadout(s, { name: "My tree", className: matchClass(char.class), ascendancy: char.ascendancy })));
    }
  }, [graph, state.loadouts.length, char.class, char.ascendancy]);

  // An empty loadout follows the character's class (and ascendancy) until the player picks one here.
  useEffect(() => {
    if (!graph) return;
    const className = matchClass(char.class);
    const ascendancy = className && ascData?.ascendancies.some((a) => a.className === className && a.name === char.ascendancy) ? char.ascendancy : undefined;
    updateTreeState((s) => followCharacter(s, { className, ascendancy }));
  }, [graph, ascData, char.class, char.ascendancy, state.activeId]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(undefined), Math.max(4000, toast.length * 70));
    return () => window.clearTimeout(t);
  }, [toast]);

  const active = activeLoadout(state);
  const other = compareLoadout(state);
  const className = matchClass(active?.className);
  const start = graph ? classStart(graph, className) : undefined;
  const ascTrees = useMemo(() => ascData?.ascendancies.filter((a) => a.className === className) ?? [], [ascData, className]);
  const ascTree = ascTrees.find((a) => a.name === active?.ascendancy);
  const ascStart = ascTree?.nodes.find((n) => n.kind === "x")?.id;
  const mode: AllocMode = state.mode ?? 0;
  const sets = useMemo(() => setsOf(active), [active]);
  const attrs = useMemo(() => attrsOf(active), [active]);
  const jewelItems = useMemo(() => new Map(Object.entries(active?.jewels ?? {}).map(([k, j]) => [Number(k), parseJewel(j)])), [active]);
  const jewelColors = useMemo(() => {
    const m = new Map<number, string>();
    for (const [id, item] of jewelItems) if (item) m.set(id, RARITY_COLOR[item.rarity.toLowerCase()] ?? RARITY_COLOR.normal);
    return m;
  }, [jewelItems]);
  const jewelRings = useMemo(() => (graph ? jewelRadii(graph, active?.jewels, active?.nodes ?? []) : undefined), [graph, active]);
  const ctx: WalkContext | undefined = start !== undefined ? { start, ascendancy: ascTree?.name, sets, mode } : undefined;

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
  }, [graph, ctx?.start, ctx?.ascendancy, target, allocated, other, sets, mode]);

  const matchList = useMemo(() => (graph ? searchNodes(graph, query) : []), [graph, query]);
  const matches = useMemo(() => new Set(matchList), [matchList]);
  const compare = useMemo(() => {
    if (!graph || !active || !other) return undefined;
    const c = compareSets(graph, active.nodes, other.nodes, attrsOf(active), attrsOf(other));
    const next = other.source === GUIDE_SOURCE && routeNext.size ? routeNext : undefined;
    return { onlyA: new Set(c.onlyA), onlyB: new Set(c.onlyB), both: new Set(c.both), next };
  }, [graph, active, other, routeNext]);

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

  const split = pointSplit(graph, active.nodes, sets);
  const used = split.used;
  const level = char.level;
  const total = totalPoints(level ?? 100, state.questPoints);
  const ascUsed = ascTree ? pointsSpent(ascTree, ascAllocated) : 0;
  const save = (change: Partial<Loadout>) => updateTreeState((s) => patchLoadout(s, active.id, change));
  const ascNode = (id: number) => ascTree?.nodes.find((n) => n.id === id);
  const canUndoRefund = refundUndo?.before.id === active.id && refundUndo.updated === active.updated;

  function saveRefund(change: Partial<Loadout>) {
    if (!active) return;
    const updated = save(change).loadouts.find((l) => l.id === active.id)?.updated;
    if (updated) {
      setRefundUndo({ before: active, updated });
      setToast("Passives refunded. You can undo the refund.");
    }
  }

  function undoRefund() {
    if (!refundUndo) return;
    const { before, updated } = refundUndo;
    let restored = false;
    updateTreeState((s) => {
      const current = activeLoadout(s);
      if (current?.id !== before.id || current.updated !== updated) return s;
      const { nodes, ascNodes, sets, attrs, jewels } = before;
      restored = true;
      return patchLoadout(s, before.id, { nodes, ascNodes, sets, attrs, jewels });
    });
    setRefundUndo(undefined);
    if (restored) setToast("Refund undone.");
  }

  function act(id: number) {
    if (!graph || !active) return;
    const asc = ascNode(id);
    if (asc && ascTree) {
      if (asc.kind === "x") return;
      const next = toggleAscendancyNode(ascTree, ascAllocated, id, ASC_POINTS);
      const wasTaken = ascAllocated.has(id);
      if (next.size === ascAllocated.size) {
        const needs = nodeNeeds(ascTree, asc, ascAllocated);
        if (!wasTaken)
          setToast(
            needs && !needs.met
              ? `${asc.name} needs ${needs.names.join(" or ")}: take ${needs.owner?.name ?? "its choice node"} and pick it there.`
              : `That needs more than ${ASC_POINTS} ascendancy points.`,
          );
        return;
      }
      const change = { ascNodes: [...next].filter((x) => x !== ascStart) };
      if (wasTaken) saveRefund(change);
      else save(change);
      return;
    }
    if (!ctx) {
      setToast("Pick a class first: the tree starts from your class.");
      return;
    }
    if (allocated.has(id)) {
      const nodes = refund(graph, allocated, ctx, id);
      saveRefund({ nodes: [...nodes], sets: toRecord(new Map([...sets].filter(([k]) => nodes.has(k)))) });
      return;
    }
    const path = pathTo(graph, allocated, ctx, id);
    if (!path) {
      const n = graph.nodes.get(id);
      setToast(
        n?.lock
          ? `Only the ${n.lock} can take ${n.name}.`
          : n?.kind === "c"
            ? "That's another class's start."
            : mode !== 0 && isGlobal(graph, id)
              ? "Keystones and jewel sockets always go on the main tree. Switch to Main tree to take it."
              : mode !== 0
                ? `Can't reach that for ${SET_NAME[mode]} from your main tree.`
                : "Can't reach that from your class start.",
      );
      return;
    }
    const next = allocateIn(graph, allocated, ctx, id);
    // New Attribute nodes give the attribute picked last.
    const nextAttrs = new Map(attrs);
    if (state.attrPick) for (const p of path) if (graph.nodes.get(p)?.kind === "a" && !nextAttrs.has(p)) nextAttrs.set(p, state.attrPick);
    save({ nodes: [...next.nodes], sets: toRecord(next.sets), attrs: toRecord(nextAttrs) });
    if (mode !== 0) {
      const inSet = [...next.sets.values()].filter((v) => v === mode).length;
      if (inSet > state.questPoints) setToast(`${SET_NAME[mode]} uses ${inSet} points: each weapon set has ${state.questPoints}, as many as your quest points.`);
    }
  }

  function pickAttribute(id: number, value: Attribute) {
    const next = new Map(attrs);
    next.set(id, value);
    save({ attrs: toRecord(next) });
    updateTreeState((s) => ({ ...s, attrPick: value }));
  }

  function setJewel(id: number, text: string | undefined) {
    const next = { ...(active!.jewels ?? {}) };
    if (text) next[id] = { text };
    else delete next[id];
    save({ jewels: Object.keys(next).length ? next : undefined });
  }

  function changeClass(next: string) {
    if (active!.nodes.length && !window.confirm("Changing class clears this loadout's passives. Change it?")) return;
    save({ className: next || undefined, pickedClass: true, ascendancy: undefined, nodes: [], ascNodes: [], sets: undefined, attrs: undefined, jewels: undefined });
  }

  function changeAscendancy(next: string) {
    // Nodes only the old ascendancy could take go, with anything that hung on them.
    let nodes = new Set(active!.nodes);
    if (start !== undefined) {
      const nctx = { start, ascendancy: next };
      for (const id of [...nodes]) if (nodes.has(id) && !canTake(graph!, id, nctx)) nodes = refund(graph!, nodes, { start, ascendancy: active!.ascendancy, sets }, id);
    }
    save({ ascendancy: next || undefined, pickedClass: true, ascNodes: [], nodes: [...nodes] });
  }

  // What the tooltip or the tap card shows.
  const shown = target !== undefined ? (graph.nodes.get(target) ?? ascNode(target)) : undefined;
  const shownMain = target !== undefined ? graph.nodes.get(target) : undefined;
  const shownAsc = target !== undefined && !shownMain ? ascNode(target) : undefined;
  let note: string | undefined;
  const shownJewel = shownMain?.kind === "j" && allocated.has(shownMain.id) ? jewelItems.get(shownMain.id) : undefined;
  const shownSet = shownMain ? sets.get(shownMain.id) : undefined;
  const shownStats = shownJewel ? jewelLines(shownJewel) : shownMain ? nodeStats(graph, shownMain.id, attrs) : (shown?.stats ?? []);
  if (shownMain) {
    if (other) note = compare?.both.has(shownMain.id) ? "In both loadouts" : compare?.onlyA.has(shownMain.id) ? `Only in ${active.name}` : compare?.onlyB.has(shownMain.id) ? `Only in ${other.name}` : undefined;
    else if (shownMain.kind === "c") note = shownMain.id === start ? "Your class start" : "Another class's start";
    else if (allocated.has(shownMain.id))
      note = `${shownSet ? `${SET_NAME[shownSet]} only. ` : ""}Click to refund${preview.remove && preview.remove.size > 1 ? ` (${preview.remove.size} points)` : ""}`;
    else if (preview.add) note = `Click to take${mode ? ` for ${SET_NAME[mode]}` : ""}: ${preview.add.size} point${preview.add.size === 1 ? "" : "s"}`;
    else if (mode !== 0 && isGlobal(graph, shownMain.id)) note = "Keystones and jewel sockets always go on the main tree";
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
          <span className={`pane-sub tree-points${used > total || Math.max(split.set1, split.set2) > state.questPoints ? " tree-over" : ""}`} title={`Level ${level ?? 100} gives ${Math.max((level ?? 100) - 1, 0)} points, plus ${state.questPoints} from quests`}>
            {used} / {total} points{level ? "" : " at level 100"}
            {ascTree ? ` · ascendancy ${ascUsed} / ${ASC_POINTS}` : ""}
            {mode !== 0 || split.set1 || split.set2 ? ` · set I ${split.set1}, set II ${split.set2} of ${state.questPoints} each` : ""}
          </span>
          <div className="pane-tools">
            <HelpTip
              align="right"
              label="How the passive tree works"
              text="Drag to move, scroll or pinch to zoom. Click a passive to take it and the shortest path to it; click a taken one to refund it and anything that hung on it. Points come from your character's level plus quest points. Main / Set I / Set II picks where new passives go: weapon set passives only work with that weapon set. Tap a taken Attribute node to pick its attribute, or a taken jewel socket to paste a jewel."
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
            <button type="button" className="icon-btn" title="Import or export loadouts" aria-label="Import or export loadouts" aria-expanded={importOpen} onClick={() => setImportOpen(!importOpen)}>
              <Download aria-hidden="true" />
            </button>
          </div>

          <div className="tree-group">
            <label className="sr-only" htmlFor="tree-class">
              Class
            </label>
            <select id="tree-class" className="tree-select" value={className ?? ""} onChange={(e) => changeClass(e.target.value)}>
              <option value="">Class…</option>
              {playable.map((c) => (
                <option key={c}>{c}</option>
              ))}
              {className && !playable.includes(className) && <option value={className}>{className} (not in {formatPatch(shownVersion)})</option>}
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

          {versions && versions.all.length > 1 && (
            <div className="tree-group tree-patch" role="group" aria-labelledby="tree-patch-label">
              <span className="tree-group-label" id="tree-patch-label">
                Patch
              </span>
              <span className="tree-modes">
              {versions.all.map((v) => (
                <button
                  key={v}
                  type="button"
                  className={`tree-mode${shownVersion === v ? " is-on" : ""}`}
                  aria-pressed={shownVersion === v}
                  title={v === versions.newest ? `The ${formatPatch(v)} tree (newest)` : `The ${formatPatch(v)} tree (the patch before)`}
                  onClick={() => updateTreeState((s) => ({ ...s, treeVersion: v === versions.newest ? undefined : v }))}
                >
                  {formatPatch(v)}
                </button>
              ))}
              </span>
            </div>
          )}

          <div className="tree-group tree-spend" role="group" aria-labelledby="tree-spend-label">
            <span className="tree-group-label" id="tree-spend-label">
              Points go to
            </span>
            <span className="tree-modes">
            {SET_NAME.map((label, i) => (
              <button
                key={label}
                type="button"
                className={`tree-mode tree-mode-${i}${mode === i ? " is-on" : ""}`}
                aria-pressed={mode === i}
                title={i ? `Passives for ${label} only: they work while that weapon set is in use. Each set gets as many points as your quests gave.` : "Passives that always apply"}
                onClick={() => updateTreeState((s) => ({ ...s, mode: i as AllocMode }))}
              >
                {i === 0 ? "Main tree" : i === 1 ? "Weapon 1" : "Weapon 2"}
              </button>
            ))}
            </span>
            <HelpTip
              label="What are weapon set points?"
              text="Most passives go on the main tree and always apply. PoE2 also gives you weapon set points (one per quest point): passives bought with them only work while that weapon set is in your hands, so you can have different passives for, say, a bow in set 1 and a staff in set 2. Pick Weapon 1 or Weapon 2 here, then click passives to spend those points. Keystones and jewel sockets can only go on the main tree."
            />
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
            ascendancies={ascData.ascendancies}
            tree={raw}
            treeVersion={graph.version}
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

        {other?.source === GUIDE_SOURCE && raw && (
          <GuideRoute
            graph={graph}
            raw={raw}
            guide={other}
            mine={allocated}
            level={char.level}
            onNext={onRouteNext}
            onPick={(id) => {
              setPicked(id);
              canvas.current?.focus(id);
            }}
            onHide={() => updateTreeState((s) => setCompare(s, undefined))}
          />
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
            sets={sets}
            attrs={attrs}
            jewels={jewelColors}
            jewelRadii={jewelRings}
            ascendancyLocked={(id) => {
              const n = graph.nodes.get(id);
              return !!n?.lock && n.lock !== ascTree?.name;
            }}
            onHover={(id, at) => setHover(id !== undefined && at ? { id, ...at } : undefined)}
            onPick={(id, pointer) => {
              if (id === undefined) return setPicked(undefined);
              if (pointer !== "mouse" && picked !== id) return setPicked(id);
              // A taken choice node (Lessons in War) opens its picker; Refund is in the details.
              const choice = ascNode(id)?.variants && ascAllocated.has(id);
              if (choice) return setPicked(id);
              act(id);
              if (pointer === "mouse") setPicked(ascNode(id)?.variants && !ascAllocated.has(id) ? id : undefined);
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
                if (window.confirm(`Refund every passive in "${active.name}"?`)) saveRefund({ nodes: [], ascNodes: [], sets: undefined, attrs: undefined, jewels: undefined });
              }}
            >
              <RotateCcw aria-hidden="true" />
            </button>
            {canUndoRefund && (
              <button type="button" className="icon-btn" title="Undo refund" aria-label="Undo refund" onClick={undoRefund}>
                <Undo2 aria-hidden="true" />
              </button>
            )}
          </div>

          {hover && shown && tipStyle && (
            <div className="tree-tip" style={tipStyle}>
              <PassiveTooltip
                name={shownJewel ? shownJewel.name : shown.name}
                base={shownJewel ? (shownJewel.baseType ?? "Jewel socket") : undefined}
                kind={shownAsc ? "asc" : shownMain!.kind}
                stats={shownStats}
                note={note}
              />
            </div>
          )}

          {!hover && picked !== undefined && shown && (
            <div className="tree-card" role="dialog" aria-label={shown.name}>
              <button type="button" className="icon-btn tree-card-close" aria-label="Close" onClick={() => setPicked(undefined)}>
                <X aria-hidden="true" />
              </button>
              <PassiveTooltip
                name={shownJewel ? shownJewel.name : shown.name}
                base={shownJewel ? (shownJewel.baseType ?? "Jewel socket") : undefined}
                kind={shownAsc ? "asc" : shownMain!.kind}
                stats={shownStats}
                note={note}
              />
              {!other && shownMain?.kind === "a" && allocated.has(shownMain.id) && (
                <div className="tree-attr" role="group" aria-label="What this Attribute node gives">
                  {ATTRIBUTES.map((a, i) => (
                    <button
                      key={a}
                      type="button"
                      className={`chip tree-attr-${i + 1}${attrs.get(shownMain.id) === i + 1 ? " chip-on" : ""}`}
                      aria-pressed={attrs.get(shownMain.id) === i + 1}
                      onClick={() => pickAttribute(shownMain.id, (i + 1) as Attribute)}
                    >
                      {a}
                    </button>
                  ))}
                </div>
              )}
              {!other && shownMain?.kind === "j" && allocated.has(shownMain.id) && (
                <JewelBox key={shownMain.id} name={shownJewel?.name ?? (active.jewels?.[shownMain.id] ? "the jewel" : undefined)} onSave={(t) => setJewel(shownMain.id, t)} onRemove={() => setJewel(shownMain.id, undefined)} />
              )}
              {!other && shownAsc && ascTree && (
                <AscendancyChoice
                  tree={ascTree}
                  node={shownAsc}
                  allocated={ascAllocated}
                  onPick={(v) => save({ ascNodes: [...pickVariant(ascTree, ascAllocated, shownAsc.id, v)].filter((x) => x !== ascStart) })}
                />
              )}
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
              {(mode !== 0 || split.set1 > 0 || split.set2 > 0) && (
                <>
                  <span>
                    <i aria-hidden="true" className="tree-swatch tree-swatch-set1" /> Set I
                  </span>
                  <span>
                    <i aria-hidden="true" className="tree-swatch tree-swatch-set2" /> Set II
                  </span>
                </>
              )}
            </>
          )}
          <span className="tree-legend-quest">
            <label htmlFor="tree-attr-pick">Attribute nodes give</label>
            <select
              id="tree-attr-pick"
              className="tree-select tree-select-sm"
              value={state.attrPick ?? 0}
              onChange={(e) => updateTreeState((s) => ({ ...s, attrPick: (Number(e.target.value) || undefined) as Attribute | undefined }))}
            >
              <option value={0}>Pick each</option>
              {ATTRIBUTES.map((a, i) => (
                <option key={a} value={i + 1}>
                  {a}
                </option>
              ))}
            </select>
          </span>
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
      <CampaignPane state={state} />
    </div>
  );
}
