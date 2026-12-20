// FJORD POST — the arctic fjord world and its five sorties.
// One long fjord runs north (+Z): open water in the middle, snow mountains on
// both walls, a red fishing village, a lighthouse, ice floes, a glacier
// tongue and a supply ship that keeps steaming up the channel. Each sortie
// re-lights the same fjord (dawn, noon, dusk, blizzard, aurora night) and
// strings a different chain of jobs along it: light-pillar gates, a low scoop
// pickup off the moving ship, a cargo drop over the village, thermals to ride
// and a water landing to finish.
(function (root) {
  'use strict';
  var FP = root.FP || (root.FP = {});

  FP.WORLD = { length: 7200, halfWidth: 340, waterY: 0 };

  FP.MISSIONS = [
    {
      name: 'SORTIE 1 — DAWN FJORD', place: 'KIRKENES REACH', seed: 1101,
      brief: 'Thread the dawn gates, ride a thermal, land on the bay.',
      sky: ['#274b73', '#7fa8c9', '#f2c99a'], fog: '#a8c2d4', water: '#1d4e5e',
      snow: '#eef4f8', rock: '#5b6b7a', sun: '#ffd9a0', sunAz: 0.7, sunEl: 0.16,
      ambient: 0.92, wind: 0.4, aurora: 0, blizzard: 0,
      jobs: ['gate', 'gate', 'thermal', 'gate', 'gate', 'land']
    },
    {
      name: 'SORTIE 2 — THE SCOOP', place: 'SUPPLY SHIP KVITBJORN', seed: 2202,
      brief: 'Scoop the crate off the moving ship, drop it on the village.',
      sky: ['#2e6da8', '#8fc3e8', '#dff0fa'], fog: '#bcd8ea', water: '#175d75',
      snow: '#f4f9fc', rock: '#64788a', sun: '#fff3d6', sunAz: -0.4, sunEl: 0.55,
      ambient: 1.0, wind: 0.7, aurora: 0, blizzard: 0,
      jobs: ['gate', 'pickup', 'gate', 'drop', 'gate', 'land']
    },
    {
      name: 'SORTIE 3 — DUSK DELIVERY', place: 'RODVIG VILLAGE', seed: 3303,
      brief: 'Evening mail run: gates, a drop, then float down at dusk.',
      sky: ['#3a3568', '#b45a6e', '#f7a95c'], fog: '#c98a7a', water: '#274b63',
      snow: '#f2e3da', rock: '#5e5a6e', sun: '#ffb066', sunAz: -0.9, sunEl: 0.07,
      ambient: 0.85, wind: 0.5, aurora: 0, blizzard: 0,
      jobs: ['gate', 'gate', 'drop', 'gate', 'thermal', 'land']
    },
    {
      name: 'SORTIE 4 — BLIZZARD POST', place: 'WHITEOUT PASS', seed: 4404,
      brief: 'Snow squall, crosswind, low cloud. The mail still goes through.',
      sky: ['#5a6b7d', '#93a5b5', '#cfd9e2'], fog: '#c3cedb', water: '#33566b',
      snow: '#f7fafc', rock: '#6b7a88', sun: '#e8eef2', sunAz: 0.3, sunEl: 0.35,
      ambient: 0.8, wind: 2.2, aurora: 0, blizzard: 1,
      jobs: ['gate', 'gate', 'pickup', 'gate', 'drop', 'land']
    },
    {
      name: 'SORTIE 5 — AURORA NIGHT', place: 'POLAR NIGHT MAIL', seed: 5505,
      brief: 'Fly the aurora gates under a green sky and bring her home.',
      sky: ['#060d24', '#12294d', '#1d4a52'], fog: '#16324a', water: '#0d2f45',
      snow: '#c9d9ea', rock: '#33445c', sun: '#eaf4ff', sunAz: 0.9, sunEl: 0.6,
      ambient: 0.62, wind: 0.3, aurora: 1, blizzard: 0,
      jobs: ['gate', 'gate', 'gate', 'thermal', 'gate', 'gate', 'land']
    }
  ];

  // Build the static scenery for a mission seed. Positions are world units;
  // roughly 1 unit = 3 metres, so altitude in feet is y * 9.8.
  FP.buildWorld = function (mission) {
    var rnd = FP.rng(mission.seed);
    var W = FP.WORLD, world = { mission: mission, mountains: [], floes: [], trees: [], houses: [], bergs: [] };

    for (var side = -1; side <= 1; side += 2) {
      for (var z = -500; z < W.length + 900; z += 260 + rnd() * 220) {
        var h = 260 + rnd() * 340;
        world.mountains.push({
          x: side * (W.halfWidth + 130 + rnd() * 260), z: z + rnd() * 120,
          r: 300 + rnd() * 260, h: h, seed: rnd() * 10
        });
      }
      for (var tz = -200; tz < W.length; tz += 90 + rnd() * 130) {
        if (rnd() < 0.25) continue;
        world.trees.push({ x: side * (W.halfWidth - 30 - rnd() * 90), z: tz, s: 0.8 + rnd() * 0.9 });
      }
    }
    for (var i = 0; i < 90; i++) {
      world.floes.push({
        x: (rnd() * 2 - 1) * (W.halfWidth - 60), z: rnd() * W.length,
        r: 16 + rnd() * 46, a: rnd() * Math.PI, drift: rnd() * 0.6
      });
    }
    for (var b = 0; b < 7; b++) {
      world.bergs.push({ x: (rnd() * 2 - 1) * 220, z: 700 + b * 850 + rnd() * 300, r: 40 + rnd() * 55, h: 26 + rnd() * 40 });
    }
    // Rodvig: a cluster of red cabins on the east shore with a jetty.
    for (var v = 0; v < 16; v++) {
      world.houses.push({
        x: W.halfWidth - 70 - rnd() * 110, z: 3350 + rnd() * 520,
        w: 26 + rnd() * 18, d: 22 + rnd() * 14, h: 15 + rnd() * 9,
        roof: rnd() < 0.5 ? '#3c3f4a' : '#6e3b32', lit: rnd() < 0.75
      });
    }
    world.lighthouse = { x: -(W.halfWidth - 55), z: 4750 };
    world.glacier = { x: -(W.halfWidth + 40), z: 5600 };
    world.ship = { x: -60, z: 1500, speed: 7, dir: 1 };
    world.jetty = { x: W.halfWidth - 120, z: 3600 };
    return world;
  };

  // Turn a mission's job list into placed objectives up the fjord.
  FP.buildObjectives = function (mission) {
    var rnd = FP.rng(mission.seed * 7 + 13);
    var out = [], z = 750, gates = 0, gateTotal = mission.jobs.filter(function (j) { return j === 'gate'; }).length;
    mission.jobs.forEach(function (job) {
      var x = (rnd() * 2 - 1) * 150;
      if (job === 'gate') {
        gates++;
        out.push({ type: 'gate', x: x, y: 95 + rnd() * 85, z: z, r: 52,
          label: (mission.aurora ? 'AURORA GATE ' : 'GATE ') + gates + ' / ' + gateTotal });
      } else if (job === 'thermal') {
        out.push({ type: 'thermal', x: x, y: 120, z: z, r: 85, label: 'RIDE THE THERMAL' });
      } else if (job === 'pickup') {
        out.push({ type: 'pickup', x: 0, y: 26, z: z, r: 70, label: 'SCOOP CARGO OFF THE SHIP' });
      } else if (job === 'drop') {
        out.push({ type: 'drop', x: FP.WORLD.halfWidth - 130, y: 30, z: 3600, r: 85, label: 'DROP CARGO ON RODVIG JETTY' });
      } else if (job === 'land') {
        out.push({ type: 'land', x: 0, y: 4, z: 6400, r: 250, label: 'LAND ON THE BAY' });
      }
      z += 780 + rnd() * 260;
      if (z > 5600) z = 5600;
    });
    return out;
  };

  FP.thermalsFor = function (mission) {
    var rnd = FP.rng(mission.seed * 3 + 5), list = [];
    for (var i = 0; i < 4; i++) list.push({ x: (rnd() * 2 - 1) * 180, z: 900 + i * 1350 + rnd() * 400, r: 80 });
    return list;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = FP;
})(typeof window !== 'undefined' ? window : globalThis);
