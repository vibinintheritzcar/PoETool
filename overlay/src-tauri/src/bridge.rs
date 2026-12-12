// Localhost-only sync bridge (127.0.0.1:41937) between the desktop overlay and an open
// poe2.ritzcar.dev browser tab on the same PC.
//
// - Syncs non-secret game state 2-way: character, league, build guide, passive tree loadouts,
//   ascendancy plans and the chat (text only), so the companion window and a linked browser tab
//   show the same thing.
// - Beams hotkeyed items from Path of Exile 2 straight to an open second-monitor browser tab.
// - Never stores or transmits OpenRouter API keys.
// - Strict Origin allowlist + Chrome Private Network Access preflight support.

use serde::{Deserialize, Serialize};
use std::fs;
use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream};
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::time::Duration;

pub const PORT: u16 = 41937;

/// The bridge's port: 41937, or EC_BRIDGE_PORT for a development build that runs beside an
/// installed overlay (the pages are told it, see lib.rs).
pub fn port() -> u16 {
    std::env::var("EC_BRIDGE_PORT").ok().and_then(|p| p.parse().ok()).unwrap_or(PORT)
}
/// A guide's PoB code, a few tree loadouts and the chat fit well inside this.
const MAX_BODY: usize = 4 * 1024 * 1024;
const MAX_HEAD: usize = 16 * 1024;

#[derive(Clone, Debug, Default, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct SyncRecord {
    #[serde(default)]
    pub updated_at: u64,
    #[serde(default)]
    pub state: serde_json::Value,
}

impl SyncRecord {
    /// Both windows may have read the same revision. Compare the edit time of each
    /// field under the bridge lock. A timestamp without a value records a deletion.
    fn merged(&self, incoming: SyncRecord) -> SyncRecord {
        let edits = incoming.state.get("ts").and_then(|v| v.as_object());
        let saved_times = self.state.get("ts").and_then(|v| v.as_object());
        if edits.is_none() && saved_times.is_none() {
            return if incoming.updated_at >= self.updated_at { incoming } else { self.clone() };
        }
        let mut state = self.state.as_object().cloned().unwrap_or_default();
        let mut times = saved_times.cloned().unwrap_or_default();
        if let Some(edits) = edits {
            for (key, stamp) in edits {
                let Some(time) = stamp.as_u64() else { continue };
                if key == "ts" || time <= times.get(key).and_then(|v| v.as_u64()).unwrap_or(0) {
                    continue;
                }
                match incoming.state.get(key) {
                    Some(value) => { state.insert(key.clone(), value.clone()); }
                    None => { state.remove(key); }
                }
                times.insert(key.clone(), time.into());
            }
        } else if incoming.updated_at >= self.updated_at {
            // Older clients send only their supported fields, without individual edit times.
            if let Some(fields) = incoming.state.as_object() {
                for (key, value) in fields {
                    if key != "ts" && state.get(key) != Some(value) {
                        state.insert(key.clone(), value.clone());
                        times.insert(key.clone(), incoming.updated_at.into());
                    }
                }
            }
        }
        state.insert("ts".into(), times.into());
        let state = serde_json::Value::Object(state);
        let revision = if state == self.state { self.updated_at }
            else { incoming.updated_at.max(self.updated_at.saturating_add(1)) };
        SyncRecord { updated_at: revision, state }
    }
}

#[derive(Default)]
struct Inner {
    record: SyncRecord,
    item_seq: u64,
    last_item: Option<String>,
}

#[derive(Clone)]
pub struct Bridge {
    inner: Arc<Mutex<Inner>>,
    path: PathBuf,
}

impl Bridge {
    pub fn new(path: PathBuf) -> Self {
        let record = fs::read_to_string(&path)
            .ok()
            .and_then(|s| serde_json::from_str::<SyncRecord>(&s).ok())
            .unwrap_or_default();
        Self {
            inner: Arc::new(Mutex::new(Inner { record, item_seq: 0, last_item: None })),
            path,
        }
    }

    /// Records the latest hotkeyed item from Path of Exile 2 so an open browser tab can pick it up.
    pub fn push_item(&self, text: String) {
        if let Ok(mut g) = self.inner.lock() {
            g.item_seq = g.item_seq.saturating_add(1);
            g.last_item = Some(text);
        }
    }

    pub fn health(&self) -> serde_json::Value {
        let g = self.inner.lock().unwrap();
        serde_json::json!({ "ok": true, "seq": g.item_seq, "updatedAt": g.record.updated_at })
    }

    pub fn get_state(&self) -> SyncRecord {
        self.inner.lock().unwrap().record.clone()
    }

    pub fn update_state(&self, next: SyncRecord) -> SyncRecord {
        let mut g = self.inner.lock().unwrap();
        let merged = g.record.merged(next);
        if g.record != merged {
            g.record = merged;
            if let Some(dir) = self.path.parent() {
                let _ = fs::create_dir_all(dir);
            }
            if let Ok(json) = serde_json::to_string_pretty(&g.record) {
                let _ = fs::write(&self.path, json);
            }
        }
        g.record.clone()
    }

    pub fn get_item(&self) -> serde_json::Value {
        let g = self.inner.lock().unwrap();
        serde_json::json!({ "seq": g.item_seq, "text": g.last_item })
    }

    /// Starts the loopback HTTP listener on a background thread. Fails silently if the port is busy.
    pub fn start(&self) {
        let bridge = self.clone();
        std::thread::spawn(move || {
            let Ok(listener) = TcpListener::bind(("127.0.0.1", port())) else {
                return;
            };
            for stream in listener.incoming().flatten() {
                let b = bridge.clone();
                std::thread::spawn(move || handle(stream, &b));
            }
        });
    }
}

pub fn origin_allowed(origin: &str) -> bool {
    matches!(
        origin,
        "https://poe2.ritzcar.dev" | "http://localhost:5173" | "http://127.0.0.1:8787" | "http://localhost:8787"
    )
}

fn respond(stream: &mut TcpStream, status: &str, origin: Option<&str>, body: &str) {
    let mut head = format!(
        "HTTP/1.1 {status}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nCache-Control: no-store\r\nConnection: close\r\n",
        body.len()
    );
    if let Some(o) = origin {
        head.push_str(&format!(
            "Access-Control-Allow-Origin: {o}\r\nAccess-Control-Allow-Methods: GET, POST, OPTIONS\r\nAccess-Control-Allow-Headers: Content-Type\r\nAccess-Control-Allow-Private-Network: true\r\nVary: Origin\r\n"
        ));
    }
    head.push_str("\r\n");
    let _ = stream.write_all(head.as_bytes());
    let _ = stream.write_all(body.as_bytes());
}

fn handle(mut stream: TcpStream, bridge: &Bridge) {
    let _ = stream.set_read_timeout(Some(Duration::from_secs(2)));
    let _ = stream.set_write_timeout(Some(Duration::from_secs(2)));
    let mut buf: Vec<u8> = Vec::with_capacity(64 * 1024);
    let mut chunk = [0u8; 64 * 1024];
    let mut header_end = None;
    let mut content_len = 0usize;

    loop {
        let n = match stream.read(&mut chunk) {
            Ok(0) | Err(_) => break,
            Ok(n) => n,
        };
        buf.extend_from_slice(&chunk[..n]);
        let total = buf.len();
        if header_end.is_none() && total > MAX_HEAD && !buf[..MAX_HEAD].windows(4).any(|w| w == b"\r\n\r\n") {
            return;
        }
        if total > MAX_HEAD + MAX_BODY {
            break;
        }
        if header_end.is_none() {
            if let Some(pos) = buf[..total].windows(4).position(|w| w == b"\r\n\r\n") {
                header_end = Some(pos + 4);
                let head_str = String::from_utf8_lossy(&buf[..pos]);
                for line in head_str.lines().skip(1) {
                    if let Some((k, v)) = line.split_once(':') {
                        if k.trim().eq_ignore_ascii_case("content-length") {
                            content_len = v.trim().parse().unwrap_or(0).min(MAX_BODY);
                        }
                    }
                }
            }
        }
        if let Some(end) = header_end {
            if total >= end + content_len {
                break;
            }
        }
    }

    let total = buf.len();
    let Some(end) = header_end else { return };
    let head = String::from_utf8_lossy(&buf[..end - 4]);
    let mut lines = head.lines();
    let Some(req_line) = lines.next() else { return };
    let mut parts = req_line.split_whitespace();
    let (Some(method), Some(raw_path)) = (parts.next(), parts.next()) else { return };
    let path = raw_path.split('?').next().unwrap_or(raw_path);

    let mut origin: Option<String> = None;
    for line in lines {
        if let Some((k, v)) = line.split_once(':') {
            if k.trim().eq_ignore_ascii_case("origin") {
                origin = Some(v.trim().to_string());
            }
        }
    }

    if let Some(ref o) = origin {
        if !origin_allowed(o) {
            respond(&mut stream, "403 Forbidden", None, r#"{"error":"origin"}"#);
            return;
        }
    }
    let cors = origin.as_deref();

    if method == "OPTIONS" {
        respond(&mut stream, "204 No Content", cors, "");
        return;
    }

    match (method, path) {
        ("GET", "/health") => respond(&mut stream, "200 OK", cors, &bridge.health().to_string()),
        ("GET", "/item") => respond(&mut stream, "200 OK", cors, &bridge.get_item().to_string()),
        ("GET", "/state") => {
            let body = serde_json::to_string(&bridge.get_state()).unwrap_or_else(|_| "{}".into());
            respond(&mut stream, "200 OK", cors, &body);
        }
        ("POST", "/state") => {
            let body_bytes = &buf[end..(end + content_len).min(total)];
            match serde_json::from_slice::<SyncRecord>(body_bytes) {
                Ok(rec) => {
                    let saved = bridge.update_state(rec);
                    let body = serde_json::to_string(&saved).unwrap_or_else(|_| "{}".into());
                    respond(&mut stream, "200 OK", cors, &body);
                }
                Err(_) => respond(&mut stream, "400 Bad Request", cors, r#"{"error":"json"}"#),
            }
        }
        _ => respond(&mut stream, "404 Not Found", cors, r#"{"error":"not-found"}"#),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn origin_allowlist_only_permits_known_sites() {
        assert!(origin_allowed("https://poe2.ritzcar.dev"));
        assert!(origin_allowed("http://localhost:5173"));
        assert!(origin_allowed("http://127.0.0.1:8787"));
        assert!(!origin_allowed("https://evil.example"));
        assert!(!origin_allowed("https://poe2.ritzcar.dev.evil.com"));
    }

    #[test]
    fn a_big_state_goes_through() {
        let dir = std::env::temp_dir().join(format!("ec-bridge-big-{}", std::process::id()));
        let b = Bridge::new(dir.join("sync.json"));
        let listener = TcpListener::bind(("127.0.0.1", 0)).unwrap();
        let addr = listener.local_addr().unwrap();
        let server = b.clone();
        let t = std::thread::spawn(move || {
            let (stream, _) = listener.accept().unwrap();
            handle(stream, &server);
        });
        // A guide's PoB code and a long chat: about a megabyte.
        let body = serde_json::json!({ "updatedAt": 7, "state": { "b": { "guide": { "code": "x".repeat(1_000_000) } } } }).to_string();
        let mut client = TcpStream::connect(addr).unwrap();
        let req = format!(
            "POST /state HTTP/1.1\r\nHost: 127.0.0.1\r\nOrigin: https://poe2.ritzcar.dev\r\nContent-Type: application/json\r\nContent-Length: {}\r\n\r\n{body}",
            body.len()
        );
        client.write_all(req.as_bytes()).unwrap();
        let mut reply = String::new();
        client.read_to_string(&mut reply).unwrap();
        t.join().unwrap();
        assert!(reply.starts_with("HTTP/1.1 200"), "{}", &reply[..reply.len().min(80)]);
        assert_eq!(b.get_state().updated_at, 7);
        assert_eq!(b.get_state().state["b"]["guide"]["code"].as_str().map(str::len), Some(1_000_000));
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn independent_writes_survive_both_clients_closing_and_bridge_restart() {
        use serde_json::json;
        let dir = std::env::temp_dir().join(format!("ec-field-merge-{}", std::process::id()));
        let path = dir.join("sync.json");
        let _ = fs::remove_file(&path);
        let bridge = Bridge::new(path.clone());
        let baseline = SyncRecord { updated_at: 1, state: json!({"b":"guide A","c":"witch","ts":{"b":1,"c":1}}) };
        bridge.update_state(baseline);
        // Both clients read revision 1. The delayed guide write even carries an older revision.
        bridge.update_state(SyncRecord { updated_at: 20, state: json!({"b":"guide A","c":"monk","ts":{"b":1,"c":20}}) });
        let merged = bridge.update_state(SyncRecord { updated_at: 10, state: json!({"b":"guide B","c":"witch","ts":{"b":10,"c":1}}) });
        assert_eq!(merged.state, json!({"b":"guide B","c":"monk","ts":{"b":10,"c":20}}));
        assert!(merged.updated_at > 20);
        drop(bridge);
        assert_eq!(Bridge::new(path.clone()).get_state(), merged);
        let _ = fs::remove_file(path);
        let _ = fs::remove_dir(dir);
    }

    #[test]
    fn delayed_snapshots_keep_deletions_and_equal_stamps_keep_the_bridge_value() {
        use serde_json::json;
        let deleted = SyncRecord { updated_at: 20, state: json!({"l":"Standard","ts":{"l":2,"b":20}}) };
        let old = SyncRecord { updated_at: 30, state: json!({"b":"stale","l":"other","ts":{"l":2,"b":10}}) };
        assert_eq!(deleted.merged(old), deleted);
    }

    #[test]
    fn state_updates_keep_newer_timestamp_and_push_item_increments_seq() {
        let dir = std::env::temp_dir().join(format!("ec-bridge-test-{}", std::process::id()));
        let path = dir.join("sync.json");
        let _ = fs::remove_file(&path);
        let b = Bridge::new(path.clone());

        let r1 = b.update_state(SyncRecord { updated_at: 100, state: serde_json::json!({ "l": "Standard" }) });
        assert_eq!(r1.updated_at, 100);
        // Older timestamp is ignored.
        let r2 = b.update_state(SyncRecord { updated_at: 50, state: serde_json::json!({ "l": "Old" }) });
        assert_eq!(r2.updated_at, 100);
        assert_eq!(r2.state["l"], "Standard");

        b.push_item("Exalted Orb".into());
        assert_eq!(b.get_item()["seq"], 1);
        assert_eq!(b.get_item()["text"], "Exalted Orb");

        let _ = fs::remove_file(&path);
        let _ = fs::remove_dir(&dir);
    }
}
