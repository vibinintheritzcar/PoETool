// Lists OpenRouter's current free models and, with a key, asks each one a tiny question to see which
// actually answer right now. Use it to update RECOMMENDED_FREE in apps/web/src/ai/openrouter.ts.
// No build data is sent: the probe asks for {"ok": true}.
//
//   node tools/ai/models.mjs              the index (no key needed: OpenRouter's model list is public)
//   OPENROUTER_API_KEY=... node tools/ai/models.mjs   also probe each free model (free models cost nothing)
//
// Run by .github/workflows/check-models.yml from the Actions tab.
import { appendFileSync } from "node:fs";

const API = "https://openrouter.ai/api/v1";
const key = process.env.OPENROUTER_API_KEY?.trim() ?? "";
const out = [];
const say = (line = "") => {
  console.log(line);
  out.push(line);
};

const { data } = await (await fetch(`${API}/models`)).json();
const free = data
  .filter((m) => Number(m.pricing?.prompt) === 0 && Number(m.pricing?.completion) === 0)
  .filter(
    (m) => (m.architecture?.output_modalities ?? ["text"]).includes("text") && !(m.architecture?.output_modalities ?? []).includes("audio"),
  )
  .map((m) => {
    const params = m.supported_parameters ?? [];
    return {
      id: m.id,
      name: m.name,
      format: params.includes("structured_outputs") ? "exact (schema)" : params.includes("response_format") ? "JSON mode" : "none",
      reasoning: params.includes("reasoning"),
      usable: params.includes("structured_outputs") || params.includes("response_format"),
    };
  });

async function probe(m) {
  const started = Date.now();
  const structured = m.format.startsWith("exact");
  const res = await fetch(`${API}/chat/completions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "X-Title": "POETool model check" },
    body: JSON.stringify({
      model: m.id,
      messages: [{ role: "user", content: 'Reply with only this JSON: {"ok": true}' }],
      max_tokens: 16000,
      ...(m.reasoning ? { reasoning: { effort: "low", exclude: true } } : {}),
      response_format: structured
        ? {
            type: "json_schema",
            json_schema: {
              name: "check",
              strict: true,
              schema: { type: "object", properties: { ok: { type: "boolean" } }, required: ["ok"], additionalProperties: false },
            },
          }
        : { type: "json_object" },
      provider: { require_parameters: true },
    }),
  }).catch((err) => ({ ok: false, status: 0, json: async () => ({ error: { message: String(err) } }) }));
  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const raw = `${body.error?.message ?? ""} ${typeof body.error?.metadata?.raw === "string" ? body.error.metadata.raw : ""}`;
    const why = res.status === 429 ? (/per-day|per-min/i.test(raw) ? "your free limit" : "busy (provider limit)") : `status ${res.status}`;
    return `no: ${why}`;
  }
  const content = body.choices?.[0]?.message?.content ?? "";
  if (!content.trim()) return `no: empty answer (${body.choices?.[0]?.finish_reason ?? "?"})`;
  return /"ok"\s*:\s*true/.test(content) ? `yes (${seconds} s)` : "no: wrong format";
}

say(`## OpenRouter free models, ${new Date().toISOString().slice(0, 10)}`);
say();
say(
  `${free.length} free text models. POETool needs "exact" or "JSON mode" answers.${key ? "" : " Set OPENROUTER_API_KEY to also check which answer right now."}`,
);
say();
say(key ? "| Model | Format | Thinks first | Answers now |" : "| Model | Format | Thinks first |");
say(key ? "|---|---|---|---|" : "|---|---|---|");
for (const m of free) {
  const cells = [`\`${m.id}\``, m.format, m.reasoning ? "yes" : "no"];
  // OpenRouter allows 20 free requests a minute; one at a time with a pause stays well under it.
  if (key) {
    cells.push(m.usable ? await probe(m) : "not usable");
    await new Promise((r) => setTimeout(r, 3500));
  }
  say(`| ${cells.join(" | ")} |`);
}
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, out.join("\n") + "\n");
