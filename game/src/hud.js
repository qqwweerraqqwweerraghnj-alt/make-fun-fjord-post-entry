// FJORD POST — HUD, cockpit and menu screens.
// Dark glass panels with thin light rims: speed and altitude blocks low in the
// corners, a compass tape and objective banner up top, score/combo, fuel and
// hull bars, and a fjord chart minimap. Nothing opaque-white, nothing huge.
(function (root) {
  'use strict';
  var FP = root.FP || (root.FP = {});
  var PANEL = '#0a1622', RIM = '#9fd8e8', INK = '#f4fbff', DIM = '#a9c8d8', GOLD = '#ffb03a', GREEN = '#3dffb0';

  function panel(dl, x, y, w, h) {
    dl.rect(x, y, w, h, PANEL, 0.62, 12);
    dl.line(x + 10, y + 1, x + w - 10, y + 1, RIM, 1.4, 0.55);
  }
  function bar(dl, x, y, w, frac, color, label) {
    dl.text(label, x, y + 4, 13, DIM, 'left', 700);
    dl.rect(x + 52, y - 8, w, 11, '#ffffff', 0.16, 5);
    dl.rect(x + 52, y - 8, Math.max(3, w * FP.clamp(frac, 0, 1)), 11, color, 0.95, 5);
  }

  FP.drawHUD = function (dl, st, w, h) {
    var p = st.plane, obj = st.objectives[st.objIndex];
    var speedKt = Math.round(p.speed * 2.1);
    var altFt = Math.max(0, Math.round(p.y * 9.8));
    var heading = FP.headingDeg(p.yaw);

    // Objective banner, top centre, with a steering chevron.
    panel(dl, w / 2 - 300, 18, 600, 58);
    if (obj) {
      var tx = obj.type === 'pickup' ? st.world.ship.x : obj.x;
      var tz = obj.type === 'pickup' ? st.world.ship.z - 104 : obj.z;
      var dist = Math.round(FP.dist2(p.x, p.z, tx, tz) * 3);
      var bearing = Math.atan2(tx - p.x, tz - p.z);
      var rel = FP.wrapAngle(bearing - p.yaw);
      dl.text('◆ ' + obj.label, w / 2, 46, 25, INK, 'center', 800);
      dl.text(dist + ' m', w / 2, 70, 17, GOLD, 'center', 700);
      var cx = w / 2 + FP.clamp(rel, -1, 1) * 240;
      dl.poly([[cx, 30], [cx - 9, 44], [cx + 9, 44]], GOLD, 0.95);
    } else {
      dl.text('◆ SORTIE COMPLETE', w / 2, 52, 25, GREEN, 'center', 800);
    }

    // Compass tape under the banner.
    var tapeW = 380, tapeX = w / 2 - tapeW / 2, tapeY = 86;
    panel(dl, tapeX, tapeY, tapeW, 34);
    for (var d = -60; d <= 60; d += 15) {
      var hd = ((heading + d) % 360 + 360) % 360;
      var x = w / 2 + d / 60 * (tapeW / 2 - 14);
      var label = hd === 0 ? 'N' : hd === 90 ? 'E' : hd === 180 ? 'S' : hd === 270 ? 'W' : String(Math.round(hd / 10));
      dl.text(label, x, tapeY + 23, hd % 90 === 0 ? 17 : 13, hd % 90 === 0 ? GOLD : DIM, 'center', 700);
      dl.line(x, tapeY + 27, x, tapeY + 32, RIM, 1.4, 0.7);
    }
    dl.poly([[w / 2, tapeY + 2], [w / 2 - 7, tapeY + 12], [w / 2 + 7, tapeY + 12]], GOLD, 1);

    // Speed block, bottom left; altitude block, bottom right.
    panel(dl, 22, h - 140, 196, 118);
    dl.text('SPEED KT', 40, h - 112, 15, DIM, 'left', 700);
    dl.text(String(speedKt), 40, h - 58, 44, INK, 'left', 800);
        bar(dl, 40, h - 34, 96, p.speed / 110, p.speed < 34 ? '#ff6a5a' : GREEN, 'THR');
    panel(dl, w - 218, h - 140, 196, 118);
    dl.text('ALTITUDE FT', w - 200, h - 112, 15, DIM, 'left', 700);
    dl.text(String(altFt), w - 200, h - 58, 44, INK, 'left', 800);
        dl.text('HDG ' + FP.pad3(heading) + '°', w - 200, h - 30, 16, DIM, 'left', 700);

    // Score / combo / cargo, top left. Fuel / hull under it.
    panel(dl, 22, 18, 252, 104);
    dl.text('SCORE ' + st.score, 40, 52, 27, INK, 'left', 800);
    dl.text('COMBO x' + st.combo.toFixed(1), 40, 80, 18, st.combo > 1.05 ? GOLD : DIM, 'left', 700);
    dl.text(st.cargo ? 'CARGO ABOARD' : 'CARGO —', 40, 106, 15, st.cargo ? GREEN : DIM, 'left', 700);
    panel(dl, 22, 132, 252, 62);
    bar(dl, 40, 156, 140, st.fuel / 100, st.fuel < 22 ? '#ff6a5a' : GOLD, 'FUEL');
    bar(dl, 40, 182, 140, st.hull / 100, st.hull < 35 ? '#ff6a5a' : GREEN, 'HULL');

    // Fjord chart minimap, top right: channel, village, ship, objective, plane.
    var mw = 150, mh = 196, mx = w - mw - 22, my = 18;
    panel(dl, mx, my, mw, mh);
    dl.text('FJORD CHART', mx + mw / 2, my + 24, 14, DIM, 'center', 700);
    var chartX = mx + 18, chartW = mw - 36, chartY = my + 36, chartH = mh - 52;
    dl.poly([[chartX + chartW * 0.28, chartY + chartH], [chartX + chartW * 0.4, chartY],
             [chartX + chartW * 0.62, chartY], [chartX + chartW * 0.74, chartY + chartH]], '#2e7ea6', 0.85);
    function mapPt(wx, wz) {
      return [mx + mw / 2 + wx / (FP.WORLD.halfWidth * 2.4) * chartW,
              chartY + chartH - FP.clamp(wz / FP.WORLD.length, 0, 1) * chartH];
    }
    var vil = mapPt(FP.WORLD.halfWidth - 110, 3600);
    dl.circle(vil[0], vil[1], 4, '#ff7a5c', 1);
    var shp = mapPt(st.world.ship.x, st.world.ship.z);
    dl.rect(shp[0] - 5, shp[1] - 2.5, 10, 5, '#f4fbff', 0.95, 1);
    if (obj) {
      var op = mapPt(obj.type === 'pickup' ? st.world.ship.x : obj.x, obj.type === 'pickup' ? st.world.ship.z : obj.z);
      dl.circle(op[0], op[1], 6 + 2 * Math.sin(st.time * 5), GOLD, 0.95);
    }
    var pp = mapPt(p.x, p.z);
    var pa = p.yaw;
    dl.poly([[pp[0] + Math.sin(pa) * 9, pp[1] - Math.cos(pa) * 9],
             [pp[0] - Math.cos(pa) * 6, pp[1] - Math.sin(pa) * 6],
             [pp[0] + Math.cos(pa) * 6, pp[1] + Math.sin(pa) * 6]], '#ffffff', 1);

    // Transient centre message (gate cleared, cargo secured, touchdown...).
    if (st.message && st.messageT > 0) {
      dl.text(st.message, w / 2, h * 0.38, Math.min(40, 1080 / Math.max(10, st.message.length * 0.66)), st.messageColor || INK, 'center', 800);
    }
    if (st.inThermal) dl.text('THERMAL LIFT +' + Math.round(st.thermalRate * 60) + ' ft/min', w / 2, h * 0.38 + 44, 21, '#bfe8ff', 'center', 700);
    if (p.speed < 34 && p.y > 14) dl.text('STALL — NOSE DOWN', w / 2, h * 0.42, 26, '#ff6a5a', 'center', 800);
  };

  // Cockpit: frame, glareshield, lit gauges, stick. Drawn over the scene.
  FP.drawCockpit = function (dl, st, w, h) {
    var p = st.plane;
    dl.poly([[0, h], [0, h * 0.62], [w * 0.16, h * 0.78], [w * 0.3, h]], '#10161e', 0.97);
    dl.poly([[w, h], [w, h * 0.62], [w * 0.84, h * 0.78], [w * 0.7, h]], '#10161e', 0.97);
    dl.poly([[w * 0.3, h], [w * 0.34, h * 0.8], [w * 0.66, h * 0.8], [w * 0.7, h]], '#141c26', 0.98);
    dl.line(w * 0.34, h * 0.8, w * 0.66, h * 0.8, RIM, 2, 0.5);
    // Windscreen posts.
    dl.line(w * 0.16, h * 0.78, w * 0.3, 0, '#10161e', 16, 0.95);
    dl.line(w * 0.84, h * 0.78, w * 0.7, 0, '#10161e', 16, 0.95);
    dl.line(w / 2, h * 0.8, w / 2, h * 0.34, '#10161e', 7, 0.55);
    // Nose cowling hint at the bottom centre.
    dl.poly([[w * 0.44, h * 0.82], [w * 0.56, h * 0.82], [w * 0.53, h * 0.74], [w * 0.47, h * 0.74]], '#14707e', 0.95);

    function gauge(cx, cy, r, frac, label, value, color) {
      dl.circle(cx, cy, r, '#0a121c', 1);
      dl.circle(cx, cy, r, RIM, 0.18);
      for (var i = 0; i <= 10; i++) {
        var a = Math.PI * 0.75 + i / 10 * Math.PI * 1.5;
        dl.line(cx + Math.cos(a) * r * 0.82, cy + Math.sin(a) * r * 0.82,
                cx + Math.cos(a) * r * 0.95, cy + Math.sin(a) * r * 0.95, DIM, 2, 0.9);
      }
      var na = Math.PI * 0.75 + FP.clamp(frac, 0, 1) * Math.PI * 1.5;
      dl.line(cx, cy, cx + Math.cos(na) * r * 0.78, cy + Math.sin(na) * r * 0.78, color, 4, 1);
      dl.circle(cx, cy, 5, INK, 1);
      dl.text(label, cx, cy + r * 0.52, 14, DIM, 'center', 700);
      dl.text(value, cx, cy + r * 0.52 + 20, 17, INK, 'center', 800);
    }
    gauge(w * 0.405, h * 0.9, 52, p.speed / 110, 'SPEED kt', String(Math.round(p.speed * 2.1)), GOLD);
    gauge(w * 0.5, h * 0.9, 58, (p.y * 9.8) / 3000, 'ALT ft', String(Math.max(0, Math.round(p.y * 9.8))), GREEN);
    gauge(w * 0.595, h * 0.9, 52, FP.headingDeg(p.yaw) / 360, 'HDG', FP.pad3(FP.headingDeg(p.yaw)) + '°', RIM);
    // Artificial horizon dot + bank indicator.
    dl.line(w / 2 - 70, h * 0.46 + p.pitch * 120, w / 2 - 18, h * 0.46 + p.pitch * 120 + p.roll * 40, GREEN, 3, 0.9);
    dl.line(w / 2 + 18, h * 0.46 + p.pitch * 120 - p.roll * 40, w / 2 + 70, h * 0.46 + p.pitch * 120, GREEN, 3, 0.9);
    dl.circle(w / 2, h * 0.46, 4, GOLD, 1);
  };

  FP.drawTitle = function (dl, st, w, h, unlocked, bests) {
    dl.rect(0, 0, w, h, '#04101e', 0.42);
    dl.text('FJORD POST', w / 2, h * 0.2, 92, INK, 'center', 800);
    dl.text('ARCTIC AIR MAIL — TWIN-FLOAT SEAPLANE', w / 2, h * 0.2 + 46, 22, GOLD, 'center', 700);
    dl.text('Scoop cargo off the supply ship, thread aurora gates, land on the water.', w / 2, h * 0.2 + 82, 19, DIM, 'center', 600);
    FP.MISSIONS.forEach(function (m, i) {
      var y = h * 0.42 + i * 52, locked = i > unlocked;
      panel(dl, w / 2 - 330, y - 30, 660, 44);
      dl.text((i + 1) + '.  ' + m.name, w / 2 - 306, y, 21, locked ? '#5f7684' : INK, 'left', 800);
      dl.text(locked ? 'LOCKED' : (bests[i] ? 'BEST ' + bests[i] : m.place), w / 2 + 306, y, 17, locked ? '#5f7684' : GOLD, 'right', 700);
    });
    dl.text('Press 1-5 to fly   ·   Arrows/WASD steer   ·   Shift boost   ·   Space brake', w / 2, h * 0.42 + 5 * 52 + 16, 18, INK, 'center', 600);
    dl.text('F drop cargo   ·   C cockpit   ·   P pause   ·   M mute   ·   Drag to steer', w / 2, h * 0.42 + 5 * 52 + 44, 18, DIM, 'center', 600);
  };

  FP.drawDebrief = function (dl, st, w, h) {
    dl.rect(0, 0, w, h, '#04101e', 0.55);
    panel(dl, w / 2 - 300, h * 0.2, 600, 380);
    dl.text(st.finished ? 'SORTIE COMPLETE' : 'SORTIE OVER', w / 2, h * 0.2 + 62, 40, INK, 'center', 800);
    dl.text(st.mission.name, w / 2, h * 0.2 + 98, 19, GOLD, 'center', 700);
    dl.text(st.grade, w / 2, h * 0.2 + 196, 110, st.grade === 'S' || st.grade === 'A' ? GREEN : GOLD, 'center', 800);
    dl.text('SCORE ' + st.score, w / 2, h * 0.2 + 252, 30, INK, 'center', 800);
    dl.text('Objectives ' + st.done + ' / ' + st.objectives.length +
            '   ·   Fuel ' + Math.max(0, Math.round(st.fuel)) + '%   ·   Hull ' + Math.max(0, Math.round(st.hull)) + '%',
            w / 2, h * 0.2 + 292, 18, DIM, 'center', 600);
    dl.text('Enter — next sortie      Esc — menu', w / 2, h * 0.2 + 340, 19, INK, 'center', 700);
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = FP;
})(typeof window !== 'undefined' ? window : globalThis);
