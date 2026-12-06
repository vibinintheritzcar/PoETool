// PoB's own hover tooltips: the text desktop Path of Building shows over a passive, an item or a
// gem, stat differences included, built by its engine (host.lua's `tooltip`) and drawn here in
// the app's type with PoB's colours mapped onto the design tokens.
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { EngineClient } from "../engine/client.ts";
import type { PobTooltip, TooltipLine, TooltipRequest } from "../engine/protocol.ts";
import { useJourney } from "../state/journey.tsx";

// ---------- Fetching: cached per build, latest request wins ----------

let cacheCode = "";
const cache = new Map<string, PobTooltip>();
let running = false;
let queue: Promise<unknown> = Promise.resolve();
let waiting: { run: () => Promise<void>; drop: () => void } | null = null;

/**
 * PoB's tooltip for one thing in the build with this code. While the engine is busy, only the
 * newest request waits; older waiting ones resolve to null. Moving the mouse across the tree
 * would otherwise queue one engine call per passive it crosses.
 */
function fetchTooltip(engine: EngineClient, code: string, request: TooltipRequest, inline = false): Promise<PobTooltip | null> {
  if (code !== cacheCode) {
    cacheCode = code;
    cache.clear();
  }
  const key = JSON.stringify(request);
  const hit = cache.get(key);
  if (hit) return Promise.resolve(hit);
  // Cards drawn on the page (a gear list) all need their tooltip, so they queue instead.
  if (inline) {
    const next = queue.then(async () => {
      const again = code === cacheCode ? cache.get(key) : undefined;
      if (again) return again;
      try {
        const tooltip = await engine.call("tooltip", code, request);
        if (code === cacheCode) cache.set(key, tooltip);
        return tooltip;
      } catch (err) {
        console.warn("POETool: no PoB tooltip for", request, err);
        return null;
      }
    });
    queue = next.then(() => undefined);
    return next;
  }
  return new Promise((resolve) => {
    const run = async () => {
      running = true;
      try {
        const tooltip = await engine.call("tooltip", code, request);
        if (code === cacheCode) {
          if (cache.size > 400) cache.clear();
          cache.set(key, tooltip);
        }
        resolve(tooltip);
      } catch (err) {
        console.warn("POETool: no PoB tooltip for", request, err);
        resolve(null);
      } finally {
        running = false;
        const next = waiting;
        waiting = null;
        if (next) void next.run();
      }
    };
    if (!running) {
      void run();
    } else {
      waiting?.drop();
      waiting = { run, drop: () => resolve(null) };
    }
  });
}

/**
 * PoB's tooltip for `request` in the open character, or null while it's loading, when there's no
 * request, or when the character has no PoB code.
 */
export function usePobTooltip(request: TooltipRequest | null, inline = false): PobTooltip | null {
  const j = useJourney();
  const code = j.character?.source === "engine" ? j.character.code : undefined;
  const key = request && code ? JSON.stringify(request) : null;
  const [result, setResult] = useState<{ code: string; key: string; tooltip: PobTooltip } | null>(null);
  const { getEngine } = j;

  useEffect(() => {
    if (!key || !code) return;
    let live = true;
    const req = JSON.parse(key) as TooltipRequest;
    getEngine()
      .then((engine) => fetchTooltip(engine, code, req, inline))
      .then((tooltip) => {
        if (live && tooltip) setResult({ code, key, tooltip });
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [key, code, getEngine, inline]);

  return key && result?.key === key && result.code === code ? result.tooltip : null;
}

// ---------- Drawing ----------

/** PoB colour codes → the app's tokens. Codes not listed keep PoB's own colour. */
const COLOURS: Record<string, string> = {
  "0": "var(--dim)",
  "1": "var(--loss)",
  "2": "var(--gain)",
  "3": "var(--cold)",
  "4": "var(--lightning)",
  "5": "var(--chaos)",
  "6": "var(--cold)",
  "7": "var(--ink)",
  "8": "var(--dim)",
  "9": "var(--dim)",
  C8C8C8: "var(--rarity-normal)",
  "8888FF": "var(--rarity-magic)",
  FFFF77: "var(--rarity-rare)",
  AF6025: "var(--rarity-unique)",
  "74CABF": "var(--gem)",
  "33FF77": "var(--gain)",
  DD0022: "var(--loss)",
  F05050: "var(--loss)",
  B97123: "var(--fire)",
  "3F6DB3": "var(--cold)",
  ADAA47: "var(--lightning)",
  D02090: "var(--chaos)",
  "7F7F7F": "var(--dim)",
};

const CODE = /\^(x[0-9a-fA-F]{6}|\d)/g;

/** A tooltip line without PoB's colour codes. */
export const plain = (text: string) => text.replace(CODE, "").trim();

/** Splits PoB's colour-coded text into coloured runs. */
function runs(text: string): { colour?: string; text: string }[] {
  const out: { colour?: string; text: string }[] = [];
  let colour: string | undefined;
  let at = 0;
  for (const m of text.matchAll(CODE)) {
    if (m.index > at) out.push({ colour, text: text.slice(at, m.index) });
    const raw = m[1] ?? "";
    const code = raw.startsWith("x") ? raw.slice(1).toUpperCase() : raw;
    colour = COLOURS[code] ?? (code.length === 6 ? `#${code}` : undefined);
    at = m.index + m[0].length;
  }
  if (at < text.length) out.push({ colour, text: text.slice(at) });
  // Gem tooltips indent their lines to leave room for PoB's gem icon, which isn't drawn here.
  for (const run of out) {
    run.text = run.text.trimStart();
    if (run.text) break;
  }
  return out.filter((r) => r.text);
}

export function Lines({ lines, mark }: { lines: TooltipLine[]; mark?: (text: string) => boolean }) {
  // Lines before the first separator at title size are the name (and base type).
  const firstSeparator = lines.findIndex((l) => l.separator);
  return (
    <>
      {lines.map((line, i) => {
        if (line.separator) return <hr key={i} className="pob-sep" />;
        const parts = runs(line.text ?? "");
        if (!parts.length) return <div key={i} className="pob-gap" />;
        const size = line.size ?? 0;
        const title = size >= 20 && (firstSeparator < 0 || i < firstSeparator);
        // Title-size lines further down head a part of the tooltip (a gem's second effect).
        const cls = title ? "pob-title" : size >= 20 ? "pob-heading" : size <= 14 ? "pob-small" : "pob-line";
        return (
          <div key={i} className={`${cls}${line.italic ? " pob-flavour" : ""}${mark?.(plain(line.text ?? "")) ? " pob-mark" : ""}`}>
            {parts.map((r, k) => (
              <span key={k} style={r.colour ? { color: r.colour } : undefined}>
                {r.text}
              </span>
            ))}
          </div>
        );
      })}
    </>
  );
}

/** The body of a PoB tooltip, for a container that positions it. */
export function PobTooltipBody({ tooltip }: { tooltip: PobTooltip }) {
  return (
    <div className="pob-tooltip" data-header={tooltip.header?.toLowerCase()}>
      <Lines lines={tooltip.lines} />
      {tooltip.skill && tooltip.skill.length > 0 && (
        <>
          <hr className="pob-sep" />
          <div className="pob-small" style={{ color: "var(--dim)" }}>
            Grants this skill:
          </div>
          <Lines lines={tooltip.skill} />
        </>
      )}
    </div>
  );
}

// ---------- Hover details for gear and gems ----------

const GAP = 10;

/**
 * Shows PoB's tooltip beside its children on hover or keyboard focus, as desktop PoB does.
 * Renders the children alone when the character has no PoB code.
 */
export function HoverDetails({ request, children, className }: { request: TooltipRequest; children: ReactNode; className?: string }) {
  const j = useJourney();
  const enabled = j.character?.source === "engine" && !!j.character.code;
  const anchorRef = useRef<HTMLDivElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const pointer = useRef("");
  const id = useId();
  const tooltip = usePobTooltip(enabled && open ? request : null);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  // Escape closes it; so does scrolling, which would leave it floating away from its anchor.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onScroll = (event: Event) => {
      if (!(event.target instanceof Node) || !tipRef.current?.contains(event.target)) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [open]);

  // Beside the anchor: right if it fits, else left; clamped to the window vertically.
  useLayoutEffect(() => {
    if (!open || !tooltip || !anchorRef.current || !tipRef.current) return;
    const a = anchorRef.current.getBoundingClientRect();
    const t = tipRef.current.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let left = a.right + GAP;
    if (left + t.width > vw - GAP) left = a.left - GAP - t.width;
    if (left < GAP) left = Math.max(GAP, Math.min(a.left, vw - GAP - t.width));
    const top = Math.max(GAP, Math.min(a.top, vh - GAP - t.height));
    setPos({ left, top });
  }, [open, tooltip]);

  if (!enabled) return <div className={className}>{children}</div>;

  const show = (delay: number) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setOpen(true), delay);
  };
  const hide = () => {
    window.clearTimeout(timer.current);
    setOpen(false);
    setPos(null);
  };
  const leave = () => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(hide, 180);
  };

  return (
    <div
      ref={anchorRef}
      className={className}
      tabIndex={0}
      aria-describedby={open && tooltip ? id : undefined}
      // A mouse shows it on hover; the keyboard on focus (focus from a click or tap isn't
      // focus-visible); touch, which has no hover, toggles it with a tap.
      onPointerEnter={(e) => e.pointerType === "mouse" && show(120)}
      onPointerLeave={(e) => e.pointerType === "mouse" && leave()}
      onPointerDown={(e) => {
        pointer.current = e.pointerType;
      }}
      onFocus={(e) => e.currentTarget.matches(":focus-visible") && show(0)}
      onBlur={(e) => {
        if (!tipRef.current?.contains(e.relatedTarget)) hide();
      }}
      onClick={(e) => {
        if (pointer.current === "mouse" || (e.target as HTMLElement).closest("a")) return;
        if (open) hide();
        else show(0);
      }}
    >
      {children}
      {open &&
        tooltip &&
        createPortal(
          <div
            ref={tipRef}
            id={id}
            role="tooltip"
            tabIndex={0}
            className="tooltip tooltip-float"
            onPointerEnter={() => window.clearTimeout(timer.current)}
            onPointerLeave={(e) => {
              if (e.pointerType === "mouse") leave();
            }}
            onBlur={hide}
            style={pos ? { left: pos.left, top: pos.top } : { left: -9999, top: 0, visibility: "hidden" }}
          >
            <PobTooltipBody tooltip={tooltip} />
          </div>,
          document.body,
        )}
    </div>
  );
}
