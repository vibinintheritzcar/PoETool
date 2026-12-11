// Level-ups from the game's log (D19, roadmap item 5). Path of Exile 2 writes a line to
// `logs/Client.txt` in its install folder when a character levels:
//
//   2026/12/11 16:30:02 154660437 2caa05ff [INFO Client 38052] : Brakka (Warrior) is now level 12
//
// The overlay reads only the lines added after it started, about once a second, and only looks for
// that sentence. Nothing leaves the PC; nothing is sent to the game.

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

    pub fn poll(&mut self) -> std::io::Result<Vec<LevelUp>> {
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
            if let Some(up) = parse_line(line.trim_end()) {
                out.push(up);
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
        assert_eq!(f.poll().unwrap().iter().map(|u| u.level).collect::<Vec<_>>(), vec![2]);
        write!(log, "vel 3\n").unwrap();
        log.flush().unwrap();
        assert_eq!(f.poll().unwrap().iter().map(|u| u.level).collect::<Vec<_>>(), vec![3], "a line split across reads");
        drop(log);
        std::fs::write(&path, "x [INFO Client 1] : Brakka (Warrior) is now level 4\n").unwrap();
        assert_eq!(f.poll().unwrap().iter().map(|u| u.level).collect::<Vec<_>>(), vec![4], "a replaced log is read from its start");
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
