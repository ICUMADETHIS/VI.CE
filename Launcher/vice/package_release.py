"""Build a fresh portable candidate from allowlisted files only."""
import argparse
import hashlib
import shutil
import subprocess
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

HERE = Path(__file__).resolve().parent


def build(dest, installed, renderer, license_path):
    launcher = HERE / 'src-tauri/target/release/vice-launcher.exe'
    manifest = (HERE / 'src-tauri/shaders-090.sha256').read_bytes()
    # main.rs embeds the entire manifest with include_str!. A stale executable
    # will reject even a correctly packaged shader pack on the first launch.
    if not manifest.strip() or manifest not in launcher.read_bytes():
        raise ValueError("Rebuild vice-launcher with the current shader manifest before packaging.")
    dest.mkdir(parents=True, exist_ok=False)
    def put(src, name):
        out = dest / name
        out.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(src, out)
    put(launcher, 'VI.CE.exe')
    (dest/'VI.CE.portable').write_text('0.1.2\n')
    put(HERE/'RELEASE.md', 'Readme.md')
    put(HERE/'BUILD.md', 'Notices/Build.md')
    put(renderer/'LICENSE','LICENSE.txt')
    put(license_path,'Notices/ReShade-LICENSE.txt')
    def notice(original, name):
        source = installed / original
        put(source if source.is_file() else installed/'Notices'/name, 'Notices/'+name)
    notice('bin/sdl3-license.txt', 'SDL3.txt')
    notice('bin/D3D12/LICENSE.txt', 'DirectX.txt')
    for file in ('D3D12MA-LICENSE.txt','D3D12MA-NOTICES.txt','VI-Ultrawide-CREDITS.txt'):
        notice('bin/licenses/'+file, file)
    for root in ['Colour','bin']:
        put(renderer/'target/x86_64-pc-windows-msvc/release/vodka.exe',root+'/ViceRuntime.exe')
        for name in ['SDL3.dll','D3D12/D3D12Core.dll']:
            put(installed/'bin'/name,root+'/'+name)
    put(installed/'Colour/dxgi.dll','Colour/dxgi.dll')
    for pattern in ['ReShade.ini','Shaders/Vice.fx','Presets/*.ini']:
        for path in (HERE/'effects').glob(pattern):
            put(path, Path('Colour')/path.relative_to(HERE/'effects'))
    put(HERE/'release-bindings.ini','bin/bindings.ini')
    for line in manifest.decode('utf-8').splitlines():
        expected,name=line.split('  ',1)
        src=renderer/'target/shader-replace'/name
        if hashlib.sha256(src.read_bytes()).hexdigest()!=expected:
            raise ValueError(f"Renderer shader differs from the pinned manifest: {name}")
        put(src,'bin/shader-replace/'+name)
    for directory in ['data','cache','logs']:
        (dest/directory).mkdir()
    (dest/'Notices/Upstream.txt').write_text(
        "VI.CE 0.1.2 includes modified VODKA 0.9.0 by skuza and contributors.\n"
        "https://github.com/skuza-oss/vodka\nGNU GPL v3. See LICENSE.txt and corresponding source.\n"
        "Changes include the launcher interface, packaging, rendering, overlays and NED Vision.\n"
        "ReShade by Patrick Mours and contributors. https://github.com/crosire/reshade\n"
        "The game and its marks belong to their respective owners. This is an independent project.\n",
        encoding='utf8')


def archive(dest, renderer):
    # Each source tree is a subdirectory of the VI.CE Git repository.
    # Separate source archives keep personal saves, caches and old test builds out.
    repo = HERE.parent.parent
    for root, name, paths in [(renderer,'Renderer',[]),(HERE.parent,'Launcher',
            ['vice/ui','vice/src-tauri','vice/effects','vice/RELEASE.md','vice/BUILD.md','vice/release-bindings.ini',
             'vice/package_release.py','vice/graphics.test.cjs','vice/settings.test.cjs',
             'vice/colour.test.cjs','vice/modes.test.cjs','crates/larp-game','crates/larp-gpu/src/retired_shaders.rs','crates/larp-hle/src/modules/xgamesave/layout.rs',
             'shaders/replace','LICENSE'])]:
        path=dest/'Source'/(name+'.zip')
        path.parent.mkdir(exist_ok=True)
        tree = root.relative_to(repo).as_posix()
        subprocess.run(['git','archive','--format=zip','--output',str(path),'HEAD:'+tree,*paths],cwd=repo,check=True)
    files=sorted(p for p in dest.rglob('*') if p.is_file())
    for f in files:
        rel=f.relative_to(dest)
        assert rel.parts[0] not in ('data','webview','cache','logs','StoryCash','Backups')
        assert f.name!='launcher-config.json' and f.suffix.lower() not in ('.log','.pdb','.asi')
    sums=dest/'SHA256SUMS.txt'
    sums.write_text(''.join(hashlib.sha256(p.read_bytes()).hexdigest()+'  '+p.relative_to(dest).as_posix()+'\n' for p in files))
    output=dest.parent/'VI.CE-0.1.2.zip'
    with ZipFile(output,'x',ZIP_DEFLATED,compresslevel=6) as z:
        for file in files+[sums]:
            z.write(file,Path('VI.CE')/file.relative_to(dest))
    with ZipFile(output) as z:
        assert z.testzip() is None
    print(output,output.stat().st_size,hashlib.sha256(output.read_bytes()).hexdigest())


if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('output',type=Path)
    p.add_argument('renderer',type=Path)
    p.add_argument('--runtime',type=Path)
    p.add_argument('--license',type=Path)
    p.add_argument('--archive',action='store_true')
    args=p.parse_args()
    if args.archive:
        archive(args.output.resolve(),args.renderer.resolve())
    else:
        build(args.output.resolve(),args.runtime.resolve(),args.renderer.resolve(),args.license.resolve())
