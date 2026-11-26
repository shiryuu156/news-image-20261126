// news-image-20261126 — "THE WORLD TODAY", Thursday 26 November 2026.
//
// A one-page newspaper front page drawn from scratch with Node 22 standard
// library only: a raw RGB framebuffer, filled shapes, a hand-made 5x7
// bitmap font, and a hand-rolled PNG encoder (zlib for the IDAT data).
// No network, no clock, no randomness, no Date.now() anywhere: two runs
// produce byte-identical entry.png files.
//
// Usage: node draw.mjs <output-dir>
//   writes <output-dir>/entry.png (1024x1024, mode 0644)

import { writeFileSync, mkdirSync, chmodSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';

const W = 1024;
const H = 1024;

// ---------------------------------------------------------------- palette
const PAPER = [245, 239, 226]; // newsprint cream
const INK = [24, 24, 22]; // near-black text
const NAVY = [18, 35, 66];
const NAVY2 = [27, 48, 88];
const RED = [178, 34, 34];
const ORANGE = [232, 116, 24];
const AMBER = [242, 183, 5];
const TEAL = [14, 110, 105];
const SKY = [134, 178, 205];
const DUSK = [52, 68, 104];
const WHITE = [255, 255, 255];
const PANEL = [255, 255, 255];
const RULE = [206, 196, 172];
const GREY = [104, 104, 100];
const SMOKE = [150, 150, 148];
const DARKPANEL = [22, 30, 52];
const SAND = [226, 214, 188];

// ---------------------------------------------------------------- canvas
const fb = Buffer.alloc(W * H * 3);

function setPx(x, y, c) {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  fb[i] = c[0]; fb[i + 1] = c[1]; fb[i + 2] = c[2];
}

function fill(c) {
  for (let i = 0; i < W * H; i++) {
    fb[i * 3] = c[0]; fb[i * 3 + 1] = c[1]; fb[i * 3 + 2] = c[2];
  }
}

function rect(x, y, w, h, c) {
  const x0 = Math.max(0, x), y0 = Math.max(0, y);
  const x1 = Math.min(W, x + w), y1 = Math.min(H, y + h);
  for (let yy = y0; yy < y1; yy++) {
    let i = (yy * W + x0) * 3;
    for (let xx = x0; xx < x1; xx++) {
      fb[i] = c[0]; fb[i + 1] = c[1]; fb[i + 2] = c[2];
      i += 3;
    }
  }
}

function hline(x, y, w, c) { rect(x, y, w, 1, c); }
function vline(x, y, h, c) { rect(x, y, 1, h, c); }

// Vertical gradient: top colour -> bottom colour across [y0, y1).
function vgrad(x, y, w, h, top, bot) {
  for (let yy = 0; yy < h; yy++) {
    const t = h <= 1 ? 0 : yy / (h - 1);
    const c = [
      Math.round(top[0] + (bot[0] - top[0]) * t),
      Math.round(top[1] + (bot[1] - top[1]) * t),
      Math.round(top[2] + (bot[2] - top[2]) * t),
    ];
    rect(x, y + yy, w, 1, c);
  }
}

// Filled ellipse (cx, cy centre, rx, ry radii).
function ellipse(cx, cy, rx, ry, c) {
  for (let dy = -ry; dy <= ry; dy++) {
    const t = 1 - (dy * dy) / (ry * ry);
    if (t < 0) continue;
    const dx = Math.floor(rx * Math.sqrt(t));
    rect(cx - dx, cy + dy, dx * 2 + 1, 1, c);
  }
}

function disc(cx, cy, r, c) { ellipse(cx, cy, r, r, c); }

// Filled triangle via scanline edges.
function tri(ax, ay, bx, by, cx, cy, c) {
  const pts = [[ax, ay], [bx, by], [cx, cy]].sort((p, q) => p[1] - q[1]);
  const [p0, p1, p2] = pts;
  const edge = (a, b, y) => (b[1] === a[1] ? a[0] : a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]));
  for (let y = Math.ceil(p0[1]); y <= Math.floor(p2[1]); y++) {
    let xa, xb;
    if (y < p1[1]) { xa = edge(p0, p1, y); xb = edge(p0, p2, y); }
    else { xa = edge(p1, p2, y); xb = edge(p0, p2, y); }
    const x0 = Math.min(xa, xb), x1 = Math.max(xa, xb);
    rect(Math.floor(x0), y, Math.ceil(x1) - Math.floor(x0) + 1, 1, c);
  }
}

// Filled convex-ish polygon (scanline, any simple polygon).
function poly(points, c) {
  let minY = Infinity, maxY = -Infinity;
  for (const [, y] of points) { minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
  for (let y = Math.ceil(minY); y <= Math.floor(maxY); y++) {
    const xs = [];
    for (let i = 0; i < points.length; i++) {
      const [x1, y1] = points[i];
      const [x2, y2] = points[(i + 1) % points.length];
      if ((y1 <= y && y2 > y) || (y2 <= y && y1 > y)) {
        xs.push(x1 + ((y - y1) * (x2 - x1)) / (y2 - y1));
      }
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      rect(Math.floor(xs[k]), y, Math.ceil(xs[k + 1]) - Math.floor(xs[k]) + 1, 1, c);
    }
  }
}

// Bresenham line, thickness 1 (or 2 when thick).
function line(x0, y0, x1, y1, c, thick = 1) {
  const dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx - dy, x = x0, y = y0;
  for (;;) {
    if (thick === 1) setPx(x, y, c);
    else rect(x - 1, y - 1, 3, 3, c);
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x += sx; }
    if (e2 < dx) { err += dx; y += sy; }
  }
}

// Border frame around a rectangle.
function frame(x, y, w, h, c, t = 2) {
  rect(x, y, w, t, c);
  rect(x, y + h - t, w, t, c);
  rect(x, y, t, h, c);
  rect(x + w - t, y, t, h, c);
}

// ---------------------------------------------------------------- font
// Hand-made 5x7 bitmap font. Each glyph is 7 strings of 5 bits ('#' = ink).
const GLYPHS = {
  'A': ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  'B': ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  'C': ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  'D': ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  'E': ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  'F': ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  'G': ['01110', '10001', '10000', '10111', '10001', '10001', '01111'],
  'H': ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  'I': ['01110', '00100', '00100', '00100', '00100', '00100', '01110'],
  'J': ['00111', '00010', '00010', '00010', '00010', '10010', '01100'],
  'K': ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  'L': ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  'M': ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  'N': ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  'O': ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  'P': ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  'Q': ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  'R': ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  'S': ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  'T': ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  'U': ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  'V': ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  'W': ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  'X': ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  'Y': ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  'Z': ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00010', '00100', '01000', '11111'],
  '3': ['11111', '00010', '00100', '00010', '00001', '10001', '01110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
  '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'],
  ',': ['00000', '00000', '00000', '00000', '01100', '00100', '01000'],
  ':': ['00000', '01100', '01100', '00000', '01100', '01100', '00000'],
  ';': ['00000', '01100', '01100', '00000', '01100', '00100', '01000'],
  "'": ['00100', '00100', '01000', '00000', '00000', '00000', '00000'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  '/': ['00001', '00001', '00010', '00100', '01000', '10000', '10000'],
  '(': ['00010', '00100', '01000', '01000', '01000', '00100', '00010'],
  ')': ['01000', '00100', '00010', '00010', '00010', '00100', '01000'],
  '%': ['11001', '11010', '00010', '00100', '01000', '01011', '10011'],
  '$': ['00100', '01111', '10100', '01110', '00101', '11110', '00100'],
  '+': ['00000', '00100', '00100', '11111', '00100', '00100', '00000'],
  '&': ['01100', '10010', '10100', '01000', '10101', '10010', '01101'],
  '!': ['00100', '00100', '00100', '00100', '00100', '00000', '00100'],
  '?': ['01110', '10001', '00001', '00010', '00100', '00000', '00100'],
  '=': ['00000', '00000', '11111', '00000', '11111', '00000', '00000'],
  '"': ['01010', '01010', '01010', '00000', '00000', '00000', '00000'],
  '_': ['00000', '00000', '00000', '00000', '00000', '00000', '11111'],
  '\u2022': ['00000', '00100', '01110', '01110', '01110', '00100', '00000'],
};

const ADV = 6; // glyph advance in font units (5 + 1 spacing)
const ROWH = 7;

function textW(s, scale) {
  let w = 0;
  for (const ch of s) w += ADV * scale;
  return w - scale; // no trailing space
}

// Draw one line of text. align: 'l' | 'c' | 'r' relative to x.
function text(x, y, s, scale, c, align = 'l') {
  let ox = x;
  if (align === 'c') ox = x - Math.floor(textW(s, scale) / 2);
  if (align === 'r') ox = x - textW(s, scale);
  let cx = ox;
  for (const ch of s) {
    const g = GLYPHS[ch] ?? GLYPHS['?'];
    for (let r = 0; r < ROWH; r++) {
      const row = g[r];
      for (let col = 0; col < 5; col++) {
        if (row[col] === '1') rect(cx + col * scale, y + r * scale, scale, scale, c);
      }
    }
    cx += ADV * scale;
  }
}

// Greedy word wrap; returns array of lines fitting maxW at scale.
function wrap(s, scale, maxW) {
  const words = s.split(' ');
  const lines = [];
  let cur = '';
  for (const w of words) {
    const test = cur ? cur + ' ' + w : w;
    if (textW(test, scale) <= maxW || !cur) cur = test;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  return lines;
}

// Draw a wrapped paragraph; returns the y after the last line.
function para(x, y, s, scale, c, maxW, leading = 4) {
  const lines = wrap(s, scale, maxW);
  let yy = y;
  for (const ln of lines) {
    text(x, yy, ln, scale, c);
    yy += ROWH * scale + leading;
  }
  return yy;
}

// ---------------------------------------------------------------- PNG out
// CRC-32 (IEEE) table, built once at load.
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'ascii');
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}

// Encode the framebuffer as a 1024x1024 RGB PNG, filter 0 per scanline,
// zlib level 9 (deterministic for identical input).
function encodePNG() {
  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0; // filter: none
    fb.copy(raw, y * (1 + W * 3) + 1, y * W * 3, (y + 1) * W * 3);
  }
  const idat = deflateSync(raw, { level: 9 });
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type RGB
  ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------- scenes
// Each scene draws a small flat illustration inside its box (x, y, w, h).

// Hero: Ras Tanura refinery at dusk — storage tanks, flare stacks, flames.
function sceneRefinery(x, y, w, h) {
  vgrad(x, y, w, h, [58, 64, 96], [232, 116, 24]);
  // low sun
  disc(x + w - 70, y + 58, 26, [250, 196, 90]);
  // ground
  rect(x, y + h - 46, w, 46, [38, 34, 30]);
  // storage tanks (white cylinders)
  for (const [tx, tw, th] of [[x + 18, 74, 74], [x + 104, 62, 62], [x + 176, 84, 84]]) {
    const ty = y + h - 46 - th;
    rect(tx, ty + 8, tw, th - 8, [238, 236, 230]);
    ellipse(tx + tw / 2, ty + 8, tw / 2, 8, [250, 248, 244]);
    hline(tx, ty + 26, tw, [190, 186, 178]);
    hline(tx, ty + 46, tw, [190, 186, 178]);
  }
  // flare stacks
  for (const fx of [x + 292, x + 330]) {
    rect(fx, y + 42, 8, h - 46 - 42, [60, 58, 54]);
    tri(fx - 8, y + 44, fx + 16, y + 44, fx + 4, y + 12, ORANGE);
    tri(fx - 4, y + 44, fx + 12, y + 44, fx + 4, y + 24, AMBER);
  }
  // flame licks over the middle tank
  tri(x + 120, y + h - 108, x + 150, y + h - 108, x + 135, y + h - 150, ORANGE);
  tri(x + 128, y + h - 108, x + 144, y + h - 108, x + 136, y + h - 132, AMBER);
  // smoke puffs
  disc(x + 60, y + 52, 12, [120, 118, 116]);
  disc(x + 84, y + 40, 15, [120, 118, 116]);
  disc(x + 108, y + 54, 10, [120, 118, 116]);
  disc(x + 310, y + 26, 9, [120, 118, 116]);
}

// Trade: container ship under a big tariff sign.
function sceneShip(x, y, w, h) {
  vgrad(x, y, w, h, [168, 200, 222], [226, 236, 240]);
  // sea
  rect(x, y + h - 34, w, 34, [44, 96, 128]);
  // hull
  poly([[x + 20, y + h - 34], [x + w - 20, y + h - 34], [x + w - 44, y + h - 12], [x + 44, y + h - 12]], [178, 34, 34]);
  // containers
  const cols = [[232, 116, 24], [14, 110, 105], [242, 183, 5], [18, 35, 66]];
  for (let i = 0; i < 4; i++) {
    rect(x + 34 + i * 52, y + h - 78, 46, 44, cols[i]);
    vline(x + 34 + i * 52 + 15, y + h - 78, 44, [255, 255, 255]);
    vline(x + 34 + i * 52 + 30, y + h - 78, 44, [255, 255, 255]);
  }
  rect(x + w - 96, y + h - 96, 40, 18, [238, 236, 230]); // bridge
  rect(x + w - 88, y + h - 90, 24, 8, NAVY);
  // big percent badge
  disc(x + w - 48, y + 58, 28, RED);
  text(x + w - 48, y + 44, '%', 4, WHITE, 'c');
}

// Security: missile on a dark launch pad with a starburst.
function sceneMissile(x, y, w, h) {
  vgrad(x, y, w, h, [16, 22, 44], [44, 52, 84]);
  // stars
  const stars = [[18, 16], [52, 44], [96, 14], [140, 38], [180, 18], [210, 52], [36, 70], [120, 66], [196, 76]];
  for (const [sx, sy] of stars) disc(x + sx, y + sy, 2, WHITE);
  // ground
  rect(x, y + h - 22, w, 22, [10, 14, 28]);
  const mx = x + w / 2;
  // starburst behind warhead (kept inside the scene box)
  for (let a = 0; a < 8; a++) {
    const ang = (a * Math.PI) / 4;
    line(mx, y + 22, mx + Math.round(Math.cos(ang) * 18), y + 22 + Math.round(Math.sin(ang) * 18), AMBER, 1);
  }
  // missile body
  rect(mx - 12, y + 34, 24, h - 56, [210, 210, 206]);
  tri(mx - 12, y + 34, mx + 12, y + 34, mx, y + 8, RED);
  rect(mx - 12, y + 62, 24, 10, RED);
  // fins
  tri(mx - 12, y + h - 40, mx - 30, y + h - 18, mx - 12, y + h - 22, [150, 150, 146]);
  tri(mx + 12, y + h - 40, mx + 30, y + h - 18, mx + 12, y + h - 22, [150, 150, 146]);
  // exhaust flame
  tri(mx - 10, y + h - 22, mx + 10, y + h - 22, mx, y + h - 4, ORANGE);
  tri(mx - 5, y + h - 22, mx + 5, y + h - 22, mx, y + h - 10, AMBER);
}

// Space: rocket rising past stars toward a ringed station.
// Sized to fit a short (64px) strip: nothing draws outside [y, y+h).
function sceneRocket(x, y, w, h) {
  vgrad(x, y, w, h, [10, 14, 34], [38, 56, 96]);
  const stars = [[16, 14], [48, 40], [88, 10], [130, 30], [170, 14], [210, 44], [30, 56], [120, 52], [190, 58]];
  for (const [sx, sy] of stars) disc(x + sx, y + sy, 2, WHITE);
  // station ring (Tiangong) top right
  ellipse(x + w - 58, y + 34, 34, 10, [220, 220, 216]);
  rect(x + w - 92, y + 30, 68, 8, [238, 236, 230]);
  // rocket (body y+30..y+54, nose apex y+12, flame to y+63)
  const rx = x + 84;
  rect(rx - 11, y + 30, 22, 24, WHITE);
  tri(rx - 11, y + 30, rx + 11, y + 30, rx, y + 12, RED);
  tri(rx - 11, y + 48, rx - 22, y + 58, rx - 11, y + 54, [150, 150, 146]);
  tri(rx + 11, y + 48, rx + 22, y + 58, rx + 11, y + 54, [150, 150, 146]);
  tri(rx - 7, y + 54, rx + 7, y + 54, rx, y + 63, ORANGE);
  tri(rx - 3, y + 54, rx + 3, y + 54, rx, y + 60, AMBER);
  disc(rx, y + 42, 4, SKY);
}

// War: fighter jet with an explosion burst.
function sceneJet(x, y, w, h) {
  vgrad(x, y, w, h, [206, 216, 222], [150, 168, 182]);
  // clouds
  ellipse(x + 40, y + 26, 34, 10, WHITE);
  ellipse(x + 170, y + 52, 40, 11, WHITE);
  // explosion burst right (kept inside the strip)
  const bx = x + w - 56, by = y + 40;
  for (let a = 0; a < 10; a++) {
    const ang = (a * Math.PI) / 5;
    const r1 = 8 + (a % 2) * 6, r2 = 20 + (a % 2) * 6;
    line(bx + Math.round(Math.cos(ang) * r1), by + Math.round(Math.sin(ang) * r1),
      bx + Math.round(Math.cos(ang) * r2), by + Math.round(Math.sin(ang) * r2), ORANGE, 2);
  }
  disc(bx, by, 10, AMBER);
  disc(bx, by, 5, RED);
  // jet silhouette (side view, nose left)
  const jx = x + 30, jy = y + h - 52;
  poly([[jx, jy], [jx + 96, jy - 6], [jx + 128, jy + 2], [jx + 96, jy + 8], [jx + 30, jy + 10]], [44, 48, 56]);
  tri(jx + 96, jy - 6, jx + 116, jy - 26, jx + 104, jy - 4, [44, 48, 56]); // tail fin
  tri(jx + 60, jy + 8, jx + 84, jy + 26, jx + 74, jy + 8, [44, 48, 56]); // wing
  disc(jx + 112, jy, 4, SKY); // cockpit
  // ground line
  rect(x, y + h - 12, w, 12, [96, 104, 96]);
}

// Disaster: fuel tanker with flames.
// Sized to fit a short (64px) strip: nothing draws outside [y, y+h).
function sceneTanker(x, y, w, h) {
  vgrad(x, y, w, h, [232, 200, 160], [200, 120, 70]);
  // road
  rect(x, y + h - 26, w, 26, [52, 52, 50]);
  rect(x, y + h - 14, w, 3, [240, 220, 90]);
  // tanker body (tank top y+16, wheels sit on the road at y+h-26)
  const tx = x + 24;
  rect(tx, y + 16, 132, 22, [232, 232, 228]);
  ellipse(tx + 66, y + 16, 66, 9, [244, 244, 240]);
  rect(tx + 132, y + 12, 34, 26, RED); // cab
  rect(tx + 140, y + 17, 18, 10, SKY);
  disc(tx + 34, y + h - 26, 8, [24, 24, 22]);
  disc(tx + 116, y + h - 26, 8, [24, 24, 22]);
  disc(tx + 152, y + h - 26, 8, [24, 24, 22]);
  // small flames above the tank (apex y+2, inside the strip)
  tri(tx + 34, y + 16, tx + 56, y + 16, tx + 45, y + 2, ORANGE);
  tri(tx + 40, y + 16, tx + 52, y + 16, tx + 46, y + 8, AMBER);
  tri(tx + 80, y + 16, tx + 100, y + 16, tx + 90, y + 4, ORANGE);
  tri(tx + 85, y + 16, tx + 95, y + 16, tx + 90, y + 10, AMBER);
  // smoke
  disc(x + w - 60, y + 14, 8, SMOKE);
  disc(x + w - 40, y + 8, 10, SMOKE);
  disc(x + w - 84, y + 10, 6, SMOKE);
}

// ---------------------------------------------------------------- layout
function drawPage() {
  fill(PAPER);

  // ---- masthead -------------------------------------------------------
  rect(0, 0, W, 116, NAVY);
  text(28, 14, 'THE WORLD TODAY', 6, WHITE);
  // red "six stories" box, right side of the masthead
  rect(760, 16, 236, 84, RED);
  text(878, 28, 'SIX STORIES', 3, WHITE, 'c');
  text(878, 62, 'ONE DAY', 3, WHITE, 'c');
  text(28, 72, 'THURSDAY 26 NOVEMBER 2026', 3, AMBER);
  rect(0, 116, W, 6, RED);

  // ---- hero: Houthis hit Ras Tanura -----------------------------------
  const HX = 24, HY = 132, HW = 976, HH = 336;
  rect(HX, HY, HW, HH, PANEL);
  frame(HX, HY, HW, HH, RULE, 2);
  sceneRefinery(HX, HY, 376, HH);
  rect(HX + 376, HY, 2, HH, RULE);
  const TX = HX + 392, TW = HW - 392 - 16; // text x / width (420 / 568)
  text(TX, HY + 18, 'ENERGY - MIDDLE EAST', 2, RED);
  text(TX, HY + 44, 'HOUTHIS HIT SAUDI', 4, INK);
  text(TX, HY + 78, 'OIL GIANT', 4, INK);
  rect(TX, HY + 120, TW, 2, RULE);
  para(TX, HY + 132,
    "YEMEN'S HOUTHIS SAY THEY ATTACKED SAUDI ARABIA'S RAS TANURA REFINERY, THE KINGDOM'S LARGEST, SPARKING FIRES.",
    2, INK, TW);
  para(TX, HY + 198,
    'BRENT CRUDE JUMPED 3.5% TO $94.61 A BARREL; WTI ROSE 1.8% TO $83.53.',
    2, INK, TW);
  // stat chips
  rect(TX, HY + 260, 272, 48, NAVY);
  text(TX + 136, HY + 277, 'BRENT $94.61 +3.5%', 2, WHITE, 'c');
  rect(TX + 288, HY + 260, 272, 48, RED);
  text(TX + 288 + 136, HY + 277, 'WTI $83.53 +1.8%', 2, WHITE, 'c');

  // ---- row 2: tariffs + North Korea -----------------------------------
  const R2Y = 480, R2H = 220, PW = 476;
  // left: US tariffs
  rect(24, R2Y, PW, R2H, PANEL);
  frame(24, R2Y, PW, R2H, RULE, 2);
  sceneShip(24, R2Y, PW, 100);
  text(38, R2Y + 108, 'TRADE - WASHINGTON', 2, RED);
  text(38, R2Y + 128, 'US UNVEILS NEW TARIFFS', 3, INK);
  text(38, R2Y + 153, 'ON 14 PARTNERS', 3, INK);
  para(38, R2Y + 180, 'TAIWAN FACES UP TO 15%; CHINA FACES THE HIGHEST RATES.', 2, INK, PW - 28);
  // right: North Korea (dark panel)
  rect(524, R2Y, PW, R2H, DARKPANEL);
  frame(524, R2Y, PW, R2H, NAVY2, 2);
  sceneMissile(524, R2Y, PW, 100);
  text(538, R2Y + 108, 'SECURITY - PYONGYANG', 2, AMBER);
  text(538, R2Y + 128, 'KIM: WIDEN TACTICAL', 3, WHITE);
  text(538, R2Y + 153, 'NUKE DEPLOYMENT', 3, WHITE);
  para(538, R2Y + 180, 'KIM JONG UN SAYS NUCLEAR MATERIAL OUTPUT IS EXPANDING, KCNA REPORTS.', 2, WHITE, PW - 28);

  // ---- row 3: space, Ukraine, Cairo -----------------------------------
  const R3Y = 712, R3H = 206, P3W = 314;
  const cols = [24, 356, 688];
  for (let i = 0; i < 3; i++) {
    rect(cols[i], R3Y, P3W, R3H, PANEL);
    frame(cols[i], R3Y, P3W, R3H, RULE, 2);
  }
  // space
  sceneRocket(cols[0], R3Y, P3W, 64);
  text(cols[0] + 14, R3Y + 74, 'FIRST PAKISTANI', 3, INK);
  text(cols[0] + 14, R3Y + 99, 'ASTRONAUT', 3, INK);
  para(cols[0] + 14, R3Y + 128, "MUHAMMAD ZEESHAN ALI JOINS CHINA'S SHENZHOU-24 CREW AT TIANGONG.", 2, INK, P3W - 28);
  // Ukraine
  sceneJet(cols[1], R3Y, P3W, 64);
  text(cols[1] + 14, R3Y + 74, 'UKRAINE HITS', 3, INK);
  text(cols[1] + 14, R3Y + 99, 'RUSSIAN AIRBASE', 3, INK);
  para(cols[1] + 14, R3Y + 128, 'KYIV SAYS FIVE PLANES WERE DAMAGED IN THE STRIKE.', 2, INK, P3W - 28);
  // Cairo
  sceneTanker(cols[2], R3Y, P3W, 64);
  text(cols[2] + 14, R3Y + 74, 'CAIRO TANKER', 3, INK);
  text(cols[2] + 14, R3Y + 99, 'FIRE KILLS 30', 3, INK);
  para(cols[2] + 14, R3Y + 128, 'A FUEL TANKER CRASH IGNITED A HUGE FIRE ON A CAIRO HIGHWAY.', 2, INK, P3W - 28);

  // ---- ticker: also today ----------------------------------------------
  rect(0, 930, W, 94, NAVY);
  rect(0, 930, W, 4, AMBER);
  text(28, 948, 'ALSO:', 2, AMBER);
  text(28 + textW('ALSO: ', 2), 948, 'COLOMBIA FREES 20 HOSTAGES AFTER 17 HOURS - GUKESH DRAWS GAME 2', 2, WHITE);
  text(28, 974, 'CHESS FINAL DRAW - BANGLADESH RAISES GARMENT PAY 36% - 18 YEARS SINCE 26/11', 2, WHITE);
}

// ---------------------------------------------------------------- main
const outDir = process.argv[2] ?? process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
drawPage();
const png = encodePNG();
mkdirSync(outDir, { recursive: true });
const outPath = join(outDir, 'entry.png');
writeFileSync(outPath, png);
chmodSync(outPath, 0o644);
console.log(`wrote ${outPath}: ${png.length} bytes, ${W}x${H}`);
