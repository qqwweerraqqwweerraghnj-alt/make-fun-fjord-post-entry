// FJORD POST — take the four entry screenshots from the shot presets in
// game/src/game.js (aurora gate, ship scoop, cockpit, dusk touchdown).
// Usage: node tools/make-shots.js [outdir]
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { Raster } = require('./raster.js');

globalThis.FP = {};
require('../game/src/core.js');
require('../game/src/world.js');
require('../game/src/render.js');
require('../game/src/hud.js');
require('../game/src/game.js');
const FP = globalThis.FP;

const outDir = process.argv[2] || path.join(__dirname, '..', 'screenshots');
fs.mkdirSync(outDir, { recursive: true });
const names = ['1-aurora-gate.png', '2-ship-scoop.png', '3-cockpit.png', '4-dusk-landing.png'];
names.forEach((name, i) => {
  const st = FP.shotState(i + 1);
  const dl = FP.frame(st, 1280, 720);
  const raster = new Raster(1280, 720);
  raster.paint(dl);
  const file = path.join(outDir, name);
  fs.writeFileSync(file, raster.toPNG());
  console.log(name, fs.statSync(file).size, 'bytes');
});
