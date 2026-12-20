// FJORD POST — software 3D renderer. Every frame the scene is projected into
// a painter-sorted list of flat-shaded polygons (low-poly fjord, twin-float
// seaplane, ship, village, aurora), then handed to the draw list. The browser
// paints it on canvas; the screenshot tool rasterises the identical list.
(function (root) {
  'use strict';
  var FP = root.FP || (root.FP = {});

  function hexRgb(hex) { var n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function rgbHex(r, g, b) {
    function p(v) { return ('0' + FP.clamp(Math.round(v), 0, 255).toString(16)).slice(-2); }
    return '#' + p(r) + p(g) + p(b);
  }
  FP.tint = function (hex, f) { var c = hexRgb(hex); return rgbHex(c[0] * f, c[1] * f, c[2] * f); };
  FP.blend = function (a, b, t) {
    var ca = hexRgb(a), cb = hexRgb(b);
    return rgbHex(FP.lerp(ca[0], cb[0], t), FP.lerp(ca[1], cb[1], t), FP.lerp(ca[2], cb[2], t));
  };

  // Scene builder: add world-space polygons, flush sorted far-to-near.
  function Scene(cam, w, h, mission) {
    this.cam = cam; this.w = w; this.h = h; this.mission = mission;
    this.items = [];
  }
  Scene.prototype.fogged = function (color, depth) {
    var t = FP.clamp((depth - 1300) / 5600, 0, 0.6);
    return t > 0.01 ? FP.blend(color, this.mission.fog, t) : color;
  };
  Scene.prototype.poly = function (pts, color, alpha) {
    // Clip against the near plane in camera space so big ground/water
    // polygons still fill the foreground instead of vanishing whole.
    var cam = this.cam, clipped = [], i;
    function toCam(p) {
      var dx = p[0] - cam.x, dy = p[1] - cam.y, dz = p[2] - cam.z;
      return [dx * cam.r[0] + dy * cam.r[1] + dz * cam.r[2],
              dx * cam.u[0] + dy * cam.u[1] + dz * cam.u[2],
              dx * cam.f[0] + dy * cam.f[1] + dz * cam.f[2]];
    }
    var poly = pts.map(toCam);
    for (i = 0; i < poly.length; i++) {
      var cur = poly[i], prev = poly[(i + poly.length - 1) % poly.length];
      var curIn = cur[2] >= 1.2, prevIn = prev[2] >= 1.2;
      if (curIn !== prevIn) {
        var t = (1.2 - prev[2]) / (cur[2] - prev[2]);
        clipped.push([prev[0] + (cur[0] - prev[0]) * t, prev[1] + (cur[1] - prev[1]) * t, 1.2]);
      }
      if (curIn) clipped.push(cur);
    }
    if (clipped.length < 3) return;
    var focal = this.h * 0.92, screen = [], depth = 0;
    for (i = 0; i < clipped.length; i++) {
      var q = clipped[i];
      screen.push([this.w / 2 + q[0] / q[2] * focal, this.h / 2 - q[1] / q[2] * focal]);
      depth += q[2];
    }
    depth /= clipped.length;
    if (depth > 9000) return;
    this.items.push({ kind: 'poly', pts: screen, c: this.fogged(color, depth), a: alpha == null ? 1 : alpha, d: depth });
  };
  Scene.prototype.line = function (a, b, color, width, alpha) {
    var pa = FP.project(this.cam, a, this.w, this.h), pb = FP.project(this.cam, b, this.w, this.h);
    if (!pa || !pb) return;
    var d = (pa.z + pb.z) / 2;
    this.items.push({ kind: 'line', x1: pa.x, y1: pa.y, x2: pb.x, y2: pb.y,
      c: this.fogged(color, d), w: Math.max(1, width * pa.s), a: alpha == null ? 1 : alpha, d: d });
  };
  Scene.prototype.dot = function (p, radius, color, alpha) {
    var q = FP.project(this.cam, p, this.w, this.h);
    if (!q) return;
    this.items.push({ kind: 'circle', x: q.x, y: q.y, r: Math.max(1.2, radius * q.s), c: color, a: alpha == null ? 1 : alpha, d: q.z });
  };
  Scene.prototype.flush = function (dl) {
    this.items.sort(function (a, b) { return b.d - a.d; });
    this.items.forEach(function (it) {
      if (it.kind === 'poly') dl.poly(it.pts, it.c, it.a);
      else if (it.kind === 'line') dl.line(it.x1, it.y1, it.x2, it.y2, it.c, it.w, it.a);
      else dl.circle(it.x, it.y, it.r, it.c, it.a);
    });
  };

  // Axis-aligned (optionally yawed) box with three shade levels.
  function box(sc, cx, cy, cz, sx, sy, sz, color, yaw) {
    var hx = sx / 2, hy = sy / 2, hz = sz / 2, c = Math.cos(yaw || 0), s = Math.sin(yaw || 0);
    function pt(x, y, z) { return [cx + x * c + z * s, cy + y, cz - x * s + z * c]; }
    var A = pt(-hx, -hy, -hz), B = pt(hx, -hy, -hz), C = pt(hx, -hy, hz), D = pt(-hx, -hy, hz);
    var E = pt(-hx, hy, -hz), F = pt(hx, hy, -hz), G = pt(hx, hy, hz), H = pt(-hx, hy, hz);
    sc.poly([E, F, G, H], FP.tint(color, 1.12));
    sc.poly([A, B, F, E], FP.tint(color, 0.72));
    sc.poly([B, C, G, F], FP.tint(color, 0.88));
    sc.poly([C, D, H, G], FP.tint(color, 0.8));
    sc.poly([D, A, E, H], FP.tint(color, 0.62));
  }
  function cone(sc, cx, cy, cz, r, h, color, snowColor, sides) {
    sides = sides || 7;
    for (var i = 0; i < sides; i++) {
      var a1 = i / sides * Math.PI * 2, a2 = (i + 1) / sides * Math.PI * 2;
      var p1 = [cx + Math.cos(a1) * r, cy, cz + Math.sin(a1) * r];
      var p2 = [cx + Math.cos(a2) * r, cy, cz + Math.sin(a2) * r];
      var apex = [cx, cy + h, cz];
      var f = 0.72 + 0.4 * Math.abs(Math.sin(a1 + 0.6));
      sc.poly([p1, p2, apex], FP.tint(color, f));
      if (snowColor) {
        var m1 = [FP.lerp(p1[0], apex[0], 0.55), FP.lerp(p1[1], apex[1], 0.55), FP.lerp(p1[2], apex[2], 0.55)];
        var m2 = [FP.lerp(p2[0], apex[0], 0.55), FP.lerp(p2[1], apex[1], 0.55), FP.lerp(p2[2], apex[2], 0.55)];
        sc.poly([m1, m2, apex], FP.tint(snowColor, 0.9 + 0.14 * Math.sin(a1)));
      }
    }
  }
  function prismRoof(sc, cx, cy, cz, sx, sy, sz, color) {
    var hx = sx / 2, hz = sz / 2;
    var a = [cx - hx, cy, cz - hz], b = [cx + hx, cy, cz - hz], c = [cx + hx, cy, cz + hz], d = [cx - hx, cy, cz + hz];
    var e = [cx, cy + sy, cz - hz], f = [cx, cy + sy, cz + hz];
    sc.poly([a, e, f, d], FP.tint(color, 0.85));
    sc.poly([b, c, f, e], FP.tint(color, 1.05));
    sc.poly([a, b, e], FP.tint(color, 0.7));
    sc.poly([d, f, c], FP.tint(color, 0.95));
  }

  function drawSky(dl, st, w, h) {
    var m = st.mission;
    dl.gradient(0, 0, w, h, [[0, m.sky[0]], [0.55, m.sky[1]], [0.82, m.sky[2]], [1, m.sky[2]]]);
    var rnd = FP.rng(42), i;
    if (m.aurora || m.ambient < 0.7) {
      for (i = 0; i < 130; i++) dl.circle(rnd() * w, rnd() * h * 0.5, rnd() * 1.4 + 0.4, '#ffffff', 0.35 + rnd() * 0.6);
    }
    // Sun / moon disc placed by azimuth relative to the camera.
    var rel = FP.wrapAngle(m.sunAz - st.cam.yaw);
    if (Math.abs(rel) < 1.2) {
      var sx = w / 2 + Math.tan(rel) * h * 0.92;
      var sy = h * 0.62 - m.sunEl * h * 0.85 - st.cam.pitch * h * 0.7;
      dl.circle(sx, sy, h * 0.055, m.sun, 0.28);
      dl.circle(sx, sy, h * 0.034, m.sun, 0.95);
    }
    if (m.aurora) {
      for (var band = 0; band < 3; band++) {
        var pts = [], pts2 = [], phase = st.time * 0.12 + band * 1.7;
        for (var x = -40; x <= w + 40; x += 40) {
          var y = h * (0.1 + band * 0.07) + Math.sin(x / w * 5.2 + phase) * h * 0.055 + Math.sin(x / w * 11 + phase * 2) * h * 0.02;
          pts.push([x, y]); pts2.push([x, y + h * (0.16 - band * 0.03)]);
        }
        dl.poly(pts.concat(pts2.reverse()), band === 1 ? '#37e0a0' : '#2bb673', 0.24 - band * 0.04);
        dl.poly(pts.map(function (p) { return [p[0], p[1] + 4]; }).concat(pts.slice().reverse()), '#a8ffd8', 0.35);
      }
    }
    // Faceted clouds drifting with the world.
    var crnd = FP.rng(777);
    for (i = 0; i < 16; i++) {
      var cz = ((i * 613 + st.time * 6) % 7000) + st.plane.z - 600;
      var cx = (crnd() * 2 - 1) * 900, cy = 420 + crnd() * 220;
      var p = FP.project(st.cam, [cx, cy, cz], w, h);
      if (!p || p.z > 6500) continue;
      var cw = 150 * p.s, chh = 20 * p.s, col = FP.blend('#ffffff', m.sky[1], m.aurora ? 0.75 : 0.25);
      dl.poly([[p.x - cw, p.y], [p.x - cw * 0.4, p.y - chh], [p.x + cw * 0.5, p.y - chh * 0.8], [p.x + cw, p.y], [p.x + cw * 0.4, p.y + chh * 0.5], [p.x - cw * 0.5, p.y + chh * 0.5]], col, m.blizzard ? 0.55 : 0.8);
    }
  }

  function drawWaterAndShore(sc, st) {
    var m = st.mission, W = FP.WORLD, z0 = Math.max(-700, st.plane.z - 900), z1 = st.plane.z + 6800;
    // Water in long strips with alternating sheen + a sun glitter lane.
    for (var z = z0; z < z1; z += 340) {
      var f = 0.94 + 0.1 * Math.sin(z * 0.01);
      sc.poly([[-W.halfWidth - 60, 0, z], [W.halfWidth + 60, 0, z], [W.halfWidth + 60, 0, z + 340], [-W.halfWidth - 60, 0, z + 340]],
        FP.tint(m.water, f * m.ambient + 0.12));
    }
    var laneX = Math.sin(m.sunAz) * 180;
    sc.poly([[laneX - 24, 0.4, z0], [laneX + 24, 0.4, z0], [laneX + 64, 0.4, z1], [laneX - 64, 0.4, z1]],
      m.aurora ? '#2e8f6e' : m.sun, m.aurora ? 0.16 : 0.1);
    // Snowy shores rising to the mountain walls.
    [-1, 1].forEach(function (side) {
      sc.poly([[side * (W.halfWidth - 40), 0, z0], [side * (W.halfWidth + 420), 150, z0],
               [side * (W.halfWidth + 420), 150, z1], [side * (W.halfWidth - 40), 0, z1]],
        FP.tint(m.snow, 0.92 * m.ambient + 0.08));
      sc.poly([[side * (W.halfWidth - 46), 1, z0], [side * (W.halfWidth - 8), 3, z0],
               [side * (W.halfWidth - 8), 3, z1], [side * (W.halfWidth - 46), 1, z1]], '#cfe3ee');
    });
  }

  function drawScenery(sc, st) {
    var m = st.mission, world = st.world, pz = st.plane.z;
    world.mountains.forEach(function (mt) {
      if (mt.z < pz - 1100 || mt.z > pz + 6800) return;
      cone(sc, mt.x, -10, mt.z, mt.r, mt.h, FP.tint(m.rock, m.ambient + 0.15), m.snow, 7);
    });
    world.floes.forEach(function (fl) {
      if (fl.z < pz - 500 || fl.z > pz + 4200) return;
      var pts = [];
      for (var i = 0; i < 6; i++) {
        var a = fl.a + i / 6 * Math.PI * 2, rr = fl.r * (0.75 + 0.35 * Math.sin(i * 2.3 + fl.a));
        pts.push([fl.x + Math.cos(a) * rr, 1.6, fl.z + Math.sin(a) * rr]);
      }
      sc.poly(pts, FP.tint('#e8f2f8', m.ambient + 0.1));
    });
    world.bergs.forEach(function (bg) {
      if (bg.z < pz - 600 || bg.z > pz + 5000) return;
      cone(sc, bg.x, 0, bg.z, bg.r, bg.h, '#bcd9ea', '#f2f9fd', 6);
    });
    world.trees.forEach(function (tr) {
      if (tr.z < pz - 500 || tr.z > pz + 3000) return;
      cone(sc, tr.x, 6, tr.z, 11 * tr.s, 34 * tr.s, FP.tint('#1e4d3a', m.ambient + 0.2), null, 6);
    });
    world.houses.forEach(function (hs) {
      if (hs.z < pz - 700 || hs.z > pz + 5200) return;
      box(sc, hs.x, hs.h / 2 + 2, hs.z, hs.w, hs.h, hs.d, FP.tint('#b23a2e', m.ambient + 0.18));
      prismRoof(sc, hs.x, hs.h + 2, hs.z, hs.w + 4, hs.h * 0.55, hs.d + 4, hs.roof);
      if (hs.lit) sc.dot([hs.x - hs.w / 2 - 1, hs.h * 0.55, hs.z], 2.4, '#ffd98a', 0.95);
    });
    // Jetty + crates at Rodvig.
    box(sc, world.jetty.x, 3, world.jetty.z, 90, 5, 26, '#6b5138');
    box(sc, world.jetty.x - 22, 11, world.jetty.z, 15, 13, 15, '#c98f3d');
    box(sc, world.jetty.x + 8, 10, world.jetty.z + 4, 12, 11, 12, '#8a5a30');
    // Lighthouse with a sweeping beam at dusk/night.
    var lh = world.lighthouse;
    for (var seg = 0; seg < 4; seg++) {
      cone(sc, lh.x, seg * 22, lh.z, 17 - seg * 2.4, 24, seg % 2 ? '#e8e2d4' : '#c23b2e', null, 8);
    }
    sc.dot([lh.x, 94, lh.z], 5, '#ffe9a8', 0.95);
    if (m.ambient < 0.9) {
      var ba = st.time * 0.5;
      sc.poly([[lh.x, 94, lh.z],
        [lh.x + Math.sin(ba) * 620, 30, lh.z + Math.cos(ba) * 620],
        [lh.x + Math.sin(ba + 0.16) * 620, 8, lh.z + Math.cos(ba + 0.16) * 620]], '#ffe9a8', 0.13);
    }
    // Glacier tongue spilling off the west wall.
    var gl = world.glacier;
    sc.poly([[gl.x - 260, 190, gl.z - 320], [gl.x + 200, 26, gl.z - 180], [gl.x + 230, 8, gl.z + 260], [gl.x - 240, 170, gl.z + 340]],
      FP.tint('#a9cfe4', m.ambient + 0.15));
    sc.line([gl.x - 60, 120, gl.z - 200], [gl.x + 120, 40, gl.z + 80], '#6fa8c8', 3, 0.8);
    sc.line([gl.x - 140, 150, gl.z + 60], [gl.x + 60, 55, gl.z + 240], '#6fa8c8', 3, 0.8);
  }

  function drawShip(sc, st) {
    var ship = st.world.ship, m = st.mission;
    box(sc, ship.x, 9, ship.z, 44, 17, 190, FP.tint('#37424e', m.ambient + 0.2));
    box(sc, ship.x, 20, ship.z + 62, 38, 12, 46, FP.tint('#8c3b30', m.ambient + 0.2));
    box(sc, ship.x, 34, ship.z - 66, 30, 20, 30, '#e6e0d0');
    box(sc, ship.x, 52, ship.z - 66, 8, 18, 8, '#2c333c');
    box(sc, ship.x - 10, 30, ship.z + 6, 17, 13, 34, '#c96a2e');
    box(sc, ship.x + 11, 30, ship.z + 6, 17, 13, 34, '#2e6e8c');
    box(sc, ship.x, 30, ship.z + 42, 20, 13, 26, '#3f8c5a');
    // Crane over the stern with the mail crate hanging for the scoop.
    sc.line([ship.x, 26, ship.z - 30], [ship.x, 74, ship.z - 30], '#22282f', 2.2);
    sc.line([ship.x, 74, ship.z - 30], [ship.x, 66, ship.z - 104], '#22282f', 2.2);
    if (!st.cargo) {
      sc.line([ship.x, 66, ship.z - 104], [ship.x, 44, ship.z - 104], '#22282f', 1.2);
      box(sc, ship.x, 36, ship.z - 104, 17, 15, 17, '#e0a83c');
      sc.dot([ship.x, 36, ship.z - 104], 13, '#ffd98a', 0.3);
    }
    // Wake.
    sc.poly([[ship.x - 20, 0.6, ship.z - 95], [ship.x + 20, 0.6, ship.z - 95],
             [ship.x + 58, 0.6, ship.z - 330], [ship.x - 58, 0.6, ship.z - 330]], '#ffffff', 0.22);
  }

  function drawObjectives(sc, st) {
    var obj = st.objectives[st.objIndex];
    st.thermals.forEach(function (th) {
      if (th.z < st.plane.z - 400 || th.z > st.plane.z + 4200) return;
      for (var i = 0; i < 3; i++) {
        var a = st.time * 1.6 + i * 2.1;
        sc.line([th.x + Math.cos(a) * th.r * 0.7, 0, th.z + Math.sin(a) * th.r * 0.7],
                [th.x + Math.cos(a + 2.4) * th.r * 0.45, 300, th.z + Math.sin(a + 2.4) * th.r * 0.45], '#bfe8ff', 2.0, 0.2);
      }
      sc.dot([th.x, 150, th.z], 26, '#bfe8ff', 0.12);
    });
    if (!obj) return;
    var pulse = 0.75 + 0.25 * Math.sin(st.time * 4);
    if (obj.type === 'gate') {
      var dx = Math.cos(st.plane.yaw), dz = -Math.sin(st.plane.yaw);
      [-1, 1].forEach(function (side) {
        var gx = obj.x + dx * obj.r * side, gz = obj.z + dz * obj.r * side;
        sc.line([gx, obj.y - obj.r, gz], [gx, obj.y + obj.r, gz], st.mission.aurora ? '#3dffb0' : '#ffb03a', 5, 0.9 * pulse);
        sc.line([gx, obj.y - obj.r, gz], [gx, obj.y + obj.r, gz], '#ffffff', 1.8, 0.95);
        sc.dot([gx, obj.y + obj.r, gz], 6, st.mission.aurora ? '#3dffb0' : '#ffb03a', 0.9);
        sc.dot([gx, 2, gz], 8, st.mission.aurora ? '#3dffb0' : '#ffb03a', 0.25);
      });
      sc.line([obj.x - dx * obj.r, obj.y + obj.r, obj.z - dz * obj.r],
              [obj.x + dx * obj.r, obj.y + obj.r, obj.z + dz * obj.r], '#ffffff', 1.2, 0.5);
    } else if (obj.type === 'drop' || obj.type === 'land') {
      var pts = [];
      for (var i = 0; i < 20; i++) {
        var a = i / 20 * Math.PI * 2;
        pts.push([obj.x + Math.cos(a) * obj.r, 2.5, obj.z + Math.sin(a) * obj.r]);
      }
      sc.poly(pts, obj.type === 'drop' ? '#ffb03a' : '#3dffb0', 0.3 * pulse);
      sc.line([obj.x, 2, obj.z], [obj.x, 190, obj.z], '#ffffff', 1.6, 0.55);
      sc.dot([obj.x, 190, obj.z], 7, '#ffffff', 0.9);
    } else if (obj.type === 'pickup') {
      sc.dot([st.world.ship.x, 40, st.world.ship.z - 104], 30, '#ffd98a', 0.3 * pulse);
    } else if (obj.type === 'thermal') {
      sc.dot([obj.x, 150, obj.z], 44, '#bfe8ff', 0.22 * pulse);
    }
  }

  // The seaplane: teal fuselage, cream wing, red floats and wingtips.
  function drawPlane(sc, st) {
    var p = st.plane;
    var cy = Math.cos(p.yaw), sy = Math.sin(p.yaw);
    var cp = Math.cos(p.pitch), sp = Math.sin(p.pitch);
    var cr = Math.cos(p.roll), sr = Math.sin(p.roll);
    // Local axes: x right, y up, z forward. Roll then pitch then yaw.
    function L(x, y, z) {
      var x1 = x * cr - y * sr, y1 = x * sr + y * cr;
      var y2 = y1 * cp - z * sp, z2 = y1 * sp + z * cp;
      return [p.x + x1 * cy + z2 * sy, p.y + y2, p.z - x1 * sy + z2 * cy];
    }
    function pbox(cx, cyy, cz, sx, sy2, sz, color) {
      var hx = sx / 2, hy = sy2 / 2, hz = sz / 2;
      var A = L(cx - hx, cyy - hy, cz - hz), B = L(cx + hx, cyy - hy, cz - hz);
      var C = L(cx + hx, cyy - hy, cz + hz), D = L(cx - hx, cyy - hy, cz + hz);
      var E = L(cx - hx, cyy + hy, cz - hz), F = L(cx + hx, cyy + hy, cz - hz);
      var G = L(cx + hx, cyy + hy, cz + hz), H = L(cx - hx, cyy + hy, cz + hz);
      sc.poly([E, F, G, H], FP.tint(color, 1.14));
      sc.poly([A, B, F, E], FP.tint(color, 0.74));
      sc.poly([B, C, G, F], FP.tint(color, 0.9));
      sc.poly([C, D, H, G], FP.tint(color, 0.82));
      sc.poly([D, A, E, H], FP.tint(color, 0.64));
    }
    var TEAL = '#14707e', CREAM = '#f2e4c4', RED = '#c23b2e';
    // Floats first (lowest), with struts up to the fuselage.
    [-1, 1].forEach(function (side) {
      pbox(side * 7.5, -9, 2, 3.6, 3.6, 30, RED);
      pbox(side * 7.5, -8.2, 18.5, 3.2, 2.6, 5, FP.tint(RED, 1.15));
      sc.line(L(side * 7.5, -7.4, 10), L(side * 2.4, -2.6, 8), '#3c4650', 0.55);
      sc.line(L(side * 7.5, -7.4, -6), L(side * 2.4, -2.6, -4), '#3c4650', 0.55);
      sc.line(L(side * 7.5, -7.4, 2), L(-side * 2.4, -2.6, 2), '#3c4650', 0.4);
    });
    sc.line(L(-7.5, -8, 12), L(7.5, -8, 12), '#3c4650', 0.5);
    sc.line(L(-7.5, -8, -8), L(7.5, -8, -8), '#3c4650', 0.5);
    // Fuselage in tapering segments, nose to tail.
    pbox(0, 0, 13, 6.4, 6.8, 10, TEAL);
    pbox(0, 0.4, 4, 7.4, 7.6, 9, TEAL);
    pbox(0, 0.8, -4.5, 6.2, 6.6, 8, FP.tint(TEAL, 0.95));
    pbox(0, 1.6, -12, 4.2, 4.8, 8, FP.tint(TEAL, 0.9));
    pbox(0, 2.4, -18, 2.4, 3.2, 5, FP.tint(TEAL, 0.85));
    pbox(0, -0.6, 18.6, 5.2, 5.4, 2.2, FP.tint(TEAL, 0.8)); // cowling
    // Canopy glass.
    pbox(0, 4.6, 5.5, 5.6, 3.4, 8.5, '#18384a');
    pbox(0, 5.2, 8.6, 5.0, 2.2, 2.4, '#7fc4d8');
    // High cream wing with red tips, slight dihedral via two halves.
    [-1, 1].forEach(function (side) {
      var tipY = 7.8, rootY = 5.6;
      sc.poly([L(side * 2, rootY, 10.5), L(side * 24, tipY, 9), L(side * 24, tipY, -3.5), L(side * 2, rootY, -4.5)], FP.tint(CREAM, 1.08));
      sc.poly([L(side * 2, rootY - 1.7, 10.5), L(side * 24, tipY - 1.7, 9), L(side * 24, tipY - 1.7, -3.5), L(side * 2, rootY - 1.7, -4.5)], FP.tint(CREAM, 0.7));
      sc.poly([L(side * 2, rootY, 10.5), L(side * 24, tipY, 9), L(side * 24, tipY - 1.7, 9), L(side * 2, rootY - 1.7, 10.5)], FP.tint(CREAM, 0.88));
      sc.poly([L(side * 2, rootY, -4.5), L(side * 24, tipY, -3.5), L(side * 24, tipY - 1.7, -3.5), L(side * 2, rootY - 1.7, -4.5)], FP.tint(CREAM, 0.78));
      sc.poly([L(side * 19, tipY - 0.5, 9.4), L(side * 24.4, tipY + 0.05, 9), L(side * 24.4, tipY + 0.05, -3.5), L(side * 19, tipY - 0.5, -3.9)], RED);
      sc.poly([L(side * 24.4, tipY + 0.05, 9), L(side * 24.4, tipY + 0.05, -3.5), L(side * 24.4, tipY - 1.7, -3.5), L(side * 24.4, tipY - 1.7, 9)], FP.tint(RED, 0.8));
      sc.line(L(side * 5, 4.6, 4), L(side * 13, 6.2, 4), '#3c4650', 0.5); // wing strut
      sc.dot(L(side * 24.4, tipY, 3.5), 1.5, side < 0 ? '#ff4444' : '#44ff88', 0.95);
    });
    // Tail: cream stabiliser, red fin.
    sc.poly([L(-11, 3.6, -19.5), L(11, 3.6, -19.5), L(10, 3.6, -23.5), L(-10, 3.6, -23.5)], FP.tint(CREAM, 0.95));
    sc.poly([L(0, 3.4, -17), L(0, 11.5, -21.5), L(0, 11.5, -24), L(0, 3.4, -24)], RED);
    sc.poly([L(0.5, 3.4, -17), L(0.5, 11.5, -21.5), L(0.5, 11.5, -24), L(0.5, 3.4, -24)], FP.tint(RED, 0.8));
    // Propeller: translucent blur disc + hub + two blades.
    var disc = [];
    for (var i = 0; i < 18; i++) {
      var a = i / 18 * Math.PI * 2;
      disc.push(L(Math.cos(a) * 9.5, Math.sin(a) * 9.5 - 0.4, 20.4));
    }
    sc.poly(disc, '#20262e', 0.34);
    var ba = st.time * 34;
    sc.line(L(Math.cos(ba) * 9, Math.sin(ba) * 9 - 0.4, 20.6), L(-Math.cos(ba) * 9, -Math.sin(ba) * 9 - 0.4, 20.6), '#2c333c', 0.9, 0.85);
    sc.dot(L(0, -0.4, 20.8), 1.9, '#e8e2d4', 1);
    // Cargo crate slung under the fuselage once scooped.
    if (st.cargo) pbox(0, -6.4, 2, 7, 6, 9, '#e0a83c');
    // Soft shadow + reflection smudge on the water.
    if (p.y < 260) {
      var k = FP.clamp(1 - p.y / 300, 0.12, 0.55);
      sc.poly([[p.x - 26, 0.8, p.z - 14], [p.x + 26, 0.8, p.z - 14], [p.x + 26, 0.8, p.z + 20], [p.x - 26, 0.8, p.z + 20]], '#06222e', k * 0.7);
    }
  }

  function drawParticles(sc, st) {
    st.particles.forEach(function (pt) {
      sc.dot([pt.x, pt.y, pt.z], pt.r, pt.c, FP.clamp(pt.life, 0, 1) * 0.85);
    });
    if (st.cargoFall) {
      box(sc, st.cargoFall.x, st.cargoFall.y, st.cargoFall.z, 8, 7, 9, '#e0a83c');
      sc.poly([[st.cargoFall.x - 11, st.cargoFall.y + 12, st.cargoFall.z - 11],
               [st.cargoFall.x + 11, st.cargoFall.y + 12, st.cargoFall.z - 11],
               [st.cargoFall.x + 11, st.cargoFall.y + 12, st.cargoFall.z + 11],
               [st.cargoFall.x - 11, st.cargoFall.y + 12, st.cargoFall.z + 11]], '#f2e4c4', 0.92);
    }
  }

  // Full frame: sky, scene, weather. HUD is layered on by hud.js.
  FP.renderScene = function (st, w, h) {
    var dl = new FP.DrawList();
    drawSky(dl, st, w, h);
    var sc = new Scene(st.cam, w, h, st.mission);
    drawWaterAndShore(sc, st);
    drawScenery(sc, st);
    drawShip(sc, st);
    drawObjectives(sc, st);
    drawParticles(sc, st);
    if (st.view !== 'cockpit') drawPlane(sc, st);
    sc.flush(dl);
    if (st.mission.blizzard) {
      var rnd = FP.rng(Math.floor(st.time * 9) + 5);
      for (var i = 0; i < 240; i++) {
        var x = rnd() * w, y = rnd() * h;
        dl.line(x, y, x - 14 - rnd() * 22, y + 5 + rnd() * 8, '#ffffff', 1.6, 0.5);
      }
      dl.rect(0, 0, w, h, '#dfe8f0', 0.14);
    }
    if (st.view === 'cockpit') FP.drawCockpit(dl, st, w, h);
    return dl;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = FP;
})(typeof window !== 'undefined' ? window : globalThis);
