//! Total elapsed time of Play processes, separate from game saves.
use crate::settings;
use anyhow::{Result, ensure};
use std::{fs, path::{Path, PathBuf}, time::Duration};

const CHECKPOINT_MS: u64 = 30_000;
const MAX_SAFE_MS: u64 = (1 << 53) - 1;

fn file(base: &Path) -> PathBuf {
    crate::profile::root(base).join("data/playtime.json")
}

pub fn read(base: &Path) -> Result<u64> {
    let bytes = match fs::read(file(base)) {
        Ok(bytes) => bytes,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(0),
        Err(e) => return Err(e.into()),
    };
    let value: u64 = serde_json::from_slice(&bytes)?;
    ensure!(value <= MAX_SAFE_MS, "Playtime is out of range");
    Ok(value)
}

pub struct Session {
    path: PathBuf,
    previous: u64,
    last_attempt: u64,
}

impl Session {
    pub fn open(base: &Path) -> Result<Self> {
        Ok(Self { path: file(base), previous: read(base)?, last_attempt: 0 })
    }

    // Elapsed is relative to the successful spawn, never the last save.
    pub fn total(&self, elapsed: Duration) -> u64 {
        self.previous.saturating_add(elapsed.as_millis() as u64).min(MAX_SAFE_MS)
    }

    pub fn checkpoint(&mut self, elapsed: Duration, finished: bool) -> Result<()> {
        let ms = elapsed.as_millis() as u64;
        if !finished && ms.saturating_sub(self.last_attempt) < CHECKPOINT_MS {
            return Ok(());
        }
        self.last_attempt = ms;
        settings::atomic_write(&self.path, self.total(elapsed).to_string().as_bytes())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn checkpoints_do_not_double_count_and_restart_keeps_fractions() -> Result<()> {
        let dir = tempfile::tempdir()?;
        let base = dir.path();
        let mut s = Session::open(base)?;
        s.checkpoint(Duration::from_secs(29), false)?;
        assert!(!file(base).exists());
        s.checkpoint(Duration::from_secs(30), false)?;
        assert_eq!(read(base)?, 30_000);
        s.checkpoint(Duration::from_millis(61_750), true)?;
        assert_eq!(read(base)?, 61_750);
        let mut next = Session::open(base)?;
        next.checkpoint(Duration::from_millis(250), true)?;
        assert_eq!(read(base)?, 62_000);
        Ok(())
    }

    #[test]
    fn damaged_totals_are_not_overwritten() -> Result<()> {
        let dir = tempfile::tempdir()?;
        let path = file(dir.path());
        settings::atomic_write(&path, b"oops")?;
        assert!(Session::open(dir.path()).is_err());
        assert_eq!(fs::read(path)?, b"oops");
        Ok(())
    }
}
