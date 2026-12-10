import { HelpCircle } from "lucide-react";

/** Subtle "?" icon that reveals a concise help popover on hover or keyboard focus. */
export function HelpTip({ label, text, align = "center" }: { label: string; text: string; align?: "left" | "center" | "right" }) {
  return (
    <span className={`help-tip help-tip-${align}`}>
      <button type="button" className="help-btn" aria-label={label}>
        <HelpCircle size={14} aria-hidden="true" />
      </button>
      <span className="help-pop" role="tooltip">
        {text}
      </span>
    </span>
  );
}
