# M0 report: spikes and setup

*2026-12-04 · PoB2 v0.23.1 (PoE 2 tree 0.5)*

## Verdict

**The core bet holds.** Path of Building PoE2's own calculation engine runs in the browser
(Lua compiled to WebAssembly) and produces **identical numbers** to native PoB2. It is also
fast enough for interactive use. The pivot signal (recalcs over ~1 s) was not triggered.

| M0 exit criterion | Result |
|---|---|
| Browser numbers match native PoB2 on 10 builds | ✅ **27/27 builds**, ~28,000 output values, bit-for-bit identical, in Node and in the browser; checked across two independent runs |
| Tree renders smoothly | ✅ 4,115 nodes with pan/zoom/hover/search at ~145 fps (built-in browser pane) |
| OAuth application submitted | ⏳ Draft ready in [outreach/ggg-oauth-application.md](outreach/ggg-oauth-application.md); you need to send it |

## Performance baseline (this machine)

| | Native LuaJIT (Docker) | WebAssembly in Node | WebAssembly in browser |
|---|---|---|---|
| Boot PoB2 | 2.2–2.4 s ¹ | 1.7–2.0 s | 3.3–4.4 s |
| Load + full calc of a build | 0.24–0.72 s ¹ | 0.35–0.90 s | avg **0.37 s** |
| Lua heap | | ~525 MB peak (mostly garbage) | **109 MB live** after a full GC |
| Download | | | 4.7 MB engine bundle (gzip) + 415 KB runtime |

¹ CPU time measured inside Docker (WSL2), so not a precise comparison with wall-clock numbers.

The load times include a *full* PoB recalculation. Hover deltas and node-power heatmaps
should use PoB's lighter "calculator" path, which is still to be measured (M1).

## What it took: runtime differences fixed

PoB targets LuaJIT. The engine uses **Lua 5.2** rather than 5.1 because PoB2 uses `goto`
and `\x` escapes. Every difference from LuaJIT is fixed in *our* layer and PoB's code is
never patched:

| Difference | Where it showed up | Fix |
|---|---|---|
| `goto`, `\x` escapes need 5.2 syntax | PoB2 source | Lua 5.2.4 instead of 5.1 |
| `jit` global missing | `Launch.lua` | stub in `host.lua` |
| `arg` global missing in an embedded state | `Main.lua` | stub in `host.lua` |
| `coroutine.running()` truthy in the main thread | `CalcsTab.lua` (would yield from main) | shim returning nil, as LuaJIT does |
| `setfenv` removed | `ImportTab.lua` | shim via the environment upvalue |
| `gsub` rejects `%x` in replacements | `TradeHelpers.lua` | patched `lstrlib.c` |
| `string.format("%d")` errors on NaN/inf | `CalcDefence.lua` (frost shield) | patched to LuaJIT's x86-64 result; 64-bit `%d` |
| `table.insert`/`remove` bounds checks | (preventive) | patched `ltablib.c` |
| `local _ENV = nil` blocks globals | PoB's `dkjson` (trade queries) | environment renamed to `(env)`, as in LuaJIT |
| `bit` library missing | everywhere | LuaBitOp-compatible C module |
| `Inflate`/`Deflate` stubs in headless mode | build codes | zlib in the runtime |

All runtime patches live in `packages/engine/native/patch-lua.py`. Each one must match the
source exactly once, so an upstream change can't be patched wrongly without anyone noticing.

## Findings to carry forward

- **PoB is non-deterministic in one known place.** `ReqStrItem`/`ReqDexItem`/`ReqIntItem`
  (which item "owns" the highest attribute requirement) are broken by `pairs()` order on
  ties, and both LuaJIT and Lua 5.2 randomise that per run. These are excluded from parity;
  the requirement *numbers* are still compared. Our runtime now uses a fixed hash seed, so
  WebAssembly runs are reproducible. Keep running parity more than once to catch others.
- **Tree positions must come from PoB, not `tree.json`.** Raw `tree.json` group positions
  don't match PoB's processed `tree.lua`, so the catalogue is extracted from the engine itself.
- **Ascendancy nodes** are left out of the tree view until M3 (PoB places them in their own area).
- **Tree art** ships as BC7-compressed `.dds.zst` and needs converting to WebP in M1.
- **Memory:** PoB sets `collectgarbage("setpause", 400)`, so the heap balloons before
  collecting, and WebAssembly memory never shrinks: a phone keeps the peak. Measured in Node
  (December 2026; boot, then 3 builds loaded and ranked):

  | Setting | Peak memory | Engine time |
  |---|---|---|
  | PoB's pause (400) | 551 MB | 10.1 s |
  | Lower pause (200, 150, 120, 100) | 647 MB | 10.3–10.6 s |
  | Full collection after `load_code` only | 382 MB | 10.0 s |
  | **Full collection after `load_code`, `load_xml`, `rank` and `apply` (shipped)** | **319 MB** | **11.2 s** |

  A lower pause made the peak *worse* (the heap grows in bigger steps), so `poetool_call` in
  host.lua collects after the calls that leave most garbage instead. Boot alone takes 266 MB.
  Numbers are unaffected.
- **The corpus is synthetic** (one build per ascendancy, generated deterministically).
  Real-world builds need poe.ninja's permission; see the outreach drafts.
- **Port 5173 is taken** on this machine by another app, so the dev server uses **5180**.

## How to reproduce

```powershell
pnpm install
pnpm pob2:fetch        # pinned PoB2 release -> vendor/pob2
pnpm engine:wasm       # Lua 5.2 + modules -> WebAssembly (Docker: emscripten/emsdk)
pnpm parity            # native LuaJIT vs WebAssembly on the golden corpus
pnpm catalog:tree
pnpm engine:bundle
pnpm dev               # http://localhost:5180
```
