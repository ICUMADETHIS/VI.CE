# Build and notices


See LICENSE.txt, Notices and Source. Extract the two source archives into separate folders. With the Rust MSVC toolchains specified by the source trees and Visual Studio C++ build tools installed, build the renderer with cargo build --release --locked --target x86_64-pc-windows-msvc -p larp and RUSTFLAGS set to -C target-cpu=x86-64-v3. Build the launcher from vice/src-tauri with cargo build --release --locked. The packaging script accepts the renderer root, the runtime donor folder with the matching shader manifest, and the ReShade notice. The renderer build output is named vodka.exe before packaging.

This is an unsigned candidate for validation. Do not publish it until the included artwork and component redistribution permissions have been confirmed.
