use crate::{config::Config, settings};
use anyhow::{Context, Result, ensure};
use sha2::{Digest, Sha256};
use std::{fs, io::Read, path::Path};

const DLL_HASH: &str = "f75b778f02f0fc34701c4373907d9df470ce0e60ed2b525b786c31dc09d8c217";

#[derive(serde::Deserialize, Debug, Clone, Copy)]
pub enum Look {
    Off,
    Vision,
    Solstice,
    Estuary,
    Nocturne,
    Marina,
    Bayside,
    Afterdark,
    Horizon,
    Sundown,
    Squall,
    Lagoon,
    Night,
    Coastal,
    Natural,
    Sunset,
    Neon,
    Cinema,
}

fn update_ini(text: &str, look: Look) -> Result<String> {
    let mut result = String::new();
    let mut general = false;
    let mut found = false;
    for line in text.trim_start_matches('\u{feff}').lines() {
        let trimmed = line.trim();
        if trimmed.starts_with('[') {
            general = trimmed.eq_ignore_ascii_case("[GENERAL]");
            if general {
                ensure!(!found, "Duplicate GENERAL section in ReShade.ini");
                found = true;
                result.push_str(&format!("[GENERAL]\r\nPresetPath=.\\Presets\\{look:?}.ini\r\nStartupPresetPath=.\\Presets\\{look:?}.ini\r\n"));
                continue;
            }
        }
        if general
            && let Some((k, _)) = trimmed.split_once('=')
            && ["PresetPath", "StartupPresetPath"]
                .iter()
                .any(|key| k.trim().eq_ignore_ascii_case(key))
        {
            continue;
        }
        result.push_str(line);
        result.push_str("\r\n");
    }
    ensure!(found, "Missing GENERAL section in ReShade.ini");
    Ok(result)
}

fn checksum(file: &Path) -> Result<String> {
    let mut reader = fs::File::open(file).with_context(|| format!("Opening {}", file.display()))?;
    let mut hash = Sha256::new();
    std::io::copy(&mut reader, &mut hash)?;
    Ok(format!("{:x}",hash.finalize()))
}

// Compare both runtimes exactly. Only the third-party DLL needs a pinned digest.
fn matching_runtimes(left: &Path, right: &Path) -> Result<bool> {
    let open = |p: &Path| fs::File::open(p).with_context(|| format!("Opening {}", p.display()));
    let (mut a, mut b) = (open(left)?, open(right)?);
    let mut remaining = a.metadata()?.len();
    if remaining == 0 || remaining != b.metadata()?.len() {
        return Ok(false);
    }
    let mut buffers = vec![0u8; 256 * 1024];
    let (x, y) = buffers.split_at_mut(128 * 1024);
    while remaining > 0 {
        let n = remaining.min(x.len() as u64) as usize;
        a.read_exact(&mut x[..n])?;
        b.read_exact(&mut y[..n])?;
        if x[..n] != y[..n] {
            return Ok(false);
        }
        remaining -= n as u64;
    }
    Ok(a.read(&mut x[..1])? == 0 && b.read(&mut y[..1])? == 0)
}

#[test]
fn runtime_comparison_checks_the_whole_file() {
    let dir = tempfile::tempdir().unwrap();
    let a = dir.path().join("first");
    let b = dir.path().join("second");
    let mut bytes = vec![17u8; 128 * 1024 + 1];
    fs::write(&a, &bytes).unwrap();
    assert!(matching_runtimes(&a, &b).is_err());
    fs::write(&b, &bytes).unwrap();
    assert!(matching_runtimes(&a, &b).unwrap());
    *bytes.last_mut().unwrap() = 2;
    fs::write(&b, &bytes).unwrap();
    assert!(!matching_runtimes(&a, &b).unwrap());
    fs::write(&b, &bytes[..100]).unwrap();
    assert!(!matching_runtimes(&a, &b).unwrap());
    fs::write(&a, []).unwrap();
    fs::write(&b, []).unwrap();
    assert!(!matching_runtimes(&a, &b).unwrap());
}

#[test]
#[ignore = "set VICE_BENCH_APP to the test distribution"]
fn benchmark_runtime_check() -> Result<()> {
    let base = std::path::PathBuf::from(std::env::var_os("VICE_BENCH_APP").unwrap());
    let (a, b) = (base.join("bin/ViceRuntime.exe"), base.join("Colour/ViceRuntime.exe"));
    let mut samples = [Vec::new(), Vec::new()];
    assert!(matching_runtimes(&a, &b)?);
    for i in 0..11 {
        for variant in [i % 2, (i+1) % 2] {
            let start = std::time::Instant::now();
            if variant == 0 {
                assert_eq!(checksum(&a)?, checksum(&b)?);
            } else {
                assert!(matching_runtimes(&a, &b)?);
            }
            samples[variant].push(start.elapsed());
        }
    }
    for (label, mut times) in ["SHA pair", "byte comparison"].into_iter().zip(samples) {
        times.sort();
        println!("{label} median {:?}", times[5]);
    }
    Ok(())
}

// Read only scalar controls from the active preset files. Runtime edits
// made through the overlay are reflected on the next visit to Settings.
pub fn preview_values(base: &Path, look: Look) -> std::collections::BTreeMap<String, f32> {
    let path = base.join("Colour/Presets").join(format!("{look:?}.ini"));
    let text = fs::read_to_string(path).unwrap_or_default();
    text.lines().map(str::trim)
        .skip_while(|line| !line.eq_ignore_ascii_case("[Vice.fx]"))
        .skip(1).take_while(|line| !line.starts_with('['))
        .filter_map(|line| {
            let (key, value) = line.split_once('=')?;
            let value = value.trim().parse::<f32>().ok()?;
            value.is_finite().then(|| (key.trim().to_owned(), value))
        }).collect()
}

#[test]
fn preview_reads_live_values_only_from_the_grade() {
    let base = tempfile::tempdir().unwrap();
    let dir = base.path().join("Colour/Presets");
    fs::create_dir_all(&dir).unwrap();
    let file = dir.join("Vision.ini");
    fs::write(&file, "Foo=3\n[Vice.fx]\nShade=0.75\nBad=NaN\n[Other.fx]\nShade=0").unwrap();
    let values = preview_values(base.path(), Look::Vision);
    assert_eq!(values.len(), 1);
    assert_eq!(values["Shade"], 0.75);
    fs::write(&file, "[Vice.fx]\nShade=-0.21").unwrap();
    assert_eq!(preview_values(base.path(), Look::Vision)["Shade"], -0.21);
}

pub fn select(base: &Path, config: &mut Config, look: Look) -> Result<()> {
    if matches!(look, Look::Off) {
        return Ok(());
    }
    let exe = checked_runtime(base, config, look)?;
    let file = base.join("Colour/ReShade.ini");
    let current = fs::read_to_string(&file)?;
    let next = update_ini(&current, look)?;
    if current != next {
        settings::atomic_write(&file, next.as_bytes())?;
    }
    config.paths.larp_exe = exe;
    Ok(())
}

pub(crate) fn checked_runtime(base: &Path, config: &Config, look: Look) -> Result<std::path::PathBuf> {
    let dir = base.join("Colour");
    let exe = dir.join("ViceRuntime.exe");
    ensure!(
        matching_runtimes(&exe, &config.paths.larp_exe)?,
        "ReShade runtime differs from your current build. Select Off to use the original runtime."
    );
    ensure!(
        checksum(&dir.join("dxgi.dll"))? == DLL_HASH,
        "ReShade component changed. Select Off to play without effects."
    );
    ensure!(
        dir.join("Shaders/Vice.fx").is_file()
            && dir.join(format!("Presets/{look:?}.ini")).is_file(),
        "Missing ReShade effect or preset"
    );
    Ok(exe)
}

#[test]
fn preserves_custom_keys_and_is_idempotent() {
    let original = "[GENERAL]\nPresetPath=foo\nOther=ok\n[INPUT]\nKeyEffects=145\n";
    let r = update_ini(original, Look::Sunset).unwrap();
    assert_eq!(r.matches("Sunset.ini").count(), 2);
    assert!(r.contains("Other=ok") && r.contains("KeyEffects=145"));
    assert_eq!(r, update_ini(&r, Look::Sunset).unwrap());
    assert!(update_ini("[INPUT]", Look::Cinema).is_err());
}
#[test]
fn off_never_needs_or_touches_a_second_runtime() {
    let root = tempfile::tempdir().unwrap();
    let mut cfg = Config::default();
    let before = cfg.paths.clone();
    select(root.path(), &mut cfg, Look::Off).unwrap();
    assert_eq!(cfg.paths, before);
    assert!(root.path().read_dir().unwrap().next().is_none());
    assert!(select(root.path(), &mut cfg, Look::Neon).is_err());
    assert_eq!(cfg.paths, before);
}
#[test]
fn restricts_preset_names() {
    assert!(serde_json::from_str::<Look>(r#""../other""#).is_err());
    for name in ["Nocturne", "Estuary", "Solstice", "Marina", "Bayside", "Afterdark", "Horizon", "Sundown", "Squall", "Coastal", "Natural", "Sunset", "Neon", "Cinema", "Vision", "Lagoon", "Night", "Off"] {
        let _: Look = serde_json::from_value(serde_json::json!(name)).unwrap();
    }
}
