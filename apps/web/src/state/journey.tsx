// Journey state: your character, the target build, plan progress and display preferences.
// Saved in the browser only.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { AdviceResult } from "../ai/advice.ts";
import { EngineClient } from "../engine/client.ts";
import type { BootInfo } from "../engine/protocol.ts";
import { EXAMPLE_CHARACTER, EXAMPLE_DIFF, EXAMPLE_PROBLEMS, EXAMPLE_STEPS, EXAMPLE_TARGET, EXAMPLE_VERDICT } from "../data/example.ts";
import { diffBuilds, type RealDiff } from "../data/diff.ts";
import { buildFromEngine, problemsFor, verdictFor } from "../data/fromEngine.ts";
import { addStats } from "../data/stats.ts";
import type { BuildDiff, BuildView, Problem, Stats, UpgradeStep } from "../data/types.ts";
import type { BuildProfile } from "./profiles.ts";

export type Role = "character" | "target";
export type EngineStatus = "off" | "booting" | "ready" | "error";
type Saved = { kind: "example" } | { kind: "code"; code: string } | null;

interface Persisted {
  character: Saved;
  target: Saved;
  done: string[];
  exact: boolean;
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

export class ImportError extends Error {}

function friendlyError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (/decode|inflate|base64|xml|parse/i.test(msg)) {
    return "That doesn't look like a Path of Building code. In Path of Building, open Import/Export, copy the whole code, then paste it here.";
  }
  return "The calculation engine couldn't read that build. Check you copied the whole code, then try again.";
}

interface JourneyValue {
  character: BuildView | null;
  target: BuildView | null;
  loading: Partial<Record<Role, boolean>>;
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
  /** The last AI advice for this character; its steps are the plan for a real character. */
  advice: AdviceResult | null;
  /** Your stats with completed steps applied. */
  current: Stats;
  /** Current stats plus the previewed step. */
  previewed: Stats | null;
  isExample: boolean;
  bootInfo: BootInfo | null;
  /** The shared engine worker, started on first use. */
  getEngine(): Promise<EngineClient>;
  loadExample(role: Role): void;
  importCode(role: Role, code: string): Promise<void>;
  openProfile(profile: BuildProfile): Promise<void>;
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
  const [loading, setLoading] = useState<Partial<Record<Role, boolean>>>({});
  const [engine, setEngine] = useState<EngineStatus>("off");
  const [done, setDone] = useState<string[]>(initial.done);
  const [preview, setPreview] = useState<string | null>(null);
  const [exact, setExact] = useState(initial.exact);
  const [bootInfo, setBootInfo] = useState<BootInfo | null>(null);
  const [advice, setAdviceState] = useState<AdviceResult | null>(readAdvice);
  const clientRef = useRef<EngineClient | null>(null);
  const bootRef = useRef<Promise<EngineClient> | null>(null);
  const openingProfile = useRef(false);

  useEffect(() => {
    const data: Persisted = { character: saved.character, target: saved.target, done, exact };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  }, [saved, done, exact]);

  useEffect(() => {
    if (advice) localStorage.setItem(ADVICE_KEY, JSON.stringify(advice));
    else localStorage.removeItem(ADVICE_KEY);
  }, [advice]);

  const setAdvice = useCallback((next: AdviceResult | null) => {
    setPreview(null);
    setAdviceState(next);
  }, []);

  const removeStep = useCallback((id: string) => {
    setPreview(null);
    setAdviceState((a) => (a ? { ...a, steps: a.steps.filter((s) => s.id !== id) } : a));
    setDone((d) => d.filter((x) => x !== id));
  }, []);

  const getEngine = useCallback(() => {
    if (!bootRef.current) {
      setEngine("booting");
      const client = new EngineClient();
      clientRef.current = client;
      bootRef.current = client.call("boot").then(
        (info) => {
          setBootInfo(info);
          setEngine("ready");
          return client;
        },
        (err: unknown) => {
          setEngine("error");
          bootRef.current = null;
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
    },
    [],
  );

  const importCode = useCallback(
    async (role: Role, raw: string) => {
      if (openingProfile.current) throw new ImportError("Wait for your profile to finish opening.");
      const code = raw.trim();
      if (!code) throw new ImportError("Paste a Path of Building code first.");
      if (/^https?:\/\//i.test(code)) {
        throw new ImportError(
          "Links can't be opened yet; that needs the import service, which comes later. Open the link, copy its Path of Building code, and paste the code here.",
        );
      }
      setLoading((l) => ({ ...l, [role]: true }));
      try {
        const client = await getEngine();
        const result = await client.call("loadCode", code);
        setBuilds((b) => ({ ...b, [role]: buildFromEngine(result, code, role) }));
        setSaved((s) => ({ ...s, [role]: { kind: "code", code } }));
        if (role === "character") setDone([]);
      } catch (err) {
        throw err instanceof ImportError ? err : new ImportError(friendlyError(err));
      } finally {
        setLoading((l) => ({ ...l, [role]: false }));
      }
    },
    [getEngine],
  );

  const openProfile = useCallback(async ({ characterCode, targetCode }: BuildProfile) => {
    if (openingProfile.current || loading.character || loading.target) throw new ImportError("Another build is still opening.");
    openingProfile.current = true;
    setLoading({ character: true, target: true });
    try {
      const client = await getEngine();
      const target = targetCode ? buildFromEngine(await client.call("loadCode", targetCode), targetCode, "target") : null;
      const character = buildFromEngine(await client.call("loadCode", characterCode), characterCode, "character");
      setBuilds({ character, target });
      setSaved({ character: { kind: "code", code: characterCode }, target: targetCode ? { kind: "code", code: targetCode } : null });
      setDone([]);
      setPreview(null);
    } catch (err) {
      throw new ImportError(friendlyError(err));
    } finally {
      openingProfile.current = false;
      setLoading({});
    }
  }, [getEngine, loading.character, loading.target]);

  // Builds saved as codes are re-read through the engine on the next visit.
  useEffect(() => {
    for (const role of ["character", "target"] as const) {
      const s = initial[role];
      if (s?.kind === "code") importCode(role, s.code).catch(() => setSaved((cur) => ({ ...cur, [role]: null })));
    }
  }, [importCode, initial]);

  const loadExample = useCallback((role: Role) => {
    setBuilds((b) => ({ ...b, [role]: role === "character" ? EXAMPLE_CHARACTER : EXAMPLE_TARGET }));
    setSaved((s) => ({ ...s, [role]: { kind: "example" } }));
    if (role === "character") setDone([]);
  }, []);

  const clear = useCallback((role: Role) => {
    setBuilds((b) => ({ ...b, [role]: null }));
    setSaved((s) => ({ ...s, [role]: null }));
    setPreview(null);
  }, []);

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
    const steps = planAvailable ? EXAMPLE_STEPS : (ownAdvice?.steps ?? []);
    const doneSteps = steps.filter((s) => done.includes(s.id));
    const current = character ? addStats(character.stats, ...doneSteps.map((s) => s.effects)) : {};
    const previewStep = steps.find((s) => s.id === preview && !done.includes(s.id));
    const previewed = previewStep ? addStats(current, previewStep.effects) : null;
    const problems = !character ? [] : isExample ? EXAMPLE_PROBLEMS : problemsFor(character);
    const verdict = !character ? "" : isExample ? EXAMPLE_VERDICT : verdictFor(character, problems);
    return {
      character,
      target,
      loading,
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
      current,
      previewed,
      isExample,
      bootInfo,
      getEngine,
      loadExample,
      importCode,
      openProfile,
      clear,
      toggleDone,
      setPreview,
      setExact,
      setAdvice,
      removeStep,
    };
  }, [builds, loading, engine, done, preview, exact, bootInfo, advice, getEngine, loadExample, importCode, openProfile, clear, toggleDone, setAdvice, removeStep]);

  return <JourneyContext.Provider value={value}>{children}</JourneyContext.Provider>;
}

export function useJourney(): JourneyValue {
  const v = useContext(JourneyContext);
  if (!v) throw new Error("useJourney must be used inside JourneyProvider");
  return v;
}

export const buildLine = (b: BuildView) => `level ${b.level} ${b.ascendancy ?? b.className}`;
