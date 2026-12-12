import { Check, Download, HardDrive, Link2, Smartphone, Upload, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { MAX_BACKUP_BYTES, backupFileName, describeBackup, keepData, makeBackup, readBackup, restoreBackup } from "../sync/backup.ts";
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

/** Save and sync: a backup file of everything, restoring one, and a QR link for a phone or tablet. */
export function SyncModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const [kept, setKept] = useState<boolean>();
  const [backupNote, setBackupNote] = useState<string>();
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setCopied(false);
    setBackupNote(undefined);
    keepData().then(setKept);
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
    let svg = "";
    try {
      svg = renderSVG(u, { border: 2, ecc: "L", blackColor: "#0e0f13", whiteColor: "#ffffff" });
    } catch {
      // Long character notes can exceed QR capacity. The link and backup still work.
    }
    const parts: string[] = [];
    if (payload.c) parts.push("Character");
    if (payload.l) parts.push("League");
    if (payload.g) parts.push("pobb.in guide");
    if (payload.a) parts.push("Ascendancy plans");
    return { url: u, svg, summary: parts };
  }, [open]);

  if (!open) return null;

  function saveBackup() {
    const backup = makeBackup();
    const blob = new Blob([JSON.stringify(backup, null, 1)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = backupFileName();
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    setBackupNote(`Saved: ${describeBackup(backup).join(", ") || "your settings"}. Keep the file somewhere safe, like a cloud folder.`);
  }

  async function restore(file: File | undefined) {
    if (!file) return;
    if (file.size > MAX_BACKUP_BYTES) {
      setBackupNote("This backup exceeds the 20 MB restore limit.");
      return;
    }
    let backup;
    try {
      backup = readBackup(await file.text());
    } catch {
      setBackupNote("This file could not be read. Choose a local backup file and try again.");
      return;
    }
    if (!backup) {
      setBackupNote("That isn't an Exile Companion backup file.");
      return;
    }
    const what = describeBackup(backup);
    const when = backup.saved ? ` from ${new Date(backup.saved).toLocaleDateString()}` : "";
    if (!window.confirm(`Restore this backup${when}? It replaces your saved setup. Anything missing from the file will be removed. The backup contains:\n\n${what.map((w) => `• ${w}`).join("\n")}`)) return;
    try {
      restoreBackup(backup);
    } catch {
      setBackupNote("Restore failed. Check available browser storage and try again.");
      return;
    }
    window.location.reload();
  }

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
            <HardDrive size={16} aria-hidden="true" />
            Save and sync
          </h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <p className="sync-note">
          Everything saves in this browser on its own and stays after you close it or restart your PC.
          {kept === false ? " Clearing your browsing data, a private window or another browser starts empty, so keep a backup." : " Clearing your browsing data or using another browser starts empty, so keep a backup."}
        </p>
        <div className="sync-actions">
          <button type="button" className="btn btn-sm btn-primary" onClick={saveBackup}>
            <Download size={14} aria-hidden="true" />
            Save a backup file
          </button>
          <button type="button" className="btn btn-sm" onClick={() => fileInput.current?.click()}>
            <Upload size={14} aria-hidden="true" />
            Restore a backup
          </button>
          <input
            ref={fileInput}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              void restore(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </div>
        {backupNote && (
          <p className="sync-note" role="status">
            {backupNote}
          </p>
        )}
        <p className="sync-note sync-small">The backup has your character, guide, tree loadouts, ascendancy plans, chat and settings. Never your OpenRouter key: connect again after restoring on a new device. On a phone the file goes to your Downloads.</p>

        <h4 className="sync-sub">
          <Smartphone size={14} aria-hidden="true" />
          <span className="hide-phone">Open on phone or tablet</span>
          <span className="only-phone">Open on another device</span>
        </h4>

        {svg ? (
          <div className="sync-qr hide-phone" aria-label="QR code to sync your setup" dangerouslySetInnerHTML={{ __html: svg }} />
        ) : (
          <p className="sync-note">This setup is too large for a QR code. Copy the sync link or save a backup file.</p>
        )}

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
