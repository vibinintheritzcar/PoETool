// Compares an engine output table against a reference output table (native LuaJIT PoB2).

export interface OutputDiff {
  key: string;
  expected: unknown;
  actual: unknown;
  rel: number;
}

export interface ParityResult {
  total: number;
  exact: number;
  close: number;
  diffs: OutputDiff[];
}

function relDiff(a: number, b: number): number {
  if (a === b) return 0;
  const scale = Math.max(Math.abs(a), Math.abs(b));
  return scale === 0 ? 0 : Math.abs(a - b) / scale;
}

export function compareOutputs(expected: Record<string, unknown>, actual: Record<string, unknown>, tolerance = 1e-9): ParityResult {
  const keys = new Set([...Object.keys(expected), ...Object.keys(actual)]);
  let exact = 0;
  let close = 0;
  const diffs: OutputDiff[] = [];
  for (const key of keys) {
    const a = expected[key];
    const b = actual[key];
    if (a === b) {
      exact++;
    } else if (typeof a === "number" && typeof b === "number" && relDiff(a, b) <= tolerance) {
      close++;
    } else {
      diffs.push({ key, expected: a, actual: b, rel: typeof a === "number" && typeof b === "number" ? relDiff(a, b) : Infinity });
    }
  }
  diffs.sort((x, y) => y.rel - x.rel);
  return { total: keys.size, exact, close, diffs };
}
