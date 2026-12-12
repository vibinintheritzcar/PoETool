fn main() {
    // The page is remote (the live site), so the commands it may call are declared here and
    // allowed for that origin only in capabilities/overlay.json.
    tauri_build::try_build(
        tauri_build::Attributes::new()
            .app_manifest(tauri_build::AppManifest::new().commands(&["hide_overlay", "open_external", "listen_for_hotkey", "set_hotkey", "show_companion", "set_log_path", "install_update"])),
    )
    .expect("tauri build");
}
