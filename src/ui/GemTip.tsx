// Hover or focus a gem's name anywhere (Build tab, character card…) to see its tooltip: what the
// skill does, cost, and its stats at the level shown. The tooltip stays open while the pointer is
// on it, so its level slider can be used.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { SkillTooltip } from "./SkillTooltip.tsx";

const WIDTH = 380;

export function GemTip({ name, level, children }: { name: string; level?: number; children: ReactNode }) {
  const anchor = useRef<HTMLSpanElement>(null);
  const [at, setAt] = useState<{ left: number; top?: number; bottom?: number }>();
  const timer = useRef<number>(undefined);

  const open = () => {
    window.clearTimeout(timer.current);
    const r = anchor.current?.getBoundingClientRect();
    if (!r) return;
    const left = Math.max(8, Math.min(r.left, window.innerWidth - WIDTH - 8));
    // Below the name if there's room, else above it.
    setAt(r.bottom + 320 < window.innerHeight ? { left, top: r.bottom + 6 } : { left, bottom: window.innerHeight - r.top + 6 });
  };
  const close = () => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setAt(undefined), 150);
  };
  useEffect(() => () => window.clearTimeout(timer.current), []);
  useEffect(() => {
    if (!at) return;
    const hide = () => setAt(undefined);
    window.addEventListener("scroll", hide, true);
    return () => window.removeEventListener("scroll", hide, true);
  }, [at]);

  return (
    <span ref={anchor} className="gem-tip" tabIndex={0} onMouseEnter={open} onMouseLeave={close} onFocus={open} onBlur={close}>
      {children}
      {at &&
        createPortal(
          <div className="gem-tip-pop" role="tooltip" style={{ left: at.left, top: at.top, bottom: at.bottom, width: WIDTH }} onMouseEnter={open} onMouseLeave={close}>
            <SkillTooltip name={name} level={level} />
          </div>,
          document.body,
        )}
    </span>
  );
}
