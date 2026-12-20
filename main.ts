// FJORD POST — Arctic Air Mail (Node 22, standard library only).
// A complete original flight game for the make.fun "Make the best flight
// game" bounty: five sorties up one arctic fjord in a teal twin-float
// seaplane — light-pillar gates, thermals, a cargo scoop off the moving
// supply ship, a parachute drop over the red village of Rodvig, blizzard
// and aurora-night flying, and a water landing to finish every sortie.
// The game is this directory's game/ folder: plain static files (index.html,
// one stylesheet, classic scripts, a hand-rolled software 3D renderer,
// synthesized WebAudio, no libraries, no network requests) that play
// offline in a desktop browser and on a phone with touch controls.
// This program hands it in: it copies game/ and screenshots/ from beside
// this file to /output and writes /output/dossier.json, the summary the
// judge reads, with the vendored make.fun library.
//
// Play it by opening game/index.html in Chrome (or any static file server).
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildDossier, DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES } from './vendor/makefun-game.ts';

const here = new URL('.', import.meta.url).pathname;
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's own caps: only text_max_bytes shapes the dossier bytes; the
// others refuse an entry the scorer would refuse (more than 4 screenshots
// or one over 256 KiB, an oversized game/ tree or path).
const caps = {
  text_max_bytes: 163840,
  screenshots: { max: Math.min(4, DOSSIER_MAX_IMAGES), max_bytes: Math.min(262144, DOSSIER_MAX_BYTES) },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log('FJORD POST: game/, screenshots/ and dossier.json written to ' + out);
} catch (err) {
  console.error('main.ts: no dossier.json written: ' + (err instanceof Error ? err.message : String(err)));
  process.exitCode = 1;
}
