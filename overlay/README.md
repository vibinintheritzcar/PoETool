# Exile Companion Overlay (Windows)

A tray app with two windows, each on its own hotkey:

- **The item window.** Hover an item in Path of Exile 2 and press the item hotkey (Ctrl+Shift+D
  until you change it): a small always-on-top window opens next to the cursor with the Loot answer
  (tooltip, poe.ninja price, trade link, and the AI's keep/sell/equip verdict once connected).
- **The companion** (since 0.3.0). Press the companion hotkey (Ctrl+Shift+E until you change it),
  click the tray icon, or pick "Open the companion" in the tray menu: the app in a narrow window
  beside the game, with Ask anything (the AI chat), the Build guide, the passive tree and Loot. It
  stays open when you click back into the game; the hotkey again, Esc or its close button hides it.

## How it works
- Both windows show the live site (`#/overlay`: `src/ui/Overlay.tsx`; `#/companion`:
  `src/ui/Companion.tsx`), so web updates reach players without a reinstall. The page knows which
  window it is in from `window.__ecWindow`, set before it loads.
- On the item hotkey, and only while the game is the active window, it sends one Ctrl+C
  (Ctrl+Alt+C with mod tiers on), reads the clipboard, puts the player's clipboard back, and hands
  the text to the item window with a `ec-overlay-item` event. Nothing reads the game's memory or
  files: one action per key press, like Exiled Exchange 2. The companion hotkey sends nothing to
  the game: it only shows or hides the window.
- **Hotkeys are chosen by pressing them:** "Change" in either window (or "Change item hotkey…" /
  "Change companion hotkey…" in the tray menu) shows "Press your new hotkey", and the page listens
  for the next key combination or mouse button (middle, mouse 4, mouse 5, with or without
  Ctrl/Alt/Shift). The tray app pauses both hotkeys meanwhile, checks the new one (`check_hotkey`:
  no bare letters, no Ctrl+C/V/X/A/Z, not the other hotkey, nothing another program holds), saves
  it, and says so on the page. Esc or clicking away cancels.
- A key combination is a Windows global shortcut. A mouse button is a low-level mouse hook that
  only acts while the game is active; then the button belongs to the overlay and the game doesn't
  get the click.
- The item window hides on Esc or when you click back into the game. Links that leave the site
  open in the player's browser (on the app's own pages only: while connecting OpenRouter, its
  sign-in pages work as in a browser).
- **Sync.** A loopback bridge on `127.0.0.1:41937` (`src-tauri/src/bridge.rs`, client
  `src/sync/bridge.ts`) keeps the character, league, Build guide, tree loadouts, ascendancy plans
  and chat the same in both windows and in a browser tab the player linked (Loot tab link, or the
  tray's "Open the full app in the browser"). Each part carries when it last changed and the newer
  one wins (`src/sync/merge.ts`), so an old tab doesn't overwrite the companion's tree. The two
  windows share one WebView2 profile, so they also share storage directly.
- **The OpenRouter key never goes through the bridge.** The windows' WebView2 storage is separate
  from the player's browser, so the player connects OpenRouter once in the companion (Ask tab);
  the item window then uses the same key. The PKCE connect flow runs inside the window:
  openrouter.ai loads there, and it returns to `poe2.ritzcar.dev/?code=…`, which goes back to the
  companion. Not yet tried end to end in 0.3 (signing in needs the owner); if a sign-in provider
  refuses the embedded window, a pasted key works ("I have an OpenRouter key to paste").
- The pages may call exactly five commands, `hide_overlay`, `open_external`, `listen_for_hotkey`,
  `set_hotkey` and `show_companion` (`src-tauri/capabilities/overlay.json`), and only from
  poe2.ritzcar.dev or localhost.
- Settings (both hotkeys, mod tiers) are saved to
  `%APPDATA%\dev.ritzcar.poe2.overlay\settings.json`. The companion window is built the first time
  it's opened.

## Develop
Needs Rust (MSVC), Node and WebView2 (built into Windows 11).
```
cd overlay
npm install
cargo test --manifest-path src-tauri/Cargo.toml
npm run dev            # runs the overlay against the live site
```
To point it at a local web app, set `EC_OVERLAY_URL=http://localhost:5173/` first (run `pnpm dev`
in the repo root; the bridge only answers localhost:5173, :8787 and the live site). Debug builds
print what each hotkey press did.

To run a development build beside an installed overlay, give it its own identifier (or the
installed one takes over: single instance) and bridge port, so it doesn't touch your real data:
```
set EC_OVERLAY_URL=http://localhost:5173/
set EC_BRIDGE_PORT=41938
npx tauri dev --config "{\"identifier\":\"dev.ritzcar.poe2.overlay.devtest\"}"
```
The windows are told the port; a browser tab can be pointed at it with
`localStorage.setItem("ec.bridge.port", "41938")`.

To test without the game: any window whose title starts with "Path of Exile" counts, e.g. a
Notepad file named `Path of Exile 2 test.txt` holding item text. Select the text and press the
hotkey (turn mod tiers off in the tray menu: Notepad ignores Ctrl+Alt+C). Scripted key presses
need real scan codes (`MapVirtualKey`), or the page sees no key code.

## Release
`npm run build` makes `src-tauri/target/release/bundle/nsis/*.exe`. CI (`.github/workflows/overlay.yml`)
builds it on every change; push a tag `overlay-v<version>` (bump `version` in
`src-tauri/tauri.conf.json` and `Cargo.toml` first) to publish it as a GitHub release. The
installer isn't signed, so SmartScreen warns once ("More info", then "Run anyway").
