> **VI.CE 0.1.1 test branch** — [Integration notes](INTEGRATION-0.1.1.md). This build has not been playtested.




<img width="440" height="141" alt="download" src="https://github.com/user-attachments/assets/e281cc99-8368-4486-935e-c3aaa3994b6f" />




**No game files are bundled with this launcher.** You need your own installed copy of the game.

https://ko-fi.com/icu92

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

## Source code

This repository contains source code. The steps above apply to a built Windows package.

- [Launcher](Launcher/vice) contains the VI.CE desktop interface and playtime counter.
- [Renderer](Renderer) contains the game runtime and in-game displays.
- [Build notes](Launcher/vice/BUILD.md) describe the Windows build requirements.
