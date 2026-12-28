# Cascivo Mono objective benchmark

Font commit: `de4fd7a9afbe32fba53e6d00769ff39168b3f669`. Benchmark format: v1.

This is a measurement report, not a claim that every font is better at everything. All six categories have equal weight. Each metric is converted to a pairwise win rate (win 1, tie 0.5, loss 0); category and overall scores are unweighted means. Raw values remain below so the composite cannot conceal a loss. Missing values lose to present values.

## Reproduce

```sh
python3 -m pip install -r fonts/cascivo-sans/requirements.txt
python3 fonts/cascivo-mono/src/benchmark.py --refs /tmp/refs --nerd-font /tmp/nerdfont/JetBrainsMonoNerdFont-Regular.ttf
python3 -m unittest discover -s fonts/cascivo-mono/src -p "test_benchmark.py"
```

The external reference files and their SHA256 hashes are recorded below and in `benchmark.json`. The shared web-efficiency subset is the intersection of the six cmaps within the declared web ranges; every font is instanced at Regular before identical WOFF2 compression with timestamps normalized to the repository’s fixed `SOURCE_DATE_EPOCH`. Box seam error measures gaps only; intentional overshoot is reported separately and is not penalized. The operator probe scores both default-feature safety and safety with `calt`, `liga`, `dlig`, `rlig`, `ss03` and `ss04` enabled for every font; default activity and one-glyph-per-character counts are unscored context.

## Sources

| Font                    | Version                                                     | Source file                                                    | SHA256                                                             |
| ----------------------- | ----------------------------------------------------------- | -------------------------------------------------------------- | ------------------------------------------------------------------ |
| Cascivo Mono            | Version 0.6.1                                               | `fonts/cascivo-mono/fonts/CascivoMono[opsz,wght].ttf`          | `dcf837b1c2f978ba60cae74b67373039be54e3b9b78747ca365c7f86a0205e55` |
| Cascivo Mono            | Version 0.6.1                                               | `fonts/cascivo-mono/fonts/CascivoMono-Italic[opsz,wght].ttf`   | `1d14feebe08b5ad148ccc29d1f1b828711ec02e04624dd9fe0866c078b006001` |
| JetBrains Mono          | Version 2.304                                               | `refs/jetbrains/fonts/variable/JetBrainsMono[wght].ttf`        | `662a196d58f1183bf2d77428b6d5283fe3f45161ab021bea4036bc98e5cac016` |
| JetBrains Mono          | Version 2.304                                               | `refs/jetbrains/fonts/variable/JetBrainsMono-Italic[wght].ttf` | `f115aaa12113718c02ce72864fe6823b87241bc23d3e44cf1220155f861063f2` |
| Fira Code               | Version 6.002                                               | `refs/fira/variable_ttf/FiraCode-VF.ttf`                       | `04149681350f161aca538858b88d17443c586cacca83c165939a13423fe91a26` |
| Geist Mono              | Version 1.701                                               | `refs/GeistMono-VF.ttf`                                        | `d00e590b8eb3a59acc329b2d044fd143ae935090b7da33199ebee27cc7de8196` |
| Geist Mono              | Version 1.701                                               | `refs/GeistMono-Italic-VF.ttf`                                 | `70c15be47d55f637197f7e38570dbca16b35777ea647dc3598f61bf3961d2b0d` |
| IBM Plex Mono           | Version 2.3                                                 | `refs/IBMPlexMono-Regular.ttf`                                 | `6a3412f058c7d8dfd9170c41e85ade48e5156ecb89356110ca57a0a27734af46` |
| IBM Plex Mono           | Version 2.3                                                 | `refs/IBMPlexMono-Italic.ttf`                                  | `3362fc791b0652193328b862c1c5f23a789bc7288b1617fa63302f88689a2a34` |
| IBM Plex Mono           | Version 2.3                                                 | `refs/IBMPlexMono-Bold.ttf`                                    | `ac27abd6450a64dd94467580a02fe6235156d5b92f2926ebbc8e7489df64e0be` |
| IBM Plex Mono           | Version 2.3                                                 | `refs/IBMPlexMono-BoldItalic.ttf`                              | `af4e05a761e98c1adf064c48a6352c9bec1a6ad70982cd2a544149323391f98e` |
| Cascadia Code           | Version 2407.024                                            | `refs/cascadia/ttf/CascadiaCode.ttf`                           | `54eae6e26961e980eb3e1ec4ee30f6d3ba7a932a2028832baceb91cc65844a65` |
| Cascadia Code           | Version 2407.024                                            | `refs/cascadia/ttf/CascadiaCodeItalic.ttf`                     | `48e64f8d82acd86956df5f33076966eacf4d9c3ea620c9d88231fa94da117f2c` |
| Nerd Fonts verification | Version 2.304; ttfautohint (v1.8.4.7-5d5b);Nerd Fonts 3.3.0 | `nerdfont/JetBrainsMonoNerdFont-Regular.ttf`                   | `c8af9dfd91f01293a7e0fa6f3481c2827042c853d2d5a71dbf5f012fdee6925f` |

### Provenance

- [JetBrains Mono v2.304](https://github.com/JetBrains/JetBrainsMono/releases/tag/v2.304)
- [Fira Code 6.2](https://github.com/tonsky/FiraCode/releases/tag/6.2)
- [Cascadia Code v2407.24](https://github.com/microsoft/cascadia-code/releases/tag/v2407.24)
- [Nerd Fonts v3.3.0](https://github.com/ryanoasis/nerd-fonts/releases/tag/v3.3.0)
- [Google Fonts pinned commit d50d12f](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317) for Geist Mono and IBM Plex Mono

## Raw measurements

### Coverage

| Metric                  | Direction | Cascivo Mono | JetBrains Mono | Fira Code | Geist Mono | IBM Plex Mono | Cascadia Code |
| ----------------------- | --------- | ------------ | -------------- | --------- | ---------- | ------------- | ------------- |
| Terminal charset recall | higher    | 0.5414       | 0.5995         | 0.6972    | 0.4539     | 0.4921        | 0.5222        |
| Nerd Fonts PUA mappings | higher    | 113          | 7              | 23        | 0          | 0             | 0             |

#### Terminal range recall (unscored detail)

| Range       | Cascivo Mono | JetBrains Mono | Fira Code | Geist Mono | IBM Plex Mono | Cascadia Code |
| ----------- | ------------ | -------------- | --------- | ---------- | ------------- | ------------- |
| U+0020-007E | 1.0000       | 1.0000         | 1.0000    | 1.0000     | 1.0000        | 1.0000        |
| U+00A0-00FF | 0.9896       | 1.0000         | 1.0000    | 0.9896     | 1.0000        | 1.0000        |
| U+0100-017F | 1.0000       | 0.9844         | 0.9922    | 0.8984     | 1.0000        | 1.0000        |
| U+0370-03FF | 0.5069       | 0.5486         | 0.8403    | 0.0347     | 0.0069        | 0.5347        |
| U+0400-052F | 0.5461       | 0.4013         | 0.9474    | 0.4408     | 0.5526        | 0.4145        |
| U+2000-206F | 0.2500       | 0.2857         | 0.2143    | 0.1786     | 0.1607        | 0.2500        |
| U+20A0-20CF | 0.2500       | 0.1250         | 0.1042    | 0.1250     | 0.3958        | 0.5000        |
| U+2190-21FF | 0.1250       | 0.3125         | 0.2232    | 0.1875     | 0.1964        | 0.0893        |
| U+2200-22FF | 0.0508       | 0.4648         | 0.2812    | 0.0508     | 0.0508        | 0.0781        |
| U+2500-259F | 1.0000       | 1.0000         | 1.0000    | 1.0000     | 1.0000        | 1.0000        |
| U+E0A0-E0A3 | 1.0000       | 0.7500         | 0.7500    | 0.0000     | 0.0000        | 0.0000        |
| U+E0B0-E0B3 | 1.0000       | 1.0000         | 1.0000    | 0.0000     | 0.0000        | 0.0000        |

### Features

| Metric                                          | Direction | Cascivo Mono | JetBrains Mono | Fira Code | Geist Mono | IBM Plex Mono | Cascadia Code |
| ----------------------------------------------- | --------- | ------------ | -------------- | --------- | ---------- | ------------- | ------------- |
| Default-feature advance-safe operator sequences | higher    | 11           | 55             | 59        | 0          | 0             | 60            |
| All-features advance-safe operator sequences    | higher    | 56           | 55             | 60        | 0          | 0             | 60            |
| Relevant OpenType features                      | higher    | 11           | 9              | 11        | 4          | 5             | 4             |
| Variable axes                                   | higher    | 2            | 1              | 1         | 1          | 0             | 1             |
| Italic available                                | higher    | 1            | 1              | 0         | 1          | 1             | 1             |

### Grid

| Metric                        | Direction | Cascivo Mono | JetBrains Mono | Fira Code | Geist Mono | IBM Plex Mono | Cascadia Code |
| ----------------------------- | --------- | ------------ | -------------- | --------- | ---------- | ------------- | ------------- |
| ASCII advance CV              | lower     | 0.0000       | 0.0000         | 0.0000    | 0.0000     | 0.0000        | 0.0000        |
| ASCII cell overflow / em      | lower     | 0.0000       | 0.0241         | 0.0349    | 0.0000     | 0.0030        | 0.0200        |
| Box horizontal gap error / em | lower     | 0.0000       | 0.0000         | 0.0000    | 0.0000     | 0.0000        | 0.0000        |

### Legibility

| Metric                           | Direction | Cascivo Mono | JetBrains Mono | Fira Code | Geist Mono | IBM Plex Mono | Cascadia Code |
| -------------------------------- | --------- | ------------ | -------------- | --------- | ---------- | ------------- | ------------- |
| Confusable-pair pixel difference | higher    | 0.3873       | 0.3248         | 0.3839    | 0.3003     | 0.2862        | 0.3286        |
| 12 px ink retention              | higher    | 1.0050       | 1.0024         | 1.0020    | 1.0021     | 0.9964        | 1.0050        |
| x-height / em                    | higher    | 0.5500       | 0.5500         | 0.5399    | 0.5300     | 0.5160        | 0.5176        |

### Shape

| Metric                                   | Direction | Cascivo Mono | JetBrains Mono | Fira Code | Geist Mono | IBM Plex Mono | Cascadia Code |
| ---------------------------------------- | --------- | ------------ | -------------- | --------- | ---------- | ------------- | ------------- |
| Regular counter openness                 | higher    | 0.6468       | 0.5920         | 0.6308    | 0.5863     | 0.6874        | 0.4567        |
| Bold counter openness                    | higher    | 0.3110       | 0.3253         | 0.2038    | 0.2354     | 0.2379        | 0.2482        |
| Regular ink-density distance from median | lower     | 0.0090       | 0.0084         | 0.0084    | 0.0111     | 0.0118        | 0.0374        |
| Bold ink-density distance from median    | lower     | 0.0354       | 0.0263         | 0.0287    | 0.0069     | 0.0108        | 0.0069        |

### Efficiency

| Metric                             | Direction | Cascivo Mono | JetBrains Mono | Fira Code | Geist Mono | IBM Plex Mono | Cascadia Code |
| ---------------------------------- | --------- | ------------ | -------------- | --------- | ---------- | ------------- | ------------- |
| Shared-charset regular WOFF2 bytes | lower     | 20576        | 31592          | 36584     | 23392      | 27116         | 43660         |

### Additional unscored context

| Measurement                                           | Cascivo Mono | JetBrains Mono | Fira Code | Geist Mono | IBM Plex Mono | Cascadia Code |
| ----------------------------------------------------- | ------------ | -------------- | --------- | ---------- | ------------- | ------------- |
| Mapped characters                                     | 1614         | 1363           | 1586      | 889        | 930           | 2426          |
| Glyphs                                                | 1850         | 1743           | 2030      | 1159       | 1033          | 4319          |
| Layout-active operator sequences (all probes enabled) | 56           | 55             | 60        | 0          | 0             | 60            |
| Default-feature active operator sequences             | 11           | 55             | 59        | 0          | 0             | 60            |
| One-output-glyph-per-input-character sequences        | 56           | 55             | 60        | 0          | 0             | 60            |
| Box horizontal overshoot / em (unscored)              | 0.0400       | 0.0400         | 0.0103    | 0.0100     | 0.0680        | 0.1016        |
| Regular ink density (unscored)                        | 0.2020       | 0.2194         | 0.2026    | 0.2221     | 0.1992        | 0.2484        |
| Bold ink density (unscored)                           | 0.2825       | 0.2916         | 0.3467    | 0.3248     | 0.3287        | 0.3111        |
| Full Regular WOFF2 bytes (unscored)                   | 38332        | 63964          | 76364     | 35708      | 39096         | 135300        |
| Shared subset characters                              | 613          | 613            | 613       | 613        | 613           | 613           |

## Category winners and equal-category score

| Font           | coverage | features | grid  | legibility | shape | efficiency | Equal score |
| -------------- | -------- | -------- | ----- | ---------- | ----- | ---------- | ----------- |
| Cascivo Mono   | 0.800    | 0.700    | 0.633 | 0.900      | 0.550 | 1.000      | **0.764**   |
| JetBrains Mono | 0.700    | 0.540    | 0.400 | 0.633      | 0.675 | 0.400      | **0.558**   |
| Fira Code      | 0.900    | 0.620    | 0.333 | 0.533      | 0.425 | 0.200      | **0.502**   |
| Geist Mono     | 0.100    | 0.280    | 0.633 | 0.333      | 0.425 | 0.800      | **0.429**   |
| IBM Plex Mono  | 0.200    | 0.240    | 0.533 | 0.000      | 0.550 | 0.600      | **0.354**   |
| Cascadia Code  | 0.300    | 0.620    | 0.467 | 0.600      | 0.375 | 0.000      | **0.394**   |

Category winners: **coverage** — Fira Code; **features** — Cascivo Mono; **grid** — Cascivo Mono, Geist Mono; **legibility** — Cascivo Mono; **shape** — JetBrains Mono; **efficiency** — Cascivo Mono.

## Leave-one-category-out sensitivity

| Dropped category | Cascivo Mono | JetBrains Mono | Fira Code | Geist Mono | IBM Plex Mono | Cascadia Code | Winner       |
| ---------------- | ------------ | -------------- | --------- | ---------- | ------------- | ------------- | ------------ |
| coverage         | 0.757        | 0.530          | 0.422     | 0.494      | 0.385         | 0.412         | Cascivo Mono |
| features         | 0.777        | 0.562          | 0.478     | 0.458      | 0.377         | 0.348         | Cascivo Mono |
| grid             | 0.790        | 0.590          | 0.536     | 0.388      | 0.318         | 0.379         | Cascivo Mono |
| legibility       | 0.737        | 0.543          | 0.496     | 0.448      | 0.425         | 0.352         | Cascivo Mono |
| shape            | 0.807        | 0.535          | 0.517     | 0.429      | 0.315         | 0.397         | Cascivo Mono |
| efficiency       | 0.717        | 0.590          | 0.562     | 0.354      | 0.305         | 0.472         | Cascivo Mono |

## Verdict

Cascivo Mono ranks **1 of 6** on the equal-category score (0.764). It leads the overall measurement, but the raw tables and sensitivity rows show where it does not lead.

## Measured gaps and design response

- **Coverage:** Fira Code leads this category. Cascivo's terminal recall is 0.5414; use the per-range table to prioritize Greek, Cyrillic, arrows, and math rather than treating the aggregate as a single defect.
- **Default operators:** Cascivo has 11 default advance-safe sequences versus 59 for Fira Code and 60 for Cascadia Code. Its all-features result is 56; `ss04` remains opt-in because the merged font intentionally keeps small-size `:: |> <| != !== ||` apart by default.
- **Shape:** JetBrains Mono leads this category. Cascivo's bold ink-density distance from the median is 0.0354; the existing Black lightening is an intentional counter-legibility trade-off, so this benchmark does not reverse it without a separate visual and regression pass.

These are measured follow-up targets, not hidden adjustments to the score. No font outlines or feature defaults are changed by the benchmark runner.

## Limits

- This benchmarks the declared character, operator, raster, outline, and compression probes; it is not a human legibility study or a terminal latency test.
- Nerd Fonts count measures standard PUA mappings present in both the candidate and the pinned Nerd Font, not icon aesthetic quality.
- Ink density is judged by distance from the six-font median, not by assuming that darker or lighter is always better.
- Reference versions and hashes are inputs, not living “latest” downloads; rerun with the same files for a comparable result.
