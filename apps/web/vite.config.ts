import { readFileSync } from "node:fs";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const pkg = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as { version: string };
const pobVersion = readFileSync(new URL("../../pob2.version", import.meta.url), "utf8").trim();

export default defineConfig({
  // Served from the site root (poe2.ritzcar.dev); POETOOL_BASE overrides it for a subpath host.
  base: process.env.POETOOL_BASE ?? "/",
  plugins: [react()],
  worker: { format: "es" },
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __POB_VERSION__: JSON.stringify(pobVersion),
  },
  server: { port: 5180, strictPort: true },
  preview: { port: 5180, strictPort: true },
});
