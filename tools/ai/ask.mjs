// Asks the AI one question about a build, the way the site's AI panel does: PoB loads and ranks the
// build, the brief is built from PoB's numbers, and the model explains the ranked steps (D30).
// Test tooling for the owner, not a product feature (D33). Run by .github/workflows/ask-ai.yml.
//
//   OPENROUTER_API_KEY  the key; never printed. Without it the script stops after building the brief.
//   BUILD               "example" (default), a golden build's number or name (e.g. "06"), or a PoB code.
//   QUESTION            what to ask (default: what to do next).
//   MODEL               an OpenRouter model id (default: openrouter/free).
//   GOAL                ranking goal: balanced (default), damage or toughness.
import { appendFileSync, existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { deflateSync } from "node:zlib";
import { readSuggestions } from "../../apps/web/src/ai/advice.ts";
import { ADVICE_SCHEMA, buildBrief, systemPrompt } from "../../apps/web/src/ai/brief.ts";
import { DEFAULT_FREE_MODEL, chatJson } from "../../apps/web/src/ai/openrouter.ts";
import { buildFromEngine, problemsFor } from "../../apps/web/src/data/fromEngine.ts";
import { chooseSteps, measureCandidates } from "../../apps/web/src/data/ranking.ts";
import { PobEngine } from "../../packages/engine/src/runtime.ts";
import { engineDir, goldenDir, repoRoot } from "../pipeline/paths.mjs";
import { readPobFiles } from "../pipeline/pob-files.mjs";

const env = (name, fallback) => process.env[name]?.trim() || fallback;
const build = env("BUILD", "example");
const presets = {
  "next-upgrade": "What should I do next to make this character stronger, and why?",
  survivability: "What should I do first to stop dying?",
};
const publicRun = process.env.PUBLIC_FIXTURE_ONLY === "1" || process.env.GITHUB_ACTIONS === "true";
const questionInput = env("QUESTION", "next-upgrade");
const question = publicRun ? presets[questionInput] : (presets[questionInput] ?? questionInput);
// Read before the public-run check below uses it.
const model = env("MODEL", DEFAULT_FREE_MODEL);
if (publicRun && (!question || model !== DEFAULT_FREE_MODEL || !["example", "01", "09", "22"].includes(build))) {
  throw new Error("Public CI accepts only committed fixtures and preset questions.");
}
const goal = env("GOAL", "balanced");
const key = env("OPENROUTER_API_KEY", "");

/** The build's PoB code: the site's example character, a golden build, or a pasted code. */
function codeFor(choice) {
  if (choice === "example") return readFileSync(join(repoRoot, "apps/web/public/examples/character.txt"), "utf8").trim();
  const golden = readdirSync(join(goldenDir, "builds")).filter((f) => f.endsWith(".xml"));
  const match = golden.find((f) => f === choice || f.startsWith(`${choice}-`) || f.replace(/\.xml$/, "") === choice);
  if (match) return deflateSync(readFileSync(join(goldenDir, "builds", match), "utf8")).toString("base64url");
  if (choice.length > 100) return choice;
  throw new Error(`BUILD "${choice}" isn't "example", a golden build (${golden.map((f) => f.slice(0, 2)).join(", ")}) or a PoB code.`);
}

const { default: create } = await import(pathToFileURL(join(engineDir, "wasm/pob-lua.mjs")).href);
const engine = await PobEngine.boot(create, readPobFiles(), readFileSync(join(engineDir, "lua/host.lua"), "utf8"), {
  print: () => {},
  printErr: () => {},
});

let loaded = null;
function load(code) {
  if (loaded === code) return;
  engine.call("load_code", code);
  loaded = code;
}
const optional = (method) => {
  try {
    return JSON.parse(engine.call(method));
  } catch {
    return undefined;
  }
};

// The same load result the site's worker returns (apps/web/src/engine/engine.worker.ts).
const code = codeFor(build);
const start = performance.now();
load(code);
const stages = optional("stages");
const result = {
  ms: performance.now() - start,
  summary: JSON.parse(engine.call("summary")),
  nodes: JSON.parse(engine.call("allocated_nodes")),
  details: optional("details"),
  newer: optional("missing"),
  checkup: optional("checkup"),
  stages: stages?.specs?.length > 1 ? stages : undefined,
};
const character = buildFromEngine(result, code, "character");

// Ranking calls the worker's API; here it calls the engine directly.
const client = {
  async call(method, at, request) {
    load(at);
    if (method === "rank") return JSON.parse(engine.call("rank", JSON.stringify(request)));
    if (method === "apply") return JSON.parse(engine.call("apply", JSON.stringify({ changes: request })));
    throw new Error(`The script doesn't support ${method}.`);
  },
};
const ranking = await measureCandidates(client, character, null);
const ranked = chooseSteps(ranking, goal);
load(code);
const ctx = JSON.parse(engine.call("advice_context"));

const treeFile = join(repoRoot, "apps/web/public/catalog/tree-latest.json");
const tree = existsSync(treeFile) ? JSON.parse(readFileSync(treeFile, "utf8")) : null;
const brief = buildBrief({ character, target: null, problems: problemsFor(character), realDiff: null, ctx, tree, ranked, suggest: false });

const out = [];
const say = (line = "") => {
  out.push(line);
  console.log(line);
};
say(`## ${character.name}, level ${character.level} (${character.className})`);
say(`PoB measured ${ranking.measured} changes; ${ranked.length} ranked for "${goal}":`);
ranked.forEach((s, i) => say(`${i + 1}. ${s.title} (${s.headline})`));
say();
say(`**Question:** ${question}`);
say();

if (!key) {
  say(
    "No OPENROUTER_API_KEY, so the question wasn't sent; everything before the AI call worked. In GitHub, add the key as an Actions secret (Settings, Secrets and variables, Actions).",
  );
  say(`(The brief is ${brief.length} characters.)`);
} else {
  const free = model === DEFAULT_FREE_MODEL || model.endsWith(":free");
  const { json } = await chatJson({
    key,
    model,
    structured: env("STRUCTURED", "1") !== "0",
    free,
    reasoning: env("REASONING", "1") !== "0",
    schema: ADVICE_SCHEMA,
    messages: [
      { role: "system", content: systemPrompt(false) },
      { role: "user", content: `${brief}\n\n## The player's question\n${question}` },
    ],
  });
  const { answer, explained } = readSuggestions(json, ranked);
  say("**Model answer**");
  say();
  const safeText = (text) =>
    String(text)
      .split(key)
      .join("[REDACTED]")
      .replace(/sk-or-v1-[a-z0-9]{24,}/gi, "[REDACTED]")
      .slice(0, 8000);
  out.push(
    ...safeText(answer || "(The model gave no answer text.)")
      .split("\n")
      .map((line) => `    ${line}`),
  );
  if (explained.length) {
    say();
    say("**The steps it picked, in its order:**");
    explained.forEach((e, i) =>
      out.push(
        ...safeText(`${i + 1}. ${e.title}: ${e.why}`)
          .split("\n")
          .map((line) => `    ${line}`),
      ),
    );
  }
}

if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${out.join("\n")}\n`);
