# VI.CE 0.1.2

**No game files are bundled with this launcher.** You need your own installed copy of the game.

## 0.1.2 patch notes

This update includes major rendering, streaming and frame timing improvements.

### New

- Upgraded F9 performance display and F10 settings panels.
- Texture sharpness, 16× anisotropic filtering and full-detail reflections.
- Live DLSS 5 Neural Rendering controls on supported hardware.

### Improvements

- Adaptive frame pacing and improved Frame Generation timing.
- Updated GPU memory management, texture streaming and command submission.
- Reduced disk-cache churn during gameplay and improved shader handling.

### Fixes

- Lighting and reflection corrections for headlights, local shadows and water.
- Upstream fixes for mouse input after an overlay closes and invalid key-binding entries.
- GPU resource lifetime and Ray Reconstruction stability fixes.

### VI.CE changes

- NED Vision profiles, streamed texture packs and optional texture size caps are retained.
- Read priority now uses the upgraded DirectStorage scheduling policy and is off by default.
- The older neural texture experiment, HUD reduction and experimental ray-tracing switches are retired in this build.

### First launch

Allow extra time for shader preparation. Full-detail reflections require a restart and can increase GPU load. This candidate has passed build checks and awaits gameplay testing.

## Getting started

1. Extract the entire ZIP to a folder you can write to.
2. Open **VI.CE.exe** and choose your game folder if prompted.
3. Open **Settings → Simple**, choose a graphics preset and select **Apply changes**.
4. Press **Play**.

Use **Advanced** to fine-tune graphics or change the game folder under **Launcher**.

## In game

- **F9** toggles the performance display.
- **F10** opens the in-game settings.

Total playtime adds up across sessions, including loading and paused time. Back up the **data** folder to keep your saves and playtime when moving to another installation.
