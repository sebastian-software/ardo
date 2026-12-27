# Ferrisma JPEG rendering pilot

[Ardo #929](https://github.com/sebastian-software/ardo/issues/929) investigates
one opt-in conversion. The reference and pilot both build a Vite route using
Ardo's image plugin and a local `?ardo-image` import. The sharp reference callback
uses WebP to isolate the encoder change. Ardo's default AVIF path has a separate
build test, including switching the pilot off again.

## Reproduce

Use a Ferrisma checkout containing the [worker, cache and Node adapter](https://github.com/sebastian-software/ferrisma/issues/744).
Run the following from the Ardo checkout with its test dependencies installed.

```sh
export FERRISMA_ROOT=/absolute/path/to/ferrisma
(cd "$FERRISMA_ROOT" && cargo +stable build -p ferrisma-responsive)
export FERRISMA_BIN="$FERRISMA_ROOT/target/debug/ferrisma-responsive"
export ARDO_FERRISMA_MODULE="$FERRISMA_ROOT/bindings/node/responsive.mjs"
pnpm exec vitest run packages/ardo/src/vite/image-ferrisma.test.ts
```

Without `ARDO_FERRISMA_MODULE` only the real-worker comparison is skipped.
Each comparison gets a fresh temporary cache. The test asserts an initial miss,
a hit on the next build, reuse when adding a width, and a miss when replacing
the original. It checks a 2×1 JPEG, leaves a transparent PNG on sharp, checks
the order of two color fields after EXIF rotation and rejects inconsistent
crop or output metadata before publishing partial assets.

## Observation on Linux x86-64

One local run used Node 24.22.3, Vite 8.3.8, sharp 0.35.5 and a debug worker.
A 96×64 red and blue JPEG with EXIF orientation 6 and an embedded sRGB profile
produced a 32×48 WebP. The mean absolute error across decoded RGB channels
versus the sharp WebP was 0.84 on an 8-bit scale. The fixture guard is 12
to catch gross orientation or color errors. The test cannot establish
photographic quality or equivalence for other color profiles.

| WebP renderer   | Vite build (ms) | Node RSS after build (MiB) | WebP bytes |
| --------------- | --------------: | -------------------------: | ---------: |
| sharp reference |            42.4 |                      173.9 |        116 |
| Ferrisma cold   |            54.7 |                      178.4 |      3,160 |
| Ferrisma warm   |            34.4 |                      178.5 |      3,160 |

The worker output carries an ICC profile. The profile accounts for much of the
size difference on this tiny fixture. The three observations share one process
and include Vite, sharp previews and the JPEG fallback. RSS excludes the child
process and is a snapshot after each build. These figures cannot establish
relative speed or peak memory. A production comparison needs repeated release
runs with representative photographs and a combined worker and Node memory
measurement.

## Adoption decision

Keep sharp as the default. The immediate upstream gap is a packaged,
version-matched responsive renderer for each supported Node platform. A default
switch also needs a shared orientation and metadata API that can avoid decoding
twice for previews and fallbacks. Review the color profile overhead on small
renditions before broadening coverage. The current callback accepts only local
still JPEGs with up to 12 planned widths and fails on worker limits. Provider
delivery, transparent images, animations and sharing/export behavior stay
outside this pilot.
