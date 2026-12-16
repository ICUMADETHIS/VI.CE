//! Launch-scoped DDS overlays for complete, single-slice streamed BC levels.
//! No file IO on the reader thread. Original title bytes stay untouched.
use larp_formats::texture::Layout;
use std::{
    collections::{HashMap, HashSet},
    fs,
    io::Write,
    path::PathBuf,
    sync::{
        OnceLock,
        atomic::{AtomicBool, Ordering::Relaxed},
        mpsc::{SyncSender, sync_channel},
    },
};

const LIMIT: usize = 256 << 20;
const HEADER: usize = 148;
type Key = [u8; 32];
struct Capture {
    key: Key,
    layout: Layout,
    level: u32,
    format: u32,
    bytes: Vec<u8>,
}
enum Pack {
    Capture(SyncSender<Capture>),
    Apply(HashMap<Key, Vec<u8>>),
}
static MODE: OnceLock<Pack> = OnceLock::new();
static FULL: AtomicBool = AtomicBool::new(false);
static HIT: AtomicBool = AtomicBool::new(false);

fn block(format: u32) -> Option<usize> {
    match format {
        70..=72 => Some(8),
        76..=78 | 97..=99 => Some(16),
        _ => None,
    }
}
fn header(w: u32, h: u32, fmt: u32) -> Option<[u8; HEADER]> {
    if ![w, h]
        .iter()
        .all(|x| x.is_power_of_two() && (256..=2048).contains(x))
    {
        return None;
    }
    let size = w * h / 16 * block(fmt)? as u32;
    let mut b = [0u8; HEADER];
    for (i, v) in [
        (0, 0x20534444u32),
        (1, 124),
        (2, 0x81007),
        (3, h),
        (4, w),
        (5, size),
        (7, 1),
        (19, 32),
        (20, 4),
        (21, 0x30315844),
        (27, 0x1000),
        (32, fmt),
        (33, 3),
        (35, 1),
    ] {
        b[i * 4..i * 4 + 4].copy_from_slice(&v.to_le_bytes());
    }
    Some(b)
}
fn valid(b: &[u8]) -> bool {
    if b.len() < HEADER {
        return false;
    }
    let word = |i: usize| u32::from_le_bytes(b[i * 4..i * 4 + 4].try_into().unwrap());
    header(word(4), word(3), word(32))
        .is_some_and(|h| b.starts_with(&h) && b.len() == HEADER + word(5) as usize)
}
fn capture(dir: PathBuf, rx: std::sync::mpsc::Receiver<Capture>) {
    let mut seen = HashSet::new();
    let mut used = 0;
    for mut c in rx {
        if !seen.insert(c.key) {
            continue;
        }
        let file = dir.join(format!("{}.dds", blake3::Hash::from_bytes(c.key).to_hex()));
        if file.exists() {
            continue;
        }
        let m = &c.layout.mips[c.level as usize];
        let pitch = m.width as usize * c.layout.desc.element_bytes as usize;
        let size = pitch * m.height as usize;
        let Some(head) = header(m.width * 4, m.height * 4, c.format) else {
            continue;
        };
        if used + size > LIMIT {
            FULL.store(true, Relaxed);
            break;
        }
        let mut buf = vec![0; size];
        c.layout.slices = 1;
        c.layout.size = c.bytes.len() as u64;
        c.layout.slice_size = c.layout.size;
        c.layout.mips[c.level as usize].offset = 0;
        if c.layout
            .detile(&c.bytes, c.level, 0, &mut buf, pitch, size)
            .is_err()
        {
            continue;
        }
        let tmp = file.with_extension("part");
        let result = (|| -> std::io::Result<()> {
            let mut f = fs::File::create_new(&tmp)?;
            f.write_all(&head)?;
            f.write_all(&buf)?;
            drop(f);
            fs::rename(&tmp, &file)
        })();
        if let Err(error) = result {
            tracing::warn!(%error,"NED capture stopped");
            break;
        }
        used += size;
        if used == size {
            tracing::info!("NED captured first DDS texture")
        }
    }
}
pub fn init() {
    let Ok(mode) = std::env::var("NED_PACK") else {
        return;
    };
    let Some(cache) = std::env::var_os("LARP_CACHE_DIR") else {
        return;
    };
    let root = PathBuf::from(cache).join("NED-HD");
    match mode.as_str() {
        "capture" => {
            let dir = root.join("Original");
            if fs::create_dir_all(&dir).is_err() {
                tracing::warn!("NED capture folder unavailable");
                return;
            }
            let (tx, rx) = sync_channel(3);
            if std::thread::Builder::new()
                .name("ned-dds".into())
                .spawn(move || capture(dir, rx))
                .is_ok()
            {
                let _ = MODE.set(Pack::Capture(tx));
                tracing::info!("NED texture capture armed");
            }
        }
        "apply" => {
            let mut map = HashMap::new();
            let mut used = 0usize;
            for entry in fs::read_dir(root.join("Pack"))
                .into_iter()
                .flatten()
                .flatten()
            {
                let path = entry.path();
                if path.extension().and_then(|s| s.to_str()) != Some("dds") {
                    continue;
                }
                let Ok(key) =
                    blake3::Hash::from_hex(path.file_stem().unwrap().to_string_lossy().as_bytes())
                else {
                    continue;
                };
                let Ok(meta) = entry.metadata() else { continue };
                if !meta.is_file()
                    || meta.len() > (4 << 20) + HEADER as u64
                    || used + meta.len() as usize > LIMIT + HEADER * 4096
                {
                    continue;
                }
                let Ok(bytes) = fs::read(path) else { continue };
                if valid(&bytes) && used + bytes.len() - HEADER <= LIMIT {
                    used += bytes.len() - HEADER;
                    map.insert(*key.as_bytes(), bytes);
                }
            }
            tracing::info!(textures = map.len(), used, "NED DDS overlays loaded");
            if !map.is_empty() {
                let _ = MODE.set(Pack::Apply(map));
            }
        }
        _ => (),
    }
}

pub(super) fn lookup(
    layout: &Layout,
    level: u32,
    offset: u64,
    bytes: &[u8],
    format: u32,
    rows: u32,
    row_bytes: u64,
) -> Option<&'static [u8]> {
    let pack = MODE.get()?;
    let m = layout.mips.get(level as usize)?;
    let d = &layout.desc;
    if FULL.load(Relaxed)
        || d.depth != 1
        || layout.slices != 1
        || d.samples != 1
        || d.block != 4
        || layout.thick
        || d.dimension != larp_formats::texture::Dimension::Tex2d
        || m.tail.is_some()
        || m.height != rows
        || block(format)? != d.element_bytes as usize
        || row_bytes != m.width as u64 * d.element_bytes as u64
    {
        return None;
    }
    let head = header(m.width * 4, m.height * 4, format)?;
    let (a, b) = super::place(layout, level, 0);
    let src = bytes.get(a.checked_sub(offset)? as usize..b.checked_sub(offset)? as usize)?;
    if src.len() > 8 << 20 {
        return None;
    }
    let key = *blake3::Hasher::new()
        .update(&head)
        .update(src)
        .finalize()
        .as_bytes();
    match pack {
        Pack::Capture(tx) => {
            let _ = tx.try_send(Capture {
                key,
                layout: layout.clone(),
                level,
                format,
                bytes: src.to_vec(),
            });
            None
        }
        Pack::Apply(map) => {
            let data = map.get(&key)?;
            if !data.starts_with(&head) {
                return None;
            }
            if !HIT.swap(true, Relaxed) {
                tracing::info!("NED applied first DDS texture")
            }
            Some(&data[HEADER..])
        }
    }
}
#[test]
fn checks_dimensions_format_and_exact_payload() {
    for fmt in [70, 71, 72, 76, 77, 78, 97, 98, 99] {
        let mut file = header(256, 512, fmt).unwrap().to_vec();
        assert!(!valid(&file));
        file.resize(HEADER + 256 * 512 / 16 * block(fmt).unwrap(), 0);
        assert!(valid(&file));
        file.push(0);
        assert!(!valid(&file));
        file[0] = 0;
        assert!(!valid(&file[..file.len() - 1]));
    }
    assert!(header(256, 256, 83).is_none());
    assert!(header(4096, 4096, 71).is_none());
}
