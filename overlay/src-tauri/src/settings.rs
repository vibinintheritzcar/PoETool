// The player's overlay settings, saved as JSON in the app's config folder. Each hotkey is whatever
// the player presses when the overlay asks (#/overlay or #/companion listens, check_hotkey
// decides): a key combination or a mouse button.
use serde::{Deserialize, Serialize};
use std::path::PathBuf;

/// Ctrl+D is Exiled Exchange 2's default, so ours starts elsewhere.
pub const DEFAULT_HOTKEY: &str = "Ctrl+Shift+D";
/// Opens the companion window (chat, build, tree, loot). A second choice if the first is taken.
pub const DEFAULT_COMPANION: &str = "Ctrl+Shift+E";
const SPARE_COMPANION: &str = "Ctrl+Shift+F";
/// Tried in turn when the default companion hotkey is held by another program on this PC.
pub const COMPANION_SPARES: [&str; 5] = [SPARE_COMPANION, "Ctrl+Shift+Q", "Ctrl+Shift+Backquote", "Alt+Backquote", "Ctrl+Alt+E"];
/// Sends a screenshot of the game to the companion chat. Spares as for the companion.
pub const DEFAULT_SHOT: &str = "Ctrl+Shift+S";
const SPARE_SHOT: &str = "Ctrl+Alt+S";
pub const SHOT_SPARES: [&str; 4] = [SPARE_SHOT, "Ctrl+Shift+P", "Ctrl+Shift+F12", "Alt+F12"];

/// Which hotkey: the item copy, the companion window, or the screenshot.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Which {
    Item,
    Companion,
    Shot,
}

impl Which {
    pub const ALL: [Which; 3] = [Which::Item, Which::Companion, Which::Shot];

    /// The page names them "item", "companion" and "shot"; anything else (an older page) means the item.
    pub fn from_page(name: Option<&str>) -> Self {
        match name {
            Some("companion") => Which::Companion,
            Some("shot") => Which::Shot,
            _ => Which::Item,
        }
    }

    pub fn page_name(self) -> &'static str {
        match self {
            Which::Item => "item",
            Which::Companion => "companion",
            Which::Shot => "shot",
        }
    }

    /// What the hotkey does, for "Ctrl+Shift+E already …".
    pub fn job(self) -> &'static str {
        match self {
            Which::Item => "shows the item window",
            Which::Companion => "opens the companion window",
            Which::Shot => "sends a screenshot to the chat",
        }
    }

    /// The other hotkeys.
    pub fn others(self) -> impl Iterator<Item = Which> {
        Which::ALL.into_iter().filter(move |w| *w != self)
    }
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(default)]
pub struct Settings {
    /// "Ctrl+Shift+D", "F2", "Mouse4", "Ctrl+Mouse5", "MiddleMouse"…
    pub hotkey: String,
    /// Copy with Ctrl+Alt+C, which adds mod tiers and affix names.
    pub mod_tiers: bool,
    /// Shows or hides the companion window. Never the same as another hotkey.
    pub companion_hotkey: String,
    /// Captures the game's screen and attaches it in the companion chat.
    pub shot_hotkey: String,
    /// The game's Client.txt, once found (or picked by the player), for level-ups.
    pub log_path: Option<String>,
}

impl Default for Settings {
    fn default() -> Self {
        Self { hotkey: DEFAULT_HOTKEY.into(), mod_tiers: true, companion_hotkey: DEFAULT_COMPANION.into(), shot_hotkey: DEFAULT_SHOT.into(), log_path: None }
    }
}

/// Modifiers held with a hotkey.
#[derive(Clone, Copy, Debug, PartialEq, Default)]
pub struct Mods {
    pub ctrl: bool,
    pub alt: bool,
    pub shift: bool,
}

impl Mods {
    /// "Ctrl+Alt+Shift+" in that order, or "" with none.
    pub fn prefix(&self) -> String {
        let mut s = String::new();
        if self.ctrl {
            s.push_str("Ctrl+");
        }
        if self.alt {
            s.push_str("Alt+");
        }
        if self.shift {
            s.push_str("Shift+");
        }
        s
    }
}

/// Splits "Ctrl+Shift+D" into its modifiers and key. None if a part isn't a modifier.
fn split(hotkey: &str) -> Option<(Mods, &str)> {
    let mut parts: Vec<&str> = hotkey.split('+').map(str::trim).collect();
    let key = parts.pop().filter(|k| !k.is_empty())?;
    let mut mods = Mods::default();
    for part in parts {
        match part {
            "Ctrl" => mods.ctrl = true,
            "Alt" => mods.alt = true,
            "Shift" => mods.shift = true,
            _ => return None,
        }
    }
    Some((mods, key))
}

/// Mouse buttons a hotkey can use, by their number: 3 middle, 4 back, 5 forward.
const MOUSE: [(&str, u8); 3] = [("MiddleMouse", 3), ("Mouse4", 4), ("Mouse5", 5)];

/// If the hotkey is a mouse button, its modifiers and button number.
pub fn parse_mouse(hotkey: &str) -> Option<(Mods, u8)> {
    let (mods, key) = split(hotkey)?;
    MOUSE.iter().find(|(name, _)| *name == key).map(|(_, b)| (mods, *b))
}

/// Keys you'd never type in game chat, so they may be a hotkey on their own.
const ALONE: [&str; 9] = ["Insert", "Delete", "Home", "End", "PageUp", "PageDown", "Pause", "ScrollLock", "NumpadMultiply"];
/// Other keys a hotkey may use, with Ctrl or Alt.
const WITH_MODIFIER: [&str; 21] = [
    "Space", "Tab", "Enter", "Backspace", "ArrowLeft", "ArrowUp", "ArrowRight", "ArrowDown", "Backquote", "Minus", "Equal",
    "BracketLeft", "BracketRight", "Backslash", "Semicolon", "Quote", "Comma", "Period", "Slash", "NumpadDecimal",
    "NumpadEnter",
];

/// May this key be a hotkey on its own (Some(true)), only with Ctrl or Alt (Some(false)), or not at all?
fn key_kind(key: &str) -> Option<bool> {
    let letter_or_digit = key.len() == 1 && key.chars().all(|c| c.is_ascii_uppercase() || c.is_ascii_digit());
    let f_key = key.strip_prefix('F').and_then(|n| n.parse::<u8>().ok()).is_some_and(|n| (1..=24).contains(&n));
    let numpad = key.strip_prefix("Numpad").is_some_and(|rest| {
        rest.parse::<u8>().is_ok_and(|n| n <= 9) || ["Add", "Subtract", "Divide", "Multiply"].contains(&rest)
    });
    if f_key || numpad || ALONE.contains(&key) {
        Some(true)
    } else if letter_or_digit || WITH_MODIFIER.contains(&key) {
        Some(false)
    } else {
        None
    }
}

/// Checks a hotkey the player pressed ("Shift+Ctrl+D", "Mouse4"…) and returns it in the saved
/// form (modifiers in the order Ctrl, Alt, Shift), or what's wrong with it in a sentence.
pub fn check_hotkey(hotkey: &str) -> Result<String, String> {
    let Some((mods, key)) = split(hotkey) else {
        return Err("That can't be a hotkey. Try a key with Ctrl or Alt, an F key, or a mouse button.".into());
    };
    if parse_mouse(hotkey).is_some() {
        return Ok(format!("{}{key}", mods.prefix()));
    }
    match key_kind(key) {
        None => Err(format!("{key} can't be a hotkey. Try a key with Ctrl or Alt, an F key, or a mouse button.")),
        Some(false) if !mods.ctrl && !mods.alt => {
            Err(format!("{}{key} would get in the way of typing. Hold Ctrl or Alt with it.", mods.prefix()))
        }
        _ if mods.ctrl && ["C", "V", "X", "A", "Z"].contains(&key) => {
            Err(format!("{}{key} is used for copying and pasting. Pick another.", mods.prefix()))
        }
        _ => Ok(format!("{}{key}", mods.prefix())),
    }
}

impl Settings {
    pub fn load(path: &PathBuf) -> Self {
        let mut s: Settings = std::fs::read_to_string(path)
            .ok()
            .and_then(|s| serde_json::from_str(&s).ok())
            .unwrap_or_default();
        s.tidy();
        s
    }

    /// Puts hotkeys that can't be used back to their defaults, and keeps the three apart.
    fn tidy(&mut self) {
        self.hotkey = check_hotkey(&self.hotkey).unwrap_or_else(|_| DEFAULT_HOTKEY.into());
        self.companion_hotkey = check_hotkey(&self.companion_hotkey).unwrap_or_else(|_| DEFAULT_COMPANION.into());
        self.shot_hotkey = check_hotkey(&self.shot_hotkey).unwrap_or_else(|_| DEFAULT_SHOT.into());
        if self.companion_hotkey == self.hotkey {
            self.companion_hotkey = if self.hotkey == DEFAULT_COMPANION { SPARE_COMPANION } else { DEFAULT_COMPANION }.into();
        }
        if self.shot_hotkey == self.hotkey || self.shot_hotkey == self.companion_hotkey {
            let taken = [self.hotkey.clone(), self.companion_hotkey.clone()];
            self.shot_hotkey = [DEFAULT_SHOT].into_iter().chain(SHOT_SPARES).find(|s| !taken.iter().any(|t| t == s)).unwrap_or(SPARE_SHOT).into();
        }
    }

    pub fn get(&self, which: Which) -> &str {
        match which {
            Which::Item => &self.hotkey,
            Which::Companion => &self.companion_hotkey,
            Which::Shot => &self.shot_hotkey,
        }
    }

    pub fn set(&mut self, which: Which, hotkey: String) {
        match which {
            Which::Item => self.hotkey = hotkey,
            Which::Companion => self.companion_hotkey = hotkey,
            Which::Shot => self.shot_hotkey = hotkey,
        }
    }

    /// Another hotkey that already uses this combination, if any.
    pub fn clash(&self, which: Which, hotkey: &str) -> Option<Which> {
        which.others().find(|w| self.get(*w) == hotkey)
    }

    pub fn save(&self, path: &PathBuf) {
        if let Some(dir) = path.parent() {
            let _ = std::fs::create_dir_all(dir);
        }
        let _ = std::fs::write(path, serde_json::to_string_pretty(self).unwrap_or_default());
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn missing_fields_take_defaults() {
        let s: Settings = serde_json::from_str(r#"{"mod_tiers": false}"#).unwrap();
        assert_eq!(s, Settings { mod_tiers: false, ..Settings::default() });
    }

    #[test]
    fn the_two_hotkeys_never_match() {
        let mut s: Settings = serde_json::from_str(r#"{"hotkey": "Ctrl+Shift+E"}"#).unwrap();
        s.tidy();
        assert_eq!(s.hotkey, "Ctrl+Shift+E");
        assert_eq!(s.companion_hotkey, "Ctrl+Shift+F");
        let mut s: Settings = serde_json::from_str(r#"{"hotkey": "Ctrl+Backquote", "mod_tiers": true}"#).unwrap();
        s.tidy();
        assert_eq!(s.companion_hotkey, DEFAULT_COMPANION);
        assert_eq!(Which::from_page(Some("companion")), Which::Companion);
        assert_eq!(Which::from_page(None), Which::Item);
    }

    #[test]
    fn the_screenshot_hotkey_keeps_apart_too() {
        let mut s: Settings = serde_json::from_str(r#"{"hotkey": "Ctrl+Shift+S"}"#).unwrap();
        s.tidy();
        assert_eq!(s.shot_hotkey, "Ctrl+Alt+S");
        assert_eq!(s.clash(Which::Shot, "Ctrl+Shift+S"), Some(Which::Item));
        assert_eq!(s.clash(Which::Shot, "Ctrl+Shift+E"), Some(Which::Companion));
        assert_eq!(Which::from_page(Some("shot")), Which::Shot);
        for spare in SHOT_SPARES.iter().chain([DEFAULT_SHOT].iter()) {
            assert_eq!(check_hotkey(spare).as_deref(), Ok(*spare));
            assert!(spare.parse::<tauri_plugin_global_shortcut::Shortcut>().is_ok(), "{spare}");
        }
    }

    #[test]
    fn spare_companion_hotkeys_are_allowed() {
        for spare in COMPANION_SPARES {
            assert_eq!(check_hotkey(spare).as_deref(), Ok(spare));
            assert_ne!(spare, DEFAULT_HOTKEY);
        }
    }

    #[test]
    fn mouse_hotkeys_are_read() {
        assert_eq!(parse_mouse("Mouse4"), Some((Mods::default(), 4)));
        assert_eq!(parse_mouse("Ctrl+Shift+MiddleMouse"), Some((Mods { ctrl: true, alt: false, shift: true }, 3)));
        assert_eq!(parse_mouse("Ctrl+Shift+D"), None);
    }

    #[test]
    fn good_hotkeys_are_kept_in_order() {
        assert_eq!(check_hotkey("Shift+Ctrl+D"), Ok("Ctrl+Shift+D".into()));
        assert_eq!(check_hotkey("Alt+1"), Ok("Alt+1".into()));
        assert_eq!(check_hotkey("F2"), Ok("F2".into()));
        assert_eq!(check_hotkey("Numpad5"), Ok("Numpad5".into()));
        assert_eq!(check_hotkey("Ctrl+Backquote"), Ok("Ctrl+Backquote".into()));
        assert_eq!(check_hotkey("Mouse5"), Ok("Mouse5".into()));
        assert_eq!(check_hotkey("Shift+Alt+Mouse4"), Ok("Alt+Shift+Mouse4".into()));
    }

    #[test]
    fn bad_hotkeys_are_refused() {
        assert!(check_hotkey("D").is_err()); // a bare letter
        assert!(check_hotkey("Shift+D").is_err()); // a capital
        assert!(check_hotkey("Ctrl+C").is_err()); // what the overlay sends
        assert!(check_hotkey("Ctrl+Alt+C").is_err()); // likewise, with mod tiers
        assert!(check_hotkey("Ctrl+Escape").is_err()); // not a key we allow
        assert!(check_hotkey("Super+D").is_err()); // not a modifier we allow
        assert!(check_hotkey("").is_err());
    }

    #[test]
    fn allowed_keys_parse_as_shortcuts() {
        use tauri_plugin_global_shortcut::Shortcut;
        let mut keys: Vec<String> = ('A'..='Z').chain('0'..='9').map(String::from).collect();
        keys.extend((1..=24).map(|n| format!("F{n}")));
        keys.extend((0..=9).map(|n| format!("Numpad{n}")));
        keys.extend(["NumpadAdd", "NumpadSubtract", "NumpadDivide"].map(String::from));
        keys.extend(ALONE.iter().chain(WITH_MODIFIER.iter()).map(|k| k.to_string()));
        for key in keys {
            let hotkey = check_hotkey(&format!("Alt+Shift+{key}")).unwrap();
            assert!(hotkey.parse::<Shortcut>().is_ok(), "{hotkey} doesn't parse");
        }
    }
}
