# Exile Companion Overlay (Windows)

A tray app. Hover an item in Path of Exile 2 and press the hotkey (Ctrl+Shift+D until you change
it): a small always-on-top window opens next to the cursor with the Loot answer (tooltip,
poe.ninja price, trade link, and the AI's keep/sell/equip verdict once connected).

## How it works
- The window shows the live site's `#/overlay` page (`src/ui/Overlay.tsx` in the web app), so web
  updates reach players without a reinstall. The connect flow, character and key live in the
  overlay's own WebView2 storage, separate from the player's browser.
- On the hotkey, and only while the game is the active window, it sends one Ctrl+C (Ctrl+Alt+C
  with mod tiers on), reads the clipboard, puts the player's clipboard back, and hands the text to
  the page with a `ec-overlay-item` event. Nothing reads the game's memory or files: one action
  per key press, like Exiled Exchange 2.
- **One hotkey, chosen by pressing it:** "Change" in the window (or "Change hotkey…" in the tray
  menu) shows "Press your new hotkey", and the page listens for the next key combination or mouse
  button (middle, mouse 4, mouse 5, with or without Ctrl/Alt/Shift). The tray app pauses the old
  hotkey meanwhile, checks the new one (`check_hotkey`: no bare letters, no Ctrl+C/V/X/A/Z, nothing
  another program holds), saves it, and says so on the page. Esc or clicking away cancels.
- A key combination is a Windows global shortcut. A mouse button is a low-level mouse hook that
  only acts while the game is active; then the button belongs to the overlay and the game doesn't
  get the click.
- Esc or clicking back into the game hides the window. Links that leave the site open in the
  player's browser.
- The page may call exactly four commands, `hide_overlay`, `open_external`, `listen_for_hotkey`
  and `set_hotkey` (`src-tauri/capabilities/overlay.json`), and only from poe2.ritzcar.dev or
  localhost.
- Settings (hotkey, mod tiers) are saved to `%APPDATA%\dev.ritzcar.poe2.overlay\settings.json`.

## Develop
Needs Rust (MSVC), Node and WebView2 (built into Windows 11).
```
cd overlay
npm install
cargo test --manifest-path src-tauri/Cargo.toml
npm run dev            # runs the overlay against the live site
```
To point it at a local web app, set `EC_OVERLAY_URL=http://localhost:8787/#/overlay` first (and run
`pnpm worker:dev` in the repo root). Debug builds print what each hotkey press did.

To test without the game: any window whose title starts with "Path of Exile" counts, e.g. a
Notepad file named `Path of Exile 2 test.txt` holding item text. Select the text and press the
hotkey (turn mod tiers off in the tray menu: Notepad ignores Ctrl+Alt+C). Scripted key presses
need real scan codes (`MapVirtualKey`), or the page sees no key code.

## Release
`npm run build` makes `src-tauri/target/release/bundle/nsis/*.exe`. CI (`.github/workflows/overlay.yml`)
builds it on every change; push a tag `overlay-v<version>` (bump `version` in
`src-tauri/tauri.conf.json` and `Cargo.toml` first) to publish it as a GitHub release. The
installer isn't signed, so SmartScreen warns once ("More info", then "Run anyway").
