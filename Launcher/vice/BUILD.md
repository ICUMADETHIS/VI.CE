# Build VI.CE 0.1.1 for Windows

Use the Rust MSVC toolchains pinned by the source trees, Visual Studio C++ build tools and DXC. Run `./Build-Renderer.ps1` from the repository root. Alternatively run `cargo build --release --locked --target x86_64-pc-windows-msvc -p larp` in Renderer with RUSTFLAGS set to `-Ctarget-cpu=x86-64-v3`. The renderer output is named vodka.exe before staging.

Build the launcher in Launcher/vice/src-tauri with `cargo build --release --locked`. The portable package pins 183 renderer outputs in shaders-077.sha256. The DXC version can affect the bytes. Investigate a mismatch before changing the manifest.

From the repository root, run `python Launcher/vice/package_release.py OUTPUT Renderer --runtime DONOR --license RESHADE_NOTICE` with a new output path and a local runtime donor. The donor provides SDL3, the DirectX runtime, ReShade and notices. Shader binaries come from Renderer/target/shader-replace. Run archive mode only from a committed checkout in the monorepo. Optional vendor runtimes, user configuration, saves and game files are excluded.

## Updating the local test install

After any shader change, update the pinned hashes for the changed outputs and rebuild the launcher. It embeds the full manifest in the executable. Stage the rebuilt VI.CE.exe together with both runtime copies and the matching shader pack. Close the launcher before replacing files. Keep the install's settings, data and caches in place.

## Optional profile-guided build

Use `./Build-Renderer.ps1 -Mode Instrument` to build a separate instrumented runtime under Renderer/target/instrumented. The script never starts the game. Use a separate local copy with this runtime in both bin and Colour for manual profile collection. Merge representative profiles from Renderer/target/pgo with llvm-profdata from the matching Rust LLVM tools. Run `./Build-Renderer.ps1 -Mode Optimise -Profile ABSOLUTE_PATH_TO_PROFDATA` and restage both runtime copies. Use a profile from this exact source revision.

## Optional neural textures

Standard builds use native textures. The optional `-Ntc` build requires VODKA_NTC_SDK_INCLUDE and the separate runtime described in Renderer/docs/texture-ntc-experiment.md. Only after installing that build and its dependencies, place an empty ntc-enabled file beside each enabled ViceRuntime.exe. The VI.CE switch is under Advanced. The experimental path uses four conversion workers, a six-minute startup limit and a 75% GPU threshold. External tools are not included.

This candidate is unsigned. Confirm artwork and component redistribution permissions before publishing.
