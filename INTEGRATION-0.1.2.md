# VI.CE 0.1.2 integration

VI.CE 0.1.2 incorporates VODKA main at `e71f45a` (0.9.0). The previous documented renderer baseline was `6a4f304a` (0.7.7). The renderer is maintained in the `Renderer` subtree, and `Launcher/vice` remains the active Windows launcher. The source history records both the imported renderer baseline and the upstream merge. The 0.1.1 source remains on `dev-test`.

## Upgrade

- Includes upstream GPU memory management, command submission, frame generation, texture and reflection settings, shader translation, input and stability fixes through 0.9.0.
- Retains NED launch profiles and session-only settings edits, the coast/storm weather options, streamed DDS capture/apply, the local shader sampling and ray-hit reductions where compatible, texture size caps and confirmed DLSS 2× base-frame pacing.
- Synchronizes the launcher's settings catalogue with the renderer. The previous `reflection_resolution = full` setting maps to `full_reflections = on` until the new setting is explicitly chosen. The old read-priority choices map to the upstream polled-barrier scheduling switch.
- Uses the upgraded upstream F9 and F10 panels with VI.CE branding. Full-detail reflections, texture sharpness and anisotropic filtering are available through the new renderer definitions.
- Retires the 0.1.1 NTC experiment, HUD target reduction, local shadow target redirection, experimental tight alignment and RT build switches for this candidate. The new renderer uses upstream's implementations in substantially refactored areas. Older independent tuning experiments and their original source are available on `dev-test`.
- Pins the 183 compiled replacement files, including the separate Blackwell shader variant, in the 0.1.2 launcher and portable packaging script.

## Verification

The renderer and launcher pass Windows `cargo check` and release builds. The runtime reports `vodka 0.9.0` and the launcher executable reports product version `0.1.2`. Shader compilation, manifest generation and validation of all 183 staged files succeeded. Eight launcher settings tests and 17 settings catalogue tests passed, including legacy reflection setting migration. The launcher catalogue, profile, colour, history, and four graphics-preset mappings pass their JavaScript checks. A clean portable package was staged locally with the installed DLSS, FSR and Streamline DLLs verified against the 0.9.0 upstream hashes. No game was launched and no gameplay or performance results are available for this candidate.

See [the 0.1.1 integration notes](INTEGRATION-0.1.1.md) for the earlier patch history and [build instructions](Launcher/vice/BUILD.md) for the Windows build.

## Published release

[VI.CE 0.1.2](https://github.com/ICUMADETHIS/VI.CE/releases/tag/v0.1.2) includes the Windows portable ZIP, matching renderer and launcher source archives, license notices and a SHA-256 checksum. The GitHub release also contains the versioned patch notes. The runtime and launcher binaries were verified against the packaged shader manifest.
