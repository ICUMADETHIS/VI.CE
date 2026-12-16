//! Native, launch-scoped scene choices. Resolve through the title's definitions
//! so a build with different choices cannot receive an unrecognised value.
use super::{Setting, parse};
use std::sync::OnceLock;

#[derive(Default)]
struct World {
    cinema: bool,
    light: bool,
    water: bool,
    terrain: bool,
    materials: bool,
    air: bool,
}

impl World {
    fn new(layers: &str, cinema: bool) -> Self {
        let has = |key| layers.split(',').any(|v| v == key);
        Self {
            cinema,
            light: has("light"),
            water: has("water"),
            terrain: has("terrain"),
            materials: has("materials"),
            air: has("air"),
        }
    }

    fn setting(&self, s: &Setting) -> Option<(String, f64)> {
        let high = if self.cinema { "high" } else { "medium" };
        let fine = if self.cinema { "ultra" } else { "high" };
        let name = match s.key {
            "lighting_quality" | "reflection_quality" if self.light => fine,
            "global_illumination_quality" | "directional_shadow_quality"
            | "mirror_quality" | "shadow_soft_shadows" if self.light => high,
            // The high local shadow path can flicker on NVIDIA.
            "local_shadow_quality" if self.light => "medium",
            "shadow_long_shadows" if self.light => "on",
            "water_quality" | "water_lighting_quality" if self.water => fine,
            "water_simulation_quality" | "water_surface_wave_sim_quality"
            | "water_tessellation_quality" if self.water => high,
            "water_reflection_ssr" if self.water => "on",
            "tree_quality" | "imposter_quality" if self.terrain => fine,
            "shadow_grass_shadows" if self.terrain => high,
            "grass_lod" if self.terrain => if self.cinema { "1.5" } else { "1" },
            "tree_tessellation_enabled" if self.terrain && self.cinema => "on",
            "texture_quality" | "texture_streaming_quality" | "ped_max_texture_quality"
            | "ped_prop_max_texture_quality" | "vehicle_max_texture_quality" if self.materials => "ultra",
            "tex_lod_scale_buildings" | "tex_lod_scale_objects" | "tex_lod_scale_hd"
                if self.materials => if self.cinema { "2" } else { "1.5" },
            "pom_quality" | "decal_quality" | "subsurface_scatter_quality"
            | "alpha_transmission" if self.materials => high,
            "timecycle_quality" if self.air => fine,
            "volumetrics_quality" | "volumetrics_lighting_quality"
            | "particle_quality" if self.air => high,
            _ => return None,
        };
        let i = parse(s, name)??;
        Some((name.into(), s.choices[i].value))
    }
}

pub(super) fn value(s: &Setting) -> Option<(String, f64)> {
    static WORLD: OnceLock<World> = OnceLock::new();
    WORLD.get_or_init(|| {
        let layers = std::env::var("NED_WORLD_LAYERS").unwrap_or_default();
        let cinema = std::env::var("NED_WORLD_QUALITY").as_deref() == Ok("cinematic");
        if !layers.is_empty() {
            tracing::info!(%layers, cinema, "NED Vision native scene layers");
        }
        World::new(&layers, cinema)
    }).setting(s)
}

#[cfg(test)]
mod tests {
    use super::*;
    use super::super::SETTINGS;

    #[test]
    fn independent_layers_never_touch_display_timing_or_rt_switches() {
        for cinema in [false, true] {
            let mut selected = std::collections::HashSet::new();
            for (layer, expected) in [("light", 8), ("water", 6), ("terrain", if cinema { 5 } else { 4 }),
                                      ("materials", 12), ("air", 4), ("", 0)] {
                let world = World::new(layer, cinema);
                let mut count = 0;
                for s in SETTINGS {
                    if let Some((_, value)) = world.setting(s) {
                        assert!(s.env.is_none() && s.target.in_block() && value.is_finite(), "{}", s.key);
                        assert!(!s.key.starts_with("rt_") && selected.insert(s.key));
                        count += 1;
                    }
                }
                assert_eq!(count, expected, "{layer}");
            }
        }
    }
}
