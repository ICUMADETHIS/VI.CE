# VI.CE 0.1.1 integration

This Windows candidate is based on VODKA v0.7.7 (6a4f304a). The active launcher is Launcher/vice. Renderer/launcher is the upstream reference UI. No gameplay, performance, regression or automated tests were run for this candidate.

| Upstream PR | Source revision | Integration |
| --- | --- | --- |
| [#3792](https://github.com/skuza-oss/vodka/pull/3792) | 1685c56b5fec | 12 GiB DXGI budget cutoff and gradual texture thinning. Combined with the tighter card policy in 3775. |
| [#3791](https://github.com/skuza-oss/vodka/pull/3791) | 9e19509d9267 | Optional read queue priority under Advanced. Off preserves normal ordering. |
| [#3775](https://github.com/skuza-oss/vodka/pull/3775) | 42b01fe5ddbc | Copy admission reserve, over-budget texture behaviour and NVIDIA queue fixes. Some workarounds are specific to Wine. |
| [#3758](https://github.com/skuza-oss/vodka/pull/3758) | f953df9f783d | Tight buffer alignment when supported by the card and driver. |
| [#3802](https://github.com/skuza-oss/vodka/pull/3802) | eb0284bc7f31 | Guarded expansion to 60,000 records for recognised builds. |
| [#3801](https://github.com/skuza-oss/vodka/pull/3801) | 2a9a1868ebf7 | Bounced-light history shader for camera motion. Included in the pinned local shader pack. |
| [#3788](https://github.com/skuza-oss/vodka/pull/3788) | 03839e211909 | Experimental NTC code and helper sources. Standard release builds exclude it. NED pack overrides precede NTC. |
| [#3794](https://github.com/skuza-oss/vodka/pull/3794) | d2a44484b3ce | Full reflection grid for Medium and High GI via reflection_resolution. Auto by default. |
| [#3714](https://github.com/skuza-oss/vodka/pull/3714) | a55105dd1698 | Pause launcher animations when gameplay is active and the launcher loses focus. |
| [#3777](https://github.com/skuza-oss/vodka/pull/3777) | e2bb41792449 | Shader pack correction in the upstream UI. VI.CE separately pins its own 183 compiled files, including 3801. |

## Differences from 0.1.0

VODKA 0.7.7 now owns descriptor reuse, command submission and buffer allocation. The previous experimental ReBAR direct mapping, separate asynchronous RT build queue, descriptor batch and submission index paths are retired in this branch. Early submission uses the upstream send-as-prepared option. VI.CE retains local shadow isolation, real-frame pacing, NED lighting and texture overrides, startup pipeline prediction and custom overlays.

The new cache uses verified profiles only on a matching translator and configuration. Custom configurations fall back to source-based keys. Expect initial shader preparation. The supplied build has no gameplay-trained PGO data. See [build instructions](Launcher/vice/BUILD.md). Upstream benchmark results do not establish performance on this branch.
