import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import { takeConnectCallback } from "./ai/openrouter.ts";
import "./styles/tokens.css";
import "./styles/app.css";

// Back from "Connect with OpenRouter": hand the code to the AI advice page.
takeConnectCallback();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
