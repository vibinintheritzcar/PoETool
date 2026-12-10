import { useEffect, useMemo, useState } from "react";
import { diffStage, gemKey, progressFromBuild, type Progress, type Tree } from "../build/compare.ts";
import { buildFromCode, codeFromPaste, loadTree } from "../build/load.ts";
import { mainSkill, PobError, stageForLevel, type Build } from "../build/pob.ts";
import { addTicks, setBuildState, toggleTick, useBuildState } from "../build/store.ts";
import { updateCharacter, useCharacter } from "../character/store.ts";
import { sendToChat } from "./Chat.tsx";
import { ItemTooltip } from "./ItemTooltip.tsx";
import { useConnected } from "./useAi.ts";

const today = () => new Date().toISOString().slice(0, 10);
const RARITY_CLASS: Record<string, string> = { Unique: "unique", Rare: "rare", Magic: "magic" };

/** Paste box that turns a PoB code or pobb.in link into a stored code. */
function PobPaste({ label, hint, onCode }: { label: string; hint: string; onCode: (code: string, source?: string) => Promise<void> }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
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
    <div className="pob-paste">
      <label className="paste-label" htmlFor={`pob-${label}`}>
        {label}
      </label>
      <textarea id={`pob-${label}`} className="paste-box" rows={3} placeholder={hint} value={text} disabled={busy} onChange={(e) => void read(e.target.value)} />
      {busy && <p className="paste-note">Reading the build…</p>}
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
  const [error, setError] = useState<string>();
  const [openSlot, setOpenSlot] = useState<string>();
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
      .then((t) => setTree(t.nodes))
      .catch(() => {});
  }, []);

  const stageIndex = guide ? Math.min(state.stage ?? stageForLevel(guide, character.level ?? own?.level), guide.stages.length - 1) : 0;
  const stage = guide?.stages[stageIndex];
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
    setBuildState({ guide: { code, source, added: today() }, stage: undefined, ticks: [] });
    setChanging(false);
    // Fill in the character's class from the guide if they haven't said.
    if (!character.class && b.className) updateCharacter({ class: b.className, ascendancy: character.ascendancy ?? b.ascendancy });
  }

  if (!state.guide || changing || error) {
    return (
      <div className="build">
        <p className="build-intro">
          Guides on maxroll, mobalytics and poe.ninja share a Path of Building code or a pobb.in link. Paste it and you get each stage's gems, passives and gear, checked against
          where you are.
        </p>
        {error && (
          <p className="paste-error" role="alert">
            {error}
          </p>
        )}
        <PobPaste label="Your guide's PoB" hint="Paste a PoB code or a pobb.in link" onCode={useGuide} />
        {changing && (
          <button className="link" onClick={() => setChanging(false)}>
            Keep the current guide
          </button>
        )}
      </div>
    );
  }
  if (!guide || !stage || !diff) return <p className="build-intro">Reading the guide…</p>;

  const tickMode = !own;
  const main = guide.mainSkill ?? mainSkill(stage);
  const askAbout = () =>
    sendToChat(
      `I'm following a ${[guide.ascendancy, guide.className].filter(Boolean).join(" ")} guide${main ? ` (${main})` : ""}, at the "${stage.title}" stage. What should I do next and why?`,
    );

  return (
    <div className="build">
      <div className="build-head">
        <div>
          <p className="build-name">{[guide.ascendancy ?? guide.className, main].filter(Boolean).join(" · ") || "Guide"}</p>
          <p className="build-meta">
            {guide.className}
            {guide.level ? `, level ${guide.level} in the guide` : ""}
            {state.guide.source && (
              <>
                {" · "}
                <a href={state.guide.source} target="_blank" rel="noreferrer">
                  pobb.in ↗
                </a>
              </>
            )}
          </p>
        </div>
        <button className="link" onClick={() => setChanging(true)}>
          Change guide
        </button>
      </div>

      <div className="build-bar">
        <label className="build-stage">
          Stage
          <select value={stageIndex} onChange={(e) => setBuildState({ stage: Number(e.target.value) })}>
            {guide.stages.map((s, i) => (
              <option key={i} value={i}>
                {s.title}
                {s.level ? ` (level ${s.level}+)` : ""}
              </option>
            ))}
          </select>
        </label>
        {state.stage !== undefined && guide.stages.length > 1 && (
          <button className="link" onClick={() => setBuildState({ stage: undefined })}>
            Follow my level
          </button>
        )}
        {connected && (
          <button className="btn" onClick={askAbout}>
            Ask what to do next
          </button>
        )}
      </div>

      <div className="build-you">
        {own ? (
          <p>
            Compared with your PoB ({own.ascendancy ?? own.className}, level {own.level}, pasted {state.own?.added}).{" "}
            <button className="link" onClick={() => setBuildState({ own: undefined })}>
              Stop comparing
            </button>
          </p>
        ) : (
          <details>
            <summary>Tick off what you have, or paste your own PoB to check automatically</summary>
            <PobPaste label="Your own PoB" hint="In Path of Building: Import/Export → Generate → Copy, then paste here" onCode={async (code) => setBuildState({ own: { code, added: today() } })} />
          </details>
        )}
      </div>

      <section className="build-section" aria-labelledby="build-gems">
        <h2 id="build-gems">Gems</h2>
        {diff.missingGems.length === 0 ? (
          <p className="build-done">You have every gem for this stage.</p>
        ) : (
          <p className="build-sub">
            {diff.missingGems.length} still to get. {tickMode ? "Click a gem when you have it." : "Ticked ones you already have."} Skill gems are gold, supports follow them.
          </p>
        )}
        <div className="gem-groups">
          {stage.skills
            .filter((g) => g.enabled && g.gems.length)
            .map((g, i) => (
              <div key={i} className="gem-group">
                {g.gems.map((gem) => {
                  const have = progress.gems.has(gemKey(gem.name));
                  const cls = `gem-chip${gem.support ? " gem-support" : ""}${have ? " gem-have" : ""}`;
                  const text = `${gem.name}${gem.level > 1 ? ` ${gem.level}` : ""}${gem.quality ? ` · ${gem.quality}%` : ""}`;
                  return tickMode ? (
                    <button key={gem.name} className={cls} aria-pressed={have} onClick={() => toggleTick(`gem:${gemKey(gem.name)}`)} title={have ? "You have it (click to untick)" : "Click when you have it"}>
                      {have ? "✓ " : ""}
                      {text}
                    </button>
                  ) : (
                    <span key={gem.name} className={cls}>
                      {have ? "✓ " : ""}
                      {text}
                    </span>
                  );
                })}
              </div>
            ))}
        </div>
      </section>

      <section className="build-section" aria-labelledby="build-tree">
        <h2 id="build-tree">Passives</h2>
        {!tree ? (
          <p className="build-sub">Loading the passive tree…</p>
        ) : diff.pointsLeft === 0 && diff.ascendancy.length === 0 ? (
          <p className="build-done">You have every passive for this stage.</p>
        ) : (
          <>
            <p className="build-sub">
              {diff.pointsLeft} point{diff.pointsLeft === 1 ? "" : "s"} still to spend in this stage. Take these next, nearest first
              {tickMode ? " (tick one when you have it, and the points on the way count too)" : ""}:
            </p>
            <ol className="passives">
              {diff.nextPassives.slice(0, 8).map((p) => (
                <li key={p.id} className={`passive passive-${p.kind}`}>
                  <div className="passive-head">
                    {tickMode && <input type="checkbox" aria-label={`I have ${p.name}`} checked={false} onChange={() => addTicks(p.path.map((id) => `node:${id}`))} />}
                    <span className="passive-name">{p.name}</span>
                    <span className="passive-kind">{p.kind}</span>
                    {p.points < 99 && <span className="passive-points">{p.points} pt{p.points === 1 ? "" : "s"}</span>}
                  </div>
                  <p className="passive-stats">{p.stats.join(" · ")}</p>
                </li>
              ))}
            </ol>
            {diff.ascendancy.length > 0 && (
              <>
                <h3>Ascendancy</h3>
                <ol className="passives">
                  {diff.ascendancy.map((p) => (
                    <li key={p.id} className="passive passive-ascendancy">
                      <div className="passive-head">
                        {tickMode && <input type="checkbox" aria-label={`I have ${p.name}`} checked={false} onChange={() => addTicks(p.path.map((id) => `node:${id}`))} />}
                        <span className="passive-name">{p.name}</span>
                      </div>
                      <p className="passive-stats">{p.stats.join(" · ")}</p>
                    </li>
                  ))}
                </ol>
              </>
            )}
          </>
        )}
      </section>

      {stage.gear.length > 0 && (
        <section className="build-section" aria-labelledby="build-gear">
          <h2 id="build-gear">Gear the guide uses</h2>
          <p className="build-sub">Click a slot to see the item.</p>
          <div className="gear-grid">
            {stage.gear.map((g) => (
              <button key={g.slot} className={`gear-slot gear-${RARITY_CLASS[g.item.rarity] ?? "normal"}`} aria-expanded={openSlot === g.slot} onClick={() => setOpenSlot(openSlot === g.slot ? undefined : g.slot)}>
                <span className="gear-label">{g.slot}</span>
                <span className="gear-name">{g.item.rarity === "Rare" ? g.item.baseType : g.item.name}</span>
              </button>
            ))}
          </div>
          {openSlot && stage.gear.find((g) => g.slot === openSlot) && (
            <div className="gear-open">
              <ItemTooltip item={stage.gear.find((g) => g.slot === openSlot)!.item} />
            </div>
          )}
        </section>
      )}

      {guide.notes && (
        <details className="build-section build-notes">
          <summary>The guide's notes</summary>
          <pre>{guide.notes}</pre>
        </details>
      )}
    </div>
  );
}
