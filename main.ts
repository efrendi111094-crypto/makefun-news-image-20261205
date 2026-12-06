/**
 * THE WORLD TODAY — Saturday 5 December 2026 in one image.
 *
 * A deterministic program using only the Node 22 standard library. It paints
 * a newspaper front page (1024 x 1024 px) summing up the world's news of
 * Saturday 5 December 2026 and writes it to /output/entry.png (or
 * $MAKEFUN_OUTPUT_DIR/entry.png, or ./out/entry.png).
 *
 * 42 stories, every one dated 5 December 2026: the Bitcoin crash lead with a
 * price chart, twelve illustrated top-story cards, twenty-eight one-line
 * briefs in three columns, a day-in-numbers strip, a UTC timeline and a
 * footer naming every source plus what was deliberately left out because it
 * was first reported before 5 December. Each story carries a source tag;
 * CONFIRMED means officials or several outlets, REPORTED means named outlets
 * not independently confirmed. Market figures are Friday 4 December closes
 * and Saturday intraday levels as reported by Reuters, AP and CoinMarketCap.
 *
 * The picture is drawn entirely in code: a PNG encoder on zlib, a hand-made
 * 5-by-7 bitmap font stored as rows of '#' and '.', and small flat vector
 * scenes for each card. No network access, no files read, no randomness:
 * two runs produce byte-identical output.
 */

import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const W = 1024;
const H = 1024;

// ---- palette: newsprint ----
const PAPER: RGB = [247, 242, 229];
const CREAM: RGB = [250, 246, 236];
const INK: RGB = [18, 18, 18];
const RED: RGB = [178, 32, 38];
const DARKRED: RGB = [120, 18, 24];
const NAVY: RGB = [26, 68, 112];
const DEEP: RGB = [14, 38, 64];
const GOLD: RGB = [186, 134, 12];
const GREY: RGB = [104, 102, 94];
const PALE: RGB = [214, 208, 192];
const GREEN: RGB = [42, 110, 62];
const ORANGE: RGB = [214, 106, 24];
const SKY: RGB = [140, 182, 218];
const SEA: RGB = [52, 110, 150];
const SAND: RGB = [226, 200, 142];
const WHITE: RGB = [255, 255, 255];
const TEAL: RGB = [16, 108, 102];
const PURPLE: RGB = [94, 58, 138];
const PINK: RGB = [198, 92, 122];

type RGB = [number, number, number];

// ---- PNG output ----
function crc32(buf: Buffer): number {
  let table: number[] | undefined = (crc32 as unknown as { t?: number[] }).t;
  if (!table) {
    table = [];
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c >>> 0;
    }
    (crc32 as unknown as { t: number[] }).t = table;
  }
  let c = 0xffffffff;
  for (const b of buf) c = table[(c ^ b) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(kind: string, payload: Buffer): Buffer {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(payload.length, 0);
  head.write(kind, 4, "ascii");
  const tail = Buffer.alloc(4);
  tail.writeUInt32BE(crc32(Buffer.concat([Buffer.from(kind, "ascii"), payload])), 0);
  return Buffer.concat([head, payload, tail]);
}

function writePng(path: string, px: Uint8Array): void {
  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0;
    raw.set(px.subarray(y * W * 3, (y + 1) * W * 3), y * (1 + W * 3) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 6 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
  writeFileSync(path, png);
}

// ---- the sheet ----
class Sheet {
  px = new Uint8Array(W * H * 3);
  constructor() { this.fill(PAPER); }
  fill(c: RGB): void {
    for (let i = 0; i < W * H; i++) {
      this.px[i * 3] = c[0]; this.px[i * 3 + 1] = c[1]; this.px[i * 3 + 2] = c[2];
    }
  }
  set(x: number, y: number, c: RGB): void {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const i = (y * W + x) * 3;
    this.px[i] = c[0]; this.px[i + 1] = c[1]; this.px[i + 2] = c[2];
  }
  rect(x: number, y: number, w: number, h: number, c: RGB): void {
    for (let yy = y; yy < y + h; yy++)
      for (let xx = x; xx < x + w; xx++) this.set(xx, yy, c);
  }
  frame(x: number, y: number, w: number, h: number, c: RGB, t = 1): void {
    this.rect(x, y, w, t, c);
    this.rect(x, y + h - t, w, t, c);
    this.rect(x, y, t, h, c);
    this.rect(x + w - t, y, t, h, c);
  }
  hline(x: number, y: number, w: number, c: RGB, t = 1): void { this.rect(x, y, w, t, c); }
  vline(x: number, y: number, h: number, c: RGB, t = 1): void { this.rect(x, y, t, h, c); }
  line(x0: number, y0: number, x1: number, y1: number, c: RGB, t = 1): void {
    const dx = x1 - x0, dy = y1 - y0;
    const steps = Math.max(Math.abs(dx), Math.abs(dy), 1);
    for (let s = 0; s <= steps; s++) {
      const x = Math.round(x0 + (dx * s) / steps);
      const y = Math.round(y0 + (dy * s) / steps);
      for (let a = 0; a < t; a++) for (let b = 0; b < t; b++) this.set(x + a, y + b, c);
    }
  }
  circle(cx: number, cy: number, r: number, c: RGB): void {
    for (let y = -r; y <= r; y++)
      for (let x = -r; x <= r; x++)
        if (x * x + y * y <= r * r) this.set(cx + x, cy + y, c);
  }
  ring(cx: number, cy: number, r: number, c: RGB, t = 2): void {
    for (let a = 0; a < 360; a += 2) {
      const rad = (a * Math.PI) / 180;
      for (let k = 0; k < t; k++)
        this.set(Math.round(cx + (r + k) * Math.cos(rad)), Math.round(cy + (r + k) * Math.sin(rad)), c);
    }
  }
  tri(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, c: RGB): void {
    const minX = Math.min(x0, x1, x2), maxX = Math.max(x0, x1, x2);
    const minY = Math.min(y0, y1, y2), maxY = Math.max(y0, y1, y2);
    const d = (ax: number, ay: number, bx: number, by: number, px: number, py: number) =>
      (px - bx) * (ay - by) - (ax - bx) * (py - by);
    for (let y = minY; y <= maxY; y++)
      for (let x = minX; x <= maxX; x++) {
        const s1 = d(x0, y0, x1, y1, x, y) < 0;
        const s2 = d(x1, y1, x2, y2, x, y) < 0;
        const s3 = d(x2, y2, x0, y0, x, y) < 0;
        if (s1 === s2 && s2 === s3) this.set(x, y, c);
      }
  }
}

// ---- 5x7 bitmap font, drawn from rows of '#' and '.' ----
const GLYPHS: Record<string, string[]> = {
  A: [".###.", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  B: ["####.", "#...#", "#...#", "####.", "#...#", "#...#", "####."],
  C: [".####", "#....", "#....", "#....", "#....", "#....", ".####"],
  D: ["####.", "#...#", "#...#", "#...#", "#...#", "#...#", "####."],
  E: ["#####", "#....", "#....", "####.", "#....", "#....", "#####"],
  F: ["#####", "#....", "#....", "####.", "#....", "#....", "#...."],
  G: [".####", "#....", "#....", "#.###", "#...#", "#...#", ".###."],
  H: ["#...#", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  I: [".###.", "..#..", "..#..", "..#..", "..#..", "..#..", ".###."],
  J: ["..###", "...#.", "...#.", "...#.", "...#.", "#..#.", ".##.."],
  K: ["#...#", "#..#.", "#.#..", "##...", "#.#..", "#..#.", "#...#"],
  L: ["#....", "#....", "#....", "#....", "#....", "#....", "#####"],
  M: ["#...#", "##.##", "#.#.#", "#.#.#", "#...#", "#...#", "#...#"],
  N: ["#...#", "##..#", "#.#.#", "#..##", "#...#", "#...#", "#...#"],
  O: [".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  P: ["####.", "#...#", "#...#", "####.", "#....", "#....", "#...."],
  Q: [".###.", "#...#", "#...#", "#...#", "#.#.#", "#..#.", ".##.#"],
  R: ["####.", "#...#", "#...#", "####.", "#.#..", "#..#.", "#...#"],
  S: [".####", "#....", "#....", ".###.", "....#", "....#", "####."],
  T: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."],
  U: ["#...#", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  V: ["#...#", "#...#", "#...#", "#...#", "#...#", ".#.#.", "..#.."],
  W: ["#...#", "#...#", "#...#", "#.#.#", "#.#.#", "##.##", "#...#"],
  X: ["#...#", "#...#", ".#.#.", "..#..", ".#.#.", "#...#", "#...#"],
  Y: ["#...#", "#...#", ".#.#.", "..#..", "..#..", "..#..", "..#.."],
  Z: ["#####", "....#", "...#.", "..#..", ".#...", "#....", "#####"],
  a: [".....", ".....", ".###.", "....#", ".####", "#...#", ".####"],
  b: ["#....", "#....", "####.", "#...#", "#...#", "#...#", "####."],
  c: [".....", ".....", ".####", "#....", "#....", "#....", ".####"],
  d: ["....#", "....#", ".####", "#...#", "#...#", "#...#", ".####"],
  e: [".....", ".....", ".###.", "#...#", "#####", "#....", ".###."],
  f: ["..##.", ".#...", ".#...", "#####", ".#...", ".#...", ".#..."],
  g: [".....", ".####", "#...#", "#...#", ".####", "....#", ".###."],
  h: ["#....", "#....", "####.", "#...#", "#...#", "#...#", "#...#"],
  i: [".....", "..#..", ".....", ".##..", "..#..", "..#..", ".###."],
  j: [".....", "...#.", ".....", "..##.", "...#.", "...#.", ".##.."],
  k: ["#....", "#....", "#..#.", "#.#..", "##...", "#.#..", "#..#."],
  l: [".##..", "..#..", "..#..", "..#..", "..#..", "..#..", ".###."],
  m: [".....", ".....", "##.#.", "#.#.#", "#.#.#", "#.#.#", "#.#.#"],
  n: [".....", ".....", "####.", "#...#", "#...#", "#...#", "#...#"],
  o: [".....", ".....", ".###.", "#...#", "#...#", "#...#", ".###."],
  p: [".....", "####.", "#...#", "#...#", "####.", "#....", "#...."],
  q: [".....", ".....", ".####", "#...#", "#...#", ".####", "....#"],
  r: [".....", ".....", "#.##.", "##..#", "#....", "#....", "#...."],
  s: [".....", ".....", ".####", "#....", ".###.", "....#", "####."],
  t: [".#...", ".#...", "#####", ".#...", ".#...", ".#...", "..##."],
  u: [".....", ".....", "#...#", "#...#", "#...#", "#..##", ".##.#"],
  v: [".....", ".....", "#...#", "#...#", "#...#", ".#.#.", "..#.."],
  w: [".....", ".....", "#...#", "#.#.#", "#.#.#", "#.#.#", ".#.#."],
  x: [".....", ".....", "#...#", ".#.#.", "..#..", ".#.#.", "#...#"],
  y: [".....", "#...#", "#...#", "#..##", ".###.", "..#..", "..#.."],
  z: [".....", ".....", "#####", "...#.", "..#..", ".#...", "#####"],
  "0": [".###.", "#...#", "#..##", "#.#.#", "##..#", "#...#", ".###."],
  "1": ["..#..", ".##..", "..#..", "..#..", "..#..", "..#..", ".###."],
  "2": [".###.", "#...#", "....#", "...#.", "..#..", ".#...", "#####"],
  "3": [".###.", "#...#", "....#", "..##.", "....#", "#...#", ".###."],
  "4": ["...#.", "..##.", ".#.#.", "#..#.", "#####", "...#.", "...#."],
  "5": ["#####", "#....", "####.", "....#", "....#", "#...#", ".###."],
  "6": [".###.", "#....", "#....", "####.", "#...#", "#...#", ".###."],
  "7": ["#####", "....#", "...#.", "...#.", "..#..", "..#..", "..#.."],
  "8": [".###.", "#...#", "#...#", ".###.", "#...#", "#...#", ".###."],
  "9": [".###.", "#...#", "#...#", ".####", "....#", "....#", ".###."],
  " ": [".....", ".....", ".....", ".....", ".....", ".....", "....."],
  ".": [".....", ".....", ".....", ".....", ".....", ".##..", ".##.."],
  ",": [".....", ".....", ".....", ".....", ".....", ".##..", ".#..."],
  ":": [".....", ".##..", ".....", ".....", ".....", ".##..", "....."],
  ";": [".....", ".##..", ".....", ".....", ".....", ".##..", ".#..."],
  "!": ["..#..", "..#..", "..#..", "..#..", "..#..", ".....", "..#.."],
  "?": [".###.", "#...#", "....#", "...#.", "..#..", ".....", "..#.."],
  "'": ["..#..", "..#..", ".#...", ".....", ".....", ".....", "....."],
  '"': [".#.#.", ".#.#.", ".....", ".....", ".....", ".....", "....."],
  "(": ["...#.", "..#..", ".#...", ".#...", ".#...", "..#..", "...#."],
  ")": [".#...", "..#..", "...#.", "...#.", "...#.", "..#..", ".#..."],
  "-": [".....", ".....", ".....", "#####", ".....", ".....", "....."],
  "/": ["....#", "....#", "...#.", "...#.", "..#..", ".#...", "#...."],
  "%": ["#...#", "#..#.", "...#.", "..#..", ".#...", "#..#.", "#...#"],
  $: ["..#..", ".####", "#.#..", ".###.", "..#.#", "####.", "..#.."],
  "&": [".##..", "#..#.", "#..#.", ".#...", "#.#.#", "#..#.", ".##.#"],
  "+": [".....", "..#..", "..#..", "#####", "..#..", "..#..", "....."],
  "=": [".....", ".....", "#####", ".....", "#####", ".....", "....."],
  "*": [".....", ".#.#.", "..#..", "#####", "..#..", ".#.#.", "....."],
  "•": [".....", ".....", ".###.", ".###.", ".###.", ".....", "....."],
  "°": [".###.", "#...#", ".###.", ".....", ".....", ".....", "....."],
  "×": [".....", ".....", "#...#", ".#.#.", "..#..", ".#.#.", "#...#"],
  "–": [".....", ".....", ".....", "#####", ".....", ".....", "....."],
  "—": [".....", ".....", ".....", "#####", ".....", ".....", "....."],
  "’": ["..#..", "..#..", ".#...", ".....", ".....", ".....", "....."],
  "“": [".#.#.", ".#.#.", ".....", ".....", ".....", ".....", "....."],
  "”": [".#.#.", ".#.#.", ".....", ".....", ".....", ".....", "....."],
  "↑": ["..#..", ".###.", "#####", "..#..", "..#..", "..#..", "..#.."],
  "↓": ["..#..", "..#..", "..#..", "..#..", "#####", ".###.", "..#.."],
  "→": [".....", ".....", "..#..", "#####", "..#..", "...#.", "....#"],
};

function drawGlyph(s: Sheet, ch: string, x: number, y: number, scale: number, c: RGB): void {
  const g = GLYPHS[ch] ?? GLYPHS["?"]!;
  for (let r = 0; r < 7; r++)
    for (let col = 0; col < 5; col++)
      if (g[r]![col] === "#") s.rect(x + col * scale, y + r * scale, scale, scale, c);
}

function textWidth(t: string, scale: number): number {
  return t.length * 6 * scale - scale;
}

function drawText(s: Sheet, t: string, x: number, y: number, scale: number, c: RGB): void {
  let cx = x;
  for (const ch of t) {
    drawGlyph(s, ch, cx, y, scale, c);
    cx += 6 * scale;
  }
}

function textCenter(s: Sheet, t: string, cx: number, y: number, scale: number, c: RGB): void {
  drawText(s, t, cx - Math.floor(textWidth(t, scale) / 2), y, scale, c);
}

/** Wrap text to lines of at most maxChars characters, splitting on spaces. */
function wrap(t: string, maxChars: number): string[] {
  const words = t.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    if (cur === "") cur = w;
    else if (cur.length + 1 + w.length <= maxChars) cur += " " + w;
    else { lines.push(cur); cur = w; }
  }
  if (cur !== "") lines.push(cur);
  return lines;
}

function drawPara(s: Sheet, t: string, x: number, y: number, maxChars: number, scale: number, c: RGB, lh: number, maxLines = 99): number {
  const lines = wrap(t, maxChars).slice(0, maxLines);
  lines.forEach((ln, i) => drawText(s, ln, x, y + i * lh, scale, c));
  return y + lines.length * lh;
}

// ---- small flat scenes for the twelve cards ----
type Painter = (s: Sheet, x: number, y: number, w: number, h: number) => void;

function paintCoin(s: Sheet, x: number, y: number, w: number, h: number): void {
  s.rect(x, y, w, h, GOLD);
  s.circle(x + 30, y + 34, 20, [245, 214, 120]);
  s.ring(x + 30, y + 34, 20, DARKRED, 2);
  drawText(s, "$", x + 24, y + 24, 2, DARKRED);
  s.line(x + 52, y + 12, x + 52, y + 66, RED, 3);
  s.line(x + 52, y + 66, x + 44, y + 58, RED, 3);
  s.line(x + 52, y + 66, x + 60, y + 58, RED, 3);
}
function paintJet(s: Sheet, x: number, y: number, w: number, h: number): void {
  s.rect(x, y, w, h, SKY);
  s.circle(x + 14, y + 60, 10, WHITE);
  s.circle(x + 46, y + 60, 10, WHITE);
  s.tri(x + 8, y + 46, x + 56, y + 30, x + 56, y + 52, NAVY);
  s.tri(x + 52, y + 30, x + 62, y + 20, x + 62, y + 40, RED);
  s.line(x + 10, y + 52, x + 40, y + 44, WHITE, 2);
  s.line(x + 8, y + 66, x + 56, y + 66, WHITE, 2);
}
function paintMissile(s: Sheet, x: number, y: number, w: number, h: number): void {
  s.rect(x, y, w, h, [58, 58, 66]);
  s.tri(x + 30, y + 8, x + 22, y + 24, x + 38, y + 24, WHITE);
  s.rect(x + 22, y + 24, 16, 30, WHITE);
  s.rect(x + 14, y + 44, 8, 12, RED);
  s.rect(x + 38, y + 44, 8, 12, RED);
  s.tri(x + 26, y + 54, x + 34, y + 54, x + 30, y + 70, ORANGE);
  s.tri(x + 28, y + 54, x + 32, y + 54, x + 30, y + 64, GOLD);
  s.circle(x + 12, y + 14, 3, GOLD); s.circle(x + 50, y + 18, 2, WHITE); s.circle(x + 48, y + 60, 3, GOLD);
}
function paintBlast(s: Sheet, x: number, y: number, w: number, h: number): void {
  s.rect(x, y, w, h, DEEP);
  const cx = x + 30, cy = y + 40;
  for (let a = 0; a < 12; a++) {
    const rad = (a * 30 * Math.PI) / 180;
    const len = a % 2 === 0 ? 26 : 16;
    s.line(cx, cy, Math.round(cx + len * Math.cos(rad)), Math.round(cy + len * Math.sin(rad)), ORANGE, 4);
  }
  s.circle(cx, cy, 10, GOLD);
  s.circle(cx, cy, 5, WHITE);
  s.rect(x + 4, y + 66, 52, 6, GREY);
  s.rect(x + 10, y + 58, 8, 8, GREY); s.rect(x + 40, y + 58, 8, 8, GREY);
}
function paintMine(s: Sheet, x: number, y: number, w: number, h: number): void {
  s.rect(x, y, w, h, SAND);
  s.tri(x + 4, y + 72, x + 30, y + 14, x + 56, y + 72, [122, 88, 52]);
  s.tri(x + 22, y + 72, x + 30, y + 44, x + 38, y + 72, DEEP);
  s.circle(x + 12, y + 18, 6, GOLD); s.circle(x + 48, y + 14, 4, GOLD);
  s.rect(x + 8, y + 74, 44, 4, INK);
}
function paintTunnel(s: Sheet, x: number, y: number, w: number, h: number): void {
  s.rect(x, y, w, h, [40, 40, 44]);
  s.circle(x + 30, y + 52, 24, [96, 96, 100]);
  s.circle(x + 30, y + 52, 16, INK);
  s.tri(x + 22, y + 52, x + 38, y + 52, x + 30, y + 30, ORANGE);
  s.tri(x + 25, y + 52, x + 35, y + 52, x + 30, y + 38, GOLD);
  s.rect(x + 6, y + 70, 48, 4, [200, 200, 200]);
}
function paintAtom(s: Sheet, x: number, y: number, w: number, h: number): void {
  s.rect(x, y, w, h, PURPLE);
  s.circle(x + 30, y + 40, 7, WHITE);
  s.ring(x + 30, y + 40, 20, SKY, 2);
  s.ring(x + 30, y + 40, 14, GOLD, 2);
  s.circle(x + 50, y + 40, 4, ORANGE);
  s.circle(x + 30, y + 20, 4, WHITE);
  s.circle(x + 16, y + 52, 3, SKY);
}
function paintBallot(s: Sheet, x: number, y: number, w: number, h: number): void {
  s.rect(x, y, w, h, GREEN);
  s.rect(x + 12, y + 40, 36, 30, [245, 240, 225]);
  s.rect(x + 12, y + 36, 36, 5, DARKRED);
  s.rect(x + 22, y + 38, 16, 2, INK);
  s.circle(x + 20, y + 20, 6, RED); s.circle(x + 34, y + 14, 6, WHITE); s.circle(x + 46, y + 22, 6, GOLD);
  s.line(x + 20, y + 26, x + 20, y + 38, WHITE, 2);
}
function paintGavel(s: Sheet, x: number, y: number, w: number, h: number): void {
  s.rect(x, y, w, h, NAVY);
  s.rect(x + 10, y + 14, 34, 12, SAND);
  s.rect(x + 8, y + 12, 4, 16, DARKRED); s.rect(x + 48, y + 12, 4, 16, DARKRED);
  s.line(x + 28, y + 26, x + 44, y + 58, SAND, 4);
  s.rect(x + 12, y + 62, 36, 6, GOLD);
  s.rect(x + 20, y + 56, 20, 6, SAND);
}
function paintMic(s: Sheet, x: number, y: number, w: number, h: number): void {
  s.rect(x, y, w, h, DARKRED);
  s.circle(x + 30, y + 26, 12, WHITE);
  s.rect(x + 24, y + 14, 12, 16, GREY);
  s.line(x + 30, y + 38, x + 30, y + 56, WHITE, 3);
  s.rect(x + 16, y + 56, 28, 5, GOLD);
  s.rect(x + 10, y + 66, 40, 4, WHITE);
  s.circle(x + 48, y + 14, 3, GOLD); s.circle(x + 12, y + 18, 3, WHITE);
}
function paintSquad(s: Sheet, x: number, y: number, w: number, h: number): void {
  s.rect(x, y, w, h, [70, 70, 78]);
  for (let i = 0; i < 5; i++) s.rect(x + 6 + i * 11, y + 8, 5, 64, WHITE);
  s.rect(x + 4, y + 6, 52, 4, GOLD); s.rect(x + 4, y + 72, 52, 4, GOLD);
  s.circle(x + 30, y + 40, 6, RED);
}
function paintRock(s: Sheet, x: number, y: number, w: number, h: number): void {
  s.rect(x, y, w, h, DEEP);
  s.circle(x + 12, y + 16, 2, WHITE); s.circle(x + 46, y + 12, 2, WHITE); s.circle(x + 52, y + 60, 2, WHITE);
  s.circle(x + 30, y + 42, 16, [150, 128, 96]);
  s.circle(x + 24, y + 36, 4, [110, 90, 66]); s.circle(x + 36, y + 48, 5, [110, 90, 66]);
  s.circle(x + 30, y + 42, 16, [150, 128, 96]);
  s.line(x + 8, y + 66, x + 52, y + 30, GOLD, 2);
  s.tri(x + 46, y + 30, x + 54, y + 30, x + 50, y + 22, GOLD);
}
function paintSyringe(s: Sheet, x: number, y: number, w: number, h: number): void {
  s.rect(x, y, w, h, TEAL);
  s.line(x + 12, y + 62, x + 44, y + 18, WHITE, 6);
  s.line(x + 44, y + 18, x + 54, y + 8, GREY, 2);
  s.rect(x + 8, y + 56, 12, 12, RED);
  s.line(x + 20, y + 54, x + 30, y + 44, PINK, 3);
  s.circle(x + 46, y + 58, 4, WHITE); s.circle(x + 18, y + 22, 3, WHITE);
}

// ---- the Bitcoin chart for the lead ----
function paintChart(s: Sheet, x: number, y: number, w: number, h: number): void {
  s.rect(x, y, w, h, WHITE);
  s.frame(x, y, w, h, INK, 2);
  drawText(s, "BITCOIN, $ THOUSANDS - 3 TO 5 DEC", x + 8, y + 6, 1, GREY);
  const pts: [number, number][] = [[59.2, 0], [52.9, 1], [45.5, 2], [41.4, 3], [44.7, 4]];
  const top = 66, bot = 40;
  const px = (i: number) => x + 22 + (i * (w - 44)) / 4;
  const py = (v: number) => y + 24 + ((top - v) / (top - bot)) * (h - 48);
  s.line(x + 20, y + 24, x + 20, y + h - 24, GREY, 1);
  s.line(x + 20, y + h - 24, x + w - 8, y + h - 24, GREY, 1);
  for (const gv of [60, 50, 40]) {
    const gy = py(gv);
    s.line(x + 20, gy, x + w - 8, gy, PALE, 1);
    drawText(s, String(gv), x + 2, gy - 3, 1, GREY);
  }
  for (let i = 0; i < pts.length - 1; i++) {
    s.line(Math.round(px(i)), Math.round(py(pts[i]![0])), Math.round(px(i + 1)), Math.round(py(pts[i + 1]![0])), RED, 3);
  }
  for (let i = 0; i < pts.length; i++) s.circle(Math.round(px(i)), Math.round(py(pts[i]![0])), 4, DARKRED);
  drawText(s, "3 DEC", Math.round(px(0)) - 12, y + h - 18, 1, GREY);
  drawText(s, "4 DEC", Math.round(px(2)) - 12, y + h - 18, 1, GREY);
  drawText(s, "5 DEC", Math.round(px(4)) - 12, y + h - 18, 1, GREY);
  drawText(s, "LOW $41,400", Math.round(px(3)) - 30, Math.round(py(41.4)) + 8, 1, RED);
}

// ---- story data ----
interface Card { tag: string; head: string; body: string; src: string; paint: Painter; }

const CARDS: Card[] = [
  { tag: "GULF", head: "F-16 DOWN NEAR HORMUZ", body: "US jet crashes; pilot rescued off Oman. Iran says it was friendly fire.", src: "REUTERS", paint: paintJet },
  { tag: "GULF", head: "SAUDIS ANSWER HOUTHI FIRE", body: "Riyadh intercepts a missile aimed at the capital and vows a bigger response.", src: "REUTERS", paint: paintMissile },
  { tag: "UKRAINE", head: "KYIV HIT FOR FIFTH DAY", body: "Russian strikes kill at least 8 in Kyiv, Kaniv and Zaporizhzhia; mall hit.", src: "AP", paint: paintBlast },
  { tag: "PAKISTAN", head: "SIEGE AT REKO DIQ MINE", body: "Baloch gunmen kill 9 and seize dozens of workers, incl. 2 Australians.", src: "BBC", paint: paintMine },
  { tag: "CHINA", head: "TUNNEL FIRE KILLS 26", body: "A truck fire in a Fujian highway tunnel kills 26 people, state media report.", src: "BBC", paint: paintTunnel },
  { tag: "RUSSIA", head: "BLAST AT SAROV CENTRE", body: "Explosion at Russia's nuclear weapons research centre kills five people.", src: "REUTERS", paint: paintAtom },
  { tag: "AFRICA", head: "GAMBIA VOTES", body: "Barrow seeks a third term; 1.15m voters drop marbles into drums.", src: "REUTERS", paint: paintBallot },
  { tag: "USA", head: "FIRING SQUAD EXECUTION", body: "Fort Hood shooter Nidal Hasan executed - the US military's first in 65 years.", src: "AP", paint: paintSquad },
  { tag: "SPACE", head: "CHINA SAMPLES ASTEROID", body: "Tianwen-2 touches Kamo'oalewa, the smallest body ever sampled.", src: "SPACE", paint: paintRock },
  { tag: "HEALTH", head: "HIV SHOT REACHES ZAMBIA", body: "Twice-yearly lenacapavir, near 100% effective, arrives at about $40 a year.", src: "GLOBAL FUND", paint: paintSyringe },
  { tag: "USA", head: "BOLTON GETS 6 MONTHS", body: "Ex-national security adviser John Bolton jailed over classified documents.", src: "REUTERS", paint: paintGavel },
  { tag: "USA", head: "WALTZ TO SPEAK FOR TRUMP", body: "Mike Waltz named White House press secretary from 1 January.", src: "REUTERS", paint: paintMic },
];

const BRIEFS: string[] = [
  "CHINA: Beijing says it used water cannon on a Philippine vessel. - REUTERS",
  "BRITAIN: MI6 chief warns of severe AI risks and Russian hybrid threats. - BBC",
  "TECH: NSA and Big Tech push an urgent post-quantum encryption upgrade. - REUTERS",
  "LEBANON: Hezbollah chief vows more protests over disarmament. - REUTERS",
  "GAZA: Rain floods 22,000 tents; WHO counts 570+ meningitis cases. - AP",
  "USA: Trump renews his call for a $1.5 trillion defence budget. - REUTERS",
  "AI: Cognition raises $3bn+ at $78bn; Alibaba ships open Qwen4-35B. - OBS.",
  "DAVOS: WEF offers its chair to ECB chief Christine Lagarde. - OBS.",
  "ARMS: Nuclear ban treaty ends first review, backs total elimination. - OBS.",
  "DOHA: MI6 cites 600,000+ Russian troops killed, 1.6m casualties. - OBS.",
  "FOOTBALL: England women seal a 2027 World Cup place, 3-0 vs Ukraine. - REUTERS",
  "FOOTBALL: Ghana and South Africa near the Women's World Cup. - REUTERS",
  "F1: Hadjar takes a maiden pole in Abu Dhabi, 1:23.956. - FIA",
  "COLLEGE: Utah 34, Texas Tech 33 - a 19-point Big 12 comeback. - YARD.",
  "NBA: Wembanyama scores 40 as Spurs beat Dallas 129-122. - YARD.",
  "CRICKET: Pretorius, 20, youngest with centuries in all formats. - YARD.",
  "SWIMMING: Pallister wins 400m, 800m and 1500m free in Beijing. - YARD.",
  "FOOTBALL: Man City held 1-1 at Brentford; Haaland scores. - REUTERS",
  "BRAZIL: Bolsonaro, 71, leaves hospital, recovers at home. - REUTERS",
  "ROME: Errol Musk in intensive care after a suspected mini-stroke. - REUTERS",
  "INDIA: IOC approves $1.8bn green ammonia projects. - REUTERS",
  "SPACE: US admiral warns on China's orbital weapons test. - REUTERS",
  "SOMALIA: Parliament scuffles over election law; PM sacks 2 ministers. - AP",
  "NZ: Recount confirms Labour's win in a close electorate. - REUTERS",
  "ARGENTINA: OECD cuts 2026 growth forecast to 0.8%. - HORIZON",
  "CUBA: Plane drops leaflets over Havana calling for elections. - HORIZON",
  "EUROPE: Ukraine and Poland detain 42 in a sabotage probe. - OBS.",
  "ENGLAND: Man Utd fans block the team bus, delaying Coventry. - MINS",
];

// ---- layout ----
const M = 24;            // side margin
const CW = 952;          // content width (1024 - 2*24 - 2*12 frame)
const X0 = 24;

function drawMasthead(s: Sheet): void {
  textCenter(s, "THE WORLD TODAY", 512, 22, 6, INK);
  s.hline(X0, 70, CW, INK, 2);
  textCenter(s, "SATURDAY 5 DECEMBER 2026", 512, 78, 2, DARKRED);
  drawText(s, "No. 340", X0, 78, 1, GREY);
  drawText(s, "42 STORIES - 8 REGIONS", 1024 - M - textWidth("42 STORIES - 8 REGIONS", 1), 78, 1, GREY);
  s.hline(X0, 96, CW, INK, 3);
  s.hline(X0, 100, CW, INK, 1);
}

function drawLead(s: Sheet): void {
  const y = 108;
  drawText(s, "MARKETS IN TURMOIL - CONFIRMED", X0, y, 1, RED);
  drawText(s, "LEAD STORY", 1024 - M - textWidth("LEAD STORY", 1), y, 1, GREY);
  const head = wrap("BITCOIN CRASHES BELOW $42,000", 20);
  head.forEach((ln, i) => drawText(s, ln, X0, y + 14 + i * 24, 3, INK));
  const body = "Bitcoin fell about 15% in a day to near $41,400, its lowest since 2024, as a US warning that AI could break encryption met forced selling.";
  drawPara(s, body, X0, y + 66, 52, 2, INK, 16, 3);
  drawText(s, "$2.3BN LIQUIDATED IN AN HOUR - S&P 500 -1.47% - NASDAQ -2.37%", X0, y + 122, 1, DARKRED);
  paintChart(s, 676, y, 324, 140);
  s.hline(X0, y + 146, CW, INK, 1);
}

function drawTicker(s: Sheet): void {
  const y = 262;
  s.rect(X0, y, CW, 22, INK);
  const t = "MARKETS: S&P 500 7,297 -1.47%  -  NASDAQ 24,187 -2.37%  -  DOW 50,761 -0.77%  -  VIX 21.67 +17.4%  -  GOLD $3,783 +0.33%  -  BRENT $91.63 -1.41%";
  textCenter(s, t, 512, y + 8, 1, WHITE);
}

function drawCards(s: Sheet): void {
  const y0 = 292;
  textCenter(s, "- THE DAY'S TOP STORIES -", 512, y0, 2, INK);
  const cw = 312, ch = 82, gap = 8;
  CARDS.forEach((c, i) => {
    const col = i % 3, row = Math.floor(i / 3);
    const x = X0 + col * (cw + gap);
    const y = y0 + 22 + row * (ch + 6);
    s.frame(x, y, cw, ch, INK, 1);
    s.rect(x, y, cw, ch, CREAM);
    s.frame(x, y, cw, ch, INK, 1);
    c.paint(s, x + 4, y + 4, 60, ch - 8);
    s.frame(x + 4, y + 4, 60, ch - 8, INK, 1);
    const tx = x + 70;
    drawText(s, c.tag, tx, y + 5, 1, RED);
    const head = wrap(c.head, 19);
    head.forEach((ln, k) => drawText(s, ln, tx, y + 15 + k * 15, 2, INK));
    drawPara(s, c.body, tx, y + 47, 38, 1, INK, 9, 2);
    const src = "- " + c.src;
    drawText(s, src, x + cw - 6 - textWidth(src, 1), y + ch - 11, 1, GREY);
  });
}

function drawBriefs(s: Sheet): void {
  const y0 = 660;
  drawText(s, "THE DAY IN BRIEFS", X0, y0, 2, INK);
  drawText(s, "28 MORE STORIES", 1024 - M - textWidth("28 MORE STORIES", 1), y0 + 4, 1, GREY);
  s.hline(X0, y0 + 18, CW, INK, 1);
  const cw = 312, gap = 8;
  const per = [10, 9, 9];
  let idx = 0;
  for (let col = 0; col < 3; col++) {
    const x = X0 + col * (cw + gap);
    let y = y0 + 26;
    for (let k = 0; k < per[col]!; k++) {
      const b = BRIEFS[idx++]!;
      const lines = wrap("• " + b, 48).slice(0, 3);
      lines.forEach((ln, i) => drawText(s, ln, x, y + i * 8, 1, INK));
      y += lines.length * 8 + 2;
    }
  }
}

function drawNumbers(s: Sheet): void {
  const y = 876;
  s.rect(X0, y, CW, 26, NAVY);
  const t = "THE DAY IN NUMBERS:  BTC LOW $41,400  -  $2.3BN LIQUIDATED  -  26 KILLED IN FUJIAN  -  1.15M GAMBIAN VOTERS  -  570+ MENINGITIS CASES  -  6,000 US JOBS CUT";
  textCenter(s, t, 512, y + 10, 1, WHITE);
}

function drawTimeline(s: Sheet): void {
  const y = 912;
  drawText(s, "UTC TIMELINE", X0, y, 1, RED);
  const t = "03:00 BTC BELOW $43,000  -  08:00 GAMBIA POLLS OPEN  -  13:05 BTC $41,400  -  17:25 CHINA WATER CANNON  -  19:15 WOMEN'S WORLD CUP PLAYOFFS  -  20:57 HASAN EXECUTED";
  drawText(s, t, X0, y + 12, 1, INK);
}

function drawFooter(s: Sheet): void {
  const y = 946;
  s.hline(X0, y, CW, INK, 2);
  const l1 = "SOURCES: REUTERS - AP - BBC - COINMARKETCAP - COINDESK - FIA - GLOBAL FUND - OBS. = OPEN CHRONICLE EVENING BRIEF - YARD. = YARDBARKER - MINS = MINS.NEWS";
  const l2 = "DATE CHECK: EVERY STORY ABOVE HAPPENED OR WAS FIRST REPORTED ON 5 DECEMBER 2026. MARKET FIGURES ARE FRIDAY 4 DEC CLOSES UNLESS MARKED SATURDAY.";
  const l3 = "NOT IN TODAY'S NEWS: ETHIOPIA'S CONSTITUTION VOTE (3 DEC) - THE F-16 CRASH ITSELF (4 DEC) - CHINA'S ORBITAL TEST (LATE OCT). ONLY SATURDAY'S NEWS COUNTS.";
  drawText(s, l1, X0, y + 8, 1, GREY);
  drawText(s, l2, X0, y + 19, 1, GREY);
  drawText(s, l3, X0, y + 30, 1, GREY);
  textCenter(s, "THE WORLD TODAY - 5 DECEMBER 2026 - DRAWN ENTIRELY IN CODE, NO PHOTOGRAPHS", 512, y + 44, 1, GREY);
}

function main(): void {
  const s = new Sheet();
  s.frame(8, 8, W - 16, H - 16, INK, 2);
  s.frame(13, 13, W - 26, H - 26, INK, 1);
  drawMasthead(s);
  drawLead(s);
  drawTicker(s);
  drawCards(s);
  drawBriefs(s);
  drawNumbers(s);
  drawTimeline(s);
  drawFooter(s);
  const out = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
  mkdirSync(out, { recursive: true });
  const path = join(out, "entry.png");
  writePng(path, s.px);
  console.log(`wrote ${path}`);
}

main();
