import { Bug, Check, X } from "lucide-react";
import { useEffect, useState } from "react";
import { hasCharacter, hasLastItem, sendReport, type ReportForm, type SendResult } from "../report/send.ts";

const EMPTY: ReportForm = { what: "", doing: "", contact: "", includeCharacter: false, includeItem: false, website: "" };

/** The "Report a bug" dialog: no sign-in, one box to fill, the app adds the details. */
export function ReportBug({ open, onClose, where }: { open: boolean; onClose: () => void; where: "web" | "overlay" }) {
  const [form, setForm] = useState<ReportForm>(EMPTY);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<SendResult>();

  useEffect(() => {
    if (!open) return;
    setResult(undefined);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const set = (patch: Partial<ReportForm>) => setForm((f) => ({ ...f, ...patch }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSending(true);
    const r = await sendReport(form, where);
    setSending(false);
    setResult(r);
    if (r.ok) setForm(EMPTY);
  }

  return (
    <div className="tour-layer" role="dialog" aria-modal="true" aria-labelledby="report-title">
      <div className="tour-backdrop" onClick={onClose} />
      <div className="sync-modal report-modal">
        <div className="sync-head">
          <h3 id="report-title" className="sync-title">
            <Bug size={16} aria-hidden="true" />
            Report a bug
          </h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        {result?.ok ? (
          <div className="report-done" role="status">
            <p>
              <Check size={16} aria-hidden="true" /> Thanks, it's sent.
            </p>
            <p className="sync-note">
              It's{" "}
              <a className="link" href={result.url} target="_blank" rel="noreferrer">
                issue #{result.number}
              </a>{" "}
              on the project's GitHub page, where you can follow the fix.
            </p>
            <div className="sync-actions">
              <button type="button" className="btn btn-sm btn-primary" onClick={onClose}>
                Done
              </button>
            </div>
          </div>
        ) : (
          <form className="report-form" onSubmit={(e) => void submit(e)}>
            <label className="report-label" htmlFor="report-what">
              What went wrong?
            </label>
            <textarea
              id="report-what"
              className="field"
              rows={4}
              required
              minLength={5}
              maxLength={4000}
              autoFocus
              placeholder="e.g. The price for my Mirror shows 0 ex"
              value={form.what}
              onChange={(e) => set({ what: e.target.value })}
            />
            <label className="report-label" htmlFor="report-doing">
              What were you doing? <span className="report-optional">optional</span>
            </label>
            <textarea
              id="report-doing"
              className="field"
              rows={2}
              maxLength={2000}
              placeholder="e.g. Pasted it from my stash on the Loot tab"
              value={form.doing}
              onChange={(e) => set({ doing: e.target.value })}
            />
            <label className="report-label" htmlFor="report-contact">
              Discord name, if you'd like a reply <span className="report-optional">optional</span>
            </label>
            <input id="report-contact" className="field" maxLength={100} value={form.contact} onChange={(e) => set({ contact: e.target.value })} />
            {/* Bots fill every field; people never see this one. */}
            <input className="report-trap" tabIndex={-1} autoComplete="off" aria-hidden="true" value={form.website} onChange={(e) => set({ website: e.target.value })} />
            {(hasCharacter() || hasLastItem()) && (
              <div className="report-attach">
                {hasLastItem() && (
                  <label>
                    <input type="checkbox" checked={form.includeItem} onChange={(e) => set({ includeItem: e.target.checked })} /> Include the item I last checked
                  </label>
                )}
                {hasCharacter() && (
                  <label>
                    <input type="checkbox" checked={form.includeCharacter} onChange={(e) => set({ includeCharacter: e.target.checked })} /> Include my character
                  </label>
                )}
              </div>
            )}
            <p className="sync-note">
              Reports are public on the project's GitHub page, so leave out anything private. The app adds your browser, the tab you're on and
              any recent errors. Never your AI key.
            </p>
            {result && !result.ok && (
              <p className="paste-error" role="alert">
                {result.message}
              </p>
            )}
            <div className="sync-actions">
              <button type="submit" className="btn btn-sm btn-primary" disabled={sending || form.what.trim().length < 5}>
                {sending ? "Sending…" : "Send report"}
              </button>
              <button type="button" className="btn btn-sm" onClick={onClose}>
                Cancel
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
