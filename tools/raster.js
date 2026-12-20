// FJORD POST — screenshot rasteriser (Node, standard library only).
// Paints the exact draw list the browser canvas paints (game/src/*.js) into a
// 1280x720 PNG: scanline polygon fill, thick lines, circles, rounded rects,
// vertical gradients and a small bitmap font for HUD text. This is how the
// entry screenshots are taken — real renders of the game's own code.
'use strict';
const zlib = require('node:zlib');

// 5x7 bitmap font, rows top to bottom, '#' = ink.
const FONT = {
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
  C: ['.####', '#....', '#....', '#....', '#....', '#....', '.####'],
  D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  F: ['#####', '#....', '#....', '####.', '#....', '#....', '#....'],
  G: ['.####', '#....', '#....', '#.###', '#...#', '#...#', '.###.'],
  H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  I: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '#####'],
  J: ['..###', '...#.', '...#.', '...#.', '...#.', '#..#.', '.##..'],
  K: ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'],
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  M: ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'],
  N: ['#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  Q: ['.###.', '#...#', '#...#', '#...#', '#.#.#', '#..#.', '.##.#'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  V: ['#...#', '#...#', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
  W: ['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '##.##', '#...#'],
  X: ['#...#', '.#.#.', '..#..', '..#..', '..#..', '.#.#.', '#...#'],
  Y: ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'],
  Z: ['#####', '....#', '...#.', '..#..', '.#...', '#....', '#####'],
  '0': ['.###.', '#..##', '#.#.#', '##..#', '#...#', '#...#', '.###.'],
  '1': ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '#####'],
  '2': ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####'],
  '3': ['#####', '...#.', '..#..', '...#.', '....#', '#...#', '.###.'],
  '4': ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'],
  '5': ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
  '6': ['.###.', '#....', '#....', '####.', '#...#', '#...#', '.###.'],
  '7': ['#####', '....#', '...#.', '..#..', '..#..', '..#..', '..#..'],
  '8': ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
  '9': ['.###.', '#...#', '#...#', '.####', '....#', '....#', '.###.'],
  ' ': ['.....', '.....', '.....', '.....', '.....', '.....', '.....'],
  '-': ['.....', '.....', '.....', '#####', '.....', '.....', '.....'],
  '.': ['.....', '.....', '.....', '.....', '.....', '.##..', '.##..'],
  ',': ['.....', '.....', '.....', '.....', '.##..', '.##..', '#....'],
  ':': ['.....', '.##..', '.##..', '.....', '.##..', '.##..', '.....'],
  '/': ['....#', '...#.', '...#.', '..#..', '.#...', '.#...', '#....'],
  '+': ['.....', '..#..', '..#..', '#####', '..#..', '..#..', '.....'],
  '%': ['##..#', '##.#.', '...#.', '..#..', '.#...', '.#.##', '#..##'],
  '!': ['..#..', '..#..', '..#..', '..#..', '..#..', '.....', '..#..'],
  "'": ['..#..', '..#..', '.#...', '.....', '.....', '.....', '.....'],
  '(': ['...#.', '..#..', '.#...', '.#...', '.#...', '..#..', '...#.'],
  ')': ['.#...', '..#..', '...#.', '...#.', '...#.', '..#..', '.#...'],
  '°': ['.##..', '#..#.', '#..#.', '.##..', '.....', '.....', '.....'],
  '◆': ['..#..', '.###.', '#####', '#####', '.###.', '..#..', '.....'],
  '·': ['.....', '.....', '.##..', '.##..', '.....', '.....', '.....'],
  '—': ['.....', '.....', '.....', '#####', '.....', '.....', '.....'],
  'x': ['.....', '#...#', '.#.#.', '..#..', '.#.#.', '#...#', '.....']
};

function parseColor(c) {
  if (c[0] === '#') { const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  const m = c.match(/rgb\((\d+),(\d+),(\d+)\)/);
  return m ? [+m[1], +m[2], +m[3]] : [255, 0, 255];
}

class Raster {
  constructor(w, h) { this.w = w; this.h = h; this.buf = new Uint8Array(w * h * 3); }
  blend(x, y, rgb, a) {
    x |= 0; y |= 0;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h || a <= 0) return;
    const i = (y * this.w + x) * 3, ia = 1 - a;
    this.buf[i] = rgb[0] * a + this.buf[i] * ia;
    this.buf[i + 1] = rgb[1] * a + this.buf[i + 1] * ia;
    this.buf[i + 2] = rgb[2] * a + this.buf[i + 2] * ia;
  }
  rect(x, y, w, h, rgb, a, radius) {
    const x0 = Math.max(0, Math.floor(x)), x1 = Math.min(this.w - 1, Math.ceil(x + w));
    const y0 = Math.max(0, Math.floor(y)), y1 = Math.min(this.h - 1, Math.ceil(y + h));
    const r = Math.min(radius || 0, w / 2, h / 2);
    for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) {
      if (r > 0) {
        const dx = Math.max(x + r - xx, xx - (x + w - r), 0);
        const dy = Math.max(y + r - yy, yy - (y + h - r), 0);
        if (dx * dx + dy * dy > r * r) continue;
      }
      this.blend(xx, yy, rgb, a);
    }
  }
  gradient(x, y, w, h, stops) {
    const cols = stops.map(s => [s[0], parseColor(s[1])]);
    for (let yy = Math.max(0, y | 0); yy < Math.min(this.h, y + h); yy++) {
      const t = (yy - y) / h;
      let rgb = cols[cols.length - 1][1];
      for (let i = 1; i < cols.length; i++) {
        if (t <= cols[i][0]) {
          const f = (t - cols[i - 1][0]) / Math.max(1e-6, cols[i][0] - cols[i - 1][0]);
          rgb = cols[i - 1][1].map((v, k) => v + (cols[i][1][k] - v) * f);
          break;
        }
      }
      for (let xx = Math.max(0, x | 0); xx < Math.min(this.w, x + w); xx++) this.blend(xx, yy, rgb, 1);
    }
  }
  poly(pts, rgb, a) {
    let minY = Infinity, maxY = -Infinity;
    pts.forEach(p => { minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]); });
    minY = Math.max(0, Math.floor(minY)); maxY = Math.min(this.h - 1, Math.ceil(maxY));
    for (let y = minY; y <= maxY; y++) {
      const xs = [];
      for (let i = 0; i < pts.length; i++) {
        const p1 = pts[i], p2 = pts[(i + 1) % pts.length];
        if ((p1[1] <= y && p2[1] > y) || (p2[1] <= y && p1[1] > y)) {
          xs.push(p1[0] + (y - p1[1]) / (p2[1] - p1[1]) * (p2[0] - p1[0]));
        }
      }
      xs.sort((m, n) => m - n);
      for (let i = 0; i + 1 < xs.length; i += 2) {
        const x0 = Math.max(0, Math.floor(xs[i])), x1 = Math.min(this.w - 1, Math.ceil(xs[i + 1]));
        for (let x = x0; x <= x1; x++) this.blend(x, y, rgb, a);
      }
    }
  }
  line(x1, y1, x2, y2, rgb, width, a) {
    const dist = Math.hypot(x2 - x1, y2 - y1), steps = Math.max(1, Math.ceil(dist));
    const r = Math.max(0.6, width / 2);
    for (let i = 0; i <= steps; i++) {
      const cx = x1 + (x2 - x1) * i / steps, cy = y1 + (y2 - y1) * i / steps;
      for (let yy = Math.floor(cy - r); yy <= cy + r; yy++)
        for (let xx = Math.floor(cx - r); xx <= cx + r; xx++)
          if ((xx - cx) ** 2 + (yy - cy) ** 2 <= r * r + 0.4) this.blend(xx, yy, rgb, a);
    }
  }
  circle(x, y, r, rgb, a) {
    for (let yy = Math.floor(y - r); yy <= y + r; yy++)
      for (let xx = Math.floor(x - r); xx <= x + r; xx++)
        if ((xx - x) ** 2 + (yy - y) ** 2 <= r * r) this.blend(xx, yy, rgb, a);
  }
  text(str, x, y, size, rgb, align, weight) {
    const scale = size / 7, cw = 6 * scale;
    const textW = str.length * cw - scale;
    let startX = align === 'center' ? x - textW / 2 : align === 'right' ? x - textW : x;
    const top = y - size;
    // soft shadow, like the canvas painter
    this.textPass(str, startX + 2, top + 2, scale, [0, 0, 0], 0.45, weight);
    this.textPass(str, startX, top, scale, rgb, 1, weight);
  }
  textPass(str, startX, top, scale, rgb, a, weight) {
    const bold = weight >= 800 ? Math.max(1, scale * 0.32) : 0;
    [...str.toUpperCase()].forEach((ch, ci) => {
      const glyph = FONT[ch] || FONT[' '];
      glyph.forEach((row, ry) => {
        [...row].forEach((cell, rx) => {
          if (cell !== '#') return;
          const px = startX + ci * 6 * scale + rx * scale;
          const py = top + ry * scale;
          this.rect(px, py, scale + bold, scale + bold * 0.6, rgb, a, 0);
        });
      });
    });
  }
  paint(dl) {
    dl.cmds.forEach(c => {
      const rgb = c.c ? parseColor(c.c) : null, a = c.a == null ? 1 : c.a;
      if (c.t === 'grad') this.gradient(c.x, c.y, c.w, c.h, c.stops);
      else if (c.t === 'poly') this.poly(c.pts, rgb, a);
      else if (c.t === 'line') this.line(c.x1, c.y1, c.x2, c.y2, rgb, c.w, a);
      else if (c.t === 'circle') this.circle(c.x, c.y, Math.max(0.7, c.r), rgb, a);
      else if (c.t === 'rect') this.rect(c.x, c.y, c.w, c.h, rgb, a, c.r);
      else if (c.t === 'text') this.text(c.s, c.x, c.y, c.size, rgb, c.align, c.weight);
    });
  }
  toPNG() {
    const raw = Buffer.alloc((this.w * 3 + 1) * this.h);
    for (let y = 0; y < this.h; y++) {
      raw[y * (this.w * 3 + 1)] = 0;
      Buffer.from(this.buf.buffer, y * this.w * 3, this.w * 3).copy(raw, y * (this.w * 3 + 1) + 1);
    }
    const idat = zlib.deflateSync(raw, { level: 9 });
    function chunk(type, data) {
      const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
      const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
      const crc = Buffer.alloc(4); crc.writeUInt32BE(zlib.crc32(body) >>> 0);
      return Buffer.concat([len, body, crc]);
    }
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(this.w, 0); ihdr.writeUInt32BE(this.h, 4);
    ihdr[8] = 8; ihdr[9] = 2; // 8-bit RGB
    return Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))
    ]);
  }
}
module.exports = { Raster };
