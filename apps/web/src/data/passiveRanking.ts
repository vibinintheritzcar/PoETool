import type { EngineClient } from "../engine/client.ts";
import { statsFromEngine } from "./fromEngine.ts";

export type PassiveObjective = "dps" | "toughness";

interface RankedPassive {
  id: number;
  name: string;
  cost: number;
  gain: number;
  before: number;
  after: number;
}

export async function rankPassives(
  engine: Pick<EngineClient, "call">,
  code: string,
  objective: PassiveObjective,
  budget: number,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const context = await engine.call("adviceContext", code);
  const candidates = context.notables.filter((node) => !node.ascendancy && node.cost > 0 && node.cost <= budget);
  const ranked: RankedPassive[] = [];
  let measured = 0;
  let failed = 0;
  for (const node of candidates) {
    signal.throwIfAborted();
    try {
      const result = await engine.call("whatIf", code, { kind: "passive", node: node.id });
      const cost = result.cost;
      const before = statsFromEngine(result.before)[objective];
      const after = statsFromEngine(result.after)[objective];
      if (result.node !== node.id || !cost || cost < 1 || cost > budget || before === undefined || after === undefined) {
        failed++;
        continue;
      }
      measured++;
      if (after > before) ranked.push({ id: node.id, name: node.name, cost, before, after, gain: after - before });
    } catch {
      failed++;
    }
  }
  signal.throwIfAborted();
  ranked.sort((a, b) => b.gain / b.cost - a.gain / a.cost || b.gain - a.gain || a.id - b.id);
  return { measured, failed, options: ranked.slice(0, 3) };
}
