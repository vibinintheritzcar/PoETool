import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";

// How fresh the committed game data is, so the chat can tell the AI (src/ai/agent.ts).
const built = (file: string, key = "built") => {
  try {
    return String(JSON.parse(readFileSync(file, "utf8"))[key] ?? "");
  } catch {
    return "";
  }
};
/** The newest "Version x.y.z" patch-notes page in the wiki copy, e.g. "1.0.0". */
const wikiPatch = () => {
  try {
    const titles = (JSON.parse(readFileSync("public/data/wiki/index.json", "utf8")) as { pages: [string][] }).pages.map((p) => p[0]);
    const nums = titles.map((t) => /^Version (\d+)\.(\d+)\.(\d+)$/.exec(t)).filter((m): m is RegExpExecArray => !!m);
    nums.sort((a, b) => Number(b[1]) - Number(a[1]) || Number(b[2]) - Number(a[2]) || Number(b[3]) - Number(a[3]));
    return nums[0] ? `${nums[0][1]}.${nums[0][2]}.${nums[0][3]}` : "";
  } catch {
    return "";
  }
};
const DATA = {
  patch: built("public/data/tree.json", "version").replace("_", "."),
  gameData: built("public/data/items.json"),
  wiki: built("public/data/wiki/index.json"),
  wikiPatch: wikiPatch(),
};

export default defineConfig({
  plugins: [react()],
  define: {
    __DATA__: JSON.stringify(DATA),
    // Which commit is live, for bug reports (src/report/send.ts). CI sets GITHUB_SHA.
    __BUILD__: JSON.stringify((process.env.GITHUB_SHA ?? "local").slice(0, 7)),
  },
  server: {
    proxy: {
      "/api": "http://127.0.0.1:8787",
    },
  },
});
