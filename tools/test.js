// FJORD POST — headless autopilot test: fly every sortie with a simple
// steering controller and report objectives, score and whether it landed.
// Usage: node tools/test.js
'use strict';
globalThis.FP = {};
require('../game/src/core.js');
require('../game/src/world.js');
require('../game/src/render.js');
require('../game/src/hud.js');
require('../game/src/game.js');
const FP = globalThis.FP;

let failures = 0;
for (let m = 0; m < FP.MISSIONS.length; m++) {
  const st = FP.newSortie(m);
  let t = 0;
  while (!st.over && t < 420) {
    const obj = st.objectives[st.objIndex];
    const p = st.plane;
    let tx = 0, ty = 130, tz = p.z + 600;
    if (obj) {
      tx = obj.type === 'pickup' ? st.world.ship.x : obj.x;
      tz = obj.type === 'pickup' ? st.world.ship.z - 104 : obj.z;
      ty = obj.type === 'gate' ? obj.y : obj.type === 'pickup' ? 34 : obj.type === 'land' ? 5 : 120;
      if (obj.type === 'drop') { tx = obj.x; ty = 110; }
      if (obj.type === 'thermal') { tx = obj.x; ty = 150; }
    }
    const bearing = Math.atan2(tx - p.x, tz - p.z);
    const rel = FP.wrapAngle(bearing - p.yaw);
    const input = {
      bank: FP.clamp(rel * 1.6, -1, 1),
      pitch: FP.clamp((ty - p.y) / 90, -1, 1),
      boost: (obj && obj.type !== 'pickup' && obj.type !== 'land' && p.speed < 72) || (p.y < 20 && (!obj || obj.type !== 'land')),
      brake: !!(obj && (obj.type === 'pickup' || obj.type === 'land') && p.speed > 44),
      drop: !!(obj && obj.type === 'drop' && st.cargo &&
        FP.dist2(p.x, p.z, obj.x, obj.z) < 210 && p.z < obj.z)
    };
    FP.step(st, 1 / 30, input);
    t += 1 / 30;
  }
  // Rendering every shot preset must not throw and must produce commands.
  console.log(
    FP.MISSIONS[m].name.padEnd(28),
    'objectives', st.done + '/' + st.objectives.length,
    'score', st.score, 'grade', st.grade,
    'landed', st.finished, 'hull', Math.round(st.hull), 'fuel', Math.round(st.fuel),
    'time', Math.round(t) + 's'
  );
  if (st.done === 0) failures++;
}
for (let n = 1; n <= 4; n++) {
  const dl = FP.frame(FP.shotState(n), 1280, 720);
  console.log('shot', n, 'draw commands', dl.cmds.length);
  if (dl.cmds.length < 200) failures++;
}
console.log(failures === 0 ? 'ALL PASS' : failures + ' FAILURES');
process.exit(failures === 0 ? 0 : 1);
