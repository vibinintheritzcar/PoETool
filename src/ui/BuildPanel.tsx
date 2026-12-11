import { BookOpen, Check, ChevronDown, Gem, Network, ScrollText, Shield } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { diffStage, gemKey, progressFromBuild, type Progress, type Tree } from "../build/compare.ts";
import { buildFromCode, codeFromFiles, codeFromPaste, loadTree } from "../build/load.ts";
import { currentStage, guideVersions, mainSkill, pickVersion, PobError, stagesIn, type Build } from "../build/pob.ts";
import { setBuildState, tickPassive, toggleTick, untickAllPassives, untickPassive, useBuildState } from "../build/store.ts";
import { updateCharacter, useCharacter } from "../character/store.ts";
import { sendToChat } from "./Chat.tsx";
import { artUrl, findGem, loadGems, type GemSummary } from "../data/gameData.ts";
import { GemTip } from "./GemTip.tsx";
import { HelpTip } from "./HelpTip.tsx";
import { ItemTooltip } from "./ItemTooltip.tsx";
import { useConnected } from "./useAi.ts";
import { formatPatch } from "../ascendancies/data.ts";
import { draftsFromBuild, listMissing, missingPassives } from "../tree/import.ts";
import { GUIDE_SOURCE, showGuideStage, updateTreeState } from "../tree/store.ts";

const today = () => new Date().toISOString().slice(0, 10);
const RARITY_CLASS: Record<string, string> = { Unique: "unique", Rare: "rare", Magic: "magic" };

/** "maxroll", "pobb.in"…: where a guide came from, for its link. */
const sourceName = (url: string) => (/maxroll\.gg/.test(url) ? "maxroll" : /pobb\.in/.test(url) ? "pobb.in" : /mobalytics\.gg/.test(url) ? "mobalytics" : "source");

/**
 * Paste box that turns a PoB code, pobb.in link or maxroll link into a stored code. With `files`,
 * it also takes the game's build planner files (.build, or the zip a guide site gives), dropped or picked.
 */
function PobPaste({ label, hint, onCode, files = false }: { label: string; hint: string; onCode: (code: string, source?: string) => Promise<void>; files?: boolean }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [note, setNote] = useState<string>();
  const [over, setOver] = useState(false);
  async function readFiles(list: FileList | File[] | null | undefined) {
    const picked = [...(list ?? [])];
    if (!picked.length) return;
    setBusy(true);
    setError(undefined);
    setNote(undefined);
    try {
      const { code, source, unknown } = await codeFromFiles(picked);
      await buildFromCode(code);
      await onCode(code, source);
      if (unknown) setNote(`${unknown} passive${unknown === 1 ? " isn't" : "s aren't"} on the current tree and ${unknown === 1 ? "was" : "were"} left out.`);
    } catch (e) {
      setError(e instanceof PobError ? e.message : "Couldn't read those files.");
    } finally {
      setBusy(false);
    }
  }
  async function read(value: string) {
    setText(value);
    if (!value.trim()) return setError(undefined);
    setBusy(true);
    setError(undefined);
    try {
      const { code, source } = await codeFromPaste(value);
      await buildFromCode(code);
      await onCode(code, source);
      setText("");
    } catch (e) {
      setError(e instanceof PobError ? e.message : "Couldn't read that build.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div
      className={`pob-paste${over ? " is-over" : ""}`}
      onDragOver={
        files
          ? (e) => {
              e.preventDefault();
              setOver(true);
            }
          : undefined
      }
      onDragLeave={files ? () => setOver(false) : undefined}
      onDrop={
        files
          ? (e) => {
              e.preventDefault();
              setOver(false);
              void readFiles(e.dataTransfer.files);
            }
          : undefined
      }
    >
      <label className="paste-label" htmlFor={`pob-${label}`}>
        {label}
      </label>
      <textarea id={`pob-${label}`} className="paste-box" rows={3} placeholder={hint} value={text} disabled={busy} onChange={(e) => void read(e.target.value)} />
      {files && (
        <p className="paste-files">
          Or the game's build planner files (<code>.build</code>, or the zip a guide site gives you):{" "}
          <label className="link">
            choose files
            <input type="file" multiple accept=".build,.zip" hidden disabled={busy} onChange={(e) => void readFiles(e.target.files)} />
          </label>{" "}
          or drop them here.
        </p>
      )}
      {busy && <p className="paste-note">Reading the build…</p>}
      {note && <p className="paste-note">{note}</p>}
      {error && (
        <p className="paste-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

/** Follow a guide's PoB stage by stage: gems to get, passives to take next, gear to aim for. */
export function BuildPanel() {
  const state = useBuildState();
  const character = useCharacter();
  const connected = useConnected();
  const [guide, setGuide] = useState<Build>();
  const [own, setOwn] = useState<Build>();
  const [tree, setTree] = useState<Tree>();
  const [treeVersion, setTreeVersion] = useState<string>();
  // The tree the guide was made for, when it's an older patch the data still carries.
  const [guideTree, setGuideTree] = useState<{ version: string; nodes: Tree }>();
  const [error, setError] = useState<string>();
  // Guide gear tooltips start open, as the guide shows them; a slot can be folded away.
  const [closedSlots, setClosedSlots] = useState<Set<string>>(() => new Set());
  const [gemData, setGemData] = useState<Record<string, GemSummary>>();
  useEffect(() => {
    loadGems().then(setGemData, () => undefined);
  }, []);
  const toggleSlot = (slot: string) =>
    setClosedSlots((prev) => {
      const next = new Set(prev);
      if (next.has(slot)) next.delete(slot);
      else next.add(slot);
      return next;
    });
  const [changing, setChanging] = useState(false);

  useEffect(() => {
    setError(undefined);
    if (!state.guide) return setGuide(undefined);
    buildFromCode(state.guide.code)
      .then(setGuide)
      .catch(() => setError("The saved guide couldn't be read. Paste it again."));
  }, [state.guide]);
  useEffect(() => {
    if (!state.own) return setOwn(undefined);
    buildFromCode(state.own.code)
      .then(setOwn)
      .catch(() => setOwn(undefined));
  }, [state.own]);
  useEffect(() => {
    loadTree()
      .then((t) => {
        setTree(t.nodes);
        setTreeVersion(t.version);
      })
      .catch(() => {});
  }, []);
  useEffect(() => {
    const v = guide?.treeVersion;
    if (!v || !treeVersion || v === treeVersion) return setGuideTree(undefined);
    loadTree(v)
      .then((t) => setGuideTree(t.version === v ? { version: v, nodes: t.nodes } : undefined))
      .catch(() => setGuideTree(undefined));
  }, [guide, treeVersion]);

  const stageIndex = guide ? currentStage(guide, state, character.level ?? own?.level) : 0;
  // Guides that offer alternatives (maxroll planners with two endgame trees, say) show one version's stages.
  const versions = guide ? guideVersions(guide) : [];
  const version = guide ? pickVersion(guide, state.version) : undefined;
  const shown = guide ? stagesIn(guide, version) : [];
  const shownAt = shown.indexOf(stageIndex);
  const stage = guide?.stages[stageIndex];
  const stageMissing = useMemo(() => (stage && tree ? missingPassives(stage.nodes, tree, guideTree?.nodes) : []), [stage, tree, guideTree]);
  const progress: Progress = useMemo(() => {
    if (own) return progressFromBuild(own);
    const ticks = state.ticks;
    return {
      gems: new Set(ticks.filter((t) => t.startsWith("gem:")).map((t) => t.slice(4))),
      nodes: new Set(ticks.filter((t) => t.startsWith("node:")).map((t) => Number(t.slice(5)))),
    };
  }, [own, state.ticks]);
  const diff = useMemo(() => (stage ? diffStage(stage, progress, tree) : undefined), [stage, progress, tree]);

  async function useGuide(code: string, source?: string) {
    const b = await buildFromCode(code);
    setBuildState({ guide: { code, source, added: today() }, stage: undefined, version: undefined, ticks: [], via: undefined });
    setChanging(false);
    // Fill in the character's class from the guide if they haven't said.
    if (!character.class && b.className) updateCharacter({ class: b.className, ascendancy: character.ascendancy ?? b.ascendancy });
  }

  if (!state.guide || changing || error) {
    return (
      <section className="pane start-pane" aria-labelledby="build-start-title">
        <div className="pane-head">
          <h2 className="pane-title" id="build-start-title">
            <BookOpen aria-hidden="true" />
            Follow a guide
          </h2>
          <div className="pane-tools">
            <HelpTip
              align="right"
              label="How Follow a guide works"
              text="Paste a maxroll guide link, a pobb.in link, or a Path of Building code. A guide that comes as files for the game's build planner (.build files, often a zip, as mobalytics offers) can be dropped here as it is. You get each stage's gems, nearest passives, and gear checked against your character."
            />
          </div>
        </div>
        <div className="pane-body">
          {error && (
            <p className="paste-error" role="alert">
              {error}
            </p>
          )}
          <PobPaste files label="Guide: maxroll link, pobb.in link or PoB code" hint="Paste a maxroll guide link, a pobb.in link or a PoB code" onCode={useGuide} />
          <p className="hint build-find">
            No guide yet? Paste the link of any maxroll.gg build guide. Guides on mobalytics.gg and poe.ninja/poe2/builds have a "Path of
            Building" or pobb.in button: copy that and paste it here. A mobalytics guide with only build planner files works too: drop the
            zip here, or pick the .build files from Documents\My Games\Path of Exile 2\BuildPlanner. You'll get your next gems, passives
            and gear, stage by stage.
          </p>
          {changing && (
            <button className="link" onClick={() => setChanging(false)}>
              Keep the current guide
            </button>
          )}
        </div>
      </section>
    );
  }
  if (!guide || !stage || !diff) {
    return (
      <section className="pane start-pane">
        <div className="pane-body">
          <p className="hint">Reading the guide…</p>
        </div>
      </section>
    );
  }

  const tickMode = !own;
  // The stage's passives on the Tree tab, compared with the player's own tree.
  const showOnTree = () => {
    if (!tree) return;
    const draft = draftsFromBuild(guide, tree, "Guide", GUIDE_SOURCE)[stageIndex];
    if (!draft) return;
    const { dropped: _d, droppedIds: _i, ...stageLoadout } = draft;
    const classMatches = character.class && guide.className && character.class.toLowerCase() === guide.className.toLowerCase();
    updateTreeState((s) =>
      showGuideStage(s, stageLoadout, classMatches ? { className: guide.className, ascendancy: character.ascendancy ?? guide.ascendancy } : { className: guide.className, ascendancy: guide.ascendancy }),
    );
    window.location.hash = "#/tree";
  };
  const main = guide.mainSkill ?? mainSkill(stage);
  const askAbout = () =>
    sendToChat(
      `I'm following a ${[guide.ascendancy, guide.className].filter(Boolean).join(" ")} guide${main ? ` (${main})` : ""}, at the "${stage.title}" stage. What should I do next and why?`,
    );
  const gems = stage.skills.filter((g) => g.enabled && g.gems.length).flatMap((g) => g.gems);
  const seen = new Set<string>();
  const stageGems = gems
    .filter((g) => !seen.has(gemKey(g.name)) && seen.add(gemKey(g.name)))
    .map((g) => ({ ...g, have: progress.gems.has(gemKey(g.name)) }))
    .sort((a, b) => Number(a.have) - Number(b.have) || Number(a.support) - Number(b.support));
  const haveGems = stageGems.filter((g) => g.have).length;
  // Notables and keystones of this stage the player ticked, so a wrong tick can be taken back.
  const ticked = tickMode && tree
    ? stage.nodes
        .filter((id) => progress.nodes.has(id) && tree[id] && (tree[id][1] === "n" || tree[id][1] === "k"))
        .map((id) => ({ id, name: tree[id][0] }))
    : [];
  const passives = [
    ...diff.nextPassives.slice(0, 8).map((p) => ({ ...p, tag: `${p.kind}${p.points < 99 ? ` · ${p.points} pt${p.points === 1 ? "" : "s"} away` : ""}` })),
    ...diff.ascendancy.map((p) => ({ ...p, tag: "ascendancy" })),
  ];

  return (
    <>
      <section className="pane guide-head" aria-labelledby="guide-title">
        <div className="pane-body">
          <div>
            <h2 className="guide-name" id="guide-title">
              {[guide.ascendancy ?? guide.className, main].filter(Boolean).join(" · ") || "Your guide"}
            </h2>
            <p className="guide-meta">
              <span>
                {guide.className}
                {guide.level ? `, level ${guide.level} in the guide` : ""}
              </span>
              {state.guide.source && (
                <a href={state.guide.source} target="_blank" rel="noreferrer">
                  {sourceName(state.guide.source)} ↗
                </a>
              )}
              <button className="link link-quiet" onClick={() => setChanging(true)}>
                Change guide
              </button>
            </p>
            {stageMissing.length > 0 && (
              <p className="guide-warn" role="note">
                This guide was made for patch {formatPatch(guide.treeVersion) || "an older patch"}.{" "}
                {stageMissing.length === 1 ? "One of its passives isn't" : `${stageMissing.length} of its passives aren't`} in the {formatPatch(treeVersion)} tree, so the steps below leave{" "}
                {stageMissing.length === 1 ? "it" : "them"} out: {listMissing(stageMissing, 6)}. Look for an updated version of the guide, or see it on the{" "}
                {formatPatch(guide.treeVersion)} tree in the Tree tab (Patch switch).
              </p>
            )}
            {character.class && guide.className && character.class.toLowerCase() !== guide.className.toLowerCase() && (
              <p className="guide-warn" role="note">
                This guide is for a {guide.className}, and your character is a {character.class}. Its passives start from the {guide.className}'s
                corner of the tree, so pick a {character.class} guide, or change your class if you're starting this build.
              </p>
            )}
          </div>
          <div className="stepper-col">
            {versions.length > 1 && (
              <div className="guide-versions" role="group" aria-labelledby="guide-versions-label">
                <span className="guide-versions-label" id="guide-versions-label">
                  Version
                </span>
                <span className="guide-versions-list">
                  {versions.map((v) => (
                    <button
                      key={v}
                      type="button"
                      className={`guide-version${v === version ? " is-on" : ""}`}
                      aria-pressed={v === version}
                      title={`The guide's "${v}" version`}
                      onClick={() => setBuildState({ version: v, stage: undefined })}
                    >
                      {v}
                    </button>
                  ))}
                </span>
                <HelpTip
                  label="About versions"
                  align="right"
                  text={`This guide offers ${versions.length} alternative builds side by side. Pick the one you follow; the stage still follows your level within it.`}
                />
              </div>
            )}
            <div className="stepper">
              {shown.length > 1 && (
                <div className="steps" role="group" aria-label="Guide stages">
                  {shown.map((i, n) => {
                    const s = guide.stages[i];
                    return (
                      <button
                        key={i}
                        className={`step${n < shownAt ? " step-past" : n === shownAt ? " step-now" : ""}`}
                        aria-pressed={i === stageIndex}
                        title={`${s.title}${s.level ? ` (level ${s.level}+)` : ""}`}
                        onClick={() => setBuildState({ stage: i })}
                      >
                        {n + 1}
                      </button>
                    );
                  })}
                </div>
              )}
              <div className="stepper-text">
                <strong>
                  Stage {shownAt + 1} of {shown.length}
                </strong>
                <span>
                  {stage.title}
                  {state.stage !== undefined && state.stage === stageIndex && shown.length > 1 ? (
                    <>
                      {" · "}
                      <button className="link" onClick={() => setBuildState({ stage: undefined })}>
                        Follow my level
                      </button>
                    </>
                  ) : character.level || own?.level ? (
                    ` · for your level ${character.level ?? own?.level}`
                  ) : (
                    ""
                  )}
                </span>
              </div>
            </div>
          </div>
          <div className="guide-tools">
            {own ? (
              <span>
                Compared with your PoB ({own.ascendancy ?? own.className}, level {own.level}, pasted {state.own?.added}).{" "}
                <button className="link" onClick={() => setBuildState({ own: undefined })}>
                  Stop comparing
                </button>
              </span>
            ) : (
              <details>
                <summary>Tick off what you have, or paste your own PoB to check automatically</summary>
                <PobPaste label="Your own PoB" hint="In Path of Building: Import/Export → Generate → Copy, then paste here" onCode={async (code) => setBuildState({ own: { code, added: today() } })} />
              </details>
            )}
            {connected && (
              <button className="btn btn-sm" onClick={askAbout}>
                Ask what to do next
              </button>
            )}
          </div>
        </div>
      </section>

      <div className="build-cols">
        <section className="pane" aria-labelledby="build-tree">
          <div className="pane-head">
            <div>
              <h2 className="pane-title" id="build-tree">
                <Network aria-hidden="true" />
                Next passives
              </h2>
              <span className="pane-sub">{tree ? `${diff.pointsLeft} guide point${diff.pointsLeft === 1 ? "" : "s"} you haven't taken` : "Loading the tree"}</span>
            </div>
            {tree && (
              <div className="pane-tools">
                <button className="btn btn-sm" onClick={showOnTree} title="Open the Tree tab with this stage's passives next to your tree">
                  <Network aria-hidden="true" />
                  See it on the tree
                </button>
              </div>
            )}
          </div>
          {!tree ? (
            <p className="list-empty">Loading the passive tree…</p>
          ) : passives.length === 0 ? (
            <p className="list-empty">You have every passive for this stage.</p>
          ) : (
            <ol className="list">
              {passives.map((p, i) => (
                <li key={p.id} className={`row-card${i === 0 ? " row-card-next" : ""}${tickMode ? "" : " row-plain"}`}>
                  <div className="row-head">
                    {tickMode && <input type="checkbox" aria-label={`I have ${p.name}`} checked={false} onChange={() => tickPassive(p.id, p.path)} />}
                    <span className="row-name">{p.name}</span>
                  </div>
                  <span className={`tag${i === 0 ? " tag-gold" : ""}`}>{p.tag}</span>
                  {p.stats.length > 0 && <p className="row-text">{p.stats.join(" · ")}</p>}
                </li>
              ))}
            </ol>
          )}
          {tickMode && tree && passives.length > 0 && <p className="list-foot">Ticking one counts the points on the way too.</p>}
          {ticked.length > 0 && (
            <details className="ticked">
              <summary>
                {ticked.length} ticked off · untick to bring {ticked.length === 1 ? "it" : "one"} back
              </summary>
              <ul className="list">
                {ticked.map((p) => (
                  <li key={p.id} className="row-card row-card-done">
                    <label className="row-head">
                      <input type="checkbox" checked aria-label={`I don't have ${p.name}`} onChange={() => untickPassive(p.id)} />
                      <span className="row-name">{p.name}</span>
                    </label>
                  </li>
                ))}
              </ul>
              <button className="link link-quiet" onClick={untickAllPassives}>
                Untick all passives
              </button>
            </details>
          )}
        </section>

        <section className="pane" aria-labelledby="build-gems">
          <div className="pane-head">
            <div>
              <h2 className="pane-title" id="build-gems">
                <Gem aria-hidden="true" />
                Gems still to get
              </h2>
              <span className="pane-sub">{diff.missingGems.length ? `${diff.missingGems.length} remaining` : "All collected"}</span>
            </div>
          </div>
          {stageGems.length === 0 ? (
            <p className="list-empty">This stage lists no gems.</p>
          ) : (
            <ul className="list">
              {stageGems.map((gem) => {
                const label = `${gem.name}`;
                const level = [gem.level > 1 ? `Level ${gem.level}` : "", gem.quality ? `${gem.quality}%` : ""].filter(Boolean).join(" · ");
                const body = (
                  <>
                    {tickMode ? (
                      <input type="checkbox" checked={gem.have} onChange={() => toggleTick(`gem:${gemKey(gem.name)}`)} aria-label={`I have ${gem.name}`} />
                    ) : gem.have ? (
                      <Check aria-label="You have it" width={17} height={17} color="var(--green)" />
                    ) : null}
                    <GemIcon name={gem.name} gems={gemData} support={gem.support} />
                    <GemTip name={gem.name} level={gem.level || 1}>
                      <span className="row-name">{label}</span>
                    </GemTip>
                    {level && <span className="gem-level">{level}</span>}
                  </>
                );
                return (
                  <li key={gem.name} className={`row-card${gem.have ? " row-card-done" : ""}`}>
                    {tickMode ? <label className="row-head">{body}</label> : <div className="row-head">{body}</div>}
                    {gem.support && <span className="tag">Support</span>}
                  </li>
                );
              })}
            </ul>
          )}
          {haveGems > 0 && (
            <p className="list-foot">
              <Check aria-hidden="true" />
              {haveGems} of {stageGems.length} collected
            </p>
          )}
        </section>

        <section className="pane" aria-labelledby="build-gear">
          <div className="pane-head">
            <div>
              <h2 className="pane-title" id="build-gear">
                <Shield aria-hidden="true" />
                Guide gear
              </h2>
              <span className="pane-sub">{stage.gear.length ? `${stage.gear.length} slots` : "None listed"}</span>
            </div>
          </div>
          {stage.gear.length === 0 ? (
            <p className="list-empty">This stage of the guide lists no gear.</p>
          ) : (
            <ul className="list">
              {stage.gear.map((g) => (
                <li key={g.slot}>
                  <button className={`gear-slot gear-${RARITY_CLASS[g.item.rarity] ?? "normal"}`} aria-expanded={!closedSlots.has(g.slot)} onClick={() => toggleSlot(g.slot)}>
                    <span className="gear-label">{g.slot}</span>
                    <span className="gear-name">{g.item.rarity === "Rare" ? g.item.baseType : g.item.name}</span>
                    <ChevronDown aria-hidden="true" />
                  </button>
                  {!closedSlots.has(g.slot) && (
                    <div className="gear-open">
                      <ItemTooltip item={g.item} />
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {guide.notes && (
        <details className="pane notes">
          <summary className="pane-head">
            <h2 className="pane-title">
              <ScrollText aria-hidden="true" />
              The guide's notes
            </h2>
          </summary>
          <div className="pane-body">
            <pre>{guide.notes}</pre>
          </div>
        </details>
      )}
    </>
  );
}

// The gem's own icon from the game art; a small diamond while it loads or if there's none.
function GemIcon({ name, gems, support }: { name: string; gems?: Record<string, GemSummary>; support?: boolean }) {
  const [failed, setFailed] = useState(false);
  const icon = gems && !failed ? artUrl(findGem(gems, name)?.[1].icon) : undefined;
  if (icon) return <img className="gem-icon" src={icon} alt="" loading="lazy" onError={() => setFailed(true)} />;
  return <span className={`gem-dot${support ? " gem-dot-support" : ""}`} aria-hidden="true" />;
}
