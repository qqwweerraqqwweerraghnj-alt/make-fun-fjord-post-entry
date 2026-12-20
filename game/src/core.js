// FJORD POST — core math, seeded random, camera projection and the draw-list
// both renderers consume. The browser paints the list on a canvas; the Node
// screenshot tool rasterises the same list into PNGs, so screenshots are real
// renders of this code, not mock-ups.
(function (root) {
  'use strict';
  var FP = root.FP || (root.FP = {});

  FP.clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  FP.lerp = function (a, b, t) { return a + (b - a) * t; };
  FP.sign = function (v) { return v < 0 ? -1 : 1; };
  FP.dist2 = function (ax, az, bx, bz) { var dx = ax - bx, dz = az - bz; return Math.sqrt(dx * dx + dz * dz); };
  FP.wrapAngle = function (a) { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
  FP.headingDeg = function (yaw) { var d = Math.round(yaw * 180 / Math.PI) % 360; return d < 0 ? d + 360 : d; };
  FP.pad3 = function (n) { return ('00' + Math.round(n)).slice(-3); };

  // Deterministic RNG so every sortie, village and floe field is stable.
  FP.rng = function (seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  FP.shade = function (hex, f) {
    var n = parseInt(hex.slice(1), 16);
    var r = FP.clamp(Math.round(((n >> 16) & 255) * f), 0, 255);
    var g = FP.clamp(Math.round(((n >> 8) & 255) * f), 0, 255);
    var b = FP.clamp(Math.round((n & 255) * f), 0, 255);
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  };
  FP.mix = function (hexA, hexB, t) {
    var a = parseInt(hexA.slice(1), 16), b = parseInt(hexB.slice(1), 16);
    var r = Math.round(FP.lerp((a >> 16) & 255, (b >> 16) & 255, t));
    var g = Math.round(FP.lerp((a >> 8) & 255, (b >> 8) & 255, t));
    var bl = Math.round(FP.lerp(a & 255, b & 255, t));
    return 'rgb(' + r + ',' + g + ',' + bl + ')';
  };

  // Camera: yaw 0 faces +Z (north up the fjord), pitch up positive.
  FP.makeCamera = function (x, y, z, yaw, pitch) {
    var cp = Math.cos(pitch), sp = Math.sin(pitch);
    var f = [Math.sin(yaw) * cp, sp, Math.cos(yaw) * cp];
    var r = [Math.cos(yaw), 0, -Math.sin(yaw)];
    var u = [f[1] * r[2] - f[2] * r[1], f[2] * r[0] - f[0] * r[2], f[0] * r[1] - f[1] * r[0]];
    return { x: x, y: y, z: z, yaw: yaw, pitch: pitch, f: f, r: r, u: u };
  };

  // Project a world point; returns screen x/y, depth and pixel scale, or null
  // when behind the near plane.
  FP.project = function (cam, p, w, h) {
    var dx = p[0] - cam.x, dy = p[1] - cam.y, dz = p[2] - cam.z;
    var cz = dx * cam.f[0] + dy * cam.f[1] + dz * cam.f[2];
    if (cz < 1.2) return null;
    var cx = dx * cam.r[0] + dy * cam.r[1] + dz * cam.r[2];
    var cy = dx * cam.u[0] + dy * cam.u[1] + dz * cam.u[2];
    var focal = h * 0.92;
    return { x: w / 2 + cx / cz * focal, y: h / 2 - cy / cz * focal, z: cz, s: focal / cz };
  };

  // A draw list is plain data: gradient / poly / line / circle / rect / text.
  FP.DrawList = function () { this.cmds = []; };
  FP.DrawList.prototype.gradient = function (x, y, w, h, stops) {
    this.cmds.push({ t: 'grad', x: x, y: y, w: w, h: h, stops: stops });
  };
  FP.DrawList.prototype.poly = function (pts, color, alpha) {
    this.cmds.push({ t: 'poly', pts: pts, c: color, a: alpha == null ? 1 : alpha });
  };
  FP.DrawList.prototype.line = function (x1, y1, x2, y2, color, width, alpha) {
    this.cmds.push({ t: 'line', x1: x1, y1: y1, x2: x2, y2: y2, c: color, w: width || 1, a: alpha == null ? 1 : alpha });
  };
  FP.DrawList.prototype.circle = function (x, y, r, color, alpha) {
    this.cmds.push({ t: 'circle', x: x, y: y, r: r, c: color, a: alpha == null ? 1 : alpha });
  };
  FP.DrawList.prototype.rect = function (x, y, w, h, color, alpha, radius) {
    this.cmds.push({ t: 'rect', x: x, y: y, w: w, h: h, c: color, a: alpha == null ? 1 : alpha, r: radius || 0 });
  };
  FP.DrawList.prototype.text = function (str, x, y, size, color, align, weight) {
    this.cmds.push({ t: 'text', s: String(str), x: x, y: y, size: size, c: color, align: align || 'left', weight: weight || 700 });
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = FP;
})(typeof window !== 'undefined' ? window : globalThis);
