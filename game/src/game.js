// FJORD POST — game state, flight model, objectives and browser boot.
// You are the polar mail pilot: a teal twin-float seaplane, five sorties up
// one arctic fjord. Thread light-pillar gates, ride thermals for combo,
// scoop the crate off the moving supply ship, drop it on Rodvig jetty and
// finish every sortie with a water landing.
(function (root) {
  'use strict';
  var FP = root.FP || (root.FP = {});

  FP.newSortie = function (missionIndex) {
    var mission = FP.MISSIONS[missionIndex];
    var objectives = FP.buildObjectives(mission);
    var thermals = FP.thermalsFor(mission);
    // The thermal objective must sit on a real rising column.
    objectives.forEach(function (o) {
      if (o.type === 'thermal') thermals.push({ x: o.x, z: o.z, r: o.r });
    });
    return {
      missionIndex: missionIndex, mission: mission,
      world: FP.buildWorld(mission),
      objectives: objectives,
      thermals: thermals,
      objIndex: 0, done: 0, time: 0,
      plane: { x: 0, y: 120, z: -260, yaw: 0, pitch: 0, roll: 0, speed: 62, vy: 0 },
      cam: FP.makeCamera(0, 140, -340, 0, -0.08),
      view: 'chase', score: 0, combo: 1, fuel: 100, hull: 100,
      cargo: false, cargoFall: null, particles: [],
      message: '', messageT: 0, messageColor: '#f4fbff',
      inThermal: false, thermalRate: 0,
      finished: false, over: false, grade: 'D', splashCooldown: 0
    };
  };

  function say(st, msg, color) { st.message = msg; st.messageColor = color || '#f4fbff'; st.messageT = 2.4; }
  function addScore(st, base) { st.score += Math.round(base * st.combo); }

  function spray(st, n, color, spread, up) {
    var p = st.plane;
    for (var i = 0; i < n; i++) {
      st.particles.push({
        x: p.x + (Math.random() * 2 - 1) * 9, y: Math.max(2, p.y - 9),
        z: p.z + (Math.random() * 2 - 1) * 12,
        vx: (Math.random() * 2 - 1) * spread, vy: Math.random() * up,
        vz: (Math.random() * 2 - 1) * spread - p.speed * 0.25,
        r: 1.6 + Math.random() * 2.6, c: color, life: 0.7 + Math.random() * 0.7
      });
    }
    if (st.particles.length > 420) st.particles.splice(0, st.particles.length - 420);
  }

  function completeObjective(st, base, msg) {
    addScore(st, base);
    st.done++; st.objIndex++;
    st.combo = Math.min(3, st.combo + 0.2);
    say(st, msg, '#3dffb0');
    if (st.objIndex >= st.objectives.length) finishSortie(st, true);
  }

  function finishSortie(st, landed) {
    if (st.over) return;
    st.over = true; st.finished = landed;
    if (landed) st.score += Math.round(st.fuel * 4 + st.hull * 6);
    var ratio = st.done / st.objectives.length;
    st.grade = !landed ? (ratio > 0.6 ? 'C' : 'D')
      : st.score > 5200 ? 'S' : st.score > 4200 ? 'A' : st.score > 3200 ? 'B' : 'C';
  }

  // input: {bank:-1..1, pitch:-1..1, boost, brake, drop}
  FP.step = function (st, dt, input) {
    if (st.over) { st.time += dt; return; }
    st.time += dt;
    if (st.messageT > 0) st.messageT -= dt;
    if (st.splashCooldown > 0) st.splashCooldown -= dt;
    var p = st.plane, m = st.mission;

    // Ship steams up the fjord and turns at the glacier.
    var ship = st.world.ship;
    ship.z += ship.speed * ship.dir * dt;
    if (ship.z > 5200) ship.dir = -1;
    if (ship.z < 500) ship.dir = 1;
    ship.x = Math.sin(ship.z * 0.0006) * 90;

    // Flight model: bank turns, pitch trades speed for height.
    p.roll = FP.lerp(p.roll, input.bank * 0.85, Math.min(1, dt * 4.5));
    p.yaw += Math.sin(p.roll) * dt * 0.82 * FP.clamp(p.speed / 60, 0.5, 1.5);
    p.pitch = FP.lerp(p.pitch, input.pitch * 0.42, Math.min(1, dt * 3.2));
    var target = 64 + (input.boost ? 38 : 0) - (input.brake ? 30 : 0) - Math.sin(p.pitch) * 46;
    p.speed = FP.lerp(p.speed, FP.clamp(target, 26, 112), Math.min(1, dt * (input.boost ? 0.9 : 0.55)));
    st.fuel = Math.max(0, st.fuel - dt * (input.boost ? 0.72 : 0.34));
    if (st.fuel <= 0) { p.speed = Math.max(30, p.speed - dt * 6); }

    // Thermals: rising air over the glacier and sun-warmed rock.
    st.inThermal = false; st.thermalRate = 0;
    st.thermals.forEach(function (th) {
      if (FP.dist2(p.x, p.z, th.x, th.z) < th.r && p.y < 330) {
        st.inThermal = true; st.thermalRate = 14;
      }
    });
    var stall = p.speed < 34 ? (34 - p.speed) * 0.55 : 0;
    p.vy = Math.sin(p.pitch) * p.speed * 0.62 + st.thermalRate - stall;
    if (st.inThermal) {
      st.combo = Math.min(3, st.combo + dt * 0.12);
      if (Math.random() < 0.5) spray(st, 1, '#bfe8ff', 6, 16);
    } else {
      st.combo = Math.max(1, st.combo - dt * 0.03);
    }

    // Wind drift + blizzard gusts.
    var gust = m.blizzard ? Math.sin(st.time * 1.7) * 9 + Math.sin(st.time * 4.3) * 4 : 0;
    p.x += (Math.sin(p.yaw) * p.speed + m.wind * 3 + gust) * dt;
    p.z += Math.cos(p.yaw) * p.speed * dt;
    p.y += p.vy * dt;
    p.y = Math.min(p.y, 460);

    // Fjord walls: scrape = damage and a shove back to open water.
    var wall = FP.WORLD.halfWidth + 40;
    if (Math.abs(p.x) > wall && p.y < 240) {
      st.hull -= dt * 26; st.combo = 1;
      p.x = FP.sign(p.x) * wall; p.yaw -= FP.sign(p.x) * dt * 1.4;
      if (st.splashCooldown <= 0) { say(st, 'MOUNTAIN SCRAPE!', '#ff6a5a'); st.splashCooldown = 1.2; }
      spray(st, 3, '#e8f2f8', 12, 10);
    }

    // Water contact: a landing if slow and gentle in the bay, else a splash.
    var obj = st.objectives[st.objIndex];
    if (p.y <= 11) {
      var inBay = obj && obj.type === 'land' && FP.dist2(p.x, p.z, obj.x, obj.z) < obj.r;
      if (inBay && p.speed < 64 && p.vy > -18) {
        p.y = 11; spray(st, 26, '#ffffff', 16, 13);
        completeObjective(st, 900, 'TOUCHDOWN — MAIL DELIVERED');
        return;
      }
      if (p.speed < 46 && p.vy > -12 && Math.abs(p.x) < FP.WORLD.halfWidth) {
        p.y = 11; p.vy = 0; // taxiing on the floats; throttle up to lift off
        if (input.boost || input.pitch > 0.3) { p.speed = Math.min(72, p.speed + dt * 22); if (p.speed > 50) { p.pitch = 0.2; p.y += dt * 30; } }
        if (Math.random() < 0.7) spray(st, 2, '#ffffff', 10, 7);
      } else {
        st.hull -= dt * 34; st.combo = 1; p.y = 12; p.vy = Math.abs(p.vy) * 0.3 + 4;
        if (st.splashCooldown <= 0) { say(st, 'HARD SPLASH — SLOW DOWN!', '#ff6a5a'); st.splashCooldown = 1.4; }
        spray(st, 8, '#ffffff', 18, 16);
      }
    }
    if (st.hull <= 0) { st.hull = 0; finishSortie(st, false); say(st, 'AIRFRAME DONE', '#ff6a5a'); return; }
    if (p.z > FP.WORLD.length + 500) { finishSortie(st, false); return; }

    // Objectives.
    if (obj) {
      if (obj.type === 'gate') {
        var d = Math.sqrt(Math.pow(p.x - obj.x, 2) + Math.pow(p.y - obj.y, 2) + Math.pow(p.z - obj.z, 2));
        if (d < obj.r + 14) {
          var quality = 1 - FP.clamp(Math.abs(p.y - obj.y) / obj.r, 0, 1) * 0.5;
          spray(st, 14, st.mission.aurora ? '#3dffb0' : '#ffb03a', 14, 8);
          completeObjective(st, Math.round(650 * quality), 'GATE CLEAN +' + Math.round(650 * quality * st.combo));
        } else if (p.z > obj.z + 260 && Math.cos(p.yaw) > 0) {
          st.objIndex++; st.combo = 1; say(st, 'GATE MISSED', '#ff6a5a');
          if (st.objIndex >= st.objectives.length) finishSortie(st, false);
        }
      } else if (obj.type === 'thermal') {
        if (st.inThermal && FP.dist2(p.x, p.z, obj.x, obj.z) < obj.r + 30) {
          completeObjective(st, 500, 'THERMAL RIDDEN — COMBO UP');
        } else if (p.z > obj.z + 420) { st.objIndex++; say(st, 'THERMAL MISSED', '#ff6a5a'); }
      } else if (obj.type === 'pickup') {
        var sx = ship.x, sz = ship.z - 104;
        if (!st.cargo && FP.dist2(p.x, p.z, sx, sz) < 62 && p.y < 62 && p.speed < 78) {
          st.cargo = true;
          spray(st, 18, '#ffffff', 15, 12);
          completeObjective(st, 800, 'CARGO SECURED — DELIVER TO RODVIG');
        } else if (p.z > sz + 700 && !st.cargo) {
          // Ship keeps steaming; loop back rather than failing the sortie.
          say(st, 'MISSED THE SCOOP — CIRCLE BACK', '#ffb03a');
        }
      } else if (obj.type === 'drop') {
        if (!st.cargo && !st.cargoFall) st.cargo = true; // dusk run starts loaded
        if (input.drop && st.cargo && !st.cargoFall) {
          st.cargo = false;
          st.cargoFall = { x: p.x, y: p.y - 10, z: p.z, vy: 0, vz: Math.cos(p.yaw) * p.speed * 0.55, vx: Math.sin(p.yaw) * p.speed * 0.55 };
          say(st, 'CARGO AWAY!', '#ffb03a');
        }
      }
    }
    if (st.cargoFall) {
      var cf = st.cargoFall;
      cf.vy -= 26 * dt; cf.y += cf.vy * dt; cf.x += cf.vx * dt; cf.z += cf.vz * dt;
      cf.vx *= (1 - dt * 0.7); cf.vz *= (1 - dt * 0.7);
      if (cf.y <= 8) {
        var target = st.objectives[st.objIndex];
        var dd = target ? FP.dist2(cf.x, cf.z, target.x, target.z) : 999;
        st.cargoFall = null;
        if (target && target.type === 'drop' && dd < target.r) {
          var pts = dd < 26 ? 1000 : 700;
          completeObjective(st, pts, dd < 26 ? 'BULLSEYE ON THE JETTY!' : 'CARGO DELIVERED');
        } else {
          st.cargo = true; say(st, 'MISSED — CARGO RECOVERED, TRY AGAIN', '#ff6a5a');
        }
      }
    }

    // Particles.
    st.particles = st.particles.filter(function (pt) {
      pt.life -= dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.z += pt.vz * dt; pt.vy -= 22 * dt;
      return pt.life > 0 && pt.y > 0;
    });

    FP.updateCamera(st, dt);
  };

  FP.updateCamera = function (st, dt) {
    var p = st.plane;
    if (st.view === 'cockpit') {
      st.cam = FP.makeCamera(p.x + Math.sin(p.yaw) * 6, p.y + 6.5, p.z + Math.cos(p.yaw) * 6, p.yaw, p.pitch * 0.7 - 0.03);
      return;
    }
    var back = st.camBack || 86, up = st.camUp || 30, side = st.camSide || 0;
    var fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
    var rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
    var tx = p.x - fx * back + rx * side;
    var ty = Math.max(16, p.y + up);
    var tz = p.z - fz * back + rz * side;
    var k = dt ? Math.min(1, dt * 5) : 1;
    var cx = FP.lerp(st.cam.x, tx, k), cy2 = FP.lerp(st.cam.y, ty, k), cz = FP.lerp(st.cam.z, tz, k);
    st.cam = FP.makeCamera(cx, cy2, cz, p.yaw + (st.camYawOff || 0), -0.1 + p.pitch * 0.35);
  };

  FP.frame = function (st, w, h) {
    var dl = FP.renderScene(st, w, h);
    FP.drawHUD(dl, st, w, h);
    return dl;
  };

  // Screenshot presets: four different cameras, actions and HUD readings.
  // 1 aurora gate (front-left low), 2 ship scoop (side tracking),
  // 3 dusk cockpit, 4 dusk touchdown (front-side low over the water).
  FP.shotState = function (n) {
    var st, p, camSpec = null;
    // Place the camera relative to the plane (side/back/up in plane axes,
    // negative back = in front of the plane) and aim it back at the plane.
    function placeCam(side, back, up, pitchOff) {
      var fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
      var rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
      var cx = p.x - fx * back + rx * side;
      var cy = Math.max(9, p.y + up);
      var cz = p.z - fz * back + rz * side;
      var dx = p.x - cx, dy = p.y - cy, dz = p.z - cz;
      var yaw = Math.atan2(dx, dz);
      var pitch = Math.atan2(dy, Math.sqrt(dx * dx + dz * dz)) + (pitchOff || 0);
      st.cam = FP.makeCamera(cx, cy, cz, yaw, pitch);
    }
    if (n === 1) {
      st = FP.newSortie(4); p = st.plane;
      var gate = st.objectives[2];
      st.objIndex = 2; st.done = 2; st.score = 3180; st.combo = 2.4; st.fuel = 71; st.hull = 96;
      p.x = gate.x - 26; p.y = gate.y + 6; p.z = gate.z - 128; p.yaw = 0.06; p.roll = -0.38; p.pitch = 0.05; p.speed = 79;
      camSpec = [-82, -68, -30, 0.07]; st.time = 14.2;
      say(st, 'GATE CLEAN +780', '#3dffb0');
    } else if (n === 2) {
      st = FP.newSortie(1); p = st.plane;
      st.world.ship.x = 14; st.world.ship.z = 2135;
      st.objIndex = 2; st.done = 2; st.score = 2140; st.combo = 1.8; st.fuel = 83; st.hull = 100; st.cargo = true;
      p.x = -82; p.y = 40; p.z = 1992; p.yaw = 0.05; p.roll = 0.3; p.pitch = 0.16; p.speed = 45;
      camSpec = [-92, 12, 8, -0.02]; st.time = 9.5;
      say(st, 'CARGO SECURED — DELIVER TO RODVIG', '#3dffb0');
      for (var i = 0; i < 46; i++) {
        st.particles.push({ x: p.x + (Math.random() * 2 - 1) * 14, y: 2 + Math.random() * 16,
          z: p.z - Math.random() * 90, vx: 0, vy: 2, vz: -8, r: 1.1 + Math.random() * 1.7, c: '#ffffff', life: 0.55 });
      }
    } else if (n === 3) {
      st = FP.newSortie(2); p = st.plane;
      st.objIndex = 2; st.done = 2; st.score = 1560; st.combo = 1.6; st.fuel = 88; st.hull = 100;
      var th = st.thermals[1] || st.thermals[0];
      p.x = th.x - 40; p.y = 150; p.z = th.z - 300; p.yaw = 0.08; p.roll = 0.18; p.pitch = 0.06; p.speed = 66;
      st.view = 'cockpit'; st.inThermal = false; st.time = 6.4;
      say(st, 'RIDE THE THERMAL', '#bfe8ff');
    } else {
      st = FP.newSortie(2); p = st.plane;
      st.objIndex = 5; st.done = 5; st.score = 3960; st.objectives[5].z = 3720; st.combo = 2.0; st.fuel = 44; st.hull = 92;
      p.x = -16; p.y = 13; p.z = 3580; p.yaw = 0.04; p.roll = -0.08; p.pitch = 0.1; p.speed = 40;
      camSpec = [40, -56, 5, -0.02]; st.time = 21.7;
      say(st, 'TOUCHDOWN — MAIL DELIVERED', '#3dffb0');
      for (var j = 0; j < 42; j++) {
        // Spray kicked up around the floats, drifting toward the camera.
        st.particles.push({ x: p.x + (Math.random() * 2 - 1) * 18, y: 2 + Math.random() * 22,
          z: p.z - 24 + Math.random() * 62, vx: (Math.random() * 2 - 1) * 6, vy: 3, vz: 10,
          r: 0.7 + Math.random() * 0.9, c: '#ffffff', life: 0.55 });
      }
    }
    st.cam = FP.makeCamera(p.x, p.y + 30, p.z - 90, p.yaw, -0.1);
    FP.updateCamera(st, 0);
    if (camSpec) placeCam(camSpec[0], camSpec[1], camSpec[2], camSpec[3]);
    return st;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = FP;
})(typeof window !== 'undefined' ? window : globalThis);
