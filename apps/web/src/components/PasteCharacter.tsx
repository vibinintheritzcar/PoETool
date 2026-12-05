import { AlertCircle, LoaderCircle } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { navigate } from "../app/router.ts";
import { ImportError, useJourney } from "../state/journey.tsx";

/** PoB codes are zlib-compressed XML encoded as base64. Filter ordinary clipboard text before starting the engine. */
function looksLikeBuildCode(text: string): boolean {
  if (!/^[A-Za-z0-9+/_-]{4,}={0,2}$/.test(text)) return false;
  const header = atob(text.slice(0, 4).replace(/-/g, "+").replace(/_/g, "/"));
  const cmf = header.charCodeAt(0);
  const flags = header.charCodeAt(1);
  return (cmf & 15) === 8 && cmf >> 4 <= 7 && (cmf * 256 + flags) % 31 === 0;
}

export function PasteCharacter() {
  const { importCode, loading } = useJourney();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const importing = useRef(false);
  const characterLoading = !!loading.character;

  useEffect(() => {
    const paste = async (event: ClipboardEvent) => {
      if (event.defaultPrevented || importing.current || characterLoading) return;
      const target = event.target;
      if (target instanceof Element && target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) return;
      const code = event.clipboardData?.getData("text/plain").replace(/\s/g, "") ?? "";
      if (!looksLikeBuildCode(code)) return;

      event.preventDefault();
      importing.current = true;
      setBusy(true);
      setError(null);
      try {
        await importCode("character", code);
        navigate("character");
      } catch (err) {
        setError(err instanceof ImportError ? err.message : "Something went wrong reading that build. Try again.");
      } finally {
        importing.current = false;
        setBusy(false);
      }
    };
    document.addEventListener("paste", paste);
    return () => document.removeEventListener("paste", paste);
  }, [characterLoading, importCode]);

  if (busy) {
    return (
      <p className="paste-status engine-progress" role="status">
        <LoaderCircle aria-hidden="true" />
        <span>Opening your character…</span>
      </p>
    );
  }
  if (error) {
    return (
      <div className="paste-status field-error">
        <AlertCircle aria-hidden="true" />
        <p role="alert">{error}</p>
        <button className="btn btn-quiet btn-small" onClick={() => setError(null)}>
          Dismiss
        </button>
      </div>
    );
  }
  return null;
}
