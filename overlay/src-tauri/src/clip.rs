// The player's clipboard around the item hotkey's Ctrl+C. Everything on it is saved first (text,
// rich text, pictures, copied files: every format Windows can hand over as memory) and put back
// afterwards, unless the player copied something else in the meantime. Nothing is cleared: the
// game's copy is spotted by the clipboard's sequence number.

/// Formats whose data is a GDI handle, not memory. Windows makes the memory forms (a picture's
/// CF_DIB, text's CF_UNICODETEXT) from the others, so saving those is enough.
const HANDLE_FORMATS: [u32; 8] = [
    2,    // CF_BITMAP
    3,    // CF_METAFILEPICT
    9,    // CF_PALETTE
    14,   // CF_ENHMETAFILE
    0x80, // CF_OWNERDISPLAY
    0x82, // CF_DSPBITMAP
    0x83, // CF_DSPMETAFILEPICT
    0x8E, // CF_DSPENHMETAFILE
];

/// The most a snapshot keeps (a huge picture or file list beyond this isn't saved).
pub const MAX_BYTES: usize = 256 * 1024 * 1024;

/// Can this format be saved as plain bytes?
pub fn saveable(format: u32) -> bool {
    // 0x300-0x3FF are GDI object handles too (CF_GDIOBJFIRST..CF_GDIOBJLAST).
    !HANDLE_FORMATS.contains(&format) && !(0x300..=0x3FF).contains(&format)
}

/// Everything that was on the clipboard, format by format.
#[derive(Debug, Default, Clone, PartialEq)]
pub struct Snapshot {
    pub formats: Vec<(u32, Vec<u8>)>,
    /// Some format couldn't be saved (too big, or not memory).
    pub partial: bool,
}

/// After the game's copy: put the player's clipboard back only if it still holds what the game
/// copied. A newer copy (the player's own) is left alone.
pub fn should_restore(game_copy_seq: u32, now_seq: u32) -> bool {
    game_copy_seq == now_seq
}

#[cfg(windows)]
mod win {
    use super::{saveable, Snapshot, MAX_BYTES};
    use std::thread::sleep;
    use std::time::Duration;
    use windows::core::w;
    use windows::Win32::Foundation::{GlobalFree, HANDLE, HGLOBAL, HWND};
    use windows::Win32::System::DataExchange::{
        CloseClipboard, EmptyClipboard, EnumClipboardFormats, GetClipboardData, GetClipboardSequenceNumber, OpenClipboard,
        RegisterClipboardFormatW, SetClipboardData,
    };
    use windows::Win32::System::Memory::{GlobalAlloc, GlobalLock, GlobalSize, GlobalUnlock, GMEM_MOVEABLE};
    use windows::Win32::UI::WindowsAndMessaging::{CreateWindowExW, DestroyWindow, HWND_MESSAGE, WINDOW_EX_STYLE, WINDOW_STYLE};

    pub fn sequence() -> u32 {
        unsafe { GetClipboardSequenceNumber() }
    }

    /// Another program may hold the clipboard for a moment: try for about half a second.
    fn open(owner: HWND) -> bool {
        for _ in 0..25 {
            if unsafe { OpenClipboard(owner) }.is_ok() {
                return true;
            }
            sleep(Duration::from_millis(20));
        }
        false
    }

    struct Opened;
    impl Drop for Opened {
        fn drop(&mut self) {
            let _ = unsafe { CloseClipboard() };
        }
    }

    /// A hidden message-only window: setting clipboard data needs an owner window.
    struct Owner(HWND);
    impl Owner {
        fn new() -> Option<Owner> {
            let hwnd = unsafe {
                CreateWindowExW(WINDOW_EX_STYLE(0), w!("STATIC"), w!(""), WINDOW_STYLE(0), 0, 0, 0, 0, HWND_MESSAGE, None, None, None)
            }
            .ok()?;
            Some(Owner(hwnd))
        }
    }
    impl Drop for Owner {
        fn drop(&mut self) {
            let _ = unsafe { DestroyWindow(self.0) };
        }
    }

    /// Saves every format on the clipboard. None when the clipboard couldn't be opened.
    pub fn snapshot() -> Option<Snapshot> {
        if !open(HWND::default()) {
            return None;
        }
        let _open = Opened;
        let mut snap = Snapshot::default();
        let mut total = 0usize;
        let mut format = 0u32;
        loop {
            format = unsafe { EnumClipboardFormats(format) };
            if format == 0 {
                break;
            }
            if !saveable(format) {
                continue;
            }
            // Asking for a format the owner renders late makes it render now.
            let Ok(handle) = (unsafe { GetClipboardData(format) }) else {
                snap.partial = true;
                continue;
            };
            let global = HGLOBAL(handle.0);
            let size = unsafe { GlobalSize(global) };
            if size == 0 || total + size > MAX_BYTES {
                // Not memory (a private handle), or too big to keep.
                snap.partial = true;
                continue;
            }
            let ptr = unsafe { GlobalLock(global) } as *const u8;
            if ptr.is_null() {
                snap.partial = true;
                continue;
            }
            let bytes = unsafe { std::slice::from_raw_parts(ptr, size) }.to_vec();
            let _ = unsafe { GlobalUnlock(global) };
            total += size;
            snap.formats.push((format, bytes));
        }
        Some(snap)
    }

    /// Puts a snapshot back (an empty one leaves the clipboard empty). Clipboard history and
    /// managers are told to skip it: it's what they already had.
    pub fn restore(snap: &Snapshot) -> bool {
        let Some(owner) = Owner::new() else { return false };
        if !open(owner.0) {
            return false;
        }
        let _open = Opened;
        if unsafe { EmptyClipboard() }.is_err() {
            return false;
        }
        let mut ok = true;
        for (format, bytes) in &snap.formats {
            ok &= set(*format, bytes);
        }
        let skip = unsafe { RegisterClipboardFormatW(w!("ExcludeClipboardContentFromMonitorProcessing")) };
        if skip != 0 && !snap.formats.iter().any(|(f, _)| *f == skip) {
            let _ = set(skip, &[0]);
        }
        ok
    }

    fn set(format: u32, bytes: &[u8]) -> bool {
        unsafe {
            let Ok(global) = GlobalAlloc(GMEM_MOVEABLE, bytes.len().max(1)) else { return false };
            let ptr = GlobalLock(global) as *mut u8;
            if ptr.is_null() {
                let _ = GlobalFree(global);
                return false;
            }
            std::ptr::copy_nonoverlapping(bytes.as_ptr(), ptr, bytes.len());
            let _ = GlobalUnlock(global);
            // On success the clipboard owns the memory; on failure it's still ours to free.
            if SetClipboardData(format, HANDLE(global.0)).is_err() {
                let _ = GlobalFree(global);
                return false;
            }
            true
        }
    }
}

#[cfg(windows)]
pub use win::{restore, sequence, snapshot};

/// Tests that use the real clipboard take turns: it's one per PC.
#[cfg(test)]
pub static REAL_CLIPBOARD: std::sync::Mutex<()> = std::sync::Mutex::new(());

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn handle_formats_are_not_saved_as_bytes() {
        assert!(saveable(13)); // CF_UNICODETEXT
        assert!(saveable(8)); // CF_DIB
        assert!(saveable(15)); // CF_HDROP: copied files
        assert!(saveable(0xC123)); // registered formats such as "Rich Text Format" or "HTML Format"
        assert!(!saveable(2)); // CF_BITMAP
        assert!(!saveable(14)); // CF_ENHMETAFILE
        assert!(!saveable(0x350));
    }

    #[test]
    fn a_newer_copy_is_never_overwritten() {
        assert!(should_restore(41, 41));
        assert!(!should_restore(41, 42), "the player copied something after the game did");
    }

    /// Uses this PC's real clipboard (and puts it back): `cargo test -- --ignored clipboard`.
    #[cfg(windows)]
    #[test]
    #[ignore]
    fn clipboard_round_trips_every_format() {
        let _turn = REAL_CLIPBOARD.lock().unwrap_or_else(|e| e.into_inner());
        let theirs = snapshot().expect("clipboard opens");
        let rtf = unsafe { windows::Win32::System::DataExchange::RegisterClipboardFormatW(windows::core::w!("Rich Text Format")) };
        // A small picture (a 1x1 DIB), rich text, text, and a copied file, all at once.
        let dib: Vec<u8> = {
            let mut v = Vec::new();
            for n in [40u32, 1, 1] {
                v.extend_from_slice(&n.to_le_bytes());
            }
            v.extend_from_slice(&1u16.to_le_bytes());
            v.extend_from_slice(&32u16.to_le_bytes());
            v.extend_from_slice(&[0u8; 24]);
            v.extend_from_slice(&[1, 2, 3, 255]);
            v
        };
        let text: Vec<u8> = "hello\0".encode_utf16().flat_map(|c| c.to_le_bytes()).collect();
        let mut drop_files = Vec::new();
        for n in [20u32, 0, 0, 0, 1] {
            drop_files.extend_from_slice(&n.to_le_bytes());
        }
        drop_files.extend("C:\\a.txt\0\0".encode_utf16().flat_map(|c| c.to_le_bytes()));
        let mine = Snapshot { formats: vec![(8, dib.clone()), (rtf, b"{\\rtf1 hi}\0".to_vec()), (13, text.clone()), (15, drop_files.clone())], partial: false };
        assert!(restore(&mine));
        let back = snapshot().unwrap();
        let get = |f: u32| back.formats.iter().find(|(g, _)| *g == f).map(|(_, b)| b.clone());
        assert_eq!(get(8).as_deref().map(|b| &b[..dib.len()]), Some(&dib[..]), "the picture");
        assert_eq!(get(rtf).as_deref().map(|b| &b[..11]), Some(&b"{\\rtf1 hi}\0"[..]), "rich text");
        assert_eq!(get(13).as_deref().map(|b| &b[..text.len()]), Some(&text[..]), "text");
        assert_eq!(get(15).as_deref().map(|b| &b[..drop_files.len()]), Some(&drop_files[..]), "copied files");

        // An empty clipboard stays empty.
        assert!(restore(&Snapshot::default()));
        let empty = snapshot().unwrap();
        assert!(empty.formats.iter().all(|(f, _)| *f != 13 && *f != 8));

        assert!(restore(&theirs), "the clipboard this PC had before the test");
    }
}
