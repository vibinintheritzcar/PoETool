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
const DATA = {
  patch: built("public/data/tree.json", "version").replace("_", "."),
  gameData: built("public/data/items.json"),
  wiki: built("public/data/wiki/index.json"),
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
