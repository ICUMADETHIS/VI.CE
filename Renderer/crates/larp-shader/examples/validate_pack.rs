//! Validate a replacement shader directory in memory. Never rewrite the pack.
use larp_shader::emit::validator::Validator;
use std::{env, fs, path::PathBuf};

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let dir = env::args_os()
        .nth(1)
        .ok_or("expected a shader pack directory")?;
    let sdk = Validator::default_path().ok_or("set LARP_DXIL to the SDK dxil.dll")?;
    let mut validator = Validator::load(Some(&sdk))?;
    let mut files = fs::read_dir(dir)?
        .map(|entry| entry.map(|e| e.path()))
        .collect::<Result<Vec<PathBuf>, _>>()?;
    files.retain(|p| {
        p.extension()
            .is_some_and(|ext| ext.eq_ignore_ascii_case("dxil"))
    });
    if files.is_empty() {
        return Err("no DXIL shaders found".into());
    }
    files.sort();
    let mut failed = 0;
    for file in &files {
        let mut bytes = fs::read(file)?;
        if let Err(error) = validator.validate(&mut bytes) {
            eprintln!("{} failed validation: {error}", file.display());
            failed += 1;
        }
    }
    println!(
        "Checked {} shaders with {}. Failures {failed}",
        files.len(),
        sdk.display()
    );
    if failed > 0 {
        return Err("shader validation failed".into());
    }
    Ok(())
}
