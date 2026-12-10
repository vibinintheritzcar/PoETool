import { Check, Link2, Smartphone, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { renderSVG } from "uqr";
import { buildSyncUrl, exportSyncPayload } from "../sync/code.ts";

/** Asks before a sync link overwrites this device's setup. */
export function SyncConfirm({ changes, onUse, onKeep }: { changes: string[]; onUse: () => void; onKeep: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onKeep();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onKeep]);
  return (
    <div className="tour-layer" role="dialog" aria-modal="true" aria-labelledby="sync-confirm-title">
      <div className="tour-backdrop" onClick={onKeep} />
      <div className="sync-modal">
        <div className="sync-head">
          <h3 id="sync-confirm-title" className="sync-title">
            <Link2 size={16} aria-hidden="true" />
            Use the setup from this link?
          </h3>
        </div>
        <ul className="sync-changes">
          {changes.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
        <p className="sync-note">Keep yours if someone else sent you this link.</p>
        <div className="sync-actions">
          <button type="button" className="btn btn-sm btn-primary" onClick={onUse}>
            Use this setup
          </button>
          <button type="button" className="btn btn-sm" onClick={onKeep} autoFocus>
            Keep mine
          </button>
        </div>
      </div>
    </div>
  );
}

/** Modal showing a scannable QR code + shareable link to mirror setup onto a phone or tablet. */
export function SyncModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    setCopied(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const { url, svg, summary } = useMemo(() => {
    if (!open) return { url: "", svg: "", summary: [] as string[] };
    const payload = exportSyncPayload();
    const u = buildSyncUrl(window.location.origin, window.location.pathname, payload);
    const s = renderSVG(u, { border: 2, ecc: "L", blackColor: "#0e0f13", whiteColor: "#ffffff" });
    const parts: string[] = [];
    if (payload.c) parts.push("Character");
    if (payload.l) parts.push("League");
    if (payload.g) parts.push("pobb.in guide");
    if (payload.a) parts.push("Ascendancy plans");
    return { url: u, svg: s, summary: parts };
  }, [open]);

  if (!open) return null;

  function copyLink() {
    navigator.clipboard
      ?.writeText(url)
      .then(() => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1800);
      })
      .catch(() => {});
  }

  return (
    <div className="tour-layer" role="dialog" aria-modal="true" aria-labelledby="sync-modal-title">
      <div className="tour-backdrop" onClick={onClose} />
      <div className="sync-modal">
        <div className="sync-head">
          <h3 id="sync-modal-title" className="sync-title">
            <Smartphone size={16} aria-hidden="true" />
            Open on phone or tablet
          </h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <div className="sync-qr" aria-label="QR code to sync your setup" dangerouslySetInnerHTML={{ __html: svg }} />

        <p className="sync-note">
          {summary.length > 0
            ? `Includes: ${summary.join(", ")}. Never includes your OpenRouter key.`
            : "Scan to open Exile Companion on your phone. Fill in your character or ascendancy plan first to carry it over."}
        </p>

        <div className="sync-actions">
          <button type="button" className="btn btn-sm btn-primary" onClick={copyLink}>
            {copied ? <Check size={14} aria-hidden="true" /> : <Link2 size={14} aria-hidden="true" />}
            {copied ? "Copied link" : "Copy sync link"}
          </button>
          <button type="button" className="btn btn-sm" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
