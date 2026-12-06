// The no-account feedback form (D42). Sends the report to worker/index.js, which posts it as a public
// GitHub issue. If the form isn't available (no token yet, a local build, or GitHub refused), the
// player is pointed at the GitHub links below it, with their text kept.
import { CircleAlert, CircleCheck, LoaderCircle } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { FEEDBACK_ENDPOINT, versionLine, type FeedbackKind } from "../app/links.ts";

type Status = { kind: "idle" } | { kind: "sending" } | { kind: "sent"; url?: string } | { kind: "error"; text: string };

const TOO_SHORT = "Write a little more about what happened (at least a sentence).";
const ERRORS: Record<string, string> = {
  busy: "That's a lot of reports at once. Wait a minute and send it again.",
  fields: TOO_SHORT,
};
const UNAVAILABLE = "The form isn't working right now. Your text is still here: copy it into one of the GitHub forms below.";

export function FeedbackForm({ page, code, kinds }: { page: string; code?: string; kinds: { kind: FeedbackKind; title: string }[] }) {
  const id = useId();
  const [kind, setKind] = useState<FeedbackKind>(kinds[0]?.kind ?? "adjust");
  const [message, setMessage] = useState("");
  const [withCode, setWithCode] = useState(false);
  const [website, setWebsite] = useState("");
  const [status, setStatus] = useState<Status>({ kind: "idle" });

  const send = async (event: FormEvent) => {
    event.preventDefault();
    if (message.trim().length < 10) {
      setStatus({ kind: "error", text: TOO_SHORT });
      return;
    }
    setStatus({ kind: "sending" });
    try {
      const res = await fetch(FEEDBACK_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, message, page, version: versionLine(), code: withCode ? code : undefined, website }),
      });
      // A build without the Worker answers with the app's HTML, so only JSON counts.
      const data = (res.headers.get("Content-Type") ?? "").includes("application/json") ? await res.json() : null;
      if (res.ok && data?.ok) {
        setStatus({ kind: "sent", url: typeof data.url === "string" ? data.url : undefined });
        setMessage("");
        setWithCode(false);
      } else {
        setStatus({ kind: "error", text: ERRORS[data?.error] ?? UNAVAILABLE });
      }
    } catch {
      setStatus({ kind: "error", text: UNAVAILABLE });
    }
  };

  if (status.kind === "sent") {
    return (
      <div className="plate feedback-form feedback-sent" role="status">
        <CircleCheck aria-hidden="true" />
        <p>
          <strong>Thanks, it's sent.</strong>
          <span>
            {status.url ? (
              <>
                It's{" "}
                <a href={status.url} target="_blank" rel="noreferrer">
                  posted on GitHub
                </a>
                , where you can follow what happens to it.
              </>
            ) : (
              "It's posted on GitHub."
            )}
          </span>
        </p>
        <button type="button" className="btn btn-small" onClick={() => setStatus({ kind: "idle" })}>
          Send another
        </button>
      </div>
    );
  }

  const sending = status.kind === "sending";
  return (
    <form className="plate feedback-form" onSubmit={send} aria-labelledby={`${id}-title`}>
      <h2 className="section-title" id={`${id}-title`}>
        Tell us here, no account needed
      </h2>
      <fieldset className="feedback-kinds">
        <legend className="sr-only">What kind of report</legend>
        {kinds.map((k) => (
          <label key={k.kind} className={k.kind === kind ? "is-on" : undefined}>
            <input type="radio" name={`${id}-kind`} value={k.kind} checked={k.kind === kind} onChange={() => setKind(k.kind)} />
            {k.title}
          </label>
        ))}
      </fieldset>
      <label className="feedback-message">
        <span>What happened, and what did you expect?</span>
        <textarea
          className="field"
          rows={5}
          maxLength={4000}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          aria-invalid={status.kind === "error" && status.text === TOO_SHORT ? true : undefined}
          placeholder="For example: my fire resistance shows 75% here but 68% in game."
        />
      </label>
      {/* Hidden from people; a bot that fills every field gets ignored. */}
      <label className="feedback-trap" aria-hidden="true">
        Website
        <input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
      </label>
      {code && (
        <label className="feedback-code">
          <input type="checkbox" checked={withCode} onChange={(e) => setWithCode(e.target.checked)} />
          Include my build code, so the same build can be checked (it becomes public)
        </label>
      )}
      <div className="feedback-send">
        <button className="btn btn-primary" type="submit" disabled={sending}>
          {sending && <LoaderCircle aria-hidden="true" className="spin" />}
          {sending ? "Sending…" : "Send report"}
        </button>
        <span className="fine-print">Posted publicly on GitHub with the page you came from ({page}) and your POETool version.</span>
      </div>
      {status.kind === "error" && (
        <p className="field-error" role="alert">
          <CircleAlert aria-hidden="true" />
          {status.text}
        </p>
      )}
    </form>
  );
}
