import { AlertCircle, LoaderCircle } from "lucide-react";
import { useId, useState } from "react";
import { ImportError, useJourney, type Role } from "../state/journey.tsx";

interface ImportBoxProps {
  role: Role;
  label: string;
  hint: string;
  submitLabel: string;
  refresh?: boolean;
  onDone(): void;
}

/** Paste a PoB code; shows the engine's first start and plain errors. */
export function ImportBox({ role, label, hint, submitLabel, refresh, onDone }: ImportBoxProps) {
  const j = useJourney();
  const id = useId();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const busy = !!j.loading[role];

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await j.importCode(role, code, refresh);
      onDone();
    } catch (err) {
      setError(err instanceof ImportError ? err.message : "Something went wrong reading that build. Try again.");
    }
  };

  return (
    <form className="openbox" onSubmit={submit}>
      <label htmlFor={id}>{label}</label>
      <p className="hint" id={`${id}-hint`}>
        {hint}
      </p>
      <textarea
        id={id}
        className="field"
        rows={4}
        spellCheck={false}
        placeholder="eNrtfQtz2kjS8F9R..."
        value={code}
        onChange={(e) => setCode(e.target.value)}
        aria-describedby={`${id}-hint${error ? ` ${id}-error` : ""}`}
        aria-invalid={error ? true : undefined}
        disabled={busy}
      />
      {error && (
        <p className="field-error" id={`${id}-error`} role="alert">
          <AlertCircle aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}
      {busy && (
        <p className="engine-progress" role="status">
          <LoaderCircle aria-hidden="true" />
          <span>
            {j.engine === "booting"
              ? "Starting Path of Building's calculation engine. The first start takes a few seconds."
              : "Reading your build and calculating every stat…"}
          </span>
        </p>
      )}
      <div className="openbox-actions">
        <button type="submit" className="btn btn-primary" disabled={busy || !code.trim()}>
          {submitLabel}
        </button>
      </div>
    </form>
  );
}
