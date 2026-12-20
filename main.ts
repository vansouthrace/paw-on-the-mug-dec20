// You Saw Nothing (Paw Still On Mug)
// A zero-dependency PNG renderer: a dramatically guilty cat, caught
// red-handed next to a freshly knocked-over coffee mug, paw still on it.
// SPDX-License-Identifier: MIT
import * as fs from "node:fs";
import * as path from "node:path";
import { deflateSync } from "node:zlib";

const W = 1024;
const H = 1024;
const SS = 2; // supersample factor for antialiased edges
const RW = W * SS;
const RH = H * SS;
const buf = new Uint8Array(RW * RH * 4);

type RGBA = [number, number, number, number];
const C = (hex: string, a = 255): RGBA => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16),
  a,
];

function blend(x: number, y: number, col: RGBA): void {
  if (x < 0 || y < 0 || x >= RW || y >= RH) return;
  const i = (y * RW + x) * 4;
  const a = col[3] / 255;
  buf[i] = Math.round(col[0] * a + buf[i] * (1 - a));
  buf[i + 1] = Math.round(col[1] * a + buf[i + 1] * (1 - a));
  buf[i + 2] = Math.round(col[2] * a + buf[i + 2] * (1 - a));
  buf[i + 3] = 255;
}

function rect(x: number, y: number, w: number, h: number, col: RGBA): void {
  const x0 = Math.round(x * SS), y0 = Math.round(y * SS);
  const x1 = Math.round((x + w) * SS), y1 = Math.round((y + h) * SS);
  for (let yy = y0; yy < y1; yy++)
    for (let xx = x0; xx < x1; xx++) blend(xx, yy, col);
}

function ellipse(cx: number, cy: number, rx: number, ry: number, col: RGBA, rot = 0): void {
  const cos = Math.cos(rot), sin = Math.sin(rot);
  const ext = Math.max(rx, ry) + 2;
  const x0 = Math.floor((cx - ext) * SS), x1 = Math.ceil((cx + ext) * SS);
  const y0 = Math.floor((cy - ext) * SS), y1 = Math.ceil((cy + ext) * SS);
  for (let yy = y0; yy <= y1; yy++) {
    for (let xx = x0; xx <= x1; xx++) {
      const dx = xx / SS - cx, dy = yy / SS - cy;
      const lx = dx * cos + dy * sin;
      const ly = -dx * sin + dy * cos;
      if ((lx * lx) / (rx * rx) + (ly * ly) / (ry * ry) <= 1) blend(xx, yy, col);
    }
  }
}

function ring(cx: number, cy: number, rx: number, ry: number, thick: number, col: RGBA, a0 = 0, a1 = Math.PI * 2): void {
  const ext = Math.max(rx, ry) + thick + 2;
  const x0 = Math.floor((cx - ext) * SS), x1 = Math.ceil((cx + ext) * SS);
  const y0 = Math.floor((cy - ext) * SS), y1 = Math.ceil((cy + ext) * SS);
  for (let yy = y0; yy <= y1; yy++) {
    for (let xx = x0; xx <= x1; xx++) {
      const dx = xx / SS - cx, dy = yy / SS - cy;
      const d = Math.sqrt((dx * dx) / (rx * rx) + (dy * dy) / (ry * ry));
      let ang = Math.atan2(dy / ry, dx / rx);
      if (ang < 0) ang += Math.PI * 2;
      const inArc = a0 <= a1 ? ang >= a0 && ang <= a1 : ang >= a0 || ang <= a1;
      if (inArc && Math.abs(d - 1) * Math.min(rx, ry) <= thick / 2) blend(xx, yy, col);
    }
  }
}

function polygon(pts: Array<[number, number]>, col: RGBA): void {
  let minY = Infinity, maxY = -Infinity;
  for (const p of pts) { minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]); }
  const y0 = Math.floor(minY * SS), y1 = Math.ceil(maxY * SS);
  for (let yy = y0; yy <= y1; yy++) {
    const y = yy / SS;
    const xs: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const [x1, yy1] = pts[i];
      const [x2, yy2] = pts[(i + 1) % pts.length];
      if ((yy1 <= y && yy2 > y) || (yy2 <= y && yy1 > y)) {
        xs.push(x1 + ((y - yy1) / (yy2 - yy1)) * (x2 - x1));
      }
    }
    xs.sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      const xa = Math.round(xs[i] * SS), xb = Math.round(xs[i + 1] * SS);
      for (let xx = xa; xx <= xb; xx++) blend(xx, yy, col);
    }
  }
}

function capsule(x1: number, y1: number, x2: number, y2: number, r: number, col: RGBA): void {
  const steps = Math.max(2, Math.ceil(Math.hypot(x2 - x1, y2 - y1)));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    ellipse(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, r, r, col);
  }
}

function rrect(x: number, y: number, w: number, h: number, r: number, col: RGBA): void {
  rect(x + r, y, w - 2 * r, h, col);
  rect(x, y + r, w, h - 2 * r, col);
  ellipse(x + r, y + r, r, r, col);
  ellipse(x + w - r, y + r, r, r, col);
  ellipse(x + r, y + h - r, r, r, col);
  ellipse(x + w - r, y + h - r, r, r, col);
}

// ---------- tiny 5x7 bitmap font ----------
const FONT: Record<string, string[]> = {
  A: ["01110","10001","10001","11111","10001","10001","10001"],
  B: ["11110","10001","10001","11110","10001","10001","11110"],
  C: ["01110","10001","10000","10000","10000","10001","01110"],
  D: ["11100","10010","10001","10001","10001","10010","11100"],
  E: ["11111","10000","10000","11110","10000","10000","11111"],
  F: ["11111","10000","10000","11110","10000","10000","10000"],
  G: ["01110","10001","10000","10111","10001","10001","01111"],
  H: ["10001","10001","10001","11111","10001","10001","10001"],
  I: ["01110","00100","00100","00100","00100","00100","01110"],
  J: ["00111","00010","00010","00010","00010","10010","01100"],
  K: ["10001","10010","10100","11000","10100","10010","10001"],
  L: ["10000","10000","10000","10000","10000","10000","11111"],
  M: ["10001","11011","10101","10101","10001","10001","10001"],
  N: ["10001","11001","10101","10011","10001","10001","10001"],
  O: ["01110","10001","10001","10001","10001","10001","01110"],
  P: ["11110","10001","10001","11110","10000","10000","10000"],
  Q: ["01110","10001","10001","10001","10101","10010","01101"],
  R: ["11110","10001","10001","11110","10100","10010","10001"],
  S: ["01111","10000","10000","01110","00001","00001","11110"],
  T: ["11111","00100","00100","00100","00100","00100","00100"],
  U: ["10001","10001","10001","10001","10001","10001","01110"],
  V: ["10001","10001","10001","10001","10001","01010","00100"],
  W: ["10001","10001","10001","10101","10101","10101","01010"],
  X: ["10001","01010","00100","00100","00100","01010","10001"],
  Y: ["10001","01010","00100","00100","00100","00100","00100"],
  Z: ["11111","00001","00010","00100","01000","10000","11111"],
  ".": ["00000","00000","00000","00000","00000","01100","01100"],
  "!": ["00100","00100","00100","00100","00100","00000","00100"],
  "'": ["00100","00100","01000","00000","00000","00000","00000"],
  " ": ["00000","00000","00000","00000","00000","00000","00000"],
};

function textWidth(s: string, scale: number): number {
  return s.length * 6 * scale - scale;
}

function drawText(s: string, cx: number, y: number, scale: number, col: RGBA): void {
  let x = cx - textWidth(s, scale) / 2;
  for (const ch of s.toUpperCase()) {
    const glyph = FONT[ch] ?? FONT[" "];
    for (let row = 0; row < 7; row++)
      for (let colI = 0; colI < 5; colI++)
        if (glyph[row][colI] === "1")
          rect(x + colI * scale, y + row * scale, scale, scale, col);
    x += 6 * scale;
  }
}

// ---------- palette ----------
const WALL_TOP = C("#f6cf9a");
const WALL_BOT = C("#eaa86b");
const TILE = C("#eec493", 120);
const TABLE = C("#8a5a33");
const TABLE_DARK = C("#74482a");
const TABLE_LINE = C("#5f3a20", 160);
const FUR = C("#f39c3c");
const FUR_DARK = C("#d97c22");
const FUR_DEEP = C("#b85f14");
const CREAM = C("#fff3dd");
const PINK = C("#f49ab0");
const INK = C("#33231a");
const WHITE = C("#ffffff");
const MUG = C("#d63a2f");
const MUG_DARK = C("#a9241c");
const MUG_LIGHT = C("#f0665a");
const COFFEE = C("#3b2113");
const COFFEE_LIGHT = C("#6b3d20");
const SHADOW = C("#4a2c14", 90);

// ---------- background: warm kitchen wall + wooden table ----------
for (let y = 0; y < 720; y++) {
  const t = y / 720;
  const col: RGBA = [
    Math.round(WALL_TOP[0] + (WALL_BOT[0] - WALL_TOP[0]) * t),
    Math.round(WALL_TOP[1] + (WALL_BOT[1] - WALL_TOP[1]) * t),
    Math.round(WALL_TOP[2] + (WALL_BOT[2] - WALL_TOP[2]) * t),
    255,
  ];
  rect(0, y, W, 1, col);
}
// subtle wall tiles
for (let x = 0; x <= W; x += 128) rect(x, 0, 3, 720, TILE);
for (let y = 0; y <= 720; y += 128) rect(0, y, W, 3, TILE);
// window glow, top-left
rrect(48, 48, 230, 280, 18, C("#fff8e6", 150));
rrect(48, 48, 230, 280, 18, C("#ffffff", 60));
rect(158, 48, 8, 280, C("#d99a58", 170));
rect(48, 182, 230, 8, C("#d99a58", 170));

// table
rect(0, 720, W, H - 720, TABLE);
rect(0, 720, W, 10, TABLE_DARK);
for (let y = 790; y < H; y += 76) rect(0, y, W, 4, TABLE_LINE);
for (let i = 0; i < 26; i++) {
  const gx = (i * 173) % 1000;
  const gy = 745 + ((i * 97) % 250);
  capsule(gx, gy, gx + 60 + (i % 5) * 18, gy, 2, C("#6d4426", 90));
}

// soft shadows
ellipse(390, 945, 300, 52, SHADOW);
ellipse(770, 905, 270, 46, SHADOW);

// ---------- coffee spill (under mug, spreading toward viewer) ----------
ellipse(760, 862, 255, 66, COFFEE);
ellipse(612, 898, 150, 42, COFFEE);
ellipse(895, 908, 115, 32, COFFEE);
ellipse(530, 848, 62, 20, COFFEE);
ellipse(690, 928, 120, 30, COFFEE);
ellipse(760, 850, 222, 50, COFFEE_LIGHT);
ellipse(672, 836, 118, 26, C("#8a5630", 170));
ellipse(598, 888, 62, 13, C("#a06a3c", 150));
ellipse(848, 888, 54, 11, C("#a06a3c", 130));
// satellite puddles creeping toward the viewer
ellipse(622, 962, 52, 17, COFFEE);
ellipse(856, 952, 44, 15, COFFEE);
ellipse(736, 972, 30, 11, COFFEE);
// coffee paw prints escaping the spill toward the cat
function pawPrint(cx: number, cy: number, s: number, rot: number): void {
  ellipse(cx, cy, 16 * s, 12 * s, COFFEE, rot);
  const toes: Array<[number, number]> = [[-20, -14], [-7, -20], [7, -20], [20, -14]];
  for (const [tx, ty] of toes) {
    const rx = tx * Math.cos(rot) - ty * Math.sin(rot);
    const ry = tx * Math.sin(rot) + ty * Math.cos(rot);
    ellipse(cx + rx * s, cy + ry * s, 6.5 * s, 8 * s, COFFEE, rot);
  }
}
pawPrint(560, 940, 1.0, -0.5);
pawPrint(478, 902, 0.9, -0.9);
pawPrint(905, 842, 0.8, 0.7);

// ---------- tail, curled tight with guilt ----------
capsule(150, 900, 92, 820, 34, FUR);
capsule(92, 820, 118, 730, 32, FUR);
capsule(118, 730, 180, 700, 30, FUR);
capsule(104, 782, 140, 762, 15, FUR_DARK);
capsule(122, 724, 168, 706, 14, FUR_DARK);

// ---------- cat body, sitting bolt upright ----------
ellipse(385, 745, 245, 255, FUR);
ellipse(385, 790, 160, 190, CREAM); // chest/belly
// haunches
ellipse(205, 880, 105, 95, FUR);
ellipse(565, 880, 105, 95, FUR);
capsule(150, 840, 235, 855, 13, FUR_DARK);
capsule(535, 855, 620, 840, 13, FUR_DARK);
// front legs: left planted, right reaching out to the mug
capsule(300, 760, 292, 930, 42, FUR);
ellipse(292, 942, 56, 30, FUR);
capsule(262, 938, 262, 958, 4, FUR_DEEP);
capsule(292, 940, 292, 960, 4, FUR_DEEP);
capsule(322, 938, 322, 958, 4, FUR_DEEP);
// guilty reaching arm (drawn before mug so paw lands on top later)
capsule(545, 688, 716, 652, 37, FUR);
capsule(600, 664, 620, 700, 11, FUR_DARK);
capsule(658, 652, 676, 688, 11, FUR_DARK);

// ---------- knocked-over mug (tipped on its side, mouth to the left) ----------
// handle, sticking up behind the body
ring(845, 612, 78, 62, 30, MUG_DARK, Math.PI * 0.95, Math.PI * 2.05);
ring(845, 612, 78, 62, 18, MUG, Math.PI * 0.95, Math.PI * 2.05);
// body: a fat cylinder lying on its side, slightly tilted
polygon([[668, 648], [905, 610], [928, 800], [690, 838]], MUG);
polygon([[668, 648], [905, 610], [912, 668], [676, 706]], MUG_LIGHT);
polygon([[690, 790], [928, 752], [928, 800], [690, 838]], MUG_DARK);
// base ellipse (right end)
ellipse(916, 705, 34, 97, MUG_DARK, -0.16);
ellipse(916, 705, 22, 82, C("#c22f24"), -0.16);
// mouth ellipse (left end) with coffee still inside
ellipse(679, 743, 40, 98, C("#f3e2cf"), -0.16);
ellipse(679, 743, 31, 86, COFFEE, -0.16);
ellipse(672, 712, 16, 40, COFFEE_LIGHT, -0.16);
// coffee pouring out of the mouth into the spill
polygon([[650, 790], [692, 800], [700, 868], [636, 868]], COFFEE);
ellipse(668, 862, 44, 16, COFFEE);
// a heart logo on the mug, now sideways (the owner's favourite mug, of course)
ellipse(782, 700, 30, 30, WHITE);
ellipse(838, 700, 30, 30, WHITE);
polygon([[756, 712], [864, 712], [810, 782]], WHITE);
// splash droplets
for (const [dx, dy, r] of [[612, 806, 10], [588, 846, 7], [950, 848, 9], [706, 606, 7], [640, 760, 6]] as Array<[number, number, number]>)
  ellipse(dx, dy, r, r * 1.25, COFFEE);

// the incriminating paw, still resting on top of the mug
ellipse(738, 646, 64, 42, FUR, -0.18);
capsule(700, 620, 694, 660, 5, FUR_DEEP);
capsule(734, 614, 732, 658, 5, FUR_DEEP);
capsule(766, 620, 770, 660, 5, FUR_DEEP);

// ---------- head: huge, guilty, impossible to miss ----------
const HX = 385, HY = 425;
// flattened ears, pinned back sideways in shame
polygon([[238, 292], [66, 338], [158, 462]], FUR);
polygon([[532, 292], [704, 338], [612, 462]], FUR);
polygon([[222, 322], [116, 352], [172, 428]], PINK);
polygon([[548, 322], [654, 352], [598, 428]], PINK);
ellipse(HX, HY, 228, 205, FUR);
// forehead tabby stripes
capsule(HX - 78, HY - 185, HX - 66, HY - 118, 13, FUR_DARK);
capsule(HX, HY - 198, HX, HY - 126, 14, FUR_DARK);
capsule(HX + 78, HY - 185, HX + 66, HY - 118, 13, FUR_DARK);
// cheek stripes
capsule(HX - 215, HY + 18, HX - 150, HY + 34, 11, FUR_DARK);
capsule(HX - 208, HY + 66, HX - 148, HY + 74, 11, FUR_DARK);
capsule(HX + 215, HY + 18, HX + 150, HY + 34, 11, FUR_DARK);
capsule(HX + 208, HY + 66, HX + 148, HY + 74, 11, FUR_DARK);
// muzzle
ellipse(HX, HY + 108, 118, 82, CREAM);
ellipse(HX - 62, HY + 92, 62, 50, CREAM);
ellipse(HX + 62, HY + 92, 62, 50, CREAM);
// nose
polygon([[HX - 26, HY + 66], [HX + 26, HY + 66], [HX, HY + 94]], C("#e56b8c"));
// tense little wavy mouth: the classic "oops" wobble
const mouthPts: Array<[number, number]> = [];
for (let i = 0; i <= 24; i++) {
  const t = i / 24;
  mouthPts.push([HX - 42 + t * 84, HY + 126 + Math.sin(t * Math.PI * 3) * 6]);
}
for (let i = 0; i + 1 < mouthPts.length; i++)
  capsule(mouthPts[i][0], mouthPts[i][1], mouthPts[i + 1][0], mouthPts[i + 1][1], 6, INK);
capsule(HX, HY + 94, HX, HY + 118, 5, INK);
// one tiny fang of panic
polygon([[HX + 34, HY + 132], [HX + 52, HY + 130], [HX + 43, HY + 158]], WHITE);
// whiskers, drooping
for (const s of [-1, 1]) {
  capsule(HX + s * 92, HY + 84, HX + s * 238, HY + 62, 4, C("#ffffff", 220));
  capsule(HX + s * 96, HY + 108, HX + s * 244, HY + 112, 4, C("#ffffff", 220));
  capsule(HX + s * 92, HY + 130, HX + s * 228, HY + 160, 4, C("#ffffff", 220));
}
// blush of shame
ellipse(HX - 148, HY + 78, 42, 24, C("#f49ab0", 130));
ellipse(HX + 148, HY + 78, 42, 24, C("#f49ab0", 130));

// eyes: enormous, wide, pupils slid sideways toward the viewer/mug
function guiltyEye(cx: number, cy: number): void {
  ellipse(cx, cy, 62, 72, WHITE);
  ring(cx, cy, 62, 72, 7, INK);
  // iris + pupil pushed to the outer-right, staring at being caught
  ellipse(cx + 24, cy + 6, 34, 44, C("#3f9e4d"));
  ellipse(cx + 30, cy + 6, 17, 34, INK);
  ellipse(cx + 20, cy - 16, 11, 14, WHITE);
  ellipse(cx + 40, cy + 22, 6, 8, WHITE);
  // upper lid line, raised in alarm
  ring(cx, cy - 4, 64, 74, 9, FUR_DEEP, Math.PI * 1.08, Math.PI * 1.92);
}
guiltyEye(HX - 98, HY - 28);
guiltyEye(HX + 98, HY - 28);
// raised, worried brows: inner ends lifted high
capsule(HX - 162, HY - 104, HX - 50, HY - 140, 11, FUR_DEEP);
capsule(HX + 162, HY - 104, HX + 50, HY - 140, 11, FUR_DEEP);
// sweat drop of pure panic, flying off the left temple
ellipse(HX - 212, HY - 108, 17, 26, C("#7fd4f7"));
polygon([[HX - 227, HY - 120], [HX - 197, HY - 120], [HX - 212, HY - 162]], C("#7fd4f7"));
ellipse(HX - 219, HY - 116, 6, 10, WHITE);

// ---------- speech bubble: the denial ----------
polygon([[590, 256], [540, 356], [678, 264]], INK);
polygon([[596, 262], [552, 342], [666, 268]], WHITE);
rrect(505, 47, 486, 234, 52, INK);
rrect(513, 55, 470, 218, 46, WHITE);
drawText("...YOU SAW", 748, 96, 7, INK);
drawText("NOTHING.", 748, 176, 7, INK);

// ---------- downsample 2x -> 1x ----------
const out = new Uint8Array(W * H * 4);
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const oi = (y * W + x) * 4;
    for (let ch = 0; ch < 4; ch++) {
      let sum = 0;
      for (let dy = 0; dy < SS; dy++)
        for (let dx = 0; dx < SS; dx++)
          sum += buf[((y * SS + dy) * RW + (x * SS + dx)) * 4 + ch];
      out[oi + ch] = Math.round(sum / (SS * SS));
    }
  }
}

// ---------- minimal PNG encoder (zlib + CRC32) ----------
const crcTable = new Int32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[n] = c;
}
function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++)
    c = crcTable[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Uint8Array): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, "ascii"), Buffer.from(data)]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

const raw = Buffer.alloc(H * (1 + W * 4));
for (let y = 0; y < H; y++) {
  raw[y * (1 + W * 4)] = 0; // filter: none
  Buffer.from(out.buffer, y * W * 4, W * 4).copy(raw, y * (1 + W * 4) + 1);
}
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(W, 0);
ihdr.writeUInt32BE(H, 4);
ihdr[8] = 8; // bit depth
ihdr[9] = 6; // colour type RGBA
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk("IHDR", ihdr),
  chunk("IDAT", deflateSync(raw, { level: 9 })),
  chunk("IEND", new Uint8Array(0)),
]);

const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
fs.mkdirSync(outDir, { recursive: true });
const outPath = path.join(outDir, "entry.png");
fs.writeFileSync(outPath, png);
console.log(`wrote ${outPath} (${W}x${H}, ${png.length} bytes)`);
