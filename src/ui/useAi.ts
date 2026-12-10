import { useEffect, useState } from "react";
import { getKey } from "../ai/openrouter.ts";

/** Whether this browser has an OpenRouter key, kept up to date. */
export function useConnected(): boolean {
  const [connected, setConnected] = useState(() => !!getKey());
  useEffect(() => {
    const on = () => setConnected(!!getKey());
    window.addEventListener("ec-ai-key", on);
    window.addEventListener("storage", on);
    return () => {
      window.removeEventListener("ec-ai-key", on);
      window.removeEventListener("storage", on);
    };
  }, []);
  return connected;
}
