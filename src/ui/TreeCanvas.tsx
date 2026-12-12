// The passive tree drawn on one canvas: every node and line batched into a few paths per frame,
// labels only where they fit, the chosen ascendancy in the empty middle. Pan with a drag (with a
// little glide), zoom with the wheel, a trackpad pinch or two fingers. Keyboard: arrows pan, + and
// - zoom, 0 fits.
import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef } from "react";
import type { AscendancyNode, AscendancyTree } from "../ascendancies/data.ts";
import { FRAMES, START_FRAME, type TreeArt } from "../tree/art.ts";
import { CLASSES, type Attribute, type PassiveNode, type TreeGraph, type WeaponSet } from "../tree/graph.ts";

/** The ascendancy's 0-1000 layout is scaled into the middle of the tree, inside the class starts. */
const ASC_SCALE = 3.1;
const ASC_RADIUS = 1300;

const RADIUS: Record<string, number> = { s: 46, a: 46, n: 70, j: 70, k: 100, c: 120 };
/** Frames are stored at half the game's size; the tree is drawn at the game's proportions. */
const ART_SCALE = 2;
/** How much of its frame a node's icon fills, as in game. */
const ICON_FRAC: Record<string, number> = { s: 0.66, a: 0.66, n: 0.7, j: 0.62, k: 0.64 };
/** Below this many pixels across, a node is a plain dot. Kept low so the game art shows from a
 * medium zoom: at 9 the tree looked like plain rings until zoomed far in. */
const ART_MIN_PX = 5;
const MIN_PX: Record<string, number> = { s: 1.1, a: 1.1, n: 2.4, j: 2.6, k: 4, c: 6 };
const ASC_R: Record<string, number> = { x: 66, n: 58, s: 34 };

const C = {
  bg: "#0e0f13",
  sunk: "#0b0c0f",
  raise: "#1e2027",
  line: "#2a2c35",
  lineStrong: "#3b3e4a",
  faint: "#8e8a82",
  muted: "#a19d95",
  text: "#ece8df",
  gold: "#f5c542",
  goldDim: "#5a4a1c",
  red: "#ec6a55",
  /** Compare: only in B. */
  other: "#c9d4ff",
  /** Weapon set I and II passives. */
  set1: "#e8835f",
  set2: "#6fc2a4",
};

export interface CompareSets {
  onlyA: ReadonlySet<number>;
  onlyB: ReadonlySet<number>;
  both: ReadonlySet<number>;
  /** The guide's next passives to take: node id -> 1, 2, 3… (the passive route, D15). */
  next?: ReadonlyMap<number, number>;
}

export interface TreeCanvasProps {
  graph: TreeGraph;
  start?: number;
  ascendancy?: AscendancyTree;
  allocated: ReadonlySet<number>;
  ascAllocated: ReadonlySet<number>;
  /** Nodes a click would add (hover preview) and take away. */
  previewAdd?: ReadonlySet<number>;
  previewRemove?: ReadonlySet<number>;
  matches?: ReadonlySet<number>;
  compare?: CompareSets;
  hovered?: number;
  selected?: number;
  ascendancyLocked?: (id: number) => boolean;
  /** Passives taken for one weapon set only. */
  sets?: ReadonlyMap<number, WeaponSet>;
  /** What each Attribute node gives (its icon follows). */
  attrs?: ReadonlyMap<number, Attribute>;
  /** Sockets with a jewel in them: socket id -> the jewel's colour. */
  jewels?: ReadonlyMap<number, string>;
  /** Sockets whose jewel works in a radius: socket id -> radius in tree units (a ring on hover or select). */
  jewelRadii?: ReadonlyMap<number, number>;
  /** The game's icons and frames; plain shapes until they load (and when zoomed far out). */
  art?: TreeArt;
  onHover: (id: number | undefined, at?: { x: number; y: number }) => void;
  onPick: (id: number | undefined, pointer: string, at: { x: number; y: number }) => void;
}

export interface TreeCanvasHandle {
  focus: (id: number, zoom?: number) => void;
  fit: () => void;
  zoomBy: (factor: number) => void;
}

interface Cam {
  x: number;
  y: number;
  s: number;
}

const ascPos = (n: AscendancyNode) => ({ x: (n.x - 500) * ASC_SCALE, y: (n.y - 500) * ASC_SCALE });

const reducedMotion = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

export const TreeCanvas = forwardRef<TreeCanvasHandle, TreeCanvasProps>(function TreeCanvas(props, ref) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cam = useRef<Cam>({ x: 0, y: 0, s: 0.03 });
  const size = useRef({ w: 300, h: 300, dpr: 1 });
  const propsRef = useRef(props);
  propsRef.current = props;
  const frame = useRef(0);
  const anim = useRef(0);
  const fitted = useRef(false);
  // Zoomed out, the whole tree is drawn once into this picture and each frame just moves it
  // (panning) or scales it for a moment (zooming, until it is redrawn at the new zoom).
  const cache = useRef<{ key: unknown[]; s: number; canvas: HTMLCanvasElement; x0: number; y0: number; k: number } | null>(null);
  const rebuild = useRef(0);

  const { graph } = props;
  const nodeList = useMemo(() => [...graph.nodes.values()], [graph]);
  // A coarse grid for hit testing, so a hover looks at a handful of nodes, not thousands.
  const grid = useMemo(() => {
    const cell = 400;
    const map = new Map<string, PassiveNode[]>();
    for (const n of nodeList) {
      const k = `${Math.floor(n.x / cell)},${Math.floor(n.y / cell)}`;
      const list = map.get(k);
      if (list) list.push(n);
      else map.set(k, [n]);
    }
    return { cell, map };
  }, [nodeList]);

  const minScale = useCallback(() => {
    const { w, h } = size.current;
    const b = graph.bounds;
    return Math.min(w / (b.maxX - b.minX + 800), h / (b.maxY - b.minY + 800)) * 0.85;
  }, [graph]);
  const MAX_SCALE = 1.6;

  const draw = useCallback(() => {
    frame.current = 0;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const t0 = performance.now();
    const p = propsRef.current;
    const { w, h, dpr } = size.current;
    const { x: cx, y: cy, s } = cam.current;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, w, h);

    // World -> screen: (wx - cx) * s + w / 2.
    ctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * (w / 2 - cx * s), dpr * (h / 2 - cy * s));
    const pad = 1600;
    const vx0 = cx - w / 2 / s - pad;
    const vx1 = cx + w / 2 / s + pad;
    const vy0 = cy - h / 2 / s - pad;
    const vy1 = cy + h / 2 / s + pad;
    const inView = (x: number, y: number) => x >= vx0 && x <= vx1 && y >= vy0 && y <= vy1;

    const searching = !!p.matches && p.matches.size > 0;
    const cmp = p.compare;
    const on = (id: number) => id === p.start || p.allocated.has(id);
    const allocA = (id: number) => id === p.start || (cmp ? cmp.onlyA.has(id) || cmp.both.has(id) : p.allocated.has(id));
    const allocB = (id: number) => id === p.start || (cmp ? cmp.onlyB.has(id) || cmp.both.has(id) : false);
    const add = p.previewAdd;
    const rem = p.previewRemove;
    const setOf = (id: number) => p.sets?.get(id);
    const setColor = (id: number) => (setOf(id) === 1 ? C.set1 : setOf(id) === 2 ? C.set2 : undefined);

    const px = 1 / s;
    const art = p.art;
    // On a narrow canvas (a phone) the whole tree fits in fewer pixels, so the smallest a node may
    // be drawn shrinks too: otherwise the zoomed-out tree turns into overlapping blobs.
    const minScale = Math.min(1, Math.max(0.4, w / 900));
    const radius = (n: PassiveNode) => Math.max(RADIUS[n.kind] ?? 22, (MIN_PX[n.kind] ?? 1) * minScale * px);
    // Everything that doesn't follow the pointer: lines, passives, their art and rings. Drawn
    // straight onto the canvas, or into the zoomed-out picture (`cache`).
    const paintStatic = (ctx: CanvasRenderingContext2D, inView: (x: number, y: number) => boolean) => {
    // ---- Lines ----
    const paths = {
      idle: new Path2D(),
      on: new Path2D(),
      onB: new Path2D(),
      both: new Path2D(),
      add: new Path2D(),
      rem: new Path2D(),
      set1: new Path2D(),
      set2: new Path2D(),
    };
    for (const e of graph.edges) {
      const a = graph.nodes.get(e[0])!;
      const b = graph.nodes.get(e[1])!;
      if (!inView(a.x, a.y) && !inView(b.x, b.y)) continue;
      let path: Path2D = paths.idle;
      if (cmp) {
        const inA = allocA(a.id) && allocA(b.id);
        const inB = allocB(a.id) && allocB(b.id);
        if (inA && inB) path = paths.both;
        else if (inA) path = paths.on;
        else if (inB) path = paths.onB;
      } else if (on(a.id) && on(b.id)) {
        const set = setOf(a.id) ?? setOf(b.id);
        path = rem && (rem.has(a.id) || rem.has(b.id)) ? paths.rem : set === 1 ? paths.set1 : set === 2 ? paths.set2 : paths.on;
      } else if (add && (add.has(a.id) || on(a.id)) && (add.has(b.id) || on(b.id)) && (add.has(a.id) || add.has(b.id))) {
        path = paths.add;
      }
      path.moveTo(a.x, a.y);
      if (e.length === 4) {
        const [, , ox, oy] = e;
        const r = Math.hypot(a.x - ox, a.y - oy);
        const a0 = Math.atan2(a.y - oy, a.x - ox);
        const a1 = Math.atan2(b.y - oy, b.x - ox);
        let d = a1 - a0;
        while (d > Math.PI) d -= 2 * Math.PI;
        while (d < -Math.PI) d += 2 * Math.PI;
        path.arc(ox, oy, r, a0, a0 + d, d < 0);
      } else {
        path.lineTo(b.x, b.y);
      }
    }
    ctx.lineCap = "round";
    ctx.globalAlpha = searching ? 0.45 : 1;
    ctx.strokeStyle = C.lineStrong;
    ctx.lineWidth = Math.max(9, 1.2 * px);
    ctx.stroke(paths.idle);
    ctx.globalAlpha = 1;
    const strong = Math.max(16, 2.4 * px);
    ctx.lineWidth = strong;
    ctx.strokeStyle = C.gold;
    ctx.stroke(paths.on);
    ctx.strokeStyle = C.other;
    ctx.stroke(paths.onB);
    ctx.strokeStyle = C.text;
    ctx.stroke(paths.both);
    ctx.strokeStyle = C.set1;
    ctx.stroke(paths.set1);
    ctx.strokeStyle = C.set2;
    ctx.stroke(paths.set2);
    ctx.strokeStyle = C.red;
    ctx.stroke(paths.rem);
    ctx.setLineDash([strong * 1.6, strong * 1.4]);
    ctx.strokeStyle = C.gold;
    ctx.globalAlpha = 0.8;
    ctx.stroke(paths.add);
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;

    // ---- Nodes, batched by look ----
    type Look = { fill: string; stroke: string; width: number; alpha?: number };
    const batches = new Map<string, { look: Look; circles: Path2D; diamonds: Path2D }>();
    const put = (look: Look, n: PassiveNode, r: number) => {
      const key = `${look.fill}|${look.stroke}|${look.width}|${look.alpha ?? 1}`;
      let b = batches.get(key);
      if (!b) {
        b = { look, circles: new Path2D(), diamonds: new Path2D() };
        batches.set(key, b);
      }
      if (n.kind === "j") {
        b.diamonds.moveTo(n.x, n.y - r);
        b.diamonds.lineTo(n.x + r, n.y);
        b.diamonds.lineTo(n.x, n.y + r);
        b.diamonds.lineTo(n.x - r, n.y);
        b.diamonds.closePath();
      } else {
        b.circles.moveTo(n.x + r, n.y);
        b.circles.arc(n.x, n.y, r, 0, Math.PI * 2);
      }
    };
    const rings: { n: PassiveNode; r: number; color: string; dash?: boolean; width: number }[] = [];
    const pictures: { n: PassiveNode; frame: string; alpha: number; lit: boolean }[] = [];
    for (const n of nodeList) {
      if (!inView(n.x, n.y)) continue;
      const r = radius(n);
      const big = n.kind === "n" || n.kind === "k" || n.kind === "j";
      const locked = p.ascendancyLocked?.(n.id) ?? false;
      const dim = (searching && !p.matches!.has(n.id)) || locked;
      const alpha = dim ? 0.35 : 1;
      const lw = Math.max(big ? 6 : 4, (big ? 1.4 : 1) * minScale * px);
      let look: Look;
      const a = allocA(n.id);
      const b = allocB(n.id);
      const frames = art && (n.kind === "c" ? undefined : FRAMES[n.kind]);
      const frame = frames && art!.map.frames[frames[0]];
      if (art && n.kind === "c" && art.map.frames[START_FRAME] && art.map.frames[START_FRAME][2] * s >= ART_MIN_PX) {
        // The start ring stays at its stored size so it clears the ascendancy circle.
        pictures.push({ n, frame: START_FRAME, alpha, lit: on(n.id) });
        if (on(n.id)) rings.push({ n, r: art.map.frames[START_FRAME][2] / 2, color: C.gold, width: Math.max(8, 1.6 * px) });
        continue;
      }
      if (frames && frame && frame[2] * ART_SCALE * s >= ART_MIN_PX) {
        const taken = cmp ? a || b : on(n.id);
        pictures.push({ n, frame: frames[taken ? 2 : add?.has(n.id) ? 1 : 0], alpha, lit: taken || !!add?.has(n.id) });
        const fr = (frame[2] * ART_SCALE) / 2;
        if (cmp && (a || b) && !(a && b)) rings.push({ n, r: fr + Math.max(4, 2 * px), color: a ? C.gold : C.other, width: Math.max(6, 2 * px) });
        if (!cmp && rem?.has(n.id)) rings.push({ n, r: fr + Math.max(4, 2 * px), color: C.red, width: Math.max(6, 2 * px) });
        else if (!cmp && setColor(n.id)) rings.push({ n, r: fr + Math.max(4, 2 * px), color: setColor(n.id)!, width: Math.max(8, 2.4 * px) });
        if (searching && p.matches!.has(n.id)) rings.push({ n, r: fr + Math.max(10, 4 * px), color: C.gold, width: Math.max(6, 2 * px) });
        if (cmp?.next?.has(n.id)) rings.push({ n, r: fr + Math.max(12, 5 * px), color: C.text, width: Math.max(8, 2.6 * px) });
        continue;
      }
      if (n.kind === "c") {
        look = { fill: C.sunk, stroke: on(n.id) ? C.gold : C.faint, width: Math.max(8, 1.6 * px), alpha };
      } else if (cmp && (a || b)) {
        const color = a && b ? C.text : a ? C.gold : C.other;
        look = { fill: big ? C.raise : color, stroke: color, width: lw, alpha };
      } else if (on(n.id)) {
        const sc = setColor(n.id) ?? C.gold;
        look = rem?.has(n.id) ? { fill: big ? C.raise : C.red, stroke: C.red, width: lw, alpha } : { fill: big ? C.goldDim : sc, stroke: sc, width: lw, alpha };
      } else if (add?.has(n.id)) {
        look = { fill: big ? C.raise : C.goldDim, stroke: C.gold, width: lw, alpha };
      } else if ((RADIUS[n.kind] ?? 22) * s < 3) {
        // Too small to show a ring: a plain dot reads cleaner from far out.
        const dot = big ? C.faint : C.lineStrong;
        look = { fill: dot, stroke: dot, width: lw, alpha };
      } else {
        look = { fill: C.raise, stroke: n.kind === "k" ? C.muted : big ? C.faint : n.kind === "a" ? C.faint : C.lineStrong, width: lw, alpha };
      }
      put(look, n, r);
      if (n.kind === "k") rings.push({ n, r: r * 0.72, color: look.stroke, width: lw * 0.7 });
      if (searching && p.matches!.has(n.id)) rings.push({ n, r: r + Math.max(10, 4 * px), color: C.gold, width: Math.max(6, 2 * px) });
      if (cmp?.next?.has(n.id)) rings.push({ n, r: r + Math.max(12, 5 * px), color: C.text, width: Math.max(8, 2.6 * px) });
    }
    for (const { look, circles, diamonds } of batches.values()) {
      ctx.globalAlpha = look.alpha ?? 1;
      ctx.fillStyle = look.fill;
      ctx.strokeStyle = look.stroke;
      ctx.lineWidth = look.width;
      ctx.fill(circles);
      ctx.stroke(circles);
      ctx.fill(diamonds);
      ctx.stroke(diamonds);
    }
    // The game's art: the icon (greyed until taken), then its frame over it.
    if (art) {
      const { cell, cols } = art.map;
      for (const { n, frame, alpha, lit } of pictures) {
        const f = art.map.frames[frame];
        if (!f) continue;
        ctx.globalAlpha = alpha;
        const pick = n.kind === "a" ? p.attrs?.get(n.id) : undefined;
        const icon = pick && art.map.attributes?.[pick - 1] !== undefined && art.map.attributes[pick - 1] >= 0 ? art.map.attributes[pick - 1] : art.map.icons[n.id];
        const k = n.kind === "c" ? 1 : ART_SCALE;
        const fw = f[2] * k;
        const fh = f[3] * k;
        if (icon !== undefined && n.kind !== "c") {
          const d = fw * (ICON_FRAC[n.kind] ?? 0.66);
          ctx.drawImage(lit ? art.lit : art.dim, (icon % cols) * cell, Math.floor(icon / cols) * cell, cell, cell, n.x - d / 2, n.y - d / 2, d, d);
        }
        ctx.drawImage(art.frames, f[0], f[1], f[2], f[3], n.x - fw / 2, n.y - fh / 2, fw, fh);
      }
    }
    // A socketed jewel: a gem of its rarity's colour in the socket.
    if (p.jewels?.size) {
      for (const [id, color] of p.jewels) {
        const n = graph.nodes.get(id);
        if (!n || !inView(n.x, n.y) || !on(id)) continue;
        const r = Math.max(RADIUS.j * 0.42, 3 * px);
        ctx.globalAlpha = 1;
        ctx.beginPath();
        ctx.moveTo(n.x, n.y - r);
        ctx.lineTo(n.x + r * 0.8, n.y);
        ctx.lineTo(n.x, n.y + r);
        ctx.lineTo(n.x - r * 0.8, n.y);
        ctx.closePath();
        ctx.fillStyle = color;
        ctx.fill();
        ctx.lineWidth = Math.max(4, 1 * px);
        ctx.strokeStyle = C.sunk;
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    for (const ring of rings) {
      ctx.beginPath();
      ctx.arc(ring.n.x, ring.n.y, ring.r, 0, Math.PI * 2);
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = ring.width;
      ctx.stroke();
    }
    };

    // Zoomed out, the static layer comes from one picture of the whole tree (up to 4096 px a side).
    const bounds = graph.bounds;
    const x0 = bounds.minX - 800;
    const y0 = bounds.minY - 800;
    const worldW = bounds.maxX - bounds.minX + 1600;
    const worldH = bounds.maxY - bounds.minY + 1600;
    const key: unknown[] = [graph, p.allocated, p.compare, p.previewAdd, p.previewRemove, p.sets, p.matches, p.art, p.attrs, p.jewels, p.start, p.ascendancy?.name, w, dpr];
    const fits = (scale: number) => worldW * scale * dpr <= 4096 && worldH * scale * dpr <= 4096;
    if (fits(s)) {
      let c = cache.current;
      const same = !!c && c.key.length === key.length && c.key.every((v, i) => v === key[i]);
      const ratio = c ? s / c.s : 1;
      // Mid-zoom: scale the picture we have and redraw it sharp once the zoom rests.
      const stretch = same && ratio !== 1 && ratio > 0.6 && ratio < 1.7;
      if (!same || (ratio !== 1 && !stretch)) {
        const k = dpr * s;
        const off = c?.canvas ?? document.createElement("canvas");
        off.width = Math.ceil(worldW * k);
        off.height = Math.ceil(worldH * k);
        const octx = off.getContext("2d")!;
        octx.setTransform(k, 0, 0, k, -x0 * k, -y0 * k);
        paintStatic(octx, () => true);
        c = cache.current = { key, s, canvas: off, x0, y0, k };
      } else if (stretch) {
        window.clearTimeout(rebuild.current);
        rebuild.current = window.setTimeout(() => {
          if (cache.current) cache.current.s = -1;
          request();
        }, 140);
      }
      ctx.drawImage(c!.canvas, c!.x0, c!.y0, c!.canvas.width / c!.k, c!.canvas.height / c!.k);
    } else {
      paintStatic(ctx, inView);
    }

    // ---- What follows the pointer, drawn live ----
    const hoverRing = (n: PassiveNode) => {
      const frames = art && (n.kind === "c" ? undefined : FRAMES[n.kind]);
      const frame = frames && art!.map.frames[frames[0]];
      if (art && n.kind === "c" && art.map.frames[START_FRAME] && art.map.frames[START_FRAME][2] * s >= ART_MIN_PX) return undefined;
      if (frames && frame && frame[2] * ART_SCALE * s >= ART_MIN_PX) return (frame[2] * ART_SCALE) / 2 + Math.max(6, 3 * px);
      return radius(n) + Math.max(8, 3 * px);
    };
    ctx.globalAlpha = 1;
    for (const id of new Set([p.hovered, p.selected])) {
      const n = id !== undefined ? graph.nodes.get(id) : undefined;
      const r = n && hoverRing(n);
      if (!n || !r) continue;
      ctx.beginPath();
      ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
      ctx.strokeStyle = C.text;
      ctx.lineWidth = Math.max(5, 1.5 * px);
      ctx.stroke();
    }
    // A radius jewel's reach, lightly, while its socket is hovered or selected.
    for (const id of new Set([p.hovered, p.selected])) {
      const reach = id !== undefined ? p.jewelRadii?.get(id) : undefined;
      const n = reach && on(id!) ? graph.nodes.get(id!) : undefined;
      if (!n || !reach) continue;
      ctx.beginPath();
      ctx.arc(n.x, n.y, reach, 0, Math.PI * 2);
      ctx.globalAlpha = 0.06;
      ctx.fillStyle = C.gold;
      ctx.fill();
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = C.gold;
      ctx.lineWidth = Math.max(6, 1.2 * px);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // ---- The ascendancy in the middle ----
    const asc = p.ascendancy;
    ctx.beginPath();
    ctx.arc(0, 0, ASC_RADIUS, 0, Math.PI * 2);
    ctx.fillStyle = C.sunk;
    ctx.fill();
    ctx.strokeStyle = C.line;
    ctx.lineWidth = Math.max(8, 1.5 * px);
    ctx.stroke();
    if (asc) {
      const byId = new Map(asc.nodes.map((n) => [n.id, n]));
      const ascOn = (n: AscendancyNode) => n.kind === "x" || p.ascAllocated.has(n.id);
      const idle = new Path2D();
      const lit = new Path2D();
      for (const n of asc.nodes) {
        const a = ascPos(n);
        for (const to of n.links) {
          if (to < n.id) continue;
          const m = byId.get(to);
          if (!m) continue;
          const b = ascPos(m);
          const path = ascOn(n) && ascOn(m) ? lit : idle;
          path.moveTo(a.x, a.y);
          path.lineTo(b.x, b.y);
        }
      }
      ctx.lineWidth = Math.max(6, 1.2 * px);
      ctx.strokeStyle = C.lineStrong;
      ctx.stroke(idle);
      ctx.lineWidth = Math.max(10, 2.4 * px);
      ctx.strokeStyle = C.gold;
      ctx.stroke(lit);
      for (const n of asc.nodes) {
        const { x, y } = ascPos(n);
        const r = Math.max(ASC_R[n.kind], 2 * px);
        const lit2 = ascOn(n);
        const frames = art?.map.overlay[n.id];
        if (art && frames && 2 * r * s >= ART_MIN_PX) {
          const f = art.map.frames[frames[lit2 ? 2 : 0]];
          const d = 2 * r * 1.25;
          const icon = art.map.icons[n.id];
          if (icon !== undefined) {
            const { cell, cols } = art.map;
            const id = d * 0.64;
            ctx.drawImage(lit2 ? art.lit : art.dim, (icon % cols) * cell, Math.floor(icon / cols) * cell, cell, cell, x - id / 2, y - id / 2, id, id);
          }
          if (f) ctx.drawImage(art.frames, f[0], f[1], f[2], f[3], x - d / 2, y - (d * f[3]) / f[2] / 2, d, (d * f[3]) / f[2]);
          if (n.id === p.hovered || n.id === p.selected) {
            ctx.beginPath();
            ctx.arc(x, y, d / 2 + Math.max(6, 3 * px), 0, Math.PI * 2);
            ctx.strokeStyle = C.text;
            ctx.lineWidth = Math.max(5, 1.5 * px);
            ctx.stroke();
          }
          continue;
        }
        ctx.beginPath();
        if (n.kind === "x") {
          ctx.moveTo(x, y - r);
          ctx.lineTo(x + r, y);
          ctx.lineTo(x, y + r);
          ctx.lineTo(x - r, y);
          ctx.closePath();
        } else ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fillStyle = lit2 ? (n.kind === "s" ? C.gold : C.goldDim) : C.raise;
        ctx.strokeStyle = lit2 ? C.gold : n.kind === "n" ? C.faint : C.lineStrong;
        ctx.lineWidth = Math.max(6, 1.4 * px);
        ctx.fill();
        ctx.stroke();
        if (n.id === p.hovered || n.id === p.selected) {
          ctx.beginPath();
          ctx.arc(x, y, r + Math.max(10, 3 * px), 0, Math.PI * 2);
          ctx.strokeStyle = C.text;
          ctx.lineWidth = Math.max(5, 1.5 * px);
          ctx.stroke();
        }
      }
    }

    // ---- Labels, in screen space so they stay crisp ----
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const toScreen = (x: number, y: number) => ({ x: (x - cx) * s + w / 2, y: (y - cy) * s + h / 2 });
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    // Class names, recorded so the ascendancy's name doesn't land on top of one.
    const placed: { x: number; y: number; w: number }[] = [];
    const label = (text: string, x: number, y: number, font: string, color: string) => {
      ctx.font = font;
      ctx.lineWidth = 3;
      ctx.strokeStyle = C.bg;
      ctx.strokeText(text, x, y);
      ctx.fillStyle = color;
      ctx.fillText(text, x, y);
    };
    const showNotables = s >= 0.22;
    const showKeystones = s >= 0.06;
    for (const n of nodeList) {
      if (!(n.kind === "k" ? showKeystones : n.kind === "n" || n.kind === "j" ? showNotables : false)) continue;
      if (searching && !p.matches!.has(n.id) && !on(n.id)) continue;
      const pt = toScreen(n.x, n.y);
      if (pt.x < -80 || pt.x > w + 80 || pt.y < -40 || pt.y > h + 40) continue;
      const r = radius(n) * s;
      const color = on(n.id) ? C.gold : n.kind === "k" ? C.text : C.muted;
      label(n.name, pt.x, pt.y + r + 4, n.kind === "k" ? "600 13px Barlow, sans-serif" : "500 12px Barlow, sans-serif", color);
    }
    // The guide's next passives: their number beside them, at any zoom.
    if (p.compare?.next) {
      for (const [id, k] of p.compare.next) {
        const n = graph.nodes.get(id);
        if (!n) continue;
        const pt = toScreen(n.x, n.y);
        if (pt.x < -40 || pt.x > w + 40 || pt.y < -40 || pt.y > h + 40) continue;
        const off = Math.max(radius(n) * s, 4) + 6;
        label(String(k), pt.x + off, pt.y - off - 8, "600 14px Oswald, Arial Narrow, sans-serif", C.text);
      }
    }
    // Class names at the starts, always.
    const starts = new Map<number, string[]>();
    for (const [name, id] of Object.entries(graph.classes)) {
      if (!CLASS_NAMES.has(name)) continue;
      starts.set(id, [...(starts.get(id) ?? []), name]);
    }
    for (const [id, names] of starts) {
      const n = graph.nodes.get(id);
      if (!n) continue;
      // Zoomed far out the starts crowd together: name only the player's own.
      if (s < 0.05 && id !== p.start) continue;
      const pt = toScreen(n.x, n.y);
      // Inward, towards the ascendancy, where no lines run.
      const len = Math.hypot(n.x, n.y) || 1;
      const off = radius(n) * s + 12;
      const text = names.join(" · ").toUpperCase();
      const lx = pt.x - (n.x / len) * off;
      const ly = pt.y - (n.y / len) * off - 7;
      label(text, lx, ly, "500 13px Oswald, Arial Narrow, sans-serif", id === p.start ? C.gold : C.faint);
      placed.push({ x: lx, y: ly, w: ctx.measureText(text).width });
    }
    if (asc) {
      const pt = toScreen(0, -ASC_RADIUS);
      const name = asc.name.toUpperCase();
      ctx.font = "500 14px Oswald, Arial Narrow, sans-serif";
      const nw = ctx.measureText(name).width;
      const clash = placed.some((b) => Math.abs(b.y - (pt.y + 10)) < 18 && Math.abs(b.x - pt.x) < (b.w + nw) / 2 + 6);
      if (s * ASC_RADIUS > 60 && !clash) label(name, pt.x, pt.y + 10, "500 14px Oswald, Arial Narrow, sans-serif", C.muted);
      if (s >= 0.12) {
        for (const n of asc.nodes) {
          if (n.kind !== "n") continue;
          const a = ascPos(n);
          const pt2 = toScreen(a.x, a.y);
          label(n.name, pt2.x, pt2.y + ASC_R.n * s + 4, "500 12px Barlow, sans-serif", p.ascAllocated.has(n.id) ? C.gold : C.muted);
        }
      }
    } else if (s * ASC_RADIUS > 80) {
      const pt = toScreen(0, 0);
      label("Pick an ascendancy", pt.x, pt.y - 8, "500 14px Barlow, sans-serif", C.faint);
    }
    // How long the last frame took to draw, for checking speed (data-draw-ms on the canvas).
    canvas.dataset.drawMs = (performance.now() - t0).toFixed(1);
  }, [graph, nodeList]);

  const request = useCallback(() => {
    if (!frame.current) frame.current = requestAnimationFrame(draw);
  }, [draw]);

  const clamp = useCallback(() => {
    const c = cam.current;
    const b = graph.bounds;
    c.s = Math.min(Math.max(c.s, minScale()), MAX_SCALE);
    c.x = Math.min(Math.max(c.x, b.minX), b.maxX);
    c.y = Math.min(Math.max(c.y, b.minY), b.maxY);
  }, [graph, minScale]);

  const flyTo = useCallback(
    (target: Cam) => {
      cancelAnimationFrame(anim.current);
      const from = { ...cam.current };
      if (reducedMotion()) {
        cam.current = target;
        clamp();
        request();
        return;
      }
      const t0 = performance.now();
      const step = (t: number) => {
        const k = Math.min((t - t0) / 320, 1);
        const e = 1 - (1 - k) ** 3;
        // Zoom moves in log space so it feels even.
        cam.current = {
          x: from.x + (target.x - from.x) * e,
          y: from.y + (target.y - from.y) * e,
          s: Math.exp(Math.log(from.s) + (Math.log(target.s) - Math.log(from.s)) * e),
        };
        clamp();
        draw();
        if (k < 1) anim.current = requestAnimationFrame(step);
      };
      anim.current = requestAnimationFrame(step);
    },
    [clamp, draw, request],
  );

  const fit = useCallback(() => {
    const b = graph.bounds;
    flyTo({ x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2, s: minScale() / 0.85 });
  }, [graph, flyTo, minScale]);

  const zoomAt = useCallback(
    (factor: number, sx: number, sy: number) => {
      const c = cam.current;
      const { w, h } = size.current;
      const wx = c.x + (sx - w / 2) / c.s;
      const wy = c.y + (sy - h / 2) / c.s;
      const ns = Math.min(Math.max(c.s * factor, minScale()), MAX_SCALE);
      c.x = wx - (sx - w / 2) / ns;
      c.y = wy - (sy - h / 2) / ns;
      c.s = ns;
      clamp();
      request();
    },
    [clamp, minScale, request],
  );

  useImperativeHandle(
    ref,
    () => ({
      focus(id, zoom) {
        const p = propsRef.current;
        const n = graph.nodes.get(id);
        const a = p.ascendancy?.nodes.find((x) => x.id === id);
        const at = n ?? (a ? ascPos(a) : undefined);
        if (!at) return;
        flyTo({ x: at.x, y: at.y, s: Math.max(cam.current.s, zoom ?? 0.35) });
      },
      fit,
      zoomBy(factor) {
        cancelAnimationFrame(anim.current);
        const { w, h } = size.current;
        zoomAt(factor, w / 2, h / 2);
      },
    }),
    [graph, flyTo, fit, zoomAt],
  );

  // Redraw whenever what's shown changes.
  useEffect(request, [request, props.art, props.allocated, props.ascAllocated, props.previewAdd, props.previewRemove, props.matches, props.compare, props.hovered, props.selected, props.ascendancy, props.start, props.sets, props.attrs, props.jewels, props.jewelRadii]);

  // Size the canvas to its box, at the screen's pixel density.
  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;
    const resize = () => {
      const r = wrap.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      size.current = { w: Math.max(r.width, 1), h: Math.max(r.height, 1), dpr };
      canvas.width = Math.round(r.width * dpr);
      canvas.height = Math.round(r.height * dpr);
      if (!fitted.current && r.width > 1) {
        fitted.current = true;
        const b = graph.bounds;
        cam.current = { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2, s: minScale() / 0.85 };
      }
      clamp();
      draw();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);
    resize();
    return () => ro.disconnect();
  }, [graph, clamp, draw, minScale]);

  /** The node under a screen point (main tree or ascendancy), with some slack for fingers. */
  const hit = useCallback(
    (sx: number, sy: number, slackPx: number): number | undefined => {
      const p = propsRef.current;
      const c = cam.current;
      const { w, h } = size.current;
      const wx = c.x + (sx - w / 2) / c.s;
      const wy = c.y + (sy - h / 2) / c.s;
      const slack = slackPx / c.s;
      let best: number | undefined;
      let bestD = Infinity;
      if (p.ascendancy && Math.hypot(wx, wy) < ASC_RADIUS) {
        for (const n of p.ascendancy.nodes) {
          const a = ascPos(n);
          const d = Math.hypot(a.x - wx, a.y - wy);
          if (d <= Math.max(ASC_R[n.kind], 2 / c.s) + slack && d < bestD) {
            best = n.id;
            bestD = d;
          }
        }
        return best;
      }
      const reach = 80 + slack;
      const { cell, map } = grid;
      for (let gx = Math.floor((wx - reach) / cell); gx <= Math.floor((wx + reach) / cell); gx++) {
        for (let gy = Math.floor((wy - reach) / cell); gy <= Math.floor((wy + reach) / cell); gy++) {
          for (const n of map.get(`${gx},${gy}`) ?? []) {
            const d = Math.hypot(n.x - wx, n.y - wy);
            const r = Math.max(RADIUS[n.kind] ?? 22, (MIN_PX[n.kind] ?? 1) / c.s);
            if (d <= r + slack && d < bestD) {
              best = n.id;
              bestD = d;
            }
          }
        }
      }
      return best;
    },
    [grid],
  );

  // Pointer, wheel and keyboard handling.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const pointers = new Map<number, { x: number; y: number; type: string }>();
    let downAt: { x: number; y: number; t: number } | undefined;
    let panned = false;
    let pinch: { d: number; s: number } | undefined;
    let vel = { x: 0, y: 0, t: 0 };
    let lastHover: number | undefined;
    const local = (e: PointerEvent | WheelEvent) => {
      const r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const hover = (id: number | undefined, at?: { x: number; y: number }) => {
      if (id === lastHover && id === undefined) return;
      lastHover = id;
      propsRef.current.onHover(id, at);
    };

    const onDown = (e: PointerEvent) => {
      cancelAnimationFrame(anim.current);
      canvas.setPointerCapture(e.pointerId);
      const pt = local(e);
      pointers.set(e.pointerId, { ...pt, type: e.pointerType });
      if (pointers.size === 1) {
        downAt = { ...pt, t: performance.now() };
        panned = false;
        vel = { x: 0, y: 0, t: performance.now() };
      } else if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, s: cam.current.s };
        panned = true;
      }
    };
    const onMove = (e: PointerEvent) => {
      const pt = local(e);
      const prev = pointers.get(e.pointerId);
      if (!prev) {
        if (e.pointerType === "mouse") {
          const id = hit(pt.x, pt.y, 4);
          canvas.style.cursor = id !== undefined ? "pointer" : "grab";
          hover(id, pt);
        }
        return;
      }
      if (pointers.size >= 2 && pinch) {
        const before = [...pointers.values()];
        const midBefore = { x: (before[0].x + before[1].x) / 2, y: (before[0].y + before[1].y) / 2 };
        pointers.set(e.pointerId, { ...pt, type: e.pointerType });
        const [a, b] = [...pointers.values()];
        const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        const c = cam.current;
        c.x -= (mid.x - midBefore.x) / c.s;
        c.y -= (mid.y - midBefore.y) / c.s;
        const target = pinch.s * (Math.hypot(a.x - b.x, a.y - b.y) / pinch.d);
        zoomAt(target / c.s, mid.x, mid.y);
        return;
      }
      pointers.set(e.pointerId, { ...pt, type: e.pointerType });
      if (!downAt) return;
      if (!panned && Math.hypot(pt.x - downAt.x, pt.y - downAt.y) > (e.pointerType === "mouse" ? 4 : 9)) {
        panned = true;
        canvas.style.cursor = "grabbing";
        hover(undefined);
      }
      if (panned) {
        const dx = pt.x - prev.x;
        const dy = pt.y - prev.y;
        const c = cam.current;
        c.x -= dx / c.s;
        c.y -= dy / c.s;
        const now = performance.now();
        const dt = Math.max(now - vel.t, 1);
        vel = { x: 0.8 * (dx / dt) + 0.2 * vel.x, y: 0.8 * (dy / dt) + 0.2 * vel.y, t: now };
        clamp();
        request();
      }
    };
    const onUp = (e: PointerEvent) => {
      const pt = local(e);
      const had = pointers.get(e.pointerId);
      pointers.delete(e.pointerId);
      if (pointers.size < 2) pinch = undefined;
      if (pointers.size > 0) {
        // One finger left after a pinch: carry on panning from there, no click.
        downAt = undefined;
        return;
      }
      canvas.style.cursor = "grab";
      if (!panned && downAt && had && e.type === "pointerup") {
        const slack = had.type === "mouse" ? 4 : 14;
        propsRef.current.onPick(hit(pt.x, pt.y, slack), had.type, pt);
      } else if (panned && !reducedMotion() && performance.now() - vel.t < 80) {
        // A short glide after a flick.
        let vx = vel.x * 16;
        let vy = vel.y * 16;
        const glide = () => {
          vx *= 0.9;
          vy *= 0.9;
          const c = cam.current;
          c.x -= vx / c.s;
          c.y -= vy / c.s;
          clamp();
          draw();
          if (Math.hypot(vx, vy) > 0.4) anim.current = requestAnimationFrame(glide);
        };
        anim.current = requestAnimationFrame(glide);
      }
      downAt = undefined;
    };
    const onLeave = () => hover(undefined);
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      cancelAnimationFrame(anim.current);
      const pt = local(e);
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
      const dx = e.deltaX * unit;
      const dy = e.deltaY * unit;
      // A trackpad pinch arrives as a wheel with Ctrl held; two-finger scrolling pans.
      const trackpadPan = !e.ctrlKey && e.deltaMode === 0 && (Math.abs(dx) > 0.5 || (Math.abs(dy) < 50 && !Number.isInteger(dy)));
      if (trackpadPan) {
        const c = cam.current;
        c.x += dx / c.s;
        c.y += dy / c.s;
        clamp();
        request();
      } else {
        zoomAt(Math.exp(-dy * (e.ctrlKey ? 0.01 : 0.0018)), pt.x, pt.y);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      const c = cam.current;
      const stepPx = 80;
      const { w, h } = size.current;
      if (e.key === "ArrowLeft") c.x -= stepPx / c.s;
      else if (e.key === "ArrowRight") c.x += stepPx / c.s;
      else if (e.key === "ArrowUp") c.y -= stepPx / c.s;
      else if (e.key === "ArrowDown") c.y += stepPx / c.s;
      else if (e.key === "+" || e.key === "=") return void (e.preventDefault(), zoomAt(1.25, w / 2, h / 2));
      else if (e.key === "-" || e.key === "_") return void (e.preventDefault(), zoomAt(0.8, w / 2, h / 2));
      else if (e.key === "0") return void (e.preventDefault(), fit());
      else return;
      e.preventDefault();
      clamp();
      request();
    };
    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointercancel", onUp);
    canvas.addEventListener("pointerleave", onLeave);
    canvas.addEventListener("wheel", onWheel, { passive: false });
    canvas.addEventListener("keydown", onKey);
    return () => {
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
      canvas.removeEventListener("pointerleave", onLeave);
      canvas.removeEventListener("wheel", onWheel);
      canvas.removeEventListener("keydown", onKey);
    };
  }, [hit, zoomAt, clamp, request, draw, fit]);

  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current);
      cancelAnimationFrame(anim.current);
    },
    [],
  );

  return (
    <div className="tree-canvas-wrap" ref={wrapRef}>
      <canvas
        ref={canvasRef}
        className="tree-canvas"
        tabIndex={0}
        role="img"
        aria-label="The passive tree. Drag to move, scroll or pinch to zoom, click a passive to take it. Arrow keys move, plus and minus zoom, 0 shows the whole tree."
      />
    </div>
  );
});

const CLASS_NAMES = new Set(CLASSES);
