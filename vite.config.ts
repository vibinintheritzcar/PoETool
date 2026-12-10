import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // Which commit is live, for bug reports (src/report/send.ts). CI sets GITHUB_SHA.
  define: { __BUILD__: JSON.stringify((process.env.GITHUB_SHA ?? "local").slice(0, 7)) },
  server: {
    proxy: {
      "/api": "http://127.0.0.1:8787",
    },
  },
});
