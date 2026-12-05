// Passive tree in PixiJS (WebGL), drawn with Path of Building's own art and rules: each passive's
// icon in its frame, dimmed until allocated, with links following PoB's orbit arcs. Allocated links
// are ink; passives your plan suggests get PoB's "can allocate" frame and a highlighter ring.
// Without the art (tools/pipeline/extract-tree-art.py hasn't run) it falls back to line art.
import { Minus, Plus, Scan } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Application, Container, Graphics, Sprite, type Texture } from "pixi.js";
// Pixi builds shader uploads with new Function() unless this is loaded; the site's
// Content-Security-Policy (apps/web/public/_headers) doesn't allow eval.
import "pixi.js/unsafe-eval";
import { PobTooltipBody, usePobTooltip } from "../components/PobTooltip.tsx";
import { loadTreeArt } from "./treeArt.ts";
import { findPassives, loadTreeData } from "./treeData.ts";

export interface TreeNode {
  id: number;
  x: number;
  y: number;
  k: "normal" | "attribute" | "notable" | "keystone" | "jewel" | "start";
  n: string;
  s: string[];
  a?: string;
  /** Icon asset name (none for jewel sockets and class starts). */
  i?: string;
  /** Icon half-size, in tree units. */
  w?: number;
  /** Frame half-size: how far the passive reaches, for drawing and pointing. */
  r?: number;
  /** Frame set, an index into TreeData.frames. */
  f?: number;
}

/** Two linked passives. A third and fourth number are the centre of the arc PoB draws between them. */
export type TreeLink = [number, number] | [number, number, number, number];

export interface TreeData {
  version: string;
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
  nodes: TreeNode[];
  links: TreeLink[];
  /** Frame art per set: [allocated, can allocate, unallocated]. */
  frames?: [string, string, string][];
}

/** A passive's sprites, and its frame textures for each state. */
interface NodeSprites {
  icon: Sprite | null;
  frame: Sprite | null;
  frames: [Texture, Texture, Texture] | null;
}

interface Scene {
  app: Application;
  world: Container;
  data: TreeData;
  byId: Map<number, TreeNode>;
  grid: Map<string, TreeNode[]>;
  /** PoB's art for each passive; null when the art couldn't load (line art instead). */
  sprites: Map<number, NodeSprites> | null;
  allocLinks: Graphics;
  allocNodes: Graphics;
  planLinks: Graphics;
  planNodes: Graphics;
  searchRings: Graphics;
  searchSelection: Graphics;
  fit(): void;
}

/** Line-art radii, for passives without PoB's sizes or art. */
const RADIUS: Record<TreeNode["k"], number> = { normal: 17, attribute: 15, notable: 31, keystone: 48, jewel: 27, start: 60 };
const C = {
  ground: 0x18212b,
  link: 0x2c3a47,
  /** Links between PoB's art: a touch lighter, so they read against the frames. */
  artLink: 0x3d4b59,
  /** PoB draws unallocated icons at half brightness (PassiveTreeView:LessLuminance). */
  dim: 0x808080,
  ring: 0x5a6c7e,
  notable: 0x93a3b2,
  ink: 0xe8edf1,
  mark: 0xf25ca2,
  search: 0x7cc4ff,
};
const CELL = 250;
const cellKey = (x: number, y: number) => `${Math.floor(x / CELL)},${Math.floor(y / CELL)}`;

/** How far a passive reaches: PoB's frame size when known, else the line-art radius. */
const reachOf = (n: TreeNode) => n.r ?? RADIUS[n.k] * 1.3;

/** Frames the view on some passives, with room around them, no closer than a readable zoom. */
function frameOn(scene: Pick<Scene, "app" | "world" | "byId">, ids: number[]) {
  const { app, world, byId } = scene;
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
  if (!Number.isFinite(minX)) return false;
  const pad = 900;
  const scale = Math.min(app.screen.width / (maxX - minX + pad * 2), app.screen.height / (maxY - minY + pad * 2), 0.22);
  world.scale.set(scale);
  world.position.set(app.screen.width / 2 - ((minX + maxX) / 2) * scale, app.screen.height / 2 - ((minY + maxY) / 2) * scale);
  return true;
}

/** Zoom limits: from the whole tree on a phone to one passive filling the view. */
const MIN_SCALE = 0.008;
const MAX_SCALE = 3;

/** Scales the tree by `factor`, keeping the point under (cx, cy) on the canvas where it is. */
function zoomAt(world: Container, cx: number, cy: number, factor: number) {
  const wx = (cx - world.x) / world.scale.x;
  const wy = (cy - world.y) / world.scale.y;
  const scale = Math.min(Math.max(world.scale.x * factor, MIN_SCALE), MAX_SCALE);
  world.scale.set(scale);
  world.x = cx - wx * scale;
  world.y = cy - wy * scale;
}

/** Draws one link: PoB's arc when the catalogue gives its centre, otherwise a straight line. */
function addLink(g: Graphics, link: TreeLink, byId: Map<number, TreeNode>) {
  const a = byId.get(link[0]);
  const b = byId.get(link[1]);
  if (!a || !b) return;
  g.moveTo(a.x, a.y);
  if (link.length === 4) {
    const cx = link[2];
    const cy = link[3];
    const start = Math.atan2(a.y - cy, a.x - cx);
    let sweep = Math.atan2(b.y - cy, b.x - cx) - start;
    if (sweep > Math.PI) sweep -= 2 * Math.PI;
    if (sweep < -Math.PI) sweep += 2 * Math.PI;
    g.arc(cx, cy, Math.hypot(a.x - cx, a.y - cy), start, start + sweep, sweep < 0);
  } else {
    g.lineTo(b.x, b.y);
  }
}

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
  selectedSearchId?: number | null;
  onData?: (data: TreeData) => void;
  showFps?: boolean;
  /** What a highlighted passive means here, shown in its tooltip. */
  plannedLabel?: string;
  /** Ask the engine for PoB's own tooltip (with stat differences) for the open character. */
  pobTooltips?: boolean;
}

export function TreeView({
  allocated,
  planned,
  focus,
  search,
  selectedSearchId,
  onData,
  showFps,
  plannedLabel = "Suggested by your upgrade plan",
  pobTooltips = false,
}: TreeViewProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [scene, setScene] = useState<Scene | null>(null);
  const [hover, setHover] = useState<{ node: TreeNode; x: number; y: number } | null>(null);
  const [fps, setFps] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const plannedRef = useRef<Set<number>>(new Set());
  plannedRef.current = new Set(planned ?? []);
  const tipRef = useRef<HTMLDivElement>(null);
  const pob = usePobTooltip(pobTooltips && hover ? { kind: "node", id: hover.node.id } : null);

  // The zoom buttons work about the middle of the view, for one hand on a phone and for the keyboard.
  const zoomBy = (factor: number) => {
    if (!scene) return;
    setHover(null);
    zoomAt(scene.world, scene.app.screen.width / 2, scene.app.screen.height / 2, factor);
  };
  // Back to the character's passives (and the plan's) when there are some; the whole tree otherwise,
  // which on a phone is too small to read.
  const ownIds = [...(allocated ?? []), ...(planned ?? [])];
  const resetLabel = ownIds.length ? "Back to your passives" : "Show the whole tree";
  const resetView = () => {
    if (!scene) return;
    setHover(null);
    if (!frameOn(scene, ownIds)) scene.fit();
  };

  // Keep the tooltip inside the tree: beside the pointer, flipped left near the right edge.
  useLayoutEffect(() => {
    const tip = tipRef.current;
    const host = hostRef.current;
    if (!tip || !host || !hover) return;
    const w = tip.offsetWidth;
    const h = tip.offsetHeight;
    const left = hover.x + 16 + w > host.clientWidth - 8 ? Math.max(8, hover.x - 16 - w) : hover.x + 16;
    const top = Math.max(8, Math.min(hover.y + 16, host.clientHeight - 8 - h));
    tip.style.left = `${left}px`;
    tip.style.top = `${top}px`;
  }, [hover, pob]);

  useEffect(() => {
    const host = hostRef.current!;
    let disposed = false;
    let created: Scene | null = null;
    const cleanups: (() => void)[] = [];

    (async () => {
      const [shared, app] = await Promise.all([
        loadTreeData().then(async (d) => ({ d, art: await loadTreeArt(d.version) })),
        (async () => {
          const a = new Application();
          await a.init({
            resizeTo: host,
            background: C.ground,
            antialias: true,
            autoDensity: true,
            resolution: window.devicePixelRatio || 1,
          });
          return a;
        })(),
      ]);
      if (disposed) {
        app.destroy(true, { children: true });
        return;
      }
      host.appendChild(app.canvas);
      // resizeTo follows window resizes only; the tree's box also changes when the header wraps.
      const resizer = new ResizeObserver(() => app.resize());
      resizer.observe(host);
      cleanups.push(() => resizer.disconnect());
      const { d: treeData, art } = shared;

      // Ascendancies sit in their own area of PoB's layout; they get their own view later.
      // A filtered copy: the catalogue is shared, and the plan still needs ascendancy passives.
      const nodes = treeData.nodes.filter((n) => !n.a);
      const mainIds = new Set(nodes.map((n) => n.id));
      const data: TreeData = { ...treeData, nodes, links: treeData.links.filter(([a, b]) => mainIds.has(a) && mainIds.has(b)) };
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
      for (const link of data.links) addLink(links, link, byId);
      links.stroke({ width: art ? 8 : 5, color: art ? C.artLink : C.link });

      // PoB's art: icons (dimmed until allocated), then frames on top. Passives the art doesn't
      // cover (class starts, or everything when the art is missing) get line-art rings.
      const icons = new Container();
      const frames = new Container();
      const sprites = art ? new Map<number, NodeSprites>() : null;
      const ringed: TreeNode[] = [];
      for (const n of data.nodes) {
        const set = art && n.f !== undefined ? data.frames?.[n.f] : undefined;
        const frameTextures = set && set.map((name) => art!.get(name));
        const iconTexture = art && n.i ? art.get(n.i) : undefined;
        if (!sprites || !frameTextures || frameTextures.some((tex) => !tex)) {
          ringed.push(n);
          continue;
        }
        let icon: Sprite | null = null;
        if (iconTexture && n.w) {
          icon = new Sprite({ texture: iconTexture, anchor: 0.5, x: n.x, y: n.y, width: n.w * 2, height: n.w * 2, tint: C.dim });
          icons.addChild(icon);
        }
        const size = (n.r ?? RADIUS[n.k]) * 2;
        const frame = new Sprite({ texture: frameTextures[2]!, anchor: 0.5, x: n.x, y: n.y, width: size, height: size });
        frames.addChild(frame);
        sprites.set(n.id, { icon, frame, frames: frameTextures as [Texture, Texture, Texture] });
      }

      // Line art: open passives as outlined rings, notables and keystones in a lighter ink.
      const rings = new Graphics();
      for (const n of ringed) if (n.k === "normal" || n.k === "attribute") rings.circle(n.x, n.y, RADIUS[n.k]);
      rings.fill({ color: C.ground }).stroke({ width: 5, color: C.ring });
      const bigRings = new Graphics();
      for (const n of ringed) if (n.k !== "normal" && n.k !== "attribute") bigRings.circle(n.x, n.y, RADIUS[n.k]);
      bigRings.fill({ color: C.ground }).stroke({ width: 7, color: C.notable });

      const allocLinks = new Graphics();
      const allocNodes = new Graphics();
      const planLinks = new Graphics();
      const planNodes = new Graphics();
      const searchRings = new Graphics();
      const searchSelection = new Graphics();
      world.addChild(links, allocLinks, planLinks, icons, frames, rings, bigRings, allocNodes, planNodes, searchRings, searchSelection);

      const fit = () => {
        const { minX, minY, maxX, maxY } = data.bounds;
        const scale = Math.min(app.screen.width / (maxX - minX), app.screen.height / (maxY - minY)) * 0.95;
        world.scale.set(scale);
        world.position.set(app.screen.width / 2 - ((minX + maxX) / 2) * scale, app.screen.height / 2 - ((minY + maxY) / 2) * scale);
      };
      fit();

      const canvas = app.canvas;
      canvas.setAttribute("aria-label", "Passive tree. Drag to move, scroll or pinch to zoom, double-click to fit.");
      canvas.setAttribute("role", "img");
      let drag: { x: number; y: number } | null = null;
      // Where the pointer went down and how far it has moved, to tell a tap from a drag.
      let press: { x: number; y: number; moved: number } | null = null;
      // Fingers on the canvas. Two of them pinch: the distance between them zooms, their midpoint pans.
      const pointers = new Map<number, { x: number; y: number }>();
      let pinch: { dist: number; mid: { x: number; y: number } } | null = null;
      let lastPointerType = "mouse";
      const pinchOf = () => {
        const [a, b] = [...pointers.values()];
        return a && b ? { dist: Math.max(Math.hypot(a.x - b.x, a.y - b.y), 1), mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } } : null;
      };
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
              const reach = Math.max(reachOf(n), 8 / world.scale.x);
              if (d < reach && d < bestD) {
                best = n;
                bestD = d;
              }
            }
        return best;
      };
      const onDown = (e: PointerEvent) => {
        lastPointerType = e.pointerType;
        const p = local(e);
        pointers.set(e.pointerId, p);
        try {
          canvas.setPointerCapture(e.pointerId);
        } catch {
          // The pointer already ended; its pointerup still arrives.
        }
        if (pointers.size >= 2) {
          // A second finger: pinch instead of pan, and it's no longer a tap.
          pinch = pinchOf();
          drag = null;
          press = null;
          setHover(null);
          return;
        }
        drag = p;
        press = { ...p, moved: 0 };
      };
      const onMove = (e: PointerEvent) => {
        const p = local(e);
        if (pointers.has(e.pointerId)) pointers.set(e.pointerId, p);
        if (pinch) {
          const next = pinchOf();
          if (!next) return;
          zoomAt(world, pinch.mid.x, pinch.mid.y, next.dist / pinch.dist);
          world.x += next.mid.x - pinch.mid.x;
          world.y += next.mid.y - pinch.mid.y;
          pinch = next;
          return;
        }
        if (drag) {
          world.x += p.x - drag.x;
          world.y += p.y - drag.y;
          drag = p;
          if (press) press.moved = Math.max(press.moved, Math.hypot(p.x - press.x, p.y - press.y));
          if (e.pointerType === "mouse" || (press?.moved ?? 0) > 6) setHover(null);
          return;
        }
        const w = toWorld(p.x, p.y);
        const n = findNode(w.x, w.y);
        setHover(n ? { node: n, x: p.x, y: p.y } : null);
      };
      const onUp = (e: PointerEvent) => {
        const wasPointer = pointers.delete(e.pointerId);
        if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
        if (pinch) {
          // One finger left after a pinch: carry on panning from where it is, without a jump.
          pinch = null;
          const rest = [...pointers.values()][0];
          drag = rest ? { ...rest } : null;
          return;
        }
        drag = null;
        // Touch and pens have no hover: a tap shows a passive's details, and another tap hides them.
        if (wasPointer && e.type === "pointerup" && e.pointerType !== "mouse" && press && press.moved <= 6) {
          const p = local(e);
          const w = toWorld(p.x, p.y);
          const n = findNode(w.x, w.y);
          setHover((h) => (n && h?.node.id !== n.id ? { node: n, x: p.x, y: p.y } : null));
        }
        press = null;
      };
      const onWheel = (e: WheelEvent) => {
        e.preventDefault();
        const p = local(e);
        zoomAt(world, p.x, p.y, Math.exp(-e.deltaY * 0.0015));
      };
      // A finger lifting also "leaves"; keep a tapped passive's details up.
      const onLeave = (e: PointerEvent) => e.pointerType === "mouse" && setHover(null);
      // Double-click fits with a mouse. On touch, two quick taps are a passive's details opening and
      // closing, so the fit button does it there.
      const onDoubleClick = () => lastPointerType === "mouse" && fit();
      canvas.addEventListener("pointerdown", onDown);
      canvas.addEventListener("pointermove", onMove);
      canvas.addEventListener("pointerup", onUp);
      canvas.addEventListener("pointercancel", onUp);
      canvas.addEventListener("pointerleave", onLeave);
      canvas.addEventListener("wheel", onWheel, { passive: false });
      canvas.addEventListener("dblclick", onDoubleClick);
      if (showFps) {
        const fpsTimer = window.setInterval(() => setFps(Math.round(app.ticker.FPS)), 500);
        cleanups.push(() => window.clearInterval(fpsTimer));
      }

      created = { app, world, data, byId, grid, sprites, allocLinks, allocNodes, planLinks, planNodes, searchRings, searchSelection, fit };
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

  // Allocated passives: PoB's allocated frame and full-brightness icon (filled ink in line art);
  // planned ones get PoB's "can allocate" frame. Links between allocated passives are ink.
  useEffect(() => {
    if (!scene) return;
    const { allocLinks, allocNodes, byId, data, sprites } = scene;
    allocLinks.clear();
    allocNodes.clear();
    const set = new Set(allocated ?? []);
    const plan = new Set(planned ?? []);
    if (sprites) {
      for (const [id, s] of sprites) {
        const state = set.has(id) ? 0 : plan.has(id) ? 1 : 2;
        if (s.frame && s.frames) s.frame.texture = s.frames[state];
        if (s.icon) s.icon.tint = state === 0 ? 0xffffff : C.dim;
      }
    }
    if (!set.size) return;
    for (const link of data.links) if (set.has(link[0]) && set.has(link[1])) addLink(allocLinks, link, byId);
    allocLinks.stroke({ width: sprites ? 12 : 10, color: C.ink });
    for (const id of set) {
      const n = byId.get(id);
      if (n && !sprites?.has(id)) allocNodes.circle(n.x, n.y, RADIUS[n.k]);
    }
    allocNodes.fill({ color: C.ink });
  }, [scene, allocated, planned]);

  // Suggested by the plan: highlighter rings and path.
  useEffect(() => {
    if (!scene) return;
    const { planLinks, planNodes, byId, data } = scene;
    planLinks.clear();
    planNodes.clear();
    if (!planned?.length) return;
    const set = new Set(planned);
    const alloc = new Set(allocated ?? []);
    for (const link of data.links) {
      const [a, b] = link;
      if ((set.has(a) && (set.has(b) || alloc.has(b))) || (set.has(b) && alloc.has(a))) addLink(planLinks, link, byId);
    }
    planLinks.stroke({ width: 12, color: C.mark });
    const nodes = [...set].flatMap((id) => byId.get(id) ?? []);
    // Around PoB's frame, so the art stays visible. (Pixi's fill() ends a path, hence two passes.)
    const drawn = nodes.filter((n) => scene.sprites?.has(n.id));
    for (const n of drawn) planNodes.circle(n.x, n.y, reachOf(n) + 10);
    if (drawn.length) planNodes.stroke({ width: 12, color: C.mark });
    // Line art keeps its filled disc.
    const lineArt = nodes.filter((n) => !scene.sprites?.has(n.id));
    for (const n of lineArt) planNodes.circle(n.x, n.y, RADIUS[n.k] + 6);
    if (lineArt.length) planNodes.fill({ color: C.ground }).stroke({ width: 12, color: C.mark });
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
      setHover(null);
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
    frameOn(scene, ids);
  }, [scene, focus, allocated, planned]);

  // Search: rings in a separate colour so they never read as part of the plan.
  useEffect(() => {
    if (!scene) return;
    const { searchRings, data } = scene;
    searchRings.clear();
    const matches = findPassives(data.nodes, search);
    for (const n of matches) {
      searchRings.circle(n.x, n.y, scene.sprites?.has(n.id) ? reachOf(n) + 26 : RADIUS[n.k] * 1.9);
    }
    if (matches.length) searchRings.stroke({ width: 8, color: C.search });
  }, [scene, search]);

  useEffect(() => {
    if (!scene) return;
    const { searchSelection, byId } = scene;
    searchSelection.clear();
    const selected = selectedSearchId == null ? undefined : byId.get(selectedSearchId);
    if (selected) searchSelection.circle(selected.x, selected.y, reachOf(selected) + 46).stroke({ width: 12, color: C.ink });
  }, [scene, selectedSearchId]);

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
      {scene && (
        <div className="tree-zoom" role="group" aria-label="Zoom">
          <button type="button" onClick={() => zoomBy(1.6)} aria-label="Zoom in" title="Zoom in">
            <Plus aria-hidden="true" />
          </button>
          <button type="button" onClick={() => zoomBy(1 / 1.6)} aria-label="Zoom out" title="Zoom out">
            <Minus aria-hidden="true" />
          </button>
          <button type="button" onClick={resetView} aria-label={resetLabel} title={resetLabel}>
            <Scan aria-hidden="true" />
          </button>
        </div>
      )}
      {hover && (
        <div ref={tipRef} className={`tooltip${pob ? " tooltip-pob" : ""}`} style={{ left: hover.x + 16, top: hover.y + 16 }}>
          <div className="tooltip-kind">{KIND_LABEL[hover.node.k]}</div>
          {pob ? (
            <PobTooltipBody tooltip={pob} />
          ) : (
            <>
              <div className="tooltip-title">{hover.node.n || "Passive"}</div>
              {hover.node.s.map((line, i) => (
                <div key={i} className="tooltip-line">
                  {line}
                </div>
              ))}
            </>
          )}
          {plannedRef.current.has(hover.node.id) && <div className="tooltip-plan">{plannedLabel}</div>}
          {allocated?.includes(hover.node.id) && (
            <div className="tooltip-kind" style={{ marginTop: 6 }}>
              Allocated
            </div>
          )}
        </div>
      )}
    </div>
  );
}
