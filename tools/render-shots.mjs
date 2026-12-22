// Renders screenshots/ from the game's own simulation and painter, the same
// scenes as ?shot=start|grid|race|finish in a browser. Needs a Canvas2D
// implementation for Node:  npm install --no-save @napi-rs/canvas
// then:  node tools/render-shots.mjs
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TRACKS, VIEW } from '../game/src/config.js';
import { createRace, stepRace } from '../game/src/sim.js';
import { drawScene } from '../game/src/render.js';

const { createCanvas } = await import('@napi-rs/canvas');
const here = dirname(fileURLToPath(import.meta.url));
const idle = { steer: 0, throttle: 0, brake: 0, drift: false, item: false };
const seed = 7;

function pose(name) {
  const ui = { screen: 'race', lang: 'en', trackIndex: 0, paused: false, goAge: null, cam: { x: 0, y: 0, zoom: 1 } };
  if (name === 'start') {
    ui.screen = 'title';
    const race = createRace(TRACKS[0], { seed, playerIndex: -1 });
    race.phase = 'race';
    for (let i = 0; i < 60 * 14; i++) stepRace(race, idle, 1 / 60);
    ui.cam.x = race.karts[2].x;
    ui.cam.y = race.karts[2].y;
    return { race, ui };
  }
  const race = createRace(TRACKS[0], { seed });
  const hero = race.karts[0];
  if (name === 'grid') {
    race.countdown = 2.2;
    ui.cam.x = hero.x;
    ui.cam.y = hero.y - 30;
    return { race, ui };
  }
  race.phase = 'race';
  hero.isPlayer = false;
  const seconds = name === 'finish' ? 26 : 17;
  for (let i = 0; i < 60 * seconds; i++) stepRace(race, idle, 1 / 60);
  hero.isPlayer = true;
  if (name === 'race') {
    hero.item = 'turbo';
    hero.boost = 1.4;
    race.bananas.push({
      x: hero.x + Math.cos(hero.angle) * 70,
      y: hero.y + Math.sin(hero.angle) * 70,
      owner: race.karts[3].id, age: 3,
    });
    race.banner = 'lap2';
    race.bannerUntil = race.time + 5;
  }
  if (name === 'finish') {
    race.karts.forEach((kart, i) => {
      kart.finished = true;
      kart.finishTime = 84.6 + i * 2.3 + (i === 0 ? 0 : 0.9);
      kart.bestLap = 16.1 + i * 0.4;
    });
    hero.finishTime = 84.6;
    hero.bestLap = 16.1;
    hero.lap = 5;
    hero.progress = Math.max(...race.karts.map((k) => k.progress)) + 10;
    race.phase = 'finished';
    race.time = 84.6;
  }
  ui.cam.x = hero.x;
  ui.cam.y = hero.y;
  return { race, ui };
}

const shots = [
  ['1-race.jpg', 'race'],
  ['2-grid.jpg', 'grid'],
  ['3-start.jpg', 'start'],
  ['4-finish.jpg', 'finish'],
];
for (const [file, scene] of shots) {
  const { race, ui } = pose(scene);
  const canvas = createCanvas(VIEW.w, VIEW.h);
  const ctx = canvas.getContext('2d');
  drawScene(ctx, race, ui, 2.4);
  const jpeg = await canvas.encode('jpeg', 88);
  writeFileSync(join(here, '..', 'screenshots', file), jpeg);
  console.log(file, jpeg.length, 'bytes');
}
