// Journey state: your character, the target build, plan progress and display preferences.
// Saved in the browser only.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { AdviceResult } from "../ai/advice.ts";
import { EngineClient } from "../engine/client.ts";
import type { BootInfo } from "../engine/protocol.ts";
import { EXAMPLE_CHARACTER, EXAMPLE_DIFF, EXAMPLE_PROBLEMS, EXAMPLE_STEPS, EXAMPLE_TARGET, EXAMPLE_VERDICT } from "../data/example.ts";
import { diffBuilds, type RealDiff } from "../data/diff.ts";
import { buildFromEngine, problemsFor, verdictFor } from "../data/fromEngine.ts";
import { chooseSteps, measureCandidates, rankingKey, type Goal, type RankStage, type Ranking } from "../data/ranking.ts";
import { addStats } from "../data/stats.ts";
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
  exact: boolean;
  goal?: Goal;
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
    if (raw) return { character: null, target: null, done: [], exact: false, ...JSON.parse(raw) };
  } catch {
    // Unreadable storage starts fresh.
  }
  return { character: null, target: null, done: [], exact: false };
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

function friendlyError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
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
  planAvailable: boolean;
  done: string[];
  nextStepId: string | null;
  preview: string | null;
  exact: boolean;
  problems: Problem[];
  verdict: string;
  diff: BuildDiff | null;
  /** Part-by-part differences between two real builds (or a real build and the example). */
  realDiff: RealDiff | null;
  /** The last AI advice for this character; its steps follow the ranked steps in the plan. */
  advice: AdviceResult | null;
  /** Path of Building's ranking of measured changes for this character and target. */
  ranking: RankingState;
  goal: Goal;
  setGoal(goal: Goal): void;
  /** Stats for the imported build, or the current stage of the example. */
  current: Stats;
  /** The previewed step's isolated result. */
  previewed: Stats | null;
  previewGaps?: ResistanceGaps;
  isExample: boolean;
  bootInfo: BootInfo | null;
  /** The shared engine worker, started on first use. */
  getEngine(): Promise<EngineClient>;
  loadExample(role: Role): void;
  importCode(role: Role, code: string): Promise<void>;
  openProfile(profile: BuildProfile): Promise<void>;
  retrySavedBuilds(): void;
  clear(role: Role): void;
  toggleDone(id: string): void;
  setPreview(id: string | null): void;
  setExact(exact: boolean): void;
  setAdvice(advice: AdviceResult | null): void;
  /** Takes one AI step out of the plan. */
  removeStep(id: string): void;
}

const JourneyContext = createContext<JourneyValue | null>(null);

export function JourneyProvider({ children }: { children: ReactNode }) {
  const initial = useRef(readPersisted()).current;
  const [saved, setSaved] = useState<Record<Role, Saved>>({ character: initial.character, target: initial.target });
  const [builds, setBuilds] = useState<Record<Role, BuildView | null>>({
    character: initial.character?.kind === "example" ? EXAMPLE_CHARACTER : null,
    target: initial.target?.kind === "example" ? EXAMPLE_TARGET : null,
  });
  const [loading, setLoading] = useState<Partial<Record<Role, boolean>>>({
    character: initial.character?.kind === "code",
    target: initial.target?.kind === "code",
  });
  const [restoreErrors, setRestoreErrors] = useState<Partial<Record<Role, string>>>({});
  const [storageError, setStorageError] = useState(false);
  const [engine, setEngine] = useState<EngineStatus>("off");
  const [done, setDone] = useState<string[]>(initial.done);
  const [preview, setPreview] = useState<string | null>(null);
  const [exact, setExact] = useState(initial.exact);
  const [bootInfo, setBootInfo] = useState<BootInfo | null>(null);
  const [advice, setAdviceState] = useState<AdviceResult | null>(readAdvice);
  const [goal, setGoalState] = useState<Goal>(initial.goal ?? "balanced");
  const [ranking, setRanking] = useState<Ranking | null>(null);
  const [rankStage, setRankStage] = useState<RankStage | null>(null);
  const rankingFor = useRef<string | null>(null);
  const clientRef = useRef<EngineClient | null>(null);
  const bootRef = useRef<Promise<EngineClient> | null>(null);
  const requests = useRef<Partial<Record<Role, symbol>>>({});

  useEffect(() => {
    const data: Persisted = { character: saved.character, target: saved.target, done, exact, goal };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }, [saved, done, exact, goal]);

  useEffect(() => {
    try {
      if (advice) localStorage.setItem(ADVICE_KEY, JSON.stringify(advice));
      else localStorage.removeItem(ADVICE_KEY);
    } catch {
      setStorageError(true);
    }
  }, [advice]);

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
    if (!character?.code || character.source !== "engine" || loading.character || loading.target) return;
    const target = builds.target?.source === "engine" ? builds.target : null;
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
    async (role: Role, code: string, restoring = false) => {
      const request = Symbol();
      requests.current[role] = request;
      setLoading((l) => ({ ...l, [role]: true }));
      try {
        const client = await getEngine();
        const result = await client.call("loadCode", code);
        if (requests.current[role] !== request) throw new ImportError("A newer build replaced this request.");
        setBuilds((b) => ({ ...b, [role]: buildFromEngine(result, code, role) }));
        setRestoreErrors((errors) => ({ ...errors, [role]: undefined }));
        if (!restoring) {
          setSaved((s) => ({ ...s, [role]: { kind: "code", code } }));
          if (role === "character") {
            setDone([]);
            setPreview(null);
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

  const importCode = useCallback(async (role: Role, raw: string) => {
    const code = raw.trim();
    if (!code) throw new ImportError("Paste a Path of Building code first.");
    if (/^https?:\/\//i.test(code)) {
      throw new ImportError("Open the link, copy its Path of Building code, and paste the code here.");
    }
    await loadCode(role, code);
  }, [loadCode]);

  const openProfile = useCallback(async ({ characterCode, targetCode }: BuildProfile) => {
    if (ROLES.some((role) => requests.current[role])) throw new ImportError("Another build is still opening.");
    const request = Symbol();
    requests.current = { character: request, target: request };
    setLoading({ character: true, target: true });
    try {
      const client = await getEngine();
      const target = targetCode ? buildFromEngine(await client.call("loadCode", targetCode), targetCode, "target") : null;
      const character = buildFromEngine(await client.call("loadCode", characterCode), characterCode, "character");
      if (ROLES.some((role) => requests.current[role] !== request)) throw new ImportError("A newer build replaced this request.");
      setBuilds({ character, target });
      setSaved({ character: { kind: "code", code: characterCode }, target: targetCode ? { kind: "code", code: targetCode } : null });
      setDone([]);
      setPreview(null);
      setRestoreErrors({});
    } catch (err) {
      throw err instanceof ImportError ? err : new ImportError(friendlyError(err));
    } finally {
      for (const role of ROLES) if (requests.current[role] === request) finishLoad(role);
    }
  }, [finishLoad, getEngine]);

  // Builds saved as codes are re-read through the engine on the next visit.
  useEffect(() => {
    for (const role of ROLES) {
      const s = initial[role];
      if (s?.kind === "code") void loadCode(role, s.code, true);
    }
  }, [initial, loadCode]);

  const retrySavedBuilds = useCallback(() => {
    for (const role of ROLES) {
      const build = saved[role];
      if (restoreErrors[role] && build?.kind === "code" && !requests.current[role]) void loadCode(role, build.code, true);
    }
  }, [loadCode, restoreErrors, saved]);

  const loadExample = useCallback((role: Role) => {
    finishLoad(role);
    setRestoreErrors((errors) => ({ ...errors, [role]: undefined }));
    setBuilds((b) => ({ ...b, [role]: role === "character" ? EXAMPLE_CHARACTER : EXAMPLE_TARGET }));
    setSaved((s) => ({ ...s, [role]: { kind: "example" } }));
    if (role === "character") setDone([]);
  }, [finishLoad]);

  const clear = useCallback((role: Role) => {
    finishLoad(role);
    setRestoreErrors((errors) => ({ ...errors, [role]: undefined }));
    setBuilds((b) => ({ ...b, [role]: null }));
    setSaved((s) => ({ ...s, [role]: null }));
    setPreview(null);
  }, [finishLoad]);

  const toggleDone = useCallback((id: string) => {
    setPreview(null);
    setDone((d) => (d.includes(id) ? d.filter((x) => x !== id) : [...d, id]));
  }, []);

  const value = useMemo<JourneyValue>(() => {
    const character = builds.character;
    const target = builds.target;
    const isExample = character?.source === "example";
    // The example plan belongs to the example pair; a real target gets real differences instead.
    const planAvailable = isExample && target?.source !== "engine";
    const realDiff = character && target && !planAvailable ? diffBuilds(character, target) : null;
    // Advice belongs to the character it was asked for; another character's advice stays hidden.
    const ownAdvice = character && advice?.characterId === character.id ? advice : null;
    const ownRanking = character && !isExample && ranking?.key === rankingKey(character, target?.source === "engine" ? target : null) ? ranking : null;
    const ranked = ownRanking ? chooseSteps(ownRanking, goal) : [];
    const steps = planAvailable ? EXAMPLE_STEPS : [...ranked, ...(ownAdvice?.steps ?? [])];
    const doneSteps = steps.filter((s) => done.includes(s.id));
    const current = character ? (planAvailable ? addStats(character.stats, ...doneSteps.map((s) => s.effects)) : character.stats) : {};
    const previewStep = steps.find((s) => s.id === preview && !done.includes(s.id));
    const previewed = previewStep ? (previewStep.measurement?.after ?? addStats(current, previewStep.effects)) : null;
    const problems = !character ? [] : isExample ? EXAMPLE_PROBLEMS : problemsFor(character);
    const verdict = !character ? "" : isExample ? EXAMPLE_VERDICT : verdictFor(character, problems);
    return {
      character,
      target,
      loading,
      restoreErrors,
      storageError,
      engine,
      steps,
      planAvailable,
      done,
      nextStepId: steps.find((s) => !done.includes(s.id))?.id ?? null,
      preview: previewStep ? previewStep.id : null,
      exact,
      problems,
      verdict,
      diff: isExample && target?.source === "example" ? EXAMPLE_DIFF : null,
      realDiff,
      advice: ownAdvice,
      ranking: {
        status: !character || isExample ? "off" : ownRanking ? "done" : "busy",
        stage: rankStage ?? undefined,
        measured: ownRanking?.measured ?? 0,
        steps: ranked.length,
        failed: ownRanking?.failed ?? [],
      },
      goal,
      setGoal,
      current,
      previewed,
      previewGaps: previewStep && !isExample ? (previewStep.measurement?.resistanceGaps ?? {}) : undefined,
      isExample,
      bootInfo,
      getEngine,
      loadExample,
      importCode,
      openProfile,
      retrySavedBuilds,
      clear,
      toggleDone,
      setPreview,
      setExact,
      setAdvice,
      removeStep,
    };
  }, [builds, loading, restoreErrors, storageError, engine, done, preview, exact, bootInfo, advice, ranking, rankStage, goal, setGoal, getEngine, loadExample, importCode, openProfile, retrySavedBuilds, clear, toggleDone, setAdvice, removeStep]);

  return <JourneyContext.Provider value={value}>{children}</JourneyContext.Provider>;
}

export function useJourney(): JourneyValue {
  const v = useContext(JourneyContext);
  if (!v) throw new Error("useJourney must be used inside JourneyProvider");
  return v;
}

export const buildLine = (b: BuildView) => `level ${b.level} ${b.ascendancy ?? b.className}`;
