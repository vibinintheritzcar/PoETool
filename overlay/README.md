# Exile Companion Overlay (Windows)

A tray app with two windows and three hotkeys:

- **The item window.** Hover an item in Path of Exile 2 and press the item hotkey (Ctrl+Shift+D
  until you change it): a small always-on-top window opens next to the cursor with the Loot answer
  (tooltip, poe.ninja price, trade link, and the AI's keep/sell/equip verdict once connected).
- **The companion** (since 0.3.0). Press the companion hotkey (Ctrl+Shift+E until you change it),
  click the tray icon, or pick "Open the companion" in the tray menu: the app in a narrow window
  beside the game, with Ask anything (the AI chat), the Build guide, the passive tree and Loot. It
  stays open when you click back into the game; the hotkey again, Esc or its close button hides it.
- **The screenshot** (since 0.4.0). Press the screenshot hotkey (Ctrl+Shift+S until you change it)
  or pick "Send a screenshot to the chat" in the tray menu: the overlay takes a picture of the
  screen the game is on and opens the companion's chat with it attached, ready for your question.
- **Level-ups** (since 0.5.0). Nothing to press: the overlay reads the game's log, keeps your
  character card's level up to date, and the companion says what the level gave you ("2 new passive
  points: take Brutal, then Relentless") and when your guide turns (a new stage, an ascendancy
  trial, a keystone). If you tick "Ask the chat at turning points", it also asks the chat what to
  change then.

## How it works
- Both windows show the live site (`#/overlay`: `src/ui/Overlay.tsx`; `#/companion`:
  `src/ui/Companion.tsx`), so web updates reach players without a reinstall. The page knows which
  window it is in from `window.__ecWindow`, set before it loads.
- On the item hotkey, and only while the game is the active window, it sends one Ctrl+C
  (Ctrl+Alt+C with mod tiers on), reads the clipboard, puts the player's clipboard back (every
  format: text, rich text, pictures, copied files; `src-tauri/src/clip.rs`; not if they copied
  something newer meanwhile, and nothing is cleared first), and hands
  the text to the item window with a `ec-overlay-item` event. Nothing reads the game's memory or
  files: one action per key press, like Exiled Exchange 2. The companion hotkey sends nothing to
  the game: it only shows or hides the window.
- **The screenshot hotkey** (`src-tauri/src/shot.rs`) hides the overlay's own windows, captures
  the monitor under the cursor with Windows Graphics Capture (the `xcap` crate's `wgc` feature),
  shrinks it to 1600 px on its long side as a JPEG (about 100–300 KB), and hands it to the
  companion page as an `ec-overlay-shot` event (`{ image }` or `{ error }`). The page puts it in the
  chat's box without sending it (`attachToChat`), and warns when the chosen model can't read
  pictures. The picture goes from the page to OpenRouter with the player's key, never to our
  server, and nothing is saved to disk. Like a recording app, it only looks at the screen: it sends
  nothing to the game. An all-black capture (a game the system can't see) isn't sent: the page
  says to use Windowed Fullscreen instead.
- **Level-ups** (`src-tauri/src/levels.rs`): the game writes `: Name (Class) is now level N` to
  `logs/Client.txt` in its install folder. The overlay finds that file in this order: the path it
  saved last time, the running game's own folder (asked from Windows while the game is the active
  window), Steam's library list (`libraryfolders.vdf`) and the usual Steam and standalone folders on
  drives C to H. It looks again every 10 seconds until it finds it, and saves it. Only if it can't
  does the companion ask where the game is installed (`set_log_path`). Once found, it reads only the
  lines added since, once a second, and only that sentence; a player's chat line can't pass for it.
  Each level-up goes to the companion page as `ec-overlay-level` (`{ name, class, level, at }`);
  the companion window is built hidden for it if it isn't yet, and is never shown or focused: the
  player is playing. The page updates the card (another character than the card's only offers to
  switch it), and `LevelNudge` shows the nudge there, in the item window and in a linked browser tab
  (whose card follows through the bridge). Nothing leaves the PC and nothing is sent to the game.
- **Progress from the same log (D22):** three more of the game's own lines, `Successfully allocated
  passive skill id: <id>, name: <name>`, `: Your passive skills have been refunded.` and
  `Generating level N area "<code>"`. When the log is found, the last 32 MB of it are read once
  (`catch_up`) for passives taken before the overlay started; then new lines as above. `Progress`
  keeps the character from the latest level-up, its passives since the last respec (`complete` once
  a respec or a first level-up starts the list; another character's level-up empties it), and the
  area. It goes to the companion page as `ec-overlay-progress` (only once a level-up says whose it
  is) and again when the page loads. The page (`src/ui/gameProgress.ts`, logic in
  `src/build/gameProgress.ts`) ticks the guide's passives, keeps an "In game: <name>" Tree loadout
  that the guide is compared with, and fills the card's "Where" (Act N, Maps). Gems, gear, quests
  and single-passive refunds aren't in the log.
- **Hotkeys are chosen by pressing them:** "Change" in either window (or "Change item hotkey…" /
  "Change companion hotkey…" in the tray menu) shows "Press your new hotkey", and the page listens
  for the next key combination or mouse button (middle, mouse 4, mouse 5, with or without
  Ctrl/Alt/Shift). The tray app pauses all hotkeys meanwhile, checks the new one (`check_hotkey`:
  no bare letters, no Ctrl+C/V/X/A/Z, not another of its hotkeys, nothing another program holds), saves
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
- The pages may call exactly seven commands, `hide_overlay`, `open_external`, `listen_for_hotkey`,
  `set_hotkey`, `show_companion`, `set_log_path` and `install_update` (`src-tauri/capabilities/overlay.json`), and only from
  poe2.ritzcar.dev or localhost.
- Settings (the three hotkeys, mod tiers, where the game's log is) are saved to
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

To check that the game's log is found on this PC: `cargo test --manifest-path src-tauri/Cargo.toml
finds_the_log -- --ignored --nocapture`.

To check a real capture on this PC (saves the picture so you can look at it):
```
set EC_SHOT_OUT=%TEMP%\ec-shot.jpg
cargo test --manifest-path src-tauri/Cargo.toml real_capture -- --ignored --nocapture
```

## Updates (since 0.6.0, D21)
The overlay checks `https://github.com/vibinintheritzcar/PoETool/releases/latest/download/latest.json`
when it starts and every 6 hours (release builds only). When there's a newer version, the companion
and item windows show "Update to …" and the tray menu shows the same item (otherwise "Check for
updates"). One click downloads the installer, checks its signature against the public key in
`tauri.conf.json` (`plugins.updater.pubkey`), installs it without questions (`installMode: passive`)
and starts the new version. Settings stay. Pages call it with `install_update`.

**The signing key** is separate from Windows code signing. The private key and its password are the
repo secrets `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`; the owner's copy
is in `%USERPROFILE%\.tauri\exile-companion-updater.key` (and `.password`). Keep a backup: without
the key, installed overlays won't take updates any more, and players must reinstall by hand. A new
key also needs a manual reinstall (the public key is built into each installed overlay).

## Release
`npm run build` makes `src-tauri/target/release/bundle/nsis/*.exe` (and, with the signing key in
the environment, `*.exe.sig`). CI (`.github/workflows/overlay.yml`)
builds it on every change; push a tag `overlay-v<version>` (bump `version` in
`src-tauri/tauri.conf.json` and `Cargo.toml` first) to publish it as a GitHub release, with `latest.json` for the updater. The
installer isn't signed, so SmartScreen warns once ("More info", then "Run anyway").
