// The level-up nudge bar (D19): shown in the app, the companion and the item window when the
// character's level goes up (from the game's log through the overlay, the bridge, or the card).
import { ArrowUpCircle, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { getKey } from "../ai/openrouter.ts";
import { buildFromCode, loadTree } from "../build/load.ts";
import { versionView } from "../build/pob.ts";
import { getBuildState } from "../build/store.ts";
import { getCharacter, useCharacter } from "../character/store.ts";
import { buildGraph, type TreeData } from "../tree/graph.ts";
import { levelNudge, nudgeText, turnQuestion, type Nudge, type NudgeGuide } from "../tree/levelNudge.ts";
import { buildRoute } from "../tree/route.ts";
import { cachedGoals } from "../tree/routeGoals.ts";
import { GUIDE_SOURCE, getTreeState } from "../tree/store.ts";
import { sendToChat } from "./Chat.tsx";

const ASK = "ec.levelAsk";
const ASKED = "ec.levelAsked";

export const autoAskOn = () => localStorage.getItem(ASK) === "1";

let fromLog: number | undefined;
/** The overlay read this level from the game's log in this window: only here may the chat be asked. */
export function noteLogLevel(level: number) {
  fromLog = level;
}

/** The guide, its route and the player's passives, for the nudge. Undefined without a guide. */
async function loadNudgeGuide(): Promise<NudgeGuide | undefined> {
  const state = getBuildState();
  const code = state.guide?.code;
  if (!code) return undefined;
  const tree = getTreeState();
  const [full, data] = await Promise.all([buildFromCode(code), loadTree(tree.treeVersion)]);
  const build = versionView(full, state.version);
  const graph = buildGraph(data as unknown as TreeData);
  const route = buildRoute(build, graph, cachedGoals(code));
  const own = tree.loadouts.find((l) => l.id === tree.activeId && l.source !== GUIDE_SOURCE) ?? tree.loadouts.find((l) => l.source !== GUIDE_SOURCE);
  return { build, route, graph, mine: new Set(own?.nodes ?? []) };
}

/** Asks the chat once per character and level, if the player turned it on and it's a turning point. */
function maybeAsk(n: Nudge) {
  if (!n.turns.length || !autoAskOn() || !getKey() || fromLog !== n.to) return;
  fromLog = undefined;
  const who = getCharacter().name;
  const key = `${who ?? ""}:${n.to}`;
  if (localStorage.getItem(ASKED) === key) return;
  localStorage.setItem(ASKED, key);
  sendToChat(turnQuestion(n, who));
}

export function LevelNudge({ onTree, asker = false }: { onTree?: () => void; asker?: boolean }) {
  const level = useCharacter().level;
  const seen = useRef(level);
  const [nudge, setNudge] = useState<Nudge>();
  const [ask, setAsk] = useState(autoAskOn);

  useEffect(() => {
    const from = seen.current;
    seen.current = level;
    if (!level || !from || level <= from) return;
    let live = true;
    loadNudgeGuide()
      .catch(() => undefined)
      .then((guide) => {
        if (!live) return;
        const n = levelNudge(from, level, guide);
        setNudge(n);
        if (asker) maybeAsk(n);
      });
    return () => {
      live = false;
    };
  }, [level, asker]);

  if (!nudge) return null;
  return (
    <section className="level-nudge" role="status" aria-live="polite">
      <ArrowUpCircle className="level-nudge-icon" aria-hidden="true" />
      <div className="level-nudge-body">
        <p>
          <b>Level {nudge.to}.</b> {nudgeText(nudge)}
        </p>
        {nudge.turns.length > 0 && <p className="level-nudge-turn">Turning point: {nudge.turns.join("; ")}.</p>}
        <div className="level-nudge-tools">
          {nudge.take.length > 0 && onTree && (
            <button type="button" className="link" onClick={onTree}>
              Show on the tree
            </button>
          )}
          {asker && getKey() && (
            <label className="level-nudge-ask">
              <input
                type="checkbox"
                checked={ask}
                onChange={(e) => {
                  localStorage.setItem(ASK, e.target.checked ? "1" : "0");
                  setAsk(e.target.checked);
                }}
              />
              Ask the chat at turning points
            </label>
          )}
        </div>
      </div>
      <button type="button" className="icon-btn" onClick={() => setNudge(undefined)} aria-label="Hide the level-up note">
        <X size={14} aria-hidden="true" />
      </button>
    </section>
  );
}
