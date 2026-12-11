// "Update to 0.6.1" in the overlay's windows (D21): the overlay found a newer version on GitHub;
// one click downloads it, checks its signature and installs it, then the overlay starts again.
import { Download } from "lucide-react";
import { useEffect, useState } from "react";
import { invokeOverlay } from "../overlay/app.ts";

export function OverlayUpdate({ update }: { update?: string }) {
  const [state, setState] = useState<{ busy?: boolean; error?: string }>({});
  useEffect(() => {
    const on = () => setState({ busy: true });
    window.addEventListener("ec-overlay-updating", on);
    return () => window.removeEventListener("ec-overlay-updating", on);
  }, []);
  if (!update) return null;
  return (
    <>
      <button
        type="button"
        className="overlay-change overlay-update"
        disabled={state.busy}
        title={state.error ?? "Downloads the new version and restarts the overlay. Your settings stay."}
        onClick={() => {
          setState({ busy: true });
          invokeOverlay("install_update").catch((e: unknown) => setState({ error: String(e) }));
        }}
      >
        <Download size={13} aria-hidden="true" />
        {state.busy ? "Updating…" : `Update to ${update}`}
      </button>
      {state.error && (
        <span className="overlay-update-error" role="alert">
          {state.error}
        </span>
      )}
    </>
  );
}
