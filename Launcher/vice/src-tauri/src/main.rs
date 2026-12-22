#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod bindings;
mod config;
mod cpu;
mod hardware;
mod looks;
mod mods;
mod pcsetup;
mod process;
mod playtime;
mod profile;
mod runtimes;
mod save_import;
mod settings;
mod updater;

use std::{
    fs,
    path::{Path, PathBuf},
    sync::{Arc, Mutex},
};

use anyhow::{Context, Result, ensure};
use config::{Config, validate_path};
use serde::Serialize;
use settings::Values;
use tauri::{AppHandle, Manager, State, WindowEvent, async_runtime};

#[derive(Clone)]
struct Launcher {
    base: PathBuf,
    operations: Arc<Mutex<()>>,
    settings_io: Arc<Mutex<bool>>,
    runner: process::Runner,
}

type Reply<T> = std::result::Result<T, String>;

fn reply<T>(result: Result<T>) -> Reply<T> {
    result.map_err(|error| format!("{error:#}"))
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Bootstrap {
    config: Config,
    definitions: Vec<settings::Definition>,
    values: Values,
    gpu_recovery: bool,
    needs_game: bool,
    playtime_ms: Option<u64>,
}

// Verify the matching sidecars once at startup, outside the rendering loop.
fn verify_shader_pack(folder: &Path, manifest: &str) -> Result<()> {
    use sha2::{Digest, Sha256};
    for line in manifest.lines() {
        let (expected, name) = line.split_once("  ").context("Invalid shader manifest")?;
        let bytes = fs::read(folder.join(name))
            .with_context(|| format!("Missing shader file {name}. Restore the complete shader-replace folder."))?;
        ensure!(format!("{:x}", Sha256::digest(&bytes)) == expected,
            "Shader file {name} does not match this build. Restore the complete shader-replace folder.");
    }
    Ok(())
}

#[test]
fn shader_check_catches_missing_and_mixed_sidecars() {
    let temp = tempfile::tempdir().unwrap();
    let path = temp.path().join("test.compute.srvs");
    let list = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad  test.compute.srvs";
    assert!(verify_shader_pack(temp.path(), list).is_err());
    fs::write(&path, "abc").unwrap();
    verify_shader_pack(temp.path(), list).unwrap();
    fs::write(&path, "xyz").unwrap();
    assert!(verify_shader_pack(temp.path(), list).is_err());
}

#[test]
#[ignore = "Set VICE_BENCH_APP to the staged 0.1.2 test installation"]
fn installed_test_runtime_and_settings() -> Result<()> {
    let base = PathBuf::from(std::env::var_os("VICE_BENCH_APP").unwrap());
    let config = Config::load(&base)?;
    config.validate()?;
    ensure!(config.paths.data_dir == base.join("data"));
    ensure!(config.paths.cache_dir == base.join("cache"));
    ensure!(config.paths.shader_replace == base.join("bin/shader-replace"));
    verify_shader_pack(&config.paths.shader_replace, include_str!("../shaders-090.sha256"))?;
    let audit = pcsetup::audit_shader_replace(&config.paths.shader_replace);
    ensure!(audit.foreign_files.is_empty() && audit.vodka_files == 182);
    let values = settings::load(&config.paths.data_dir)?;
    if base.join("VI.CE.portable").is_file() {
        validate_path("larpExe", &config.paths.larp_exe)?;
        ensure!(config.launch.disable_native_mods && config.paths.mods_dir.as_os_str().is_empty());
        ensure!(config.paths.game_dir.as_os_str().is_empty() && values.is_empty());
        looks::checked_runtime(&base, &config, looks::Look::Estuary)?;
    } else {
        ensure!(values.get("upscaler").is_some_and(|s| s == "dlss"));
    }
    Ok(())
}

#[test]
#[ignore = "Validate the local installation without starting the game"]
fn verify_local_game_location() -> Result<()> {
    let base = PathBuf::from(std::env::var_os("VICE_LOCAL_APP").unwrap());
    let cfg = Config::load(&base)?;
    cfg.validate()?;
    validate_path("gameDir", &cfg.paths.game_dir)?;
    ensure!(cfg.paths.game_dir.join("appdata0.rpf").is_file());
    validate_path("larpExe", &cfg.paths.larp_exe)?;
    verify_shader_pack(&cfg.paths.shader_replace, include_str!("../shaders-090.sha256"))?;
    looks::checked_runtime(&base, &cfg, looks::Look::Estuary)?;
    Ok(())
}

#[tauri::command]
fn choose_game(state: State<'_, Launcher>, folder: PathBuf) -> Reply<()> {
    let _lock = settings_write(&state.settings_io)?;
    let _guard = reserve_session(&state.base)?;
    reply((|| {
        validate_path("gameDir", &folder)?;
        ensure!(folder.join("appdata0.rpf").is_file(), "The selected game folder is missing appdata0.rpf");
        let mut config = Config::load(&state.base)?;
        config.paths.game_dir = folder;
        config.save(&state.base)
    })())
}

#[test]
fn release_setup_starts_clean_and_rebases_portable_paths() {
    let temp = tempfile::tempdir().unwrap();
    let dir = temp.path();
    fs::write(dir.join("VI.CE.portable"), b"").unwrap();
    assert!(portable_directory(dir));
    let mut config = Config::load(dir).unwrap();
    assert!(config.paths.game_dir.as_os_str().is_empty());
    assert!(config.launch.disable_native_mods && !config.launch.use_mfg_unlocker);
    config.paths.game_dir = dir.join("my game");
    config.paths.cache_dir = dir.join("old path");
    config.save(dir).unwrap();
    let moved = Config::load(dir).unwrap();
    assert_eq!(moved.paths.cache_dir, dir.join("cache"));
    assert_eq!(moved.paths.game_dir, dir.join("my game"));
    assert_eq!(moved.theme.preset, "vice");
}

#[test]
#[ignore = "Export the clean public settings catalogue to a UI test fixture"]
fn export_ui_catalogue() {
    let temp = tempfile::tempdir().unwrap();
    fs::write(temp.path().join("VI.CE.portable"), b"").unwrap();
    let config = Config::load(temp.path()).unwrap();
    let preview = Bootstrap { config, definitions: settings::definitions(), values: Values::new(), gpu_recovery:false, needs_game:false, playtime_ms: Some(0) };
    fs::write(std::env::var_os("VICE_UI_FIXTURE").unwrap(), serde_json::to_vec(&preview).unwrap()).unwrap();
}

#[test]
#[ignore = "Validate staged UI choices using the production settings writer"]
fn tier_roundtrip() -> Result<()> {
    let cases: Vec<(Config, Values)> = serde_json::from_slice(
        &fs::read(std::env::var_os("VICE_TIER_CASES").unwrap())?
    )?;
    ensure!(cases.len() == 4);
    for (cfg, changes) in cases {
        cfg.validate()?;
        let dir = tempfile::tempdir()?;
        let data = config::data_dir(dir.path())?;
        let saved = settings::save(&data, &changes)?;
        for (key, value) in changes {
            if value != settings::DEFAULT { ensure!(saved.get(&key) == Some(&value), "{key}"); }
        }
    }
    Ok(())
}

#[tauri::command]
async fn bootstrap(state: State<'_, Launcher>) -> Reply<Bootstrap> {
    let state = state.inner().clone();
    async_runtime::spawn_blocking(move || {
        let _lock = state.settings_io.lock().unwrap();
        let config = Config::load(&state.base)?;
        let needs_game = validate_path("gameDir", &config.paths.game_dir).is_err();
        validate_path("larpExe", &config.paths.larp_exe)?;
        if config.paths.shader_replace == state.base.join("bin/shader-replace") {
            verify_shader_pack(&config.paths.shader_replace, include_str!("../shaders-090.sha256"))?;
        }
        let values = settings::load(&config::data_dir(&config.paths.data_dir)?)?;
        let gpu_recovery = process::last_gpu_failure(&state.base.join("logs/launcher.log"));
        let playtime_ms = playtime::read(&state.base).ok();
        Ok(Bootstrap { config, definitions: settings::definitions(), values, gpu_recovery, needs_game, playtime_ms })
    })
    .await
    .map_err(|e| e.to_string())
    .and_then(reply)
}

// The mutex serializes saves. A transition to frozen waits for the last
// writer, then releases the mutex so a late IPC cannot block the UI thread
// (including CloseRequested) during a download.
fn settings_write(io: &Mutex<bool>) -> Reply<std::sync::MutexGuard<'_, bool>> {
    let frozen = io.lock().unwrap();
    if *frozen {
        return Err("An update is in progress".into());
    }
    Ok(frozen)
}

fn freeze_for_update<T>(io: &Mutex<bool>, update: impl FnOnce() -> Result<T>) -> Result<T> {
    *io.lock().unwrap() = true;
    let result = update();
    // On success the replacement process owns settings from now on.
    if result.is_err() {
        *io.lock().unwrap() = false;
    }
    result
}

#[test]
fn updater_drains_saves_rejects_late_writes_and_reopens_only_on_failure() {
    let io = Mutex::new(false);
    let writer = settings_write(&io).unwrap();
    std::thread::scope(|scope| {
        let child = scope.spawn(|| freeze_for_update(&io, || -> Result<()> {
            assert!(settings_write(&io).is_err());
            anyhow::bail!("simulated update failure")
        }));
        assert!(!child.is_finished());
        drop(writer);
        assert!(child.join().unwrap().is_err());
    });
    assert!(settings_write(&io).is_ok());
    freeze_for_update(&io, || Ok(())).unwrap();
    assert!(settings_write(&io).is_err());
}

#[tauri::command]
fn save_config(state: State<'_, Launcher>, config: Config) -> Reply<()> {
    let _lock = settings_write(&state.settings_io)?;
    let _guard = reserve_session(&state.base)?;
    reply(config.save(&state.base))
}

#[tauri::command]
fn load_settings(state: State<'_, Launcher>, data_dir: PathBuf) -> Reply<Values> {
    let _lock = state.settings_io.lock().unwrap();
    reply(config::data_dir(&data_dir).and_then(|dir| settings::load(&dir)))
}

#[tauri::command]
fn save_settings(state: State<'_, Launcher>, data_dir: PathBuf, changes: Values) -> Reply<Values> {
    let _lock = settings_write(&state.settings_io)?;
    let _guard = reserve_session(&state.base)?;
    reply(config::data_dir(&data_dir).and_then(|dir| settings::save(&dir, &changes)))
}

#[tauri::command]
fn load_bindings(
    state: State<'_, Launcher>,
    bindings_path: PathBuf,
    game_dir: PathBuf,
) -> Reply<bindings::BindingsPayload> {
    let _lock = state.settings_io.lock().unwrap();
    let target = bindings::resolve_path(&bindings_path, &game_dir, &state.base);
    reply(bindings::load(&target))
}

#[tauri::command]
fn save_bindings(
    state: State<'_, Launcher>,
    bindings_path: PathBuf,
    game_dir: PathBuf,
    bindings: bindings::Bindings,
) -> Reply<bindings::BindingsPayload> {
    let _lock = settings_write(&state.settings_io)?;
    let target = bindings::resolve_path(&bindings_path, &game_dir, &state.base);
    reply(bindings::save(&target, bindings))
}

#[tauri::command]
fn reset_bindings(
    state: State<'_, Launcher>,
    bindings_path: PathBuf,
    game_dir: PathBuf,
) -> Reply<bindings::BindingsPayload> {
    let _lock = settings_write(&state.settings_io)?;
    let target = bindings::resolve_path(&bindings_path, &game_dir, &state.base);
    reply(bindings::reset(&target))
}

// Lock before writing any session-specific files, including ReShade.ini.
// The OS releases the lock even if the launcher exits unexpectedly.
fn session_lock(base: &Path) -> Result<fs::File> {
    let file = fs::OpenOptions::new().read(true).write(true).create(true)
        .truncate(false).open(base.join("session.lock"))?;
    file.try_lock().context("Another session is using these saves and shaders")?;
    Ok(file)
}

#[test]
fn session_lock_is_per_install_and_released_on_drop() {
    let a = tempfile::tempdir().unwrap();
    let b = tempfile::tempdir().unwrap();
    let guard = session_lock(a.path()).unwrap();
    assert!(session_lock(a.path()).is_err());
    assert!(session_lock(b.path()).is_ok());
    drop(guard);
    assert!(session_lock(a.path()).is_ok());
}

// Earlier launchers do not use session.lock. Check once before launch or save.
#[cfg(windows)]
fn check_runtime_idle() -> Result<()> {
    use windows::Win32::{Foundation::{CloseHandle, ERROR_NO_MORE_FILES}, System::Diagnostics::ToolHelp::*};
    let mut row = PROCESSENTRY32W { dwSize: size_of::<PROCESSENTRY32W>() as u32, ..Default::default() };
    // SAFETY: the initialized entry lives through enumeration. The snapshot
    // belongs to this scope and is closed on both success and error.
    unsafe {
        let handle = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0)?;
        let result = (|| -> Result<()> {
            Process32FirstW(handle, &mut row)?;
            loop {
                let len = row.szExeFile.iter().position(|&c| c == 0).unwrap_or(row.szExeFile.len());
                ensure!(!String::from_utf16_lossy(&row.szExeFile[..len]).eq_ignore_ascii_case("ViceRuntime.exe"),
                    "The game or shader preparation is already running. Wait for it to finish.");
                if let Err(e) = Process32NextW(handle, &mut row) {
                    if e.code() == ERROR_NO_MORE_FILES.to_hresult() { return Ok(()); }
                    return Err(e.into());
                }
            }
        })();
        let _ = CloseHandle(handle);
        result
    }
}

fn reserve_session(base: &Path) -> Reply<fs::File> {
    let file = reply(session_lock(profile::root(base)))?;
    #[cfg(windows)]
    reply(check_runtime_idle())?;
    Ok(file)
}

#[tauri::command]
async fn start_process(
    app: AppHandle,
    state: State<'_, Launcher>,
    config: Config,
    kind: process::Kind,
    look: looks::Look,
    changes: Values,
    mode: process::LaunchMode,
    trial: process::Trial,
) -> Reply<()> {
    let _operation = state
        .operations
        .try_lock()
        .map_err(|_| "Runtime installation is in progress".to_owned())?;
    let _settings = state.settings_io.lock().unwrap();
    if state.runner.busy() { return Err("Already running".into()); }
    let session = reserve_session(&state.base)?;
    let mut config = config;
    if kind == process::Kind::Play {
        let selected = match mode {
            _ if mode.ultra() => match look {
                looks::Look::Solstice | looks::Look::Nocturne | looks::Look::Estuary | looks::Look::Marina | looks::Look::Bayside | looks::Look::Afterdark | looks::Look::Horizon | looks::Look::Sundown | looks::Look::Squall | looks::Look::Vision => look,
                _ => looks::Look::Solstice,
            },
            _ if mode.allows_look() => look,
            _ => looks::Look::Off,
        };
        reply(looks::select(&state.base, &mut config, selected))?;
    }
    reply(state.runner.start(app, &state.base, config, kind, changes, mode, trial, session))
}

#[tauri::command]
async fn grade_previews(state: State<'_, Launcher>, looks: Vec<looks::Look>)
    -> Reply<Vec<std::collections::BTreeMap<String, f32>>> {
    let base = state.base.clone();
    async_runtime::spawn_blocking(move || {
        looks.into_iter().take(10).map(|look| looks::preview_values(&base, look)).collect()
    }).await.map_err(|e| e.to_string())
}

#[tauri::command]
fn stop_process(state: State<'_, Launcher>) -> Reply<()> {
    reply(state.runner.stop())
}

#[tauri::command]
async fn runtime_status(larp_exe: PathBuf) -> Reply<Vec<runtimes::Status>> {
    async_runtime::spawn_blocking(move || {
        let root = process::runtime_dir(&larp_exe).ok();
        runtimes::list(root.as_deref())
    })
    .await
    .map_err(|error| error.to_string())
}

fn runtime_operation(
    state: &Launcher,
    exe: &Path,
    action: impl FnOnce(&Path) -> Result<()>,
) -> Result<Vec<runtimes::Status>> {
    let _operation = state
        .operations
        .try_lock()
        .map_err(|_| anyhow::anyhow!("An installation is already in progress"))?;
    ensure!(
        !state.runner.busy(),
        "Stop the current LARP operation before installing runtimes"
    );
    let root = process::runtime_dir(exe)?;
    action(&root)?;
    Ok(runtimes::list(Some(&root)))
}

#[tauri::command]
async fn install_runtimes(
    app: AppHandle,
    state: State<'_, Launcher>,
    larp_exe: PathBuf,
    id: Option<String>,
) -> Reply<Vec<runtimes::Status>> {
    let state = state.inner().clone();
    async_runtime::spawn_blocking(move || {
        reply(runtime_operation(&state, &larp_exe, |root| {
            runtimes::install(&app, root, id.as_deref())
        }))
    })
    .await
    .map_err(|error| error.to_string())?
}

#[tauri::command]
async fn import_runtime(
    app: AppHandle,
    state: State<'_, Launcher>,
    larp_exe: PathBuf,
    id: String,
    files: Vec<PathBuf>,
) -> Reply<Vec<runtimes::Status>> {
    let state = state.inner().clone();
    async_runtime::spawn_blocking(move || {
        reply(runtime_operation(&state, &larp_exe, |root| {
            runtimes::import(&app, root, &id, &files)
        }))
    })
    .await
    .map_err(|error| error.to_string())?
}

#[tauri::command]
async fn check_update() -> Reply<updater::UpdateInfo> {
    async_runtime::spawn_blocking(|| reply(updater::check()))
        .await
        .map_err(|error| error.to_string())?
}

#[tauri::command]
async fn previous_releases() -> Reply<Vec<updater::UpdateInfo>> {
    async_runtime::spawn_blocking(|| reply(updater::previous_releases()))
        .await
        .map_err(|error| error.to_string())?
}

#[tauri::command]
async fn install_update(
    app: AppHandle,
    state: State<'_, Launcher>,
    larp_exe: PathBuf,
    version: Option<String>,
) -> Reply<updater::UpdateInfo> {
    let state = state.inner().clone();
    async_runtime::spawn_blocking(move || {
        reply((|| {
            let _operation = state
                .operations
                .try_lock()
                .map_err(|_| anyhow::anyhow!("Another installation or update is already in progress"))?;
            ensure!(
                !state.runner.busy(),
                "Close VI.CE before installing an update"
            );
            freeze_for_update(&state.settings_io, || {
                updater::install_and_restart(&app, &state.base, &larp_exe, version.as_deref())
            })
        })())
    })
    .await
    .map_err(|error| error.to_string())?
}

/// Community links the launcher may open. Only these fixed URLs are accepted.
/// The folder `vodka.exe` runs from (its runtimes, the MFG ini), or the
/// launcher's own folder when vodka.exe is not chosen yet.
fn runtime_root(state: &Launcher, config: &Config) -> PathBuf {
    process::runtime_dir(&config.paths.larp_exe).unwrap_or_else(|_| state.base.clone())
}

#[tauri::command]
async fn pc_checks(state: State<'_, Launcher>, config: Config, console: String, texture: String) -> Reply<Vec<pcsetup::Check>> {
    let root = runtime_root(&state, &config);
    async_runtime::spawn_blocking(move || pcsetup::run_checks(&config, &root, &console, &texture))
        .await
        .map_err(|error| error.to_string())
}

#[tauri::command]
async fn pc_fix(state: State<'_, Launcher>, config: Config, id: String) -> Reply<String> {
    let root = runtime_root(&state, &config);
    let result = async_runtime::spawn_blocking(move || pcsetup::apply(&id, &config, &root))
        .await
        .map_err(|error| error.to_string())?;
    reply(result)
}

#[tauri::command]
fn find_saves(data_dir: PathBuf, extra: Option<PathBuf>) -> Vec<pcsetup::SaveSource> {
    pcsetup::find_saves(&data_dir, extra.as_deref())
}

#[tauri::command]
fn import_saves(state: State<'_, Launcher>, source: PathBuf, data_dir: PathBuf) -> Reply<String> {
    // Match start_process's lock order and hold both locks through the swap.
    let _operation = state
        .operations
        .try_lock()
        .map_err(|_| "Another launcher operation is in progress".to_owned())?;
    let _settings = state.settings_io.lock().unwrap();
    if state.runner.busy() {
        return Err("Stop the current operation before importing saves.".into());
    }
    reply(save_import::import_saves(&source, &data_dir))
}

#[tauri::command]
fn list_mods(config: Config) -> mods::ModList {
    mods::list(&config)
}

// Serialize changes with Play, shader preparation, save imports and updates.
fn change_mod<T>(state: &Launcher, change: impl FnOnce() -> Result<T>) -> Reply<T> {
    let _operation = state.operations.try_lock()
        .map_err(|_| "Another launcher operation is in progress".to_owned())?;
    if state.runner.busy() {
        return Err("Stop the current operation before changing mods.".into());
    }
    reply(change())
}

#[tauri::command]
fn check_mods_dir(config: Config, path: PathBuf) -> Reply<PathBuf> {
    reply(mods::validate_extra_dir(&config, &path))
}

#[tauri::command]
fn toggle_mod(state: State<'_, Launcher>, config: Config, path: PathBuf, enabled: bool) -> Reply<PathBuf> {
    change_mod(&state, || mods::set_enabled(&config, &path, enabled))
}

#[tauri::command]
fn toggle_vise(state: State<'_, Launcher>, config: Config, enabled: bool) -> Reply<()> {
    change_mod(&state, || mods::set_vise_enabled(&config, enabled))
}

#[tauri::command]
fn toggle_vise_item(state: State<'_, Launcher>, config: Config, kind: String, name: String, enabled: bool) -> Reply<()> {
    change_mod(&state, || mods::set_vise_item_enabled(&config, &kind, &name, enabled))
}

#[tauri::command]
fn open_mods_folder(config: Config, kind: String) -> Reply<()> {
    reply((|| {
        let dir = mods::open_target(&config, &kind)?;
        open_directory(&dir)
    })())
}

fn open_directory(path: &Path) -> Result<()> {
    let explorer = std::env::var_os("WINDIR")
        .map(PathBuf::from)
        .context("The Windows folder could not be located")?
        .join("explorer.exe");
    process::command(explorer)
        .arg(path)
        .spawn()
        .with_context(|| format!("Opening {}", path.display()))?;
    Ok(())
}

#[tauri::command]
fn open_logs(state: State<'_, Launcher>) -> Reply<()> {
    let logs = state.base.join("logs");
    reply(fs::create_dir_all(&logs).context("Creating the logs folder").and_then(|_| open_directory(&logs)))
}

#[tauri::command]
fn open_cache(path: PathBuf) -> Reply<()> {
    reply((|| {
        validate_path("cacheDir", &path)?;
        ensure!(path.is_dir(), "The cache folder does not exist yet. Prepare shaders first.");
        open_directory(&path)
    })())
}

#[test]
fn open_cache_rejects_missing_or_relative_paths_without_creating_them() {
    let temp = tempfile::tempdir().unwrap();
    let missing = temp.path().join("missing");
    assert!(open_cache(missing.clone()).is_err());
    assert!(!missing.exists());
    assert!(open_cache(PathBuf::from(".")).is_err());
}

/// The build's identity (`build.rs`), kept in the executable as
/// `VODKA-BUILD-ID:<id>;` for scripts/build-release.ps1 to check.
#[used]
static BUILD_ID: &str = concat!("VODKA-BUILD-ID:", env!("VODKA_BUILD_ID"), ";");

#[cfg(windows)]
fn window_error_message(error: &str, runtime_available: bool) -> String {
    let mut message = format!("VI•CE could not open the launcher window.\n\n{error}");
    if !runtime_available {
        message.push_str(
            "\n\nThe launcher uses Microsoft Edge WebView2 to display its interface. \
             Windows could not detect the runtime. Install or repair the Evergreen WebView2 Runtime, \
             then reopen the launcher.\n\nhttps://developer.microsoft.com/en-us/microsoft-edge/webview2/",
        );
    }
    message
}

#[cfg(windows)]
fn show_window_error(error: &dyn std::fmt::Display) {
    use windows::Win32::UI::WindowsAndMessaging::{MB_ICONERROR, MB_OK, MessageBoxW};
    use windows::core::{HSTRING, w};

    let message = window_error_message(&error.to_string(), tauri::webview_version().is_ok());
    // The webview failed to open, so there is no parent window or web UI to show this error.
    unsafe {
        let _ = MessageBoxW(None, &HSTRING::from(message), w!("VI•CE"), MB_OK | MB_ICONERROR);
    }
}

#[cfg(all(test, windows))]
#[test]
fn webview_guidance_only_appears_when_runtime_detection_fails() {
    let missing = window_error_message("window creation failed", false);
    assert!(missing.contains("window creation failed"));
    assert!(missing.contains("Evergreen WebView2 Runtime"));
    let other = window_error_message("access denied", true);
    assert!(other.contains("access denied"));
    assert!(!other.contains("WebView2"));
}

fn main() {
    std::hint::black_box(BUILD_ID);
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            
            let legacy = Path::new("F:/UserData/larp-launcher");
            let portable = std::env::current_exe()
                .ok()
                .and_then(|exe| exe.parent().map(Path::to_owned))
                .filter(|dir| portable_directory(dir));
            let base = if let Some(dir) = portable {
                dir
            } else if use_legacy_directory(legacy, cfg!(debug_assertions)) {
                legacy.to_owned()
            } else {
                app.path().app_config_dir()?
            };
            if let Err(error) = profile::initialize(&base) {
                let message = format!("Could not open the VI.CE player profile.\n{error:#}");
                #[cfg(windows)]
                show_window_error(&message);
                return Err(message.into());
            }
            let webview_data = profile::root(&base).join("webview");
            fs::create_dir_all(&webview_data)?;
            app.manage(Launcher {
                base,
                operations: Arc::default(),
                settings_io: Arc::default(),
                runner: process::Runner::default(),
            });
            let window = &app.config().app.windows[0];
            let result = tauri::WebviewWindowBuilder::from_config(app, window)?
                .data_directory(webview_data)
                .build();
            #[cfg(windows)]
            if let Err(error) = &result {
                show_window_error(error);
            }
            result?;
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                if window.state::<Launcher>().runner.busy() {
                    api.prevent_close();
                    let _ = window.minimize();
                }
                
            }
        })
        .invoke_handler(tauri::generate_handler![choose_game,bootstrap,grade_previews,save_config,load_settings,save_settings,start_process,stop_process,open_logs])
        .run(tauri::generate_context!())
        .expect("VI.CE failed to start");
}

// Preserve existing installations without selecting a developer-specific drive
// on a new player's PC just because a folder happens to exist there.
fn use_legacy_directory(dir: &Path, debug: bool) -> bool {
    dir.join("launcher-config.json").is_file() || (debug && dir.parent().is_some_and(Path::is_dir))
}

#[test]
fn release_only_reuses_an_existing_legacy_configuration() {
    let tmp = tempfile::tempdir().unwrap();
    let old = tmp.path().join("larp-launcher");
    assert!(use_legacy_directory(&old, true));
    assert!(!use_legacy_directory(&old, false));
    fs::create_dir(&old).unwrap();
    assert!(!use_legacy_directory(&old, false));
    fs::write(old.join("launcher-config.json"), b"{}").unwrap();
    assert!(use_legacy_directory(&old, false));
}

fn portable_directory(dir: &Path) -> bool {
    dir.join("VI.CE.portable").is_file() || dir.join("launcher-config.json").is_file() || dir.join("vodka-portable.txt").is_file()
}

#[test]
fn portable_mode_accepts_a_marker_or_an_existing_configuration() {
    let temp = tempfile::tempdir().unwrap();
    let dir = temp.path();
    assert!(!portable_directory(dir));
    let marker = dir.join("vodka-portable.txt");
    fs::write(&marker, b"").unwrap();
    assert!(portable_directory(dir));
    assert!(!dir.join("launcher-config.json").exists());
    fs::remove_file(&marker).unwrap();
    fs::create_dir(&marker).unwrap();
    assert!(!portable_directory(dir));
    fs::write(dir.join("launcher-config.json"), b"{}").unwrap();
    assert!(portable_directory(dir));
}
