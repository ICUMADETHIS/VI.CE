//! A family of portable installs can opt into one player profile. Runtime
//! binaries, shader packs, logs and caches always belong to the running build.
use anyhow::{Context, Result, ensure};
use std::{
    fs,
    path::{Component, Path, PathBuf},
    sync::OnceLock,
};

static SHARED: OnceLock<(PathBuf, PathBuf)> = OnceLock::new();

pub fn root(base: &Path) -> &Path {
    match SHARED.get() {
        Some((install, player)) if install == base => player,
        _ => base,
    }
}

pub fn initialize(base: &Path) -> Result<()> {
    if !base.join("VI.CE.portable").is_file() {
        return Ok(());
    }
    let parent = base.parent().context("Missing installation parent")?;
    let family = parent.join("Player");
    let seed = family.join("VI.CE.seed");
    if !seed.try_exists()? {
        return Ok(());
    }
    let player = family.join("current");
    let _migration = crate::session_lock(&family)?;
    if !player.try_exists()? {
        ensure!(!family.join("initialized").try_exists()?,
            "Shared player data is missing. Restore Player/current from backup before playing.");
        let name = fs::read_to_string(seed)?;
        let mut parts = Path::new(name.trim()).components();
        let Some(Component::Normal(version)) = parts.next() else {
            anyhow::bail!("Invalid VI.CE seed folder");
        };
        ensure!(parts.next().is_none(), "Expected one version folder name");
        let source = parent.join(version);
        ensure!(source.join("VI.CE.portable").is_file(), "Original launcher folder missing");
        let _session = crate::session_lock(&source)?;
        #[cfg(windows)]
        crate::check_runtime_idle()?;
        let staging = tempfile::tempdir_in(&family)?;
        for item in ["data", "launcher-config.json", "bin/bindings.ini",
                     "webview/EBWebView/Default/Local Storage"] {
            let from = source.join(item);
            if item.starts_with("webview/") && !from.try_exists()? {
                continue;
            }
            copy_tree(&from, &staging.path().join(item))
                .with_context(|| format!("Importing {}", from.display()))?;
        }
        // Publish the complete snapshot in one rename. Leave the source intact.
        fs::rename(staging.path(), &player)?;
    }
    ensure!(player.join("data").is_dir() && player.join("launcher-config.json").is_file(),
        "Shared profile is incomplete. Restore Player/current before playing.");
    if !family.join("initialized").try_exists()? {
        crate::settings::atomic_write(&family.join("initialized"), b"1\n")?;
    }
    SHARED.set((base.to_owned(), player))
        .map_err(|_| anyhow::anyhow!("Player profile already initialized"))
}

fn copy_tree(from: &Path, to: &Path) -> Result<()> {
    let metadata = fs::symlink_metadata(from)?;
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        ensure!(metadata.file_attributes() & 0x400 == 0, "Cannot import a reparse point");
    }
    if metadata.is_dir() {
        fs::create_dir_all(to)?;
        for entry in fs::read_dir(from)? {
            let entry = entry?;
            copy_tree(&entry.path(), &to.join(entry.file_name()))?;
        }
    } else {
        ensure!(metadata.is_file(), "Expected a regular profile file");
        fs::create_dir_all(to.parent().context("Missing profile directory")?)?;
        ensure!(fs::copy(from, to)? == metadata.len(), "Incomplete profile copy");
    }
    Ok(())
}
