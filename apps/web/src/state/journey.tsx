// Journey state: your character, the target build, plan progress and display preferences.
// Saved in the browser only.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { AdviceResult } from "../ai/advice.ts";
import { EngineClient } from "../engine/client.ts";
import type { BootInfo } from "../engine/protocol.ts";
import { diffBuilds, type RealDiff } from "../data/diff.ts";
import { buildFromEngine, problemsFor, verdictFor } from "../data/fromEngine.ts";
import {
  chooseSteps,
  measureCandidates,
  measurePairs,
  rankingKey,
  type Goal,
  type Pair,
  type RankStage,
  type Ranking,
} from "../data/ranking.ts";
import type { BuildDiff, BuildView, Problem, ResistanceGaps, Stats, UpgradeStep } from "../data/types.ts";
import type { BuildProfile } from "./profiles.ts";

export type Role = "character" | "target";
const ROLES = ["character", "target"] as const;
export type EngineStatus = "off" | "booting" | "ready" | "error";
type Saved = { kind: "example" } | { kind: "code"; code: string } | null;

interface Persisted {
  character: Saved;
  target: Saved;
  done: string[];
  goal?: Goal;
  previous?: Stats | null;
}

const STORAGE_KEY = "poetool.journey.v1";
/** The last AI advice, kept apart from the journey so a bad entry never blocks loading builds. */
const ADVICE_KEY = "poetool.advice.v1";

function readAdvice(): AdviceResult | null {
  try {
    const raw = localStorage.getItem(ADVICE_KEY);
    return raw ? (JSON.parse(raw) as AdviceResult) : null;
  } catch {
    return null;
  }
}

function readPersisted(): Persisted {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const saved: Persisted = { character: null, target: null, done: [], ...JSON.parse(raw) };
      if (saved.character?.kind === "example")
        return { ...saved, character: null, target: saved.target?.kind === "code" ? saved.target : null, done: [], previous: null };
      if (saved.target?.kind === "example")
        return { ...saved, target: null, done: saved.done.filter((id) => !id.startsWith("rank-gear-")) };
      return saved;
    }
  } catch {
    // Unreadable storage starts fresh.
  }
  return { character: null, target: null, done: [] };
}

export interface RankingState {
  status: "off" | "busy" | "done";
  /** The kind being measured while busy. */
  stage?: RankStage;
  /** How many changes were measured, and how many became steps. */
  measured: number;
  steps: number;
  failed: RankStage[];
}

export class ImportError extends Error {}

async function fetchExample(role: Role): Promise<string> {
  const response = await fetch(`${import.meta.env.BASE_URL}examples/${role}.txt`);
  if (!response.ok) throw new ImportError("The example build couldn't be downloaded. Check your connection and try again.");
  return (await response.text()).trim();
}

function friendlyError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes("POETOOL_BUILD_TOO_LARGE")) return "This build is too large to open here. Open it in Path of Building desktop.";
  if (msg.includes("POETOOL_ENGINE_TIMEOUT"))
    return "Calculating this build took too long. Try again or open it in Path of Building desktop.";
  if (msg.split("\n", 1)[0] === "POETOOL_UNSUPPORTED_TREE") {
    return `This build uses a newer passive tree than Path of Building ${__POB_VERSION__}, which POETool runs. That happens right after a game update, until Path of Building releases its update; POETool updates the same day. Until then, open it in Path of Building for PoE 2 if yours is up to date.`;
  }
  if (/decode|inflate|base64|xml|parse/i.test(msg)) {
    return "That doesn't look like a Path of Building code. In Path of Building, open Import/Export, copy the whole code, then paste it here.";
  }
  return "The calculation engine couldn't read that build. Check you copied the whole code, then try again.";
}

interface JourneyValue {
  character: BuildView | null;
  target: BuildView | null;
  loading: Partial<Record<Role, boolean>>;
  restoreErrors: Partial<Record<Role, string>>;
  storageError: boolean;
  engine: EngineStatus;
  steps: UpgradeStep[];
  done: string[];
  nextStepId: string | null;
  preview: string | null;
  problems: Problem[];
  verdict: string;
  /** Part-by-part differences between the character and the target. */
  realDiff: RealDiff | null;
  /** The last AI advice for this character; its steps follow the ranked steps in the plan. */
  advice: AdviceResult | null;
  /** Path of Building's ranking of measured changes for this character and target. */
  ranking: RankingState;
  /** Plan steps that do clearly more together, measured after the ranking (D31). */
  pairs: Pair[];
  goal: Goal;
  setGoal(goal: Goal): void;
  /** The character's stats. */
  current: Stats;
  previous: Stats | null;
  /** The previewed step's isolated result. */
  previewed: Stats | null;
  previewGaps?: ResistanceGaps;
  isExample: boolean;
  bootInfo: BootInfo | null;
  /** The shared engine worker, started on first use. */
  getEngine(): Promise<EngineClient>;
  importCode(role: Role, code: string, refresh?: boolean): Promise<void>;
  openProfile(profile: BuildProfile): Promise<void>;
  retrySavedBuilds(): void;
  clear(role: Role): void;
  toggleDone(id: string): void;
  setPreview(id: string | null): void;
  setAdvice(advice: AdviceResult | null): void;
  /** Takes one AI step out of the plan. */
  removeStep(id: string): void;
}

const JourneyContext = createContext<JourneyValue | null>(null);

export function JourneyProvider({ children, practice = false }: { children: ReactNode; practice?: boolean }) {
  const [initial] = useState<Persisted>(() =>
    practice ? { character: { kind: "example" }, target: { kind: "example" }, done: [] } : readPersisted(),
  );
  const [saved, setSaved] = useState<Record<Role, Saved>>({ character: initial.character, target: initial.target });
  const [builds, setBuilds] = useState<Record<Role, BuildView | null>>({
    character: null,
    target: null,
  });
  const [loading, setLoading] = useState<Partial<Record<Role, boolean>>>({
    character: !!initial.character,
    target: !!initial.target,
  });
  const [restoreErrors, setRestoreErrors] = useState<Partial<Record<Role, string>>>({});
  const [storageError, setStorageError] = useState(false);
  const [engine, setEngine] = useState<EngineStatus>("off");
  const [done, setDone] = useState<string[]>(initial.done);
  const [preview, setPreview] = useState<string | null>(null);
  const [previous, setPrevious] = useState<Stats | null>(initial.previous ?? null);
  const [bootInfo, setBootInfo] = useState<BootInfo | null>(null);
  const [advice, setAdviceState] = useState<AdviceResult | null>(() => (practice ? null : readAdvice()));
  const [goal, setGoalState] = useState<Goal>(initial.goal ?? "balanced");
  const [ranking, setRanking] = useState<Ranking | null>(null);
  const [rankStage, setRankStage] = useState<RankStage | null>(null);
  const [pairs, setPairs] = useState<{ key: string; pairs: Pair[] } | null>(null);
  const rankingFor = useRef<string | null>(null);
  const clientRef = useRef<EngineClient | null>(null);
  const bootRef = useRef<Promise<EngineClient> | null>(null);
  const requests = useRef<Partial<Record<Role, symbol>>>({});
  const openCodes = useRef<Partial<Record<Role, string>>>({});

  useEffect(() => {
    if (practice) return;
    const data: Persisted = { character: saved.character, target: saved.target, done, goal, previous };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }, [saved, done, goal, previous, practice]);

  useEffect(() => {
    if (practice) return;
    try {
      if (advice) localStorage.setItem(ADVICE_KEY, JSON.stringify(advice));
      else localStorage.removeItem(ADVICE_KEY);
    } catch {
      setStorageError(true);
    }
  }, [advice, practice]);

  const setAdvice = useCallback((next: AdviceResult | null) => {
    setPreview(null);
    setAdviceState(next);
  }, []);

  const setGoal = useCallback((next: Goal) => {
    setPreview(null);
    setGoalState(next);
  }, []);

  const removeStep = useCallback((id: string) => {
    setPreview(null);
    setAdviceState((a) => (a ? { ...a, steps: a.steps.filter((s) => s.id !== id) } : a));
    setDone((d) => d.filter((x) => x !== id));
  }, []);

  const getEngine = useCallback(() => {
    if (!bootRef.current || clientRef.current?.closed) {
      setEngine("booting");
      const client = new EngineClient();
      clientRef.current = client;
      bootRef.current = client.call("boot").then(
        (info) => {
          if (clientRef.current === client) {
            setBootInfo(info);
            setEngine("ready");
          }
          return client;
        },
        (err: unknown) => {
          if (clientRef.current === client) {
            setEngine("error");
            bootRef.current = null;
            clientRef.current = null;
          }
          client.terminate();
          throw err;
        },
      );
    }
    return bootRef.current;
  }, []);

  useEffect(
    () => () => {
      clientRef.current?.terminate();
      clientRef.current = null;
      bootRef.current = null;
      requests.current = {};
    },
    [],
  );

  // Rank as soon as a real character (and its target, if one is opening) has loaded, so the plan
  // and "See the fix" are ready by the time the player looks. Runs once per character and target.
  useEffect(() => {
    const character = builds.character;
    if (!character?.code || loading.character || loading.target) return;
    const target = builds.target;
    const key = rankingKey(character, target);
    if (rankingFor.current === key) return;
    rankingFor.current = key;
    setRanking(null);
    void (async () => {
      try {
        const client = await getEngine();
        const result = await measureCandidates(client, character, target, (stage) => {
          if (rankingFor.current === key) setRankStage(stage);
        });
        if (rankingFor.current === key) setRanking(result);
        // Then the top steps two at a time, in the background: the plan is already on screen.
        if (rankingFor.current === key && result.candidates.length) {
          const found = await measurePairs(client, character.code!, result);
          if (rankingFor.current === key) setPairs({ key, pairs: found });
        }
      } catch (err) {
        console.warn("POETool: couldn't rank next steps", err);
        if (rankingFor.current === key) setRanking({ key, candidates: [], measured: 0, failed: ["fixes", "gems", "passives", "gear"] });
      } finally {
        if (rankingFor.current === key) setRankStage(null);
      }
    })();
  }, [builds, loading.character, loading.target, getEngine]);

  const finishLoad = useCallback((role: Role) => {
    delete requests.current[role];
    setLoading((l) => ({ ...l, [role]: false }));
  }, []);

  const loadCode = useCallback(
    async (role: Role, source: string | { example: true }, restoring = false, beforeRefresh?: Stats) => {
      const request = Symbol();
      requests.current[role] = request;
      setLoading((l) => ({ ...l, [role]: true }));
      try {
        const example = typeof source !== "string";
        // The example is a real build, bundled as a PoB code and calculated like any paste.
        const code = example ? await fetchExample(role) : source;
        const client = await getEngine();
        const result = await client.call("loadCode", code);
        if (requests.current[role] !== request) throw new ImportError("A newer build replaced this request.");
        const changed = openCodes.current[role] !== code;
        openCodes.current[role] = code;
        setBuilds((b) => ({ ...b, [role]: buildFromEngine(result, code, role, example) }));
        setRestoreErrors((errors) => ({ ...errors, [role]: undefined }));
        if (!restoring) {
          setSaved((s) => ({ ...s, [role]: example ? { kind: "example" } : { kind: "code", code } }));
          if (changed) {
            setDone((previous) => (role === "character" ? [] : previous.filter((id) => !id.startsWith("rank-gear-"))));
            setPreview(null);
            if (role === "character") setPrevious(beforeRefresh ?? null);
          }
        }
      } catch (err) {
        const error = err instanceof ImportError ? err : new ImportError(friendlyError(err));
        if (!restoring) throw error;
        if (requests.current[role] === request) setRestoreErrors((errors) => ({ ...errors, [role]: error.message }));
      } finally {
        if (requests.current[role] === request) finishLoad(role);
      }
    },
    [finishLoad, getEngine],
  );

  const importCode = useCallback(
    async (role: Role, raw: string, refresh = false) => {
      if (raw.length > 1024 * 1024) throw new ImportError("This build is too large to open here. Open it in Path of Building desktop.");
      const code = raw.trim();
      if (!code) throw new ImportError("Paste a Path of Building code first.");
      if (/^https?:\/\//i.test(code)) {
        throw new ImportError("Open the link, copy its Path of Building code, and paste the code here.");
      }
      await loadCode(role, code, false, refresh && role === "character" ? builds.character?.stats : undefined);
    },
    [loadCode, builds.character],
  );

  const openProfile = useCallback(
    async ({ characterCode, targetCode, progress }: BuildProfile) => {
      if (ROLES.some((role) => requests.current[role])) throw new ImportError("Another build is still opening.");
      const request = Symbol();
      requests.current = { character: request, target: request };
      setLoading({ character: true, target: true });
      try {
        const client = await getEngine();
        const target = targetCode ? buildFromEngine(await client.call("loadCode", targetCode), targetCode, "target") : null;
        const character = buildFromEngine(await client.call("loadCode", characterCode), characterCode, "character");
        if (ROLES.some((role) => requests.current[role] !== request)) throw new ImportError("A newer build replaced this request.");
        openCodes.current = { character: characterCode, target: targetCode ?? undefined };
        setBuilds({ character, target });
        setSaved({ character: { kind: "code", code: characterCode }, target: targetCode ? { kind: "code", code: targetCode } : null });
        setDone(progress?.done ?? []);
        setGoalState(progress?.goal ?? "balanced");
        setPrevious(null);
        setPreview(null);
        setRestoreErrors({});
      } catch (err) {
        throw err instanceof ImportError ? err : new ImportError(friendlyError(err));
      } finally {
        for (const role of ROLES) if (requests.current[role] === request) finishLoad(role);
      }
    },
    [finishLoad, getEngine],
  );

  // Builds saved as codes are re-read through the engine on the next visit.
  useEffect(() => {
    for (const role of ROLES) {
      const s = initial[role];
      if (s) void loadCode(role, s.kind === "code" ? s.code : { example: true }, true);
    }
  }, [initial, loadCode]);

  const retrySavedBuilds = useCallback(() => {
    for (const role of ROLES) {
      const build = saved[role];
      if (restoreErrors[role] && build && !requests.current[role])
        void loadCode(role, build.kind === "code" ? build.code : { example: true }, true);
    }
  }, [loadCode, restoreErrors, saved]);

  const clear = useCallback(
    (role: Role) => {
      finishLoad(role);
      delete openCodes.current[role];
      setRestoreErrors((errors) => ({ ...errors, [role]: undefined }));
      setBuilds((b) => ({ ...b, [role]: null }));
      setSaved((s) => ({ ...s, [role]: null }));
      setPreview(null);
      setDone((previous) => (role === "character" ? [] : previous.filter((id) => !id.startsWith("rank-gear-"))));
      if (role === "character") setPrevious(null);
    },
    [finishLoad],
  );

  const toggleDone = useCallback((id: string) => {
    setPreview(null);
    setDone((d) => (d.includes(id) ? d.filter((x) => x !== id) : [...d, id]));
  }, []);

  const value = useMemo<JourneyValue>(() => {
    const character = builds.character;
    const target = builds.target;
    const isExample = !!character?.example;
    const realDiff = character && target ? diffBuilds(character, target) : null;
    // Advice belongs to the character it was asked for; another character's advice stays hidden.
    const ownAdvice = character && advice?.characterId === character.id ? advice : null;
    const ownRanking = character && ranking?.key === rankingKey(character, target) ? ranking : null;
    const ranked = ownRanking ? chooseSteps(ownRanking, goal) : [];
    const steps = [...ranked, ...(ownAdvice?.steps ?? [])];
    const current = character ? character.stats : {};
    const previewStep = steps.find((s) => s.id === preview && !done.includes(s.id));
    const previewed = previewStep ? (previewStep.measurement?.after ?? null) : null;
    const problems = !character ? [] : problemsFor(character);
    const verdict = !character ? "" : verdictFor(character, problems);
    return {
      character,
      target,
      loading,
      restoreErrors,
      storageError,
      engine,
      steps,
      done,
      nextStepId: steps.find((s) => !done.includes(s.id))?.id ?? null,
      preview: previewStep ? previewStep.id : null,
      problems,
      verdict,
      realDiff,
      advice: ownAdvice,
      pairs:
        ownRanking && pairs?.key === ownRanking.key ? pairs.pairs.filter((p) => p.ids.every((id) => steps.some((s) => s.id === id))) : [],
      ranking: {
        status: !character ? "off" : ownRanking ? "done" : "busy",
        stage: rankStage ?? undefined,
        measured: ownRanking?.measured ?? 0,
        steps: ranked.length,
        failed: ownRanking?.failed ?? [],
      },
      goal,
      setGoal,
      current,
      previous,
      previewed,
      previewGaps: previewStep ? (previewStep.measurement?.resistanceGaps ?? {}) : undefined,
      isExample,
      bootInfo,
      getEngine,
      importCode,
      openProfile,
      retrySavedBuilds,
      clear,
      toggleDone,
      setPreview,
      setAdvice,
      removeStep,
    };
  }, [
    builds,
    loading,
    restoreErrors,
    storageError,
    engine,
    done,
    preview,
    previous,
    bootInfo,
    advice,
    ranking,
    rankStage,
    pairs,
    goal,
    setGoal,
    getEngine,
    importCode,
    openProfile,
    retrySavedBuilds,
    clear,
    toggleDone,
    setAdvice,
    removeStep,
  ]);

  return <JourneyContext.Provider value={value}>{children}</JourneyContext.Provider>;
}

export function useJourney(): JourneyValue {
  const v = useContext(JourneyContext);
  if (!v) throw new Error("useJourney must be used inside JourneyProvider");
  return v;
}

export const buildLine = (b: BuildView) => `level ${b.level} ${b.ascendancy ?? b.className}`;
