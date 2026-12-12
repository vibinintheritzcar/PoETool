// Exile Companion overlay: a tray app with three hotkeys (keys or a mouse button).
//
// - The item hotkey, over an item in Path of Exile 2: a small always-on-top window shows the Loot
//   answer for it (the live site's #/overlay page) next to the cursor.
// - The companion hotkey: a compact "full app in a window" (#/companion: chat, build, tree, loot)
//   that stays open beside the game until the hotkey or Esc hides it.
// - The screenshot hotkey: a picture of the game's screen, attached in the companion's chat.
//
// Both windows load the live site, so the web app does all the work and updates without a reinstall.

mod bridge;
mod clip;
mod game;
mod levels;
mod settings;
mod shot;

use bridge::Bridge;
use settings::{check_hotkey, parse_mouse, Mods, Settings, Which, COMPANION_SPARES, DEFAULT_COMPANION, DEFAULT_SHOT, SHOT_SPARES};
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use tauri::menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::webview::PageLoadEvent;
use tauri::{AppHandle, Manager, PhysicalPosition, WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent, Wry};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};
use tauri_plugin_opener::OpenerExt;
use tauri_plugin_updater::UpdaterExt;

const SITE: &str = "https://poe2.ritzcar.dev/";
// Opening the full app from the tray links that browser tab to the overlay (see src/sync/bridge.ts).
const FULL_APP: &str = "https://poe2.ritzcar.dev/#link-overlay";
const WINDOW: &str = "overlay";
const COMPANION: &str = "companion";
const TRAY: &str = "tray";
const WIDTH: f64 = 440.0;
const HEIGHT: f64 = 640.0;
const COMPANION_WIDTH: f64 = 460.0;
const COMPANION_HEIGHT: f64 = 820.0;

// Runs in both windows' pages: Esc hides the window, and links that leave the site open in the
// player's browser instead of inside the window. Only on the app's own pages: while the player
// connects OpenRouter (openrouter.ai and its sign-in pages load in the window), links there must
// work as they do in a browser, or the sign-in would land in another browser and never come back.
const INIT_SCRIPT: &str = r#"
(() => {
  const own = location.origin === "https://poe2.ritzcar.dev" || location.hostname === "localhost" || location.hostname === "127.0.0.1";
  if (!own) return;
  const invoke = (cmd, args) => window.__TAURI_INTERNALS__?.invoke(cmd, args).catch(() => {});
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !e.defaultPrevented) invoke("hide_overlay"); });
  document.addEventListener("click", (e) => {
    const a = e.target.closest && e.target.closest("a[href]");
    if (!a) return;
    const url = new URL(a.href, location.href);
    if (a.target === "_blank" || url.origin !== location.origin) {
      e.preventDefault();
      invoke("open_external", { url: url.href });
    }
  }, true);
})();
"#;

struct State {
    settings: Mutex<Settings>,
    path: PathBuf,
    bridge: Bridge,
    busy: AtomicBool,
    /// The page is waiting for the player to press a new hotkey.
    listening: AtomicBool,
    /// Which hotkey is being recorded, and in which window.
    listening_for: Mutex<(Which, String)>,
    /// Saved hotkeys that couldn't be put into effect, and why (shown on the pages).
    failed: Mutex<Vec<(Which, String)>>,
    /// The game log being read for level-ups, once found.
    log: Mutex<Option<PathBuf>>,
    /// The latest level-up, sent again to a companion page that loads after it (`at` says when).
    last_level: Mutex<Option<serde_json::Value>>,
    /// A newer version on GitHub, once a check found one (D21).
    update: Mutex<Option<String>>,
    /// What the game's log says about the character being played (D22), sent to the companion page.
    progress: Mutex<levels::Progress>,
}

#[tauri::command]
fn hide_overlay(window: WebviewWindow) {
    let _ = window.hide();
}

#[tauri::command]
fn open_external(app: AppHandle, url: String) -> Result<(), String> {
    if !(url.starts_with("https://") || url.starts_with("http://")) {
        return Err("only web links".into());
    }
    app.opener().open_url(url, None::<&str>).map_err(|e| e.to_string())
}

/// Debug builds print what happens; release builds stay quiet.
fn log(msg: &str) {
    if cfg!(debug_assertions) {
        eprintln!("[overlay] {msg}");
    }
}

/// The site both windows load, with the page's route (`#/overlay` or `#/companion`).
fn site_url(route: &str) -> String {
    // For development: EC_OVERLAY_URL=http://localhost:5173/
    let base = std::env::var("EC_OVERLAY_URL").unwrap_or_else(|_| SITE.into());
    let base = base.split('#').next().unwrap_or(SITE).to_string();
    format!("{base}{route}")
}

fn js_string(s: &str) -> String {
    serde_json::to_string(s).unwrap_or_else(|_| "\"\"".into())
}

fn current_settings(app: &AppHandle) -> Settings {
    app.state::<State>().settings.lock().map(|s| s.clone()).unwrap_or_default()
}

/// Tells a page what the hotkeys are, and which of them don't work (another program has it).
fn send_info(window: &WebviewWindow, settings: &Settings) {
    let failed = window.app_handle().state::<State>().failed.lock().map(|f| f.clone()).unwrap_or_default();
    let why = |which: Which| failed.iter().find(|(w, _)| *w == which).map(|(_, why)| why.clone());
    page_event(
        window,
        "ec-overlay-info",
        serde_json::json!({
            "hotkey": settings.hotkey,
            "companionHotkey": settings.companion_hotkey,
            "shotHotkey": settings.shot_hotkey,
            "itemError": why(Which::Item),
            "companionError": why(Which::Companion),
            "shotError": why(Which::Shot),
            "levelLog": window.app_handle().state::<State>().log.lock().ok().and_then(|l| l.as_ref().map(|p| p.display().to_string())),
            "version": window.app_handle().package_info().version.to_string(),
            "update": window.app_handle().state::<State>().update.lock().ok().and_then(|u| u.clone()),
        }),
    );
}

fn send_info_everywhere(app: &AppHandle, settings: &Settings) {
    for label in [WINDOW, COMPANION] {
        if let Some(window) = app.get_webview_window(label) {
            send_info(&window, settings);
        }
    }
}

/// Dispatches a CustomEvent on the page with a JSON detail. The latest detail of each event is
/// also kept in `window.__ecOverlay`, for a page that starts listening after it was sent.
fn page_event(window: &WebviewWindow, name: &str, detail: serde_json::Value) {
    log(&format!("page event {name} -> {}", window.label()));
    let name = js_string(name);
    let _ = window.eval(format!(
        "(window.__ecOverlay ??= {{}})[{name}] = {detail}; window.dispatchEvent(new CustomEvent({name}, {{ detail: {detail} }}))"
    ));
}

/// Puts the window next to the cursor, inside the monitor it's on.
fn place_near_cursor(app: &AppHandle, window: &WebviewWindow) {
    let Some((x, y)) = game::cursor() else { return };
    let scale = window.scale_factor().unwrap_or(1.0);
    let (w, h) = ((WIDTH * scale) as i32, (HEIGHT * scale) as i32);
    let mut px = x + (24.0 * scale) as i32;
    let mut py = y - h / 3;
    if let Ok(Some(m)) = app.monitor_from_point(x as f64, y as f64) {
        let (mx, my) = (m.position().x, m.position().y);
        let (mw, mh) = (m.size().width as i32, m.size().height as i32);
        if px + w > mx + mw {
            px = x - w - (24.0 * scale) as i32; // no room on the right: go left of the cursor
        }
        px = px.clamp(mx, (mx + mw - w).max(mx));
        py = py.clamp(my, (my + mh - h).max(my));
    }
    let _ = window.set_position(PhysicalPosition::new(px, py));
}

/// The item hotkey or its mouse button was pressed: copy the item and show its answer.
fn trigger(app: &AppHandle) {
    let state = app.state::<State>();
    if state.busy.swap(true, Ordering::SeqCst) {
        return;
    }
    let app = app.clone();
    std::thread::spawn(move || {
        let state = app.state::<State>();
        let focused = game::game_focused();
        log(&format!("hotkey: game focused = {focused}"));
        if focused {
            let mod_tiers = state.settings.lock().map(|s| s.mod_tiers).unwrap_or(true);
            let copied = game::copy_item(mod_tiers);
            log(&format!("copied an item: {}", copied.as_ref().map(|t| t.lines().nth(2).unwrap_or("").to_string()).unwrap_or_else(|| "no".into())));
            if let Some(text) = copied {
                state.bridge.push_item(text.clone());
                if let Some(window) = app.get_webview_window(WINDOW) {
                    place_near_cursor(&app, &window);
                    page_event(&window, "ec-overlay-item", serde_json::Value::String(text));
                    let _ = window.show();
                    let _ = window.set_focus();
                }
            }
        }
        state.busy.store(false, Ordering::SeqCst);
    });
}

/// Builds a window that loads the site at `route`, hidden. `label` is also told to the page as
/// `window.__ecWindow`, so it knows which window it is in even after its address changes.
fn build_window(app: &AppHandle, label: &str, route: &str, width: f64, height: f64) -> tauri::Result<WebviewWindow> {
    let url = site_url(route).parse().unwrap_or_else(|e| {
        log(&format!("bad EC_OVERLAY_URL ({e}), using the live site"));
        format!("{SITE}{route}").parse().expect("the live site's address")
    });
    let script = format!("window.__ecWindow = {};\nwindow.__ecBridgePort = {};\n{INIT_SCRIPT}", js_string(label), bridge::port());
    WebviewWindowBuilder::new(app, label, WebviewUrl::External(url))
        .title("Exile Companion")
        .inner_size(width, height)
        .min_inner_size(360.0, 360.0)
        .visible(false)
        .always_on_top(true)
        .skip_taskbar(label == WINDOW)
        .initialization_script(&script)
        .on_page_load(|window, payload| {
            log(&format!("page load {} {:?}: {}", window.label(), payload.event(), payload.url()));
            if payload.event() == PageLoadEvent::Finished {
                send_info(&window, &current_settings(window.app_handle()));
                if window.label() == COMPANION {
                    let last = window.app_handle().state::<State>().last_level.lock().ok().and_then(|l| l.clone());
                    if let Some(detail) = last {
                        page_event(&window, "ec-overlay-level", detail);
                    }
                    let progress = window.app_handle().state::<State>().progress.lock().ok().map(|p| p.clone());
                    if let Some(p) = progress.filter(|p| p.name.is_some()) {
                        page_event(&window, "ec-overlay-progress", progress_detail(&p));
                    }
                }
            }
        })
        .build()
}

/// The companion window, built the first time it's needed (a webview costs memory, and many
/// players only use the item hotkey).
fn companion_window(app: &AppHandle) -> Option<WebviewWindow> {
    if let Some(window) = app.get_webview_window(COMPANION) {
        return Some(window);
    }
    let window = build_window(app, COMPANION, "#/companion", COMPANION_WIDTH, COMPANION_HEIGHT)
        .map_err(|e| log(&format!("companion window: {e}")))
        .ok()?;
    fit_on_screen(&window);
    let to_hide = window.clone();
    let focus_app = app.clone();
    window.on_window_event(move |event| match event {
        // Unlike the item window, it stays open when the player clicks back into the game; it only
        // stops recording a hotkey.
        WindowEvent::Focused(false) => {
            if listening_in(&focus_app, COMPANION) {
                end_listening(&focus_app, None);
            }
        }
        WindowEvent::CloseRequested { api, .. } => {
            api.prevent_close();
            let _ = to_hide.hide();
        }
        _ => {}
    });
    Some(window)
}

/// Centres a new companion window on its monitor, no taller than the monitor's work area (a
/// laptop screen is often shorter than the window), with the title bar on screen.
fn fit_on_screen(window: &WebviewWindow) {
    let Ok(Some(m)) = window.current_monitor() else {
        let _ = window.center();
        return;
    };
    let area = m.work_area();
    let scale = m.scale_factor();
    let (ax, ay) = (area.position.x, area.position.y);
    let (aw, ah) = (area.size.width as i32, area.size.height as i32);
    let w = ((COMPANION_WIDTH * scale) as i32).min(aw);
    let h = ((COMPANION_HEIGHT * scale) as i32).min(ah - (40.0 * scale) as i32).max((360.0 * scale) as i32);
    let _ = window.set_size(tauri::PhysicalSize::new(w as u32, h as u32));
    let x = ax + (aw - w) / 2;
    let y = (ay + (ah - h) / 2).max(ay);
    let _ = window.set_position(PhysicalPosition::new(x, y));
}

/// Shows the companion window, or hides it if it's already in front.
fn toggle_companion(app: &AppHandle) {
    let handle = app.clone();
    // Windows are built and shown on the main thread (a window built inside a command or the mouse
    // thread can deadlock on Windows).
    let _ = app.run_on_main_thread(move || {
        let Some(window) = companion_window(&handle) else { return };
        let visible = window.is_visible().unwrap_or(false);
        let focused = window.is_focused().unwrap_or(false);
        if visible && focused {
            let _ = window.hide();
        } else {
            let _ = window.unminimize();
            let _ = window.show();
            let _ = window.set_focus();
        }
    });
}

fn show_companion_window(app: &AppHandle) {
    let handle = app.clone();
    let _ = app.run_on_main_thread(move || {
        if let Some(window) = companion_window(&handle) {
            let _ = window.unminimize();
            let _ = window.show();
            let _ = window.set_focus();
        }
    });
}

/// The screenshot hotkey: capture the screen the game is on and attach it in the companion chat.
fn screenshot(app: &AppHandle) {
    let state = app.state::<State>();
    if state.busy.swap(true, Ordering::SeqCst) {
        return;
    }
    let app = app.clone();
    std::thread::spawn(move || {
        // The overlay's own windows mustn't be in the picture: hide them for the capture.
        let shown: Vec<WebviewWindow> = [WINDOW, COMPANION]
            .iter()
            .filter_map(|l| app.get_webview_window(l))
            .filter(|w| w.is_visible().unwrap_or(false))
            .collect();
        for w in &shown {
            let _ = w.hide();
        }
        if !shown.is_empty() {
            std::thread::sleep(std::time::Duration::from_millis(180));
        }
        let (x, y) = game::cursor().unwrap_or((0, 0));
        let started = std::time::Instant::now();
        let detail = match shot::capture_at(x, y) {
            shot::Shot::Picture(url) => serde_json::json!({ "image": url, "at": now_ms() }),
            shot::Shot::Problem(why) => serde_json::json!({ "error": why, "at": now_ms() }),
        };
        log(&format!("screenshot in {} ms", started.elapsed().as_millis()));
        let handle = app.clone();
        let _ = app.run_on_main_thread(move || {
            if let Some(window) = companion_window(&handle) {
                page_event(&window, "ec-overlay-shot", detail);
                let _ = window.unminimize();
                let _ = window.show();
                let _ = window.set_focus();
            }
        });
        app.state::<State>().busy.store(false, Ordering::SeqCst);
    });
}

fn now_ms() -> u128 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_millis()).unwrap_or(0)
}

/// Reads the game's log for level-ups and hands each to the companion page (built hidden if it
/// isn't yet: it keeps the character and shows the nudge). Never shows or focuses a window: the
/// player is playing.
fn progress_detail(p: &levels::Progress) -> serde_json::Value {
    let mut v = serde_json::to_value(p).unwrap_or_default();
    v["at"] = serde_json::json!(now_ms());
    v
}

/// Sends the game's progress to the companion page (only once a level-up says whose it is).
fn send_progress(app: &AppHandle) {
    let Some(p) = app.state::<State>().progress.lock().ok().map(|p| p.clone()) else { return };
    if p.name.is_none() {
        return;
    }
    let detail = progress_detail(&p);
    let handle = app.clone();
    let _ = app.run_on_main_thread(move || {
        if let Some(window) = handle.get_webview_window(COMPANION) {
            page_event(&window, "ec-overlay-progress", detail);
        }
    });
}

fn watch_levels(app: AppHandle) {
    std::thread::spawn(move || {
        let mut follower: Option<levels::Follower> = None;
        let mut next_search = std::time::Instant::now();
        loop {
            std::thread::sleep(levels::EVERY);
            let saved = current_settings(&app).log_path.map(PathBuf::from);
            // The player picked another file: follow that one.
            if let (Some(f), Some(s)) = (&follower, &saved) {
                if f.path() != s.as_path() {
                    follower = None;
                }
            }
            if follower.is_none() {
                if std::time::Instant::now() < next_search {
                    continue;
                }
                next_search = std::time::Instant::now() + std::time::Duration::from_secs(10);
                let found = saved.filter(|p| p.is_file()).or_else(|| levels::find_log(game::game_exe()));
                let Some(path) = found else { continue };
                match levels::Follower::new(path.clone()) {
                    Ok(f) => {
                        // What's already in the log: passives taken before the overlay started.
                        if let Ok(p) = levels::catch_up(&path) {
                            log(&format!("caught up: {} passives, area {:?}", p.passives.len(), p.area));
                            if let Ok(mut s) = app.state::<State>().progress.lock() {
                                *s = p;
                            }
                            send_progress(&app);
                        }
                        log(&format!("reading level-ups from {}", path.display()));
                        follower = Some(f);
                        if let Ok(mut l) = app.state::<State>().log.lock() {
                            *l = Some(path.clone());
                        }
                        let text = path.display().to_string();
                        if current_settings(&app).log_path.as_deref() != Some(text.as_str()) {
                            change(&app, |s| s.log_path = Some(text));
                        } else {
                            send_info_everywhere(&app, &current_settings(&app));
                        }
                    }
                    Err(e) => log(&format!("can't read {}: {e}", path.display())),
                }
                continue;
            }
            let Some(f) = follower.as_mut() else { continue };
            match f.poll() {
                Ok(events) => {
                    let mut changed = false;
                    for e in &events {
                        if let Ok(mut p) = app.state::<State>().progress.lock() {
                            changed |= p.take(e);
                        }
                    }
                    if changed {
                        send_progress(&app);
                    }
                    for up in events.into_iter().filter_map(|e| if let levels::Event::Level(u) = e { Some(u) } else { None }) {
                        log(&format!("level-up: {} ({}) {}", up.name, up.class, up.level));
                        let detail = serde_json::json!({ "name": up.name, "class": up.class, "level": up.level, "at": now_ms() });
                        if let Ok(mut l) = app.state::<State>().last_level.lock() {
                            *l = Some(detail.clone());
                        }
                        let handle = app.clone();
                        let _ = app.run_on_main_thread(move || {
                            if let Some(window) = companion_window(&handle) {
                                page_event(&window, "ec-overlay-level", detail);
                            }
                        });
                    }
                }
                Err(_) => follower = None, // gone (the game moved, a drive was unplugged): look again
            }
        }
    });
}

/// How often the overlay looks for a newer version on GitHub.
const UPDATE_EVERY: std::time::Duration = std::time::Duration::from_secs(6 * 3600);

/// Looks for a newer version now and every few hours (release builds only: a development build
/// mustn't install the release over itself). A found one shows in the tray menu and on the pages.
fn watch_updates(app: AppHandle) {
    if cfg!(debug_assertions) {
        return;
    }
    std::thread::spawn(move || loop {
        let found = tauri::async_runtime::block_on(async {
            let updater = app.updater().ok()?;
            updater.check().await.ok().flatten().map(|u| u.version)
        });
        if let Some(version) = found {
            log(&format!("update available: {version}"));
            let changed = app.state::<State>().update.lock().map(|mut u| u.replace(version.clone()) != Some(version)).unwrap_or(false);
            if changed {
                change(&app, |_| {});
            }
        }
        std::thread::sleep(UPDATE_EVERY);
    });
}

/// Downloads the update, checks its signature (the updater refuses one not signed with our key),
/// and runs its installer, which closes the overlay and starts the new version.
async fn run_update(app: &AppHandle) -> Result<(), String> {
    let update = app.updater().map_err(|e| e.to_string())?.check().await.map_err(|e| format!("Couldn't reach GitHub ({e})."))?;
    let Some(update) = update else { return Err("You already have the newest version.".into()) };
    for label in [WINDOW, COMPANION] {
        if let Some(window) = app.get_webview_window(label) {
            page_event(&window, "ec-overlay-updating", serde_json::json!({ "version": update.version }));
        }
    }
    update.download_and_install(|_, _| {}, || {}).await.map_err(|e| format!("The update didn't install ({e})."))?;
    app.restart();
}

/// The page's "Update to …" button.
#[tauri::command]
async fn install_update(app: AppHandle) -> Result<(), String> {
    run_update(&app).await
}

/// The page's "Use this file" for the game's log, when it couldn't be found on its own.
#[tauri::command]
fn set_log_path(app: AppHandle, path: String) -> Result<String, String> {
    let p = PathBuf::from(path.trim().trim_matches('"'));
    let p = if p.is_dir() { p.join("logs").join("Client.txt") } else { p };
    let p = if p.is_dir() { p.join("Client.txt") } else { p };
    if p.file_name().and_then(|n| n.to_str()).map(|n| n.eq_ignore_ascii_case("Client.txt")) != Some(true) || !p.is_file() {
        return Err("That isn't the game's log. It's called Client.txt, in the logs folder where Path of Exile 2 is installed.".into());
    }
    let text = p.display().to_string();
    change(&app, |s| s.log_path = Some(text.clone()));
    Ok(format!("Reading level-ups from {text}."))
}

/// The item window's "Open companion" button.
#[tauri::command]
fn show_companion(app: AppHandle) {
    show_companion_window(&app);
}

/// Puts all three hotkeys into effect: a key combination goes to Windows' global shortcuts, a mouse
/// button to the mouse hook. Returns the ones that failed, each with why.
fn apply_hotkeys(app: &AppHandle, settings: &Settings) -> Vec<(Which, String)> {
    let shortcuts = app.global_shortcut();
    let _ = shortcuts.unregister_all();
    let mut failed = Vec::new();
    for which in Which::ALL {
        let hotkey = settings.get(which);
        if let Some((mods, button)) = parse_mouse(hotkey) {
            game::set_mouse_hotkey(which, button, mods);
            continue;
        }
        game::set_mouse_hotkey(which, 0, Mods::default());
        let result = hotkey
            .parse::<Shortcut>()
            .map_err(|e| format!("{hotkey} isn't a key combination ({e})"))
            .and_then(|s| shortcuts.register(s).map_err(|_| format!("Another program already uses {hotkey}. Pick another.")));
        if let Err(why) = result {
            failed.push((which, why));
        }
    }
    failed
}

fn apply_saved_hotkeys(app: &AppHandle) {
    let failed = apply_hotkeys(app, &current_settings(app));
    for (_, why) in &failed {
        log(why);
    }
    if let Ok(mut f) = app.state::<State>().failed.lock() {
        *f = failed;
    }
}

/// At start: if a default hotkey (companion or screenshot) is held by another program on this PC,
/// take the first spare that's free (and save it), so it works without a trip to the settings.
fn settle_defaults(app: &AppHandle) {
    for (which, default, spares) in [(Which::Companion, DEFAULT_COMPANION, &COMPANION_SPARES[..]), (Which::Shot, DEFAULT_SHOT, &SHOT_SPARES[..])] {
        let settings = current_settings(app);
        let taken = app.state::<State>().failed.lock().is_ok_and(|f| f.iter().any(|(w, _)| *w == which));
        if !taken || settings.get(which) != default {
            continue;
        }
        let mut settled = false;
        for spare in spares {
            if settings.clash(which, spare).is_some() {
                continue;
            }
            let mut next = settings.clone();
            next.set(which, (*spare).into());
            if !apply_hotkeys(app, &next).iter().any(|(w, _)| *w == which) {
                log(&format!("{default} is taken; {} uses {spare}", which.page_name()));
                change(app, |s| s.set(which, (*spare).into()));
                settled = true;
                break;
            }
        }
        if !settled {
            apply_saved_hotkeys(app);
        }
    }
}

/// Takes both hotkeys out of effect (while a page listens for a new one).
fn pause_hotkeys(app: &AppHandle) {
    let _ = app.global_shortcut().unregister_all();
    for which in Which::ALL {
        game::set_mouse_hotkey(which, 0, Mods::default());
    }
}

/// A global shortcut fired: which hotkey is it?
fn shortcut_is(app: &AppHandle, shortcut: &Shortcut, which: Which) -> bool {
    let settings = current_settings(app);
    settings.get(which).parse::<Shortcut>().is_ok_and(|s| s.id() == shortcut.id())
}

fn on_hotkey(app: &AppHandle, which: Which) {
    match which {
        Which::Item => trigger(app),
        Which::Companion => toggle_companion(app),
        Which::Shot => screenshot(app),
    }
}

fn build_menu(app: &AppHandle, s: &Settings) -> tauri::Result<Menu<Wry>> {
    let update = app.state::<State>().update.lock().ok().and_then(|u| u.clone());
    let version = app.package_info().version.to_string();
    Menu::with_items(
        app,
        &[
            &MenuItem::with_id(app, "title", format!("Exile Companion Overlay {version}"), false, None::<&str>)?,
            &MenuItem::with_id(
                app,
                "update",
                match &update {
                    Some(v) => format!("Update to {v}"),
                    None => "Check for updates".to_string(),
                },
                true,
                None::<&str>,
            )?,
            &PredefinedMenuItem::separator(app)?,
            &MenuItem::with_id(app, "companion", format!("Open the companion ({})", s.companion_hotkey), true, None::<&str>)?,
            &MenuItem::with_id(app, "show", "Show the item window", true, None::<&str>)?,
            &MenuItem::with_id(app, "shot", format!("Send a screenshot to the chat ({})", s.shot_hotkey), true, None::<&str>)?,
            &PredefinedMenuItem::separator(app)?,
            &MenuItem::with_id(app, "capture", format!("Change item hotkey ({})…", s.hotkey), true, None::<&str>)?,
            &MenuItem::with_id(app, "capture_companion", format!("Change companion hotkey ({})…", s.companion_hotkey), true, None::<&str>)?,
            &MenuItem::with_id(app, "capture_shot", format!("Change screenshot hotkey ({})…", s.shot_hotkey), true, None::<&str>)?,
            &CheckMenuItem::with_id(app, "tiers", "Show mod tiers (copy with Ctrl+Alt+C)", true, s.mod_tiers, None::<&str>)?,
            &PredefinedMenuItem::separator(app)?,
            &MenuItem::with_id(app, "full", "Open the full app in the browser", true, None::<&str>)?,
            &MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?,
        ],
    )
}

fn listening_in(app: &AppHandle, label: &str) -> bool {
    let state = app.state::<State>();
    state.listening.load(Ordering::SeqCst) && state.listening_for.lock().is_ok_and(|l| l.1 == label)
}

/// Asks a window for a new hotkey. The page listens for the press (so no system-wide keyboard
/// hook is needed) and sends it with set_hotkey.
fn begin_listening(app: &AppHandle, which: Which, label: &str) {
    let state = app.state::<State>();
    // Another window was listening: tell it to stop.
    if state.listening.load(Ordering::SeqCst) {
        let before = state.listening_for.lock().map(|l| l.1.clone()).unwrap_or_default();
        if before != label {
            if let Some(window) = app.get_webview_window(&before) {
                page_event(&window, "ec-overlay-capture", serde_json::json!({ "listening": false }));
            }
        }
    }
    // The current hotkeys would otherwise fire instead of being recorded.
    pause_hotkeys(app);
    if let Ok(mut l) = state.listening_for.lock() {
        *l = (which, label.to_string());
    }
    state.listening.store(true, Ordering::SeqCst);
    let name = which.page_name();
    let window = if label == COMPANION { companion_window(app) } else { app.get_webview_window(label) };
    if let Some(window) = window {
        page_event(&window, "ec-overlay-capture", serde_json::json!({ "listening": true, "which": name }));
        if label == WINDOW {
            let _ = window.center();
        }
        let _ = window.show();
        let _ = window.set_focus();
    }
}

/// Stops listening and puts the saved hotkeys back into effect. `message` is shown on the page.
fn end_listening(app: &AppHandle, message: Option<String>) {
    let state = app.state::<State>();
    state.listening.store(false, Ordering::SeqCst);
    apply_saved_hotkeys(app);
    let label = state.listening_for.lock().map(|l| l.1.clone()).unwrap_or_else(|_| WINDOW.into());
    if let Some(window) = app.get_webview_window(&label) {
        page_event(&window, "ec-overlay-capture", serde_json::json!({ "listening": false, "message": message }));
    }
}

/// The page's Change (true) and Cancel (false) buttons. `which` is "item" (also when missing, from
/// an older page) or "companion".
#[tauri::command]
fn listen_for_hotkey(app: AppHandle, window: WebviewWindow, listen: bool, which: Option<String>) {
    if listen {
        begin_listening(&app, Which::from_page(which.as_deref()), window.label());
    } else {
        end_listening(&app, None);
    }
}

/// The hotkey the player pressed while the page listened. Saves it, or says what's wrong with it
/// (the page then keeps listening).
#[tauri::command]
fn set_hotkey(app: AppHandle, hotkey: String, which: Option<String>) -> Result<String, String> {
    let which = match which {
        Some(name) => Which::from_page(Some(&name)),
        None => app.state::<State>().listening_for.lock().map(|l| l.0).unwrap_or(Which::Item),
    };
    log(&format!("set_hotkey {which:?} {hotkey}"));
    let hotkey = check_hotkey(&hotkey)?;
    let mut next = current_settings(&app);
    if let Some(other) = next.clash(which, &hotkey) {
        return Err(format!("{hotkey} already {}. Pick another.", other.job()));
    }
    next.set(which, hotkey.clone());
    if let Some((_, why)) = apply_hotkeys(&app, &next).into_iter().find(|(w, _)| *w == which) {
        pause_hotkeys(&app);
        return Err(why);
    }
    app.state::<State>().listening.store(false, Ordering::SeqCst);
    change(&app, |s| s.set(which, hotkey.clone()));
    let done = match which {
        Which::Item => format!("{hotkey} now shows the item under your cursor in game."),
        Which::Companion => format!("{hotkey} now opens and hides the companion."),
        Which::Shot => format!("{hotkey} now sends a screenshot of the game to the chat."),
    };
    end_listening(&app, Some(done.clone()));
    Ok(done)
}

/// Changes a setting, saves it and puts it into effect.
fn change(app: &AppHandle, f: impl FnOnce(&mut Settings)) {
    let state = app.state::<State>();
    let settings = {
        let Ok(mut s) = state.settings.lock() else { return };
        f(&mut s);
        s.save(&state.path);
        s.clone()
    };
    if !state.listening.load(Ordering::SeqCst) {
        apply_saved_hotkeys(app);
    }
    if let (Some(tray), Ok(menu)) = (app.tray_by_id(TRAY), build_menu(app, &settings)) {
        let _ = tray.set_menu(Some(menu));
        let _ = tray.set_tooltip(Some(tooltip(&settings)));
    }
    send_info_everywhere(app, &settings);
}

fn tooltip(s: &Settings) -> String {
    format!("Exile Companion Overlay (item {}, companion {}, screenshot {})", s.hotkey, s.companion_hotkey, s.shot_hotkey)
}

fn show_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(WINDOW) {
        send_info(&window, &current_settings(app));
        let _ = window.show();
        let _ = window.set_focus();
    }
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| show_companion_window(app)))
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, shortcut, event| {
                    if event.state() == ShortcutState::Pressed {
                        let which = Which::ALL.into_iter().find(|w| shortcut_is(app, shortcut, *w)).unwrap_or(Which::Item);
                        on_hotkey(app, which);
                    }
                })
                .build(),
        )
        .invoke_handler(tauri::generate_handler![hide_overlay, open_external, listen_for_hotkey, set_hotkey, show_companion, set_log_path, install_update])
        .setup(|app| {
            let handle = app.handle().clone();
            let config_dir = app.path().app_config_dir()?;
            let path = config_dir.join("settings.json");
            let settings = Settings::load(&path);
            let bridge = Bridge::new(config_dir.join("sync.json"));
            bridge.start();
            app.manage(State {
                settings: Mutex::new(settings.clone()),
                path,
                bridge,
                busy: AtomicBool::new(false),
                listening: AtomicBool::new(false),
                listening_for: Mutex::new((Which::Item, WINDOW.into())),
                failed: Mutex::new(Vec::new()),
                log: Mutex::new(None),
                last_level: Mutex::new(None),
                update: Mutex::new(None),
                progress: Mutex::new(levels::Progress::default()),
            });

            let window = build_window(&handle, WINDOW, "#/overlay", WIDTH, HEIGHT)?;
            let to_hide = window.clone();
            let focus_app = handle.clone();
            window.on_window_event(move |event| match event {
                // Click back into the game and the item window gets out of the way (and stops recording).
                WindowEvent::Focused(false) => {
                    if listening_in(&focus_app, WINDOW) {
                        end_listening(&focus_app, None);
                    }
                    let _ = to_hide.hide();
                }
                WindowEvent::CloseRequested { api, .. } => {
                    api.prevent_close();
                    let _ = to_hide.hide();
                }
                _ => {}
            });

            TrayIconBuilder::with_id(TRAY)
                .icon(app.default_window_icon().cloned().ok_or("no icon")?)
                .tooltip(tooltip(&settings))
                .menu(&build_menu(&handle, &settings)?)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| {
                    let id = event.id().as_ref();
                    match id {
                        "capture" => begin_listening(app, Which::Item, WINDOW),
                        "capture_companion" => begin_listening(app, Which::Companion, COMPANION),
                        "capture_shot" => begin_listening(app, Which::Shot, COMPANION),
                        "shot" => screenshot(app),
                        "tiers" => change(app, |s| s.mod_tiers = !s.mod_tiers),
                        "show" => show_window(app),
                        "companion" => show_companion_window(app),
                        "full" => {
                            let _ = app.opener().open_url(FULL_APP, None::<&str>);
                        }
                        "update" => {
                            let app = app.clone();
                            tauri::async_runtime::spawn(async move {
                                match run_update(&app).await {
                                    Ok(()) => {}
                                    Err(why) => {
                                        log(&why);
                                        if let Some(tray) = app.tray_by_id(TRAY) {
                                            let _ = tray.set_tooltip(Some(why));
                                        }
                                    }
                                }
                            });
                        }
                        "quit" => app.exit(0),
                        _ => {}
                    }
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = event {
                        show_companion_window(tray.app_handle());
                    }
                })
                .build(app)?;

            apply_saved_hotkeys(&handle);
            settle_defaults(&handle);
            watch_levels(handle.clone());
            watch_updates(handle.clone());
            let (tx, rx) = std::sync::mpsc::channel();
            game::watch_mouse(tx);
            let mouse_app = handle.clone();
            std::thread::spawn(move || {
                for which in rx {
                    on_hotkey(&mouse_app, which);
                }
            });
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running the overlay");
}
