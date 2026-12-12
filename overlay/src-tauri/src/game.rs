// Talking to the game, the way trade overlays such as Exiled Exchange 2 do: one Ctrl+C per key
// press, then read the clipboard (src/clip.rs saves and restores the player's clipboard around it).
// Nothing reads or changes the game's memory or files.
//
// Copying and a mouse-button hotkey only act while Path of Exile 2 is the active window.

use crate::settings::{Mods, Which};
use std::sync::atomic::{AtomicU8, Ordering};
use std::sync::mpsc::Sender;
use std::sync::OnceLock;
use std::thread::sleep;
use std::time::Duration;

/// Does the copied text look like an item from the game?
pub fn looks_like_item(text: &str) -> bool {
    let t = text.trim_start();
    (t.starts_with("Item Class:") || t.starts_with("Rarity:")) && t.contains("--------")
}

/// Copies the item under the cursor and returns its text, putting the player's clipboard back:
/// every format on it (pictures, copied files, rich text), unless they copied something newer.
#[cfg(windows)]
pub fn copy_item(mod_tiers: bool) -> Option<String> {
    copy_with(|| send_copy(mod_tiers))
}

/// `copy` makes the game copy (tests stand in for it).
#[cfg(windows)]
fn copy_with(copy: impl FnOnce()) -> Option<String> {
    use crate::clip;
    let mut clipboard = arboard::Clipboard::new().ok()?;
    let saved = clip::snapshot();
    let before = clip::sequence();
    copy();
    let mut found = None;
    // The game takes a moment to fill the clipboard. Nothing is cleared first: a new sequence
    // number says the game copied, and its text says it was an item.
    for _ in 0..30 {
        sleep(Duration::from_millis(20));
        let seq = clip::sequence();
        if seq == before {
            continue;
        }
        if let Ok(text) = clipboard.get_text() {
            if looks_like_item(&text) {
                found = Some((text, seq));
                break;
            }
        }
    }
    let (text, seq) = found?;
    drop(clipboard);
    // No snapshot (the clipboard was busy): the item text stays rather than guessing.
    if let Some(saved) = saved {
        if clip::should_restore(seq, clip::sequence()) {
            clip::restore(&saved);
        }
    }
    Some(text)
}

/// Elsewhere (tests on other systems): text only.
#[cfg(not(windows))]
pub fn copy_item(mod_tiers: bool) -> Option<String> {
    let mut clipboard = arboard::Clipboard::new().ok()?;
    let before = clipboard.get_text().ok();
    send_copy(mod_tiers);
    let mut found = None;
    for _ in 0..30 {
        sleep(Duration::from_millis(20));
        if let Ok(text) = clipboard.get_text() {
            if looks_like_item(&text) && Some(&text) != before.as_ref() {
                found = Some(text);
                break;
            }
        }
    }
    if let Some(text) = before {
        let _ = clipboard.set_text(text);
    }
    found
}

// One slot per hotkey: 0 the item copy, 1 the companion window, 2 the screenshot.
static MOUSE_BUTTON: [AtomicU8; 3] = [AtomicU8::new(0), AtomicU8::new(0), AtomicU8::new(0)];
static MOUSE_MODS: [AtomicU8; 3] = [AtomicU8::new(0), AtomicU8::new(0), AtomicU8::new(0)];
static MOUSE_TX: OnceLock<Sender<Which>> = OnceLock::new();

const fn slot(which: Which) -> usize {
    match which {
        Which::Item => 0,
        Which::Companion => 1,
        Which::Shot => 2,
    }
}

fn mods_bits(m: Mods) -> u8 {
    m.ctrl as u8 | (m.alt as u8) << 1 | (m.shift as u8) << 2
}

/// Makes a mouse button (3 middle, 4 back, 5 forward) with these modifiers that hotkey in game,
/// or none with button 0 (when the hotkey is a key combination, or while a new one is chosen).
pub fn set_mouse_hotkey(which: Which, button: u8, mods: Mods) {
    MOUSE_MODS[slot(which)].store(mods_bits(mods), Ordering::SeqCst);
    MOUSE_BUTTON[slot(which)].store(button, Ordering::SeqCst);
}

/// Starts watching the mouse; each press of a mouse hotkey in game is sent to `tx`.
pub fn watch_mouse(tx: Sender<Which>) {
    if MOUSE_TX.set(tx).is_ok() {
        #[cfg(windows)]
        win::start_mouse_hook();
    }
}

#[cfg(windows)]
mod win {
    use super::{mods_bits, Mods, Ordering, Which, MOUSE_BUTTON, MOUSE_MODS, MOUSE_TX};
    use windows::Win32::Foundation::{HINSTANCE, LPARAM, LRESULT, POINT, WPARAM};
    use windows::Win32::System::LibraryLoader::GetModuleHandleW;
    use windows::Win32::UI::Input::KeyboardAndMouse::{
        GetAsyncKeyState, MapVirtualKeyW, SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYBD_EVENT_FLAGS,
        KEYEVENTF_KEYUP, MAPVK_VK_TO_VSC, VIRTUAL_KEY, VK_CONTROL, VK_LWIN, VK_MENU, VK_RWIN, VK_SHIFT,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        CallNextHookEx, GetCursorPos, GetForegroundWindow, GetMessageW, GetWindowTextW, SetWindowsHookExW, HHOOK, MSG,
        MSLLHOOKSTRUCT, WH_MOUSE_LL, WM_MBUTTONDOWN, WM_MBUTTONUP, WM_XBUTTONDOWN, WM_XBUTTONUP,
    };

    pub fn game_focused() -> bool {
        unsafe {
            let hwnd = GetForegroundWindow();
            if hwnd.0.is_null() {
                return false;
            }
            let mut buf = [0u16; 256];
            let n = GetWindowTextW(hwnd, &mut buf);
            String::from_utf16_lossy(&buf[..n.max(0) as usize]).starts_with("Path of Exile")
        }
    }

    /// The game's program file, while the game is the active window (its folder holds logs\Client.txt).
    pub fn game_exe() -> Option<std::path::PathBuf> {
        use windows::Win32::Foundation::CloseHandle;
        use windows::Win32::System::Threading::{OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION};
        use windows::Win32::UI::WindowsAndMessaging::GetWindowThreadProcessId;
        if !game_focused() {
            return None;
        }
        unsafe {
            let mut pid = 0u32;
            GetWindowThreadProcessId(GetForegroundWindow(), Some(&mut pid));
            let process = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid).ok()?;
            let mut buf = [0u16; 1024];
            let mut len = buf.len() as u32;
            let ok = QueryFullProcessImageNameW(process, PROCESS_NAME_WIN32, windows::core::PWSTR(buf.as_mut_ptr()), &mut len).is_ok();
            let _ = CloseHandle(process);
            ok.then(|| std::path::PathBuf::from(String::from_utf16_lossy(&buf[..len as usize])))
        }
    }

    pub fn cursor() -> Option<(i32, i32)> {
        let mut p = POINT::default();
        unsafe { GetCursorPos(&mut p).ok()? };
        Some((p.x, p.y))
    }

    fn down(vk: VIRTUAL_KEY) -> bool {
        unsafe { GetAsyncKeyState(vk.0 as i32) < 0 }
    }

    fn key(vk: VIRTUAL_KEY, up: bool) -> INPUT {
        INPUT {
            r#type: INPUT_KEYBOARD,
            Anonymous: INPUT_0 {
                ki: KEYBDINPUT {
                    wVk: vk,
                    wScan: unsafe { MapVirtualKeyW(vk.0 as u32, MAPVK_VK_TO_VSC) } as u16,
                    dwFlags: if up { KEYEVENTF_KEYUP } else { KEYBD_EVENT_FLAGS(0) },
                    time: 0,
                    dwExtraInfo: 0,
                },
            },
        }
    }

    /// One Ctrl+C (or Ctrl+Alt+C). Modifiers the player is still holding from the hotkey are
    /// let go first, so the game sees exactly this combination.
    pub fn send_copy(mod_tiers: bool) {
        let mut inputs = Vec::new();
        for vk in [VK_SHIFT, VK_MENU, VK_CONTROL, VK_LWIN, VK_RWIN] {
            if down(vk) {
                inputs.push(key(vk, true));
            }
        }
        let c = VIRTUAL_KEY(0x43);
        inputs.push(key(VK_CONTROL, false));
        if mod_tiers {
            inputs.push(key(VK_MENU, false));
        }
        inputs.push(key(c, false));
        inputs.push(key(c, true));
        if mod_tiers {
            inputs.push(key(VK_MENU, true));
        }
        inputs.push(key(VK_CONTROL, true));
        unsafe { SendInput(&inputs, std::mem::size_of::<INPUT>() as i32) };
    }

    unsafe extern "system" fn mouse_hook(code: i32, wparam: WPARAM, lparam: LPARAM) -> LRESULT {
        let any = MOUSE_BUTTON.iter().any(|b| b.load(Ordering::SeqCst) != 0);
        if code >= 0 && any {
            let msg = wparam.0 as u32;
            let info = &*(lparam.0 as *const MSLLHOOKSTRUCT);
            let button = match msg {
                WM_MBUTTONDOWN | WM_MBUTTONUP => 3,
                WM_XBUTTONDOWN | WM_XBUTTONUP => match (info.mouseData >> 16) & 0xffff {
                    1 => 4,
                    2 => 5,
                    _ => 0,
                },
                _ => 0,
            };
            let mods = Mods { ctrl: down(VK_CONTROL), alt: down(VK_MENU), shift: down(VK_SHIFT) };
            let hit = Which::ALL.into_iter().find(|&w| {
                let i = super::slot(w);
                button != 0 && MOUSE_BUTTON[i].load(Ordering::SeqCst) == button && MOUSE_MODS[i].load(Ordering::SeqCst) == mods_bits(mods)
            });
            if let Some(which) = hit.filter(|_| game_focused()) {
                if msg == WM_MBUTTONDOWN || msg == WM_XBUTTONDOWN {
                    if let Some(tx) = MOUSE_TX.get() {
                        let _ = tx.send(which);
                    }
                }
                // The game doesn't also get the click: the button belongs to the overlay.
                return LRESULT(1);
            }
        }
        CallNextHookEx(HHOOK::default(), code, wparam, lparam)
    }

    /// A low-level mouse hook needs a thread with a message loop of its own.
    pub fn start_mouse_hook() {
        std::thread::spawn(|| unsafe {
            let module = GetModuleHandleW(None).unwrap_or_default();
            if SetWindowsHookExW(WH_MOUSE_LL, Some(mouse_hook), HINSTANCE(module.0), 0).is_err() {
                return;
            }
            let mut msg = MSG::default();
            while GetMessageW(&mut msg, None, 0, 0).as_bool() {}
        });
    }
}

#[cfg(windows)]
pub use win::{cursor, game_exe, game_focused, send_copy};

#[cfg(not(windows))]
pub fn game_focused() -> bool {
    false
}
#[cfg(not(windows))]
pub fn cursor() -> Option<(i32, i32)> {
    None
}
#[cfg(not(windows))]
pub fn send_copy(_mod_tiers: bool) {}
#[cfg(not(windows))]
pub fn game_exe() -> Option<std::path::PathBuf> {
    None
}

#[cfg(test)]
mod tests {
    use super::looks_like_item;

    /// Uses this PC's real clipboard (and puts it back): `cargo test -- --ignored clipboard`.
    #[cfg(windows)]
    #[test]
    #[ignore]
    fn clipboard_item_hotkey_keeps_a_picture_and_leaves_a_failed_copy_alone() {
        use crate::clip::{restore, snapshot, Snapshot, REAL_CLIPBOARD};
        let _turn = REAL_CLIPBOARD.lock().unwrap_or_else(|e| e.into_inner());
        let theirs = snapshot().expect("clipboard opens");
        let mut dib = Vec::new();
        for n in [40u32, 1, 1] {
            dib.extend_from_slice(&n.to_le_bytes());
        }
        dib.extend_from_slice(&1u16.to_le_bytes());
        dib.extend_from_slice(&32u16.to_le_bytes());
        dib.extend_from_slice(&[0u8; 24]);
        dib.extend_from_slice(&[9, 8, 7, 255]);
        let picture = Snapshot { formats: vec![(8, dib.clone())], partial: false };
        let has_picture = || snapshot().unwrap().formats.iter().any(|(f, b)| *f == 8 && b.starts_with(&dib));

        // The game copies an item: the text comes back, and the picture is on the clipboard again.
        assert!(restore(&picture));
        let item = "Rarity: Currency\nExalted Orb\n--------\nStack Size: 1/20";
        let got = super::copy_with(|| {
            std::thread::spawn(move || {
                std::thread::sleep(std::time::Duration::from_millis(60));
                arboard::Clipboard::new().unwrap().set_text(item).unwrap();
            });
        });
        assert_eq!(got.as_deref(), Some(item));
        assert!(has_picture(), "the player's picture is back");

        // The copy fails (nothing under the cursor): nothing found, the picture never left.
        assert_eq!(super::copy_with(|| {}), None);
        assert!(has_picture());

        assert!(restore(&theirs), "the clipboard this PC had before the test");
    }

    #[test]
    fn items_are_recognised() {
        assert!(looks_like_item("Item Class: Rings\nRarity: Rare\nDire Loop\nRuby Ring\n--------\nItem Level: 80"));
        assert!(looks_like_item("Rarity: Currency\nExalted Orb\n--------\nStack Size: 1/20"));
        assert!(!looks_like_item("hello"));
        assert!(!looks_like_item("Rarity: Rare but no sections"));
    }
}
