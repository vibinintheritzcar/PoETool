// Exile Companion overlay: a tray app. Press the hotkey (keys or a mouse button) over an item in
// Path of Exile 2, and a small always-on-top window shows the Loot answer for it: the live site's
// #/overlay page, so the web app does all the work and updates without a reinstall.

mod bridge;
mod game;
mod settings;

use bridge::Bridge;
use settings::{check_hotkey, parse_mouse, Mods, Settings};
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use tauri::menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::webview::PageLoadEvent;
use tauri::{AppHandle, Manager, PhysicalPosition, WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent, Wry};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};
use tauri_plugin_opener::OpenerExt;

const SITE: &str = "https://poe2.ritzcar.dev/#/overlay";
// Opening the full app from the tray links that browser tab to the overlay (see src/sync/bridge.ts).
const FULL_APP: &str = "https://poe2.ritzcar.dev/#link-overlay";
const WINDOW: &str = "overlay";
const TRAY: &str = "tray";
const WIDTH: f64 = 440.0;
const HEIGHT: f64 = 640.0;

// Runs in the overlay page: Esc hides the window, and links that leave the site open in the
// player's browser instead of inside the overlay.
const INIT_SCRIPT: &str = r#"
(() => {
  const invoke = (cmd, args) => window.__TAURI_INTERNALS__?.invoke(cmd, args).catch(() => {});
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") invoke("hide_overlay"); }, true);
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

fn site_url() -> String {
    // For development: EC_OVERLAY_URL=http://localhost:8787/#/overlay
    std::env::var("EC_OVERLAY_URL").unwrap_or_else(|_| SITE.into())
}

fn js_string(s: &str) -> String {
    serde_json::to_string(s).unwrap_or_else(|_| "\"\"".into())
}

/// Tells the page what the hotkey is.
fn send_info(window: &WebviewWindow, settings: &Settings) {
    page_event(window, "ec-overlay-info", serde_json::json!({ "hotkey": settings.hotkey }));
}

/// Dispatches a CustomEvent on the page with a JSON detail. The latest detail of each event is
/// also kept in `window.__ecOverlay`, for a page that starts listening after it was sent.
fn page_event(window: &WebviewWindow, name: &str, detail: serde_json::Value) {
    log(&format!("page event {name}"));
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

/// The hotkey or mouse button was pressed: copy the item and show its answer.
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

/// Puts a hotkey into effect: a key combination goes to Windows' global shortcuts, a mouse button
/// to the mouse hook. Fails if it isn't either, or another program already has the combination.
fn apply_hotkey(app: &AppHandle, hotkey: &str) -> Result<(), String> {
    let shortcuts = app.global_shortcut();
    let _ = shortcuts.unregister_all();
    if let Some((mods, button)) = parse_mouse(hotkey) {
        game::set_mouse_hotkey(button, mods);
        return Ok(());
    }
    game::set_mouse_hotkey(0, Mods::default());
    let shortcut = hotkey.parse::<Shortcut>().map_err(|e| format!("{hotkey} isn't a key combination ({e})"))?;
    shortcuts.register(shortcut).map_err(|_| format!("Another program already uses {hotkey}. Pick another."))
}

/// Takes the hotkey out of effect (while the page listens for a new one).
fn pause_hotkey(app: &AppHandle) {
    let _ = app.global_shortcut().unregister_all();
    game::set_mouse_hotkey(0, Mods::default());
}

fn build_menu(app: &AppHandle, s: &Settings) -> tauri::Result<Menu<Wry>> {
    Menu::with_items(
        app,
        &[
            &MenuItem::with_id(app, "title", "Exile Companion Overlay", false, None::<&str>)?,
            &PredefinedMenuItem::separator(app)?,
            &MenuItem::with_id(app, "show", "Show window", true, None::<&str>)?,
            &MenuItem::with_id(app, "capture", format!("Change hotkey ({})…", s.hotkey), true, None::<&str>)?,
            &CheckMenuItem::with_id(app, "tiers", "Show mod tiers (copy with Ctrl+Alt+C)", true, s.mod_tiers, None::<&str>)?,
            &PredefinedMenuItem::separator(app)?,
            &MenuItem::with_id(app, "full", "Open the full app", true, None::<&str>)?,
            &MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?,
        ],
    )
}

/// Opens the window asking for a new hotkey. The page listens for the press (so no system-wide
/// keyboard hook is needed) and sends it with set_hotkey.
fn begin_listening(app: &AppHandle) {
    // The current hotkey would otherwise fire instead of being recorded.
    pause_hotkey(app);
    app.state::<State>().listening.store(true, Ordering::SeqCst);
    if let Some(window) = app.get_webview_window(WINDOW) {
        page_event(&window, "ec-overlay-capture", serde_json::json!({ "listening": true }));
        let _ = window.center();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

/// Stops listening and puts the saved hotkey back into effect. `message` is shown on the page.
fn end_listening(app: &AppHandle, message: Option<String>) {
    app.state::<State>().listening.store(false, Ordering::SeqCst);
    let hotkey = app.state::<State>().settings.lock().map(|s| s.hotkey.clone()).unwrap_or_default();
    if let Err(why) = apply_hotkey(app, &hotkey) {
        log(&why);
    }
    if let Some(window) = app.get_webview_window(WINDOW) {
        page_event(&window, "ec-overlay-capture", serde_json::json!({ "listening": false, "message": message }));
    }
}

/// The page's Change (true) and Cancel (false) buttons.
#[tauri::command]
fn listen_for_hotkey(app: AppHandle, listen: bool) {
    if listen {
        begin_listening(&app);
    } else {
        end_listening(&app, None);
    }
}

/// The hotkey the player pressed while the page listened. Saves it, or says what's wrong with it
/// (the page then keeps listening).
#[tauri::command]
fn set_hotkey(app: AppHandle, hotkey: String) -> Result<String, String> {
    log(&format!("set_hotkey {hotkey}"));
    let hotkey = check_hotkey(&hotkey)?;
    if let Err(why) = apply_hotkey(&app, &hotkey) {
        pause_hotkey(&app);
        return Err(why);
    }
    app.state::<State>().listening.store(false, Ordering::SeqCst);
    change(&app, |s| s.hotkey = hotkey.clone());
    let done = format!("{hotkey} now opens the overlay in game.");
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
        let _ = apply_hotkey(app, &settings.hotkey);
    }
    if let (Some(tray), Ok(menu)) = (app.tray_by_id(TRAY), build_menu(app, &settings)) {
        let _ = tray.set_menu(Some(menu));
        let _ = tray.set_tooltip(Some(format!("Exile Companion Overlay ({})", settings.hotkey)));
    }
    if let Some(window) = app.get_webview_window(WINDOW) {
        send_info(&window, &settings);
    }
}

fn show_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(WINDOW) {
        if let Ok(settings) = app.state::<State>().settings.lock() {
            send_info(&window, &settings);
        }
        let _ = window.show();
        let _ = window.set_focus();
    }
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| show_window(app)))
        .plugin(tauri_plugin_opener::init())
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, _shortcut, event| {
                    if event.state() == ShortcutState::Pressed {
                        trigger(app);
                    }
                })
                .build(),
        )
        .invoke_handler(tauri::generate_handler![hide_overlay, open_external, listen_for_hotkey, set_hotkey])
        .setup(|app| {
            let handle = app.handle().clone();
            let config_dir = app.path().app_config_dir()?;
            let path = config_dir.join("settings.json");
            let settings = Settings::load(&path);
            let bridge = Bridge::new(config_dir.join("sync.json"));
            bridge.start();
            app.manage(State { settings: Mutex::new(settings.clone()), path, bridge, busy: AtomicBool::new(false), listening: AtomicBool::new(false) });

            let url = site_url().parse().map_err(|e| format!("bad overlay URL: {e}"))?;
            let info_settings = settings.clone();
            let window = WebviewWindowBuilder::new(app, WINDOW, WebviewUrl::External(url))
                .title("Exile Companion")
                .inner_size(WIDTH, HEIGHT)
                .min_inner_size(360.0, 360.0)
                .visible(false)
                .always_on_top(true)
                .skip_taskbar(true)
                .initialization_script(INIT_SCRIPT)
                .on_page_load(move |window, payload| {
                    log(&format!("page load {:?}: {}", payload.event(), payload.url()));
                    if payload.event() == PageLoadEvent::Finished {
                        let current = window.app_handle().state::<State>().settings.lock().map(|s| s.clone()).unwrap_or_else(|_| info_settings.clone());
                        send_info(&window, &current);
                    }
                })
                .build()?;
            let to_hide = window.clone();
            let focus_app = handle.clone();
            window.on_window_event(move |event| match event {
                // Click back into the game and the overlay gets out of the way (and stops recording).
                WindowEvent::Focused(false) => {
                    if focus_app.state::<State>().listening.load(Ordering::SeqCst) {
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
                .tooltip(format!("Exile Companion Overlay ({})", settings.hotkey))
                .menu(&build_menu(&handle, &settings)?)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| {
                    let id = event.id().as_ref();
                    match id {
                        "capture" => begin_listening(app),
                        "tiers" => change(app, |s| s.mod_tiers = !s.mod_tiers),
                        "show" => show_window(app),
                        "full" => {
                            let _ = app.opener().open_url(FULL_APP, None::<&str>);
                        }
                        "quit" => app.exit(0),
                        _ => {}
                    }
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = event {
                        show_window(tray.app_handle());
                    }
                })
                .build(app)?;

            if let Err(why) = apply_hotkey(&handle, &settings.hotkey) {
                log(&why);
            }
            let (tx, rx) = std::sync::mpsc::channel();
            game::watch_mouse(tx);
            let mouse_app = handle.clone();
            std::thread::spawn(move || {
                for () in rx {
                    trigger(&mouse_app);
                }
            });
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running the overlay");
}
