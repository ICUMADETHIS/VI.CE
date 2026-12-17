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

## Second local performance revision

| Upstream PR | Source revision | Integration |
| --- | --- | --- |
| [#2796](https://github.com/skuza-oss/vodka/pull/2796) | 192830104c60 | Block texture reads by address so unrelated work can continue. Split larger warm memory blocks and return uncommitted halves to the allocator. |
| [#3633](https://github.com/skuza-oss/vodka/pull/3633) | d589d6f2a6b4 | Automatic translation pool capped at six on larger CPUs. Explicit thread counts still take precedence. |
| [#3822](https://github.com/skuza-oss/vodka/pull/3822) | e5fc4fba8f86 | Optional 1080p HUD targets on shared-pool cards with a display up to 1080p. Disabled by default. |
| [#3819](https://github.com/skuza-oss/vodka/pull/3819) | ab7b0fcdb4db | Optional 1024, 2048 and 4096 pixel caps or Auto by VRAM budget. Default remains full. |
| [#3351](https://github.com/skuza-oss/vodka/pull/3351) | 7728860a2c2a | Include requested frame generation in copy admission. Preserve existing compaction policy and 12 GiB threshold. |
| [#3863](https://github.com/skuza-oss/vodka/pull/3863) | 8f6706463967 | Bound local BLAS rebuild scratch, retain resource ownership for barriers and combine six updated shadow shaders with the existing bounce pass. |
| [#3859](https://github.com/skuza-oss/vodka/pull/3859) | 729686cf35ac | Split long device loss diagnostics, reject unsupported linear MSAA and avoid redundant mip layout work. Calculate deferred NTC offsets only for misses. |
| [#3861](https://github.com/skuza-oss/vodka/pull/3861) | 1990e632c598 | Allow aged burst reads to reach normal priority on eligible CPUs. No change when the scheduler has zero burst workers. |
| [#3816](https://github.com/skuza-oss/vodka/pull/3816) | 67775bd2adc9 | Resolve junctions to find relocated NVIDIA driver caches. |

Compiled locally only. No performance figures are available for this revision.

## Differences from 0.1.0

VODKA 0.7.7 now owns descriptor reuse, command submission and buffer allocation. The previous experimental ReBAR direct mapping, separate asynchronous RT build queue, descriptor batch and submission index paths are retired in this branch. Early submission uses the upstream send-as-prepared option. VI.CE retains local shadow isolation, real-frame pacing, NED lighting and texture overrides, startup pipeline prediction and custom overlays.

The new cache uses verified profiles only on a matching translator and configuration. Custom configurations fall back to source-based keys. Expect initial shader preparation. The supplied build has no gameplay-trained PGO data. See [build instructions](Launcher/vice/BUILD.md). Upstream benchmark results do not establish performance on this branch.
