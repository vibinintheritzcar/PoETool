// Passive tree in PixiJS (WebGL), drawn as line art: open passives are outlined rings,
// allocated ones are filled ink, and passives your plan suggests are ringed in highlighter.
import { useEffect, useRef, useState } from "react";
import { Application, Container, Graphics } from "pixi.js";
// Pixi builds shader uploads with new Function() unless this is loaded; the site's
// Content-Security-Policy (apps/web/public/_headers) doesn't allow eval.
import "pixi.js/unsafe-eval";
import { loadTreeData } from "./treeData.ts";

export interface TreeNode {
  id: number;
  x: number;
  y: number;
  k: "normal" | "attribute" | "notable" | "keystone" | "jewel" | "start";
  n: string;
  s: string[];
  a?: string;
}

export interface TreeData {
  version: string;
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
  nodes: TreeNode[];
  links: [number, number][];
}

interface Scene {
  app: Application;
  world: Container;
  data: TreeData;
  byId: Map<number, TreeNode>;
  grid: Map<string, TreeNode[]>;
  allocLinks: Graphics;
  allocNodes: Graphics;
  planLinks: Graphics;
  planNodes: Graphics;
  searchRings: Graphics;
  fit(): void;
}

const RADIUS: Record<TreeNode["k"], number> = { normal: 17, attribute: 15, notable: 31, keystone: 48, jewel: 27, start: 60 };
const C = {
  ground: 0x18212b,
  link: 0x2c3a47,
  ring: 0x5a6c7e,
  notable: 0x93a3b2,
  ink: 0xe8edf1,
  mark: 0xf25ca2,
  search: 0x7cc4ff,
};
const CELL = 250;
const cellKey = (x: number, y: number) => `${Math.floor(x / CELL)},${Math.floor(y / CELL)}`;

export const KIND_LABEL: Record<TreeNode["k"], string> = {
  normal: "Small passive",
  attribute: "Attribute passive",
  notable: "Notable passive",
  keystone: "Keystone",
  jewel: "Jewel socket",
  start: "Class start",
};

export interface TreeViewProps {
  allocated: number[] | null;
  planned?: number[];
  focus?: number | null;
  search: string;
  onSearchCount?: (count: number) => void;
  onData?: (data: TreeData) => void;
  showFps?: boolean;
  /** What a highlighted passive means here, shown in its tooltip. */
  plannedLabel?: string;
}

export function TreeView({
  allocated,
  planned,
  focus,
  search,
  onSearchCount,
  onData,
  showFps,
  plannedLabel = "Suggested by your upgrade plan",
}: TreeViewProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [scene, setScene] = useState<Scene | null>(null);
  const [hover, setHover] = useState<{ node: TreeNode; x: number; y: number } | null>(null);
  const [fps, setFps] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const plannedRef = useRef<Set<number>>(new Set());
  plannedRef.current = new Set(planned ?? []);

  useEffect(() => {
    const host = hostRef.current!;
    let disposed = false;
    let created: Scene | null = null;
    const cleanups: (() => void)[] = [];

    (async () => {
      const [shared, app] = await Promise.all([
        loadTreeData(),
        (async () => {
          const a = new Application();
          await a.init({ resizeTo: host, background: C.ground, antialias: true, autoDensity: true, resolution: window.devicePixelRatio || 1 });
          return a;
        })(),
      ]);
      if (disposed) {
        app.destroy(true, { children: true });
        return;
      }
      host.appendChild(app.canvas);

      // Ascendancies sit in their own area of PoB's layout; they get their own view later.
      // A filtered copy: the catalogue is shared, and the plan still needs ascendancy passives.
      const nodes = shared.nodes.filter((n) => !n.a);
      const mainIds = new Set(nodes.map((n) => n.id));
      const data: TreeData = { ...shared, nodes, links: shared.links.filter(([a, b]) => mainIds.has(a) && mainIds.has(b)) };
      onData?.(data);

      const world = new Container();
      app.stage.addChild(world);
      const byId = new Map(data.nodes.map((n) => [n.id, n]));
      const grid = new Map<string, TreeNode[]>();
      for (const n of data.nodes) {
        const key = cellKey(n.x, n.y);
        const cell = grid.get(key);
        if (cell) cell.push(n);
        else grid.set(key, [n]);
      }

      const links = new Graphics();
      for (const [a, b] of data.links) {
        const na = byId.get(a)!;
        const nb = byId.get(b)!;
        links.moveTo(na.x, na.y).lineTo(nb.x, nb.y);
      }
      links.stroke({ width: 5, color: C.link });

      // Open passives as outlined rings: notables and keystones in a lighter ink.
      const rings = new Graphics();
      for (const n of data.nodes) if (n.k === "normal" || n.k === "attribute") rings.circle(n.x, n.y, RADIUS[n.k]);
      rings.fill({ color: C.ground }).stroke({ width: 5, color: C.ring });
      const bigRings = new Graphics();
      for (const n of data.nodes) if (n.k !== "normal" && n.k !== "attribute") bigRings.circle(n.x, n.y, RADIUS[n.k]);
      bigRings.fill({ color: C.ground }).stroke({ width: 7, color: C.notable });

      const allocLinks = new Graphics();
      const allocNodes = new Graphics();
      const planLinks = new Graphics();
      const planNodes = new Graphics();
      const searchRings = new Graphics();
      world.addChild(links, allocLinks, planLinks, rings, bigRings, allocNodes, planNodes, searchRings);

      const fit = () => {
        const { minX, minY, maxX, maxY } = data.bounds;
        const scale = Math.min(app.screen.width / (maxX - minX), app.screen.height / (maxY - minY)) * 0.95;
        world.scale.set(scale);
        world.position.set(app.screen.width / 2 - ((minX + maxX) / 2) * scale, app.screen.height / 2 - ((minY + maxY) / 2) * scale);
      };
      fit();

      const canvas = app.canvas;
      canvas.setAttribute("aria-label", "Passive tree. Drag to move, scroll to zoom, double-click to fit.");
      canvas.setAttribute("role", "img");
      let drag: { x: number; y: number } | null = null;
      const toWorld = (cx: number, cy: number) => ({ x: (cx - world.x) / world.scale.x, y: (cy - world.y) / world.scale.y });
      const local = (e: PointerEvent | WheelEvent) => {
        const rect = canvas.getBoundingClientRect();
        return { x: e.clientX - rect.left, y: e.clientY - rect.top };
      };
      const findNode = (wx: number, wy: number) => {
        let best: TreeNode | null = null;
        let bestD = Infinity;
        const cx = Math.floor(wx / CELL);
        const cy = Math.floor(wy / CELL);
        for (let dx = -1; dx <= 1; dx++)
          for (let dy = -1; dy <= 1; dy++)
            for (const n of grid.get(`${cx + dx},${cy + dy}`) ?? []) {
              const d = Math.hypot(n.x - wx, n.y - wy);
              const reach = Math.max(RADIUS[n.k] * 1.3, 8 / world.scale.x);
              if (d < reach && d < bestD) {
                best = n;
                bestD = d;
              }
            }
        return best;
      };
      const onDown = (e: PointerEvent) => {
        drag = local(e);
        canvas.setPointerCapture(e.pointerId);
      };
      const onMove = (e: PointerEvent) => {
        const p = local(e);
        if (drag) {
          world.x += p.x - drag.x;
          world.y += p.y - drag.y;
          drag = p;
          setHover(null);
          return;
        }
        const w = toWorld(p.x, p.y);
        const n = findNode(w.x, w.y);
        setHover(n ? { node: n, x: p.x, y: p.y } : null);
      };
      const onUp = (e: PointerEvent) => {
        drag = null;
        canvas.releasePointerCapture(e.pointerId);
      };
      const onWheel = (e: WheelEvent) => {
        e.preventDefault();
        const p = local(e);
        const before = toWorld(p.x, p.y);
        const scale = Math.min(Math.max(world.scale.x * Math.exp(-e.deltaY * 0.0015), 0.008), 3);
        world.scale.set(scale);
        world.x = p.x - before.x * scale;
        world.y = p.y - before.y * scale;
      };
      const onLeave = () => setHover(null);
      canvas.addEventListener("pointerdown", onDown);
      canvas.addEventListener("pointermove", onMove);
      canvas.addEventListener("pointerup", onUp);
      canvas.addEventListener("pointerleave", onLeave);
      canvas.addEventListener("wheel", onWheel, { passive: false });
      canvas.addEventListener("dblclick", fit);
      if (showFps) {
        const fpsTimer = window.setInterval(() => setFps(Math.round(app.ticker.FPS)), 500);
        cleanups.push(() => window.clearInterval(fpsTimer));
      }

      created = { app, world, data, byId, grid, allocLinks, allocNodes, planLinks, planNodes, searchRings, fit };
      setScene(created);
    })().catch((err: unknown) => setError(err instanceof Error ? err.message : String(err)));

    return () => {
      disposed = true;
      cleanups.forEach((fn) => fn());
      created?.app.destroy(true, { children: true });
    };
    // The scene is created once; data callbacks are read at creation time.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Allocated passives: filled ink.
  useEffect(() => {
    if (!scene) return;
    const { allocLinks, allocNodes, byId, data } = scene;
    allocLinks.clear();
    allocNodes.clear();
    if (!allocated?.length) return;
    const set = new Set(allocated);
    for (const [a, b] of data.links) {
      if (set.has(a) && set.has(b)) allocLinks.moveTo(byId.get(a)!.x, byId.get(a)!.y).lineTo(byId.get(b)!.x, byId.get(b)!.y);
    }
    allocLinks.stroke({ width: 10, color: C.ink });
    for (const id of set) {
      const n = byId.get(id);
      if (n) allocNodes.circle(n.x, n.y, RADIUS[n.k]);
    }
    allocNodes.fill({ color: C.ink });
  }, [scene, allocated]);

  // Suggested by the plan: highlighter rings and path.
  useEffect(() => {
    if (!scene) return;
    const { planLinks, planNodes, byId, data } = scene;
    planLinks.clear();
    planNodes.clear();
    if (!planned?.length) return;
    const set = new Set(planned);
    const alloc = new Set(allocated ?? []);
    for (const [a, b] of data.links) {
      if ((set.has(a) && (set.has(b) || alloc.has(b))) || (set.has(b) && alloc.has(a))) {
        planLinks.moveTo(byId.get(a)!.x, byId.get(a)!.y).lineTo(byId.get(b)!.x, byId.get(b)!.y);
      }
    }
    planLinks.stroke({ width: 10, color: C.mark });
    for (const id of set) {
      const n = byId.get(id);
      if (n) planNodes.circle(n.x, n.y, RADIUS[n.k] + 6);
    }
    planNodes.fill({ color: C.ground }).stroke({ width: 12, color: C.mark });
  }, [scene, planned, allocated]);

  // Zoom to a passive when asked; otherwise open framed on the character's own passives,
  // once per allocation, so later re-renders never undo the player's panning.
  const framedRef = useRef<string | null>(null);
  useEffect(() => {
    if (!scene) return;
    const { app, world, byId } = scene;
    if (focus) {
      const n = byId.get(focus);
      if (!n) return;
      const scale = 0.18;
      world.scale.set(scale);
      world.position.set(app.screen.width / 2 - n.x * scale, app.screen.height / 2 - n.y * scale);
      return;
    }
    if (!allocated?.length) return;
    const ids = [...allocated, ...(planned ?? [])];
    const key = `${ids.length}:${ids[0]}:${ids[ids.length - 1]}`;
    if (framedRef.current === key) return;
    framedRef.current = key;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const id of ids) {
      const n = byId.get(id);
      if (!n) continue;
      minX = Math.min(minX, n.x);
      minY = Math.min(minY, n.y);
      maxX = Math.max(maxX, n.x);
      maxY = Math.max(maxY, n.y);
    }
    if (!Number.isFinite(minX)) return;
    const pad = 900;
    const scale = Math.min(app.screen.width / (maxX - minX + pad * 2), app.screen.height / (maxY - minY + pad * 2), 0.22);
    world.scale.set(scale);
    world.position.set(app.screen.width / 2 - ((minX + maxX) / 2) * scale, app.screen.height / 2 - ((minY + maxY) / 2) * scale);
  }, [scene, focus, allocated, planned]);

  // Search: rings in a separate colour so they never read as part of the plan.
  useEffect(() => {
    if (!scene) return;
    const { searchRings, data } = scene;
    searchRings.clear();
    const q = search.trim().toLowerCase();
    if (q.length < 2) {
      onSearchCount?.(0);
      return;
    }
    let count = 0;
    for (const n of data.nodes) {
      if (n.n.toLowerCase().includes(q) || n.s.some((s) => s.toLowerCase().includes(q))) {
        searchRings.circle(n.x, n.y, RADIUS[n.k] * 1.9);
        count++;
      }
    }
    searchRings.stroke({ width: 8, color: C.search });
    onSearchCount?.(count);
  }, [scene, search, onSearchCount]);

  return (
    <div className="tree">
      <div ref={hostRef} className="tree-canvas" />
      {error && <div className="tree-message">{error}</div>}
      {!scene && !error && <div className="tree-message">Loading the passive tree…</div>}
      {scene && showFps && (
        <div className="tree-hud">
          PoE 2 tree {scene.data.version.replace("_", ".")}, {scene.data.nodes.length.toLocaleString()} passives, {fps} fps
        </div>
      )}
      {hover && (
        <div className="tooltip" style={{ left: hover.x + 16, top: hover.y + 16 }}>
          <div className="tooltip-kind">{KIND_LABEL[hover.node.k]}</div>
          <div className="tooltip-title">{hover.node.n || "Passive"}</div>
          {hover.node.s.map((line, i) => (
            <div key={i} className="tooltip-line">
              {line}
            </div>
          ))}
          {plannedRef.current.has(hover.node.id) && <div className="tooltip-plan">{plannedLabel}</div>}
          {allocated?.includes(hover.node.id) && <div className="tooltip-kind" style={{ marginTop: 6 }}>Allocated</div>}
        </div>
      )}
    </div>
  );
}
