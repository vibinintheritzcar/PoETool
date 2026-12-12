// Level-ups from the game's log (D19, roadmap item 5). Path of Exile 2 writes a line to
// `logs/Client.txt` in its install folder when a character levels:
//
//   2026/12/11 16:30:02 154660437 2caa05ff [INFO Client 38052] : Brakka (Warrior) is now level 12
//
// Since D22 it also reads three more of the game's own lines, to track progress:
//
//   … [INFO Client 38052] Successfully allocated passive skill id: projectiles28_, name: Ricochet
//   … [INFO Client 38052] : Your passive skills have been refunded.
//   … [DEBUG Client 38052] Generating level 4 area "G1_4" with seed 2664076781
//
// New lines are read about once a second; when the log is found, the end of what's already in it
// is read once too (`catch_up`), for the passives taken before the overlay started. Nothing leaves
// the PC; nothing is sent to the game.

use std::fs::File;
use std::io::{Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};
use std::time::Duration;

#[derive(Clone, Debug, PartialEq, Eq, serde::Serialize)]
pub struct LevelUp {
    pub name: String,
    /// The class, or the ascendancy once the character has one.
    pub class: String,
    pub level: u32,
}

/// One line of the game's log the overlay cares about.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Event {
    Level(LevelUp),
    /// A passive taken, by the game's own name for it ("projectiles28_").
    Passive(String),
    /// All passives refunded (a full respec).
    Refund,
    /// The area just entered: the game's code ("G1_4", "G_Endgame_Town") and its level.
    Area { code: String, level: u32 },
}

/// Reads one log line.
pub fn parse_event(line: &str) -> Option<Event> {
    if let Some(up) = parse_line(line) {
        return Some(Event::Level(up));
    }
    // The game's own lines have no "] : " speaker before these words (chat lines do).
    let body = line.rsplit_once("] ")?.1;
    if let Some(rest) = body.strip_prefix("Successfully allocated passive skill id: ") {
        let id = rest.split(',').next()?.trim();
        let ok = !id.is_empty() && id.len() <= 64 && id.chars().all(|c| c.is_ascii_alphanumeric() || c == '_');
        return ok.then(|| Event::Passive(id.to_string()));
    }
    if body.trim() == ": Your passive skills have been refunded." {
        return Some(Event::Refund);
    }
    if let Some(rest) = body.strip_prefix("Generating level ") {
        let (level, rest) = rest.split_once(" area \"")?;
        let (code, _) = rest.split_once('"')?;
        let level: u32 = level.trim().parse().ok()?;
        let ok = !code.is_empty() && code.len() <= 64 && code.chars().all(|c| c.is_ascii_alphanumeric() || c == '_');
        return ok.then(|| Event::Area { code: code.to_string(), level });
    }
    None
}

/// What the log says about the character being played: the latest level-up, the passives taken
/// since the last respec (in order), and the area they're in.
#[derive(Clone, Debug, Default, PartialEq, Eq, serde::Serialize)]
pub struct Progress {
    pub name: Option<String>,
    pub class: Option<String>,
    pub level: Option<u32>,
    pub passives: Vec<String>,
    /// The passives go back to a respec (or the character's first level), so they're the whole tree.
    pub complete: bool,
    pub area: Option<String>,
    #[serde(rename = "areaLevel")]
    pub area_level: Option<u32>,
}

impl Progress {
    /// Takes one event in; says whether anything changed.
    pub fn take(&mut self, e: &Event) -> bool {
        match e {
            Event::Level(up) => {
                if self.name.as_deref() != Some(up.name.as_str()) {
                    // Another character: its passives so far aren't known from here on.
                    let complete = up.level <= 2;
                    *self = Progress { area: self.area.take(), area_level: self.area_level, complete, ..Default::default() };
                }
                self.name = Some(up.name.clone());
                self.class = Some(up.class.clone());
                self.level = Some(up.level);
                true
            }
            Event::Passive(id) => {
                if self.passives.contains(id) {
                    return false;
                }
                self.passives.push(id.clone());
                true
            }
            Event::Refund => {
                self.passives.clear();
                self.complete = true;
                true
            }
            Event::Area { code, level } => {
                let changed = self.area.as_deref() != Some(code.as_str());
                self.area = Some(code.clone());
                self.area_level = Some(*level);
                changed
            }
        }
    }
}

/// How much of the end of the log `catch_up` reads (a long-played log grows past 100 MB).
const CATCH_UP: u64 = 32 << 20;

/// Reads the end of what's already in the log, for progress before the overlay started.
pub fn catch_up(path: &Path) -> std::io::Result<Progress> {
    let mut f = File::open(path)?;
    let len = f.metadata()?.len();
    let start = len.saturating_sub(CATCH_UP);
    f.seek(SeekFrom::Start(start))?;
    let mut buf = Vec::new();
    f.take(CATCH_UP).read_to_end(&mut buf)?;
    let text = String::from_utf8_lossy(&buf);
    let mut lines = text.lines();
    if start > 0 {
        lines.next(); // cut in the middle
    }
    let mut p = Progress::default();
    for line in lines {
        if let Some(e) = parse_event(line) {
            p.take(&e);
        }
    }
    Ok(p)
}

/// Reads a level-up from one log line, if it is one.
pub fn parse_line(line: &str) -> Option<LevelUp> {
    let (before, after) = line.split_once(" is now level ")?;
    // Nothing may follow the number: that's a player's chat line, not the game's message.
    let level: u32 = after.trim().parse().ok()?;
    if !(1..=100).contains(&level) {
        return None;
    }
    // "… [INFO Client 38052] : Brakka (Warrior)": the speaker comes after the last "] : ".
    let who = before.rsplit_once("] : ")?.1;
    let (name, class) = who.trim().strip_suffix(')')?.rsplit_once(" (")?;
    let name = name.trim();
    // Chat lines ("#Someone: … is now level 5") have a channel mark or a colon in the speaker.
    if name.is_empty() || name.contains(' ') || name.starts_with(['#', '$', '&', '%', '@']) || class.trim().is_empty() {
        return None;
    }
    Some(LevelUp { name: name.into(), class: class.trim().into(), level })
}

/// Where Path of Exile 2 is usually installed: Steam libraries and the standalone client.
pub fn usual_logs() -> Vec<PathBuf> {
    let mut dirs: Vec<PathBuf> = Vec::new();
    // Steam's own list of its libraries.
    for steam in ["C:\\Program Files (x86)\\Steam", "C:\\Program Files\\Steam"] {
        if let Ok(vdf) = std::fs::read_to_string(Path::new(steam).join("steamapps").join("libraryfolders.vdf")) {
            dirs.extend(library_paths(&vdf).into_iter().map(|p| PathBuf::from(p).join("steamapps\\common\\Path of Exile 2")));
        }
        dirs.push(Path::new(steam).join("steamapps\\common\\Path of Exile 2"));
    }
    for drive in 'C'..='H' {
        for rest in [
            "SteamLibrary\\steamapps\\common\\Path of Exile 2",
            "Steam\\steamapps\\common\\Path of Exile 2",
            "Program Files (x86)\\Steam\\steamapps\\common\\Path of Exile 2",
            "Program Files (x86)\\Grinding Gear Games\\Path of Exile 2",
            "Program Files\\Grinding Gear Games\\Path of Exile 2",
            "Grinding Gear Games\\Path of Exile 2",
            "Games\\Path of Exile 2",
        ] {
            dirs.push(PathBuf::from(format!("{drive}:\\{rest}")));
        }
    }
    let mut out: Vec<PathBuf> = Vec::new();
    for d in dirs {
        let p = d.join("logs").join("Client.txt");
        if !out.contains(&p) {
            out.push(p);
        }
    }
    out
}

/// The `"path"` entries of Steam's libraryfolders.vdf.
fn library_paths(vdf: &str) -> Vec<String> {
    vdf.lines()
        .filter_map(|l| {
            let l = l.trim();
            let rest = l.strip_prefix("\"path\"")?.trim();
            Some(rest.trim_matches('"').replace("\\\\", "\\"))
        })
        .collect()
}

/// A log file that's there, from the game's own folder first, then the usual places.
pub fn find_log(game_exe: Option<PathBuf>) -> Option<PathBuf> {
    if let Some(exe) = game_exe {
        let p = exe.parent()?.join("logs").join("Client.txt");
        if p.is_file() {
            return Some(p);
        }
    }
    usual_logs().into_iter().find(|p| p.is_file())
}

/// Follows a log from its current end: each call returns the level-ups added since the last.
pub struct Follower {
    path: PathBuf,
    pos: u64,
    partial: String,
}

impl Follower {
    /// Starts at the end, so a character's old level-ups aren't replayed.
    pub fn new(path: PathBuf) -> std::io::Result<Self> {
        let pos = std::fs::metadata(&path)?.len();
        Ok(Self { path, pos, partial: String::new() })
    }

    pub fn path(&self) -> &Path {
        &self.path
    }

    pub fn poll(&mut self) -> std::io::Result<Vec<Event>> {
        let len = std::fs::metadata(&self.path)?.len();
        if len < self.pos {
            // The log was cleared or replaced: carry on from its start.
            self.pos = 0;
            self.partial.clear();
        }
        if len == self.pos {
            return Ok(Vec::new());
        }
        let mut f = File::open(&self.path)?;
        f.seek(SeekFrom::Start(self.pos))?;
        // At most 4 MB at a time (a long game session writes far less in a second).
        let mut buf = Vec::new();
        f.take(4 << 20).read_to_end(&mut buf)?;
        self.pos += buf.len() as u64;
        self.partial.push_str(&String::from_utf8_lossy(&buf));
        let mut out = Vec::new();
        while let Some(i) = self.partial.find('\n') {
            let line: String = self.partial.drain(..=i).collect();
            if let Some(e) = parse_event(line.trim_end()) {
                out.push(e);
            }
        }
        // A line with no end yet stays for the next call (but never grows without bound).
        if self.partial.len() > 64 << 10 {
            self.partial.clear();
        }
        Ok(out)
    }
}

/// How often the log is read.
pub const EVERY: Duration = Duration::from_millis(1000);

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;

    #[test]
    fn level_ups_are_read() {
        assert_eq!(
            parse_line("2026/12/11 16:30:02 154660437 2caa05ff [INFO Client 38052] : Brakka (Warrior) is now level 12"),
            Some(LevelUp { name: "Brakka".into(), class: "Warrior".into(), level: 12 })
        );
        assert_eq!(parse_line("2026/12/11 16:30:02 1 2 [INFO Client 1] : Zed_Two (Titan) is now level 100").map(|u| (u.class, u.level)), Some(("Titan".into(), 100)));
    }

    #[test]
    fn other_lines_are_not() {
        assert_eq!(parse_line("2026/12/11 16:01:09 152922203 2caa05ff [DEBUG Client 34124] Generating level 1 area \"G1_1\" with seed 935718864"), None);
        assert_eq!(parse_line("2026/12/11 16:30:02 1 2 [INFO Client 1] #Global: Someone (Witch) is now level 90 lol"), None);
        assert_eq!(parse_line("2026/12/11 16:30:02 1 2 [INFO Client 1] : Brakka (Warrior) is now level 0"), None);
        assert_eq!(parse_line("is now level 12"), None);
        assert_eq!(parse_line("2026/12/11 16:30:02 1 2 [INFO Client 1] #Brakka: Ham (Witch) is now level 9"), None);
    }

    #[test]
    fn steam_libraries_are_read() {
        let vdf = "\"libraryfolders\"\n{\n\t\"0\"\n\t{\n\t\t\"path\"\t\t\"C:\\\\Program Files (x86)\\\\Steam\"\n\t}\n\t\"1\"\n\t{\n\t\t\"path\"\t\t\"D:\\\\SteamLibrary\"\n\t}\n}";
        assert_eq!(library_paths(vdf), vec!["C:\\Program Files (x86)\\Steam".to_string(), "D:\\SteamLibrary".to_string()]);
    }

    fn levels_of(events: Vec<Event>) -> Vec<u32> {
        events.into_iter().filter_map(|e| if let Event::Level(u) = e { Some(u.level) } else { None }).collect()
    }

    // Lines as the game wrote them on 2026-12-11 (1.0), names changed.
    const PASSIVE: &str = "2026/12/11 20:41:05 1188004500 a1b2c3d4 [INFO Client 9056] Successfully allocated passive skill id: projectiles28_, name: Ricochet";
    const REFUND: &str = "2026/12/11 20:41:06 1188004600 a1b2c3d4 [INFO Client 9056] : Your passive skills have been refunded.";
    const AREA: &str = "2026/12/11 20:42:00 1188010000 a1b2c3d4 [DEBUG Client 9056] Generating level 4 area \"G1_4\" with seed 2664076781";

    #[test]
    fn progress_lines_are_read() {
        assert_eq!(parse_event(PASSIVE), Some(Event::Passive("projectiles28_".into())));
        assert_eq!(parse_event(REFUND), Some(Event::Refund));
        assert_eq!(parse_event(AREA), Some(Event::Area { code: "G1_4".into(), level: 4 }));
        // Chat lines saying the same words don't count.
        assert_eq!(parse_event("x [INFO Client 1] #Someone: Successfully allocated passive skill id: x, name: y"), None);
        assert_eq!(parse_event("x [INFO Client 1] @From Someone: Your passive skills have been refunded."), None);
        assert_eq!(parse_event("x [INFO Client 1] Successfully allocated passive skill id: <script>, name: y"), None);
    }

    #[test]
    fn progress_follows_the_character() {
        let lvl = |name: &str, level: u32| Event::Level(LevelUp { name: name.into(), class: "Mercenary".into(), level });
        let mut p = Progress::default();
        p.take(&lvl("Brakka", 2));
        assert!(p.complete, "a character's first level-up starts its tree");
        p.take(&Event::Passive("a".into()));
        p.take(&Event::Passive("b".into()));
        assert!(!p.take(&Event::Passive("a".into())), "taken twice counts once");
        p.take(&parse_event(AREA).unwrap());
        assert_eq!(p.passives, ["a", "b"]);
        p.take(&Event::Refund);
        assert!(p.passives.is_empty() && p.complete);
        p.take(&Event::Passive("c".into()));
        p.take(&lvl("Alt", 30));
        assert!(p.passives.is_empty() && !p.complete, "another character's passives aren't known yet");
        assert_eq!(p.area.as_deref(), Some("G1_4"), "the area stays");
    }

    /// `cargo test -- --ignored real_catch_up --nocapture` on a PC with the game.
    #[test]
    #[ignore]
    fn real_catch_up() {
        let path = find_log(None).expect("no game log found");
        let p = catch_up(&path).unwrap();
        println!("class {:?} level {:?} complete {} area {:?} ({:?}) passives {:?}", p.class, p.level, p.complete, p.area, p.area_level, p.passives);
    }

    #[test]
    fn catch_up_reads_what_is_there() {
        let dir = std::env::temp_dir().join(format!("ec-catchup-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join("Client.txt");
        std::fs::write(&path, format!("x [INFO Client 1] : Brakka (Mercenary) is now level 9\n{PASSIVE}\n{AREA}\n")).unwrap();
        let p = catch_up(&path).unwrap();
        assert_eq!((p.name.as_deref(), p.level, p.passives.as_slice(), p.area.as_deref()), (Some("Brakka"), Some(9), ["projectiles28_".to_string()].as_slice(), Some("G1_4")));
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn only_new_lines_are_followed() {
        let dir = std::env::temp_dir().join(format!("ec-levels-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join("Client.txt");
        std::fs::write(&path, "x [INFO Client 1] : Old (Witch) is now level 40\n").unwrap();
        let mut f = Follower::new(path.clone()).unwrap();
        assert!(f.poll().unwrap().is_empty(), "old level-ups aren't replayed");
        let mut log = std::fs::OpenOptions::new().append(true).open(&path).unwrap();
        write!(log, "x [INFO Client 1] : Brakka (Warrior) is now level 2\nx [INFO Client 1] : Brakka (Warrior) is now le").unwrap();
        log.flush().unwrap();
        assert_eq!(levels_of(f.poll().unwrap()), vec![2]);
        write!(log, "vel 3\n").unwrap();
        log.flush().unwrap();
        assert_eq!(levels_of(f.poll().unwrap()), vec![3], "a line split across reads");
        drop(log);
        std::fs::write(&path, "x [INFO Client 1] : Brakka (Warrior) is now level 4\n").unwrap();
        assert_eq!(levels_of(f.poll().unwrap()), vec![4], "a replaced log is read from its start");
        let _ = std::fs::remove_dir_all(&dir);
    }
}

#[cfg(test)]
mod on_this_pc {
    /// Run by hand: cargo test finds_the_log -- --ignored --nocapture
    #[test]
    #[ignore]
    fn finds_the_log() {
        let found = super::find_log(None).expect("no Client.txt in the usual places");
        println!("found {}", found.display());
    }
}
