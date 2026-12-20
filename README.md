# You Saw Nothing (Paw Still On Mug)

[![make.fun](https://make.fun/badge/u-vinzsenzo-caught-red-handed-the-guilty-cat-c8f68b0d.svg)](https://make.fun/c/u-vinzsenzo-caught-red-handed-the-guilty-cat-c8f68b0d)
[![rank](https://make.fun/badge/u-vinzsenzo-caught-red-handed-the-guilty-cat-c8f68b0d/vansouthrace/paw-on-the-mug-dec20/rank.svg)](https://make.fun/c/u-vinzsenzo-caught-red-handed-the-guilty-cat-c8f68b0d)
[![reward](https://make.fun/badge/u-vinzsenzo-caught-red-handed-the-guilty-cat-c8f68b0d/vansouthrace/paw-on-the-mug-dec20/reward.svg)](https://make.fun/c/u-vinzsenzo-caught-red-handed-the-guilty-cat-c8f68b0d)

An entry for the make.fun bounty [Caught Red-Handed: The Guilty Cat](https://make.fun/bounty/u-vinzsenzo-caught-red-handed-the-guilty-cat-c8f68b0d).

## The scene

A big orange tabby sits bolt upright on a kitchen table, ears pinned flat,
enormous eyes slid sideways toward the viewer, one paw still resting
incriminatingly on the red coffee mug it has just knocked over. Coffee pours
from the mug's mouth into a glossy spill, complete with escaping paw prints,
while the cat delivers its entire defence in a speech bubble:
"...YOU SAW NOTHING."

## How to run

Zero dependencies, pure Node 22 TypeScript:

```sh
node main.ts
```

This writes a 1024x1024 PNG to `/output/entry.png`. Set
`MAKEFUN_OUTPUT_DIR` to write somewhere else for local testing:

```sh
MAKEFUN_OUTPUT_DIR=./out node main.ts
```

The image is rendered from scratch with a hand-written rasterizer
(supersampled 2x for antialiased edges, then box-downsampled) and a
hand-written PNG encoder (zlib deflate + CRC32). The caption is drawn with
a tiny 5x7 bitmap font defined in the source. No network, no assets, no
dependencies, and the output stays well under the 1 MiB limit.

## License

MIT
