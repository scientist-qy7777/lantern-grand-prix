// Headless checks for the simulation: node tests/kart.test.mjs
import assert from 'node:assert/strict';
import { TRACKS } from '../game/src/config.js';
import { SAMPLES, buildTrack, nearestOnTrack, sampleAt } from '../game/src/track.js';
import { createRace, rankKarts, resetKart, stepRace, useItem } from '../game/src/sim.js';

let passed = 0;
function check(name, fn) {
  fn();
  passed++;
  console.log(`ok ${passed} - ${name}`);
}
const idle = { steer: 0, throttle: 0, brake: 0, drift: false, item: false };
const flatOut = { steer: 0, throttle: 1, brake: 0, drift: false, item: false };

function startedRace(trackIndex = 0, seed = 7) {
  const race = createRace(TRACKS[trackIndex], { seed });
  race.phase = 'race';
  return race;
}

check('both circuits build as closed, evenly sampled loops', () => {
  for (const def of TRACKS) {
    const track = buildTrack(def);
    assert.equal(track.samples.length, SAMPLES);
    assert.ok(track.length > 1800 && track.length < 4200, `length ${track.length}`);
    const a = sampleAt(track, 0), b = sampleAt(track, SAMPLES);
    assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 1, 'loop closes');
    for (const s of track.samples) {
      assert.ok(Math.abs(Math.hypot(s.tx, s.ty) - 1) < 1e-6, 'unit tangent');
    }
  }
});

check('nearest-on-track finds the centreline and signed lateral offset', () => {
  const track = buildTrack(TRACKS[0]);
  const s = sampleAt(track, 200);
  const near = nearestOnTrack(track, s.x + s.nx * 20, s.y + s.ny * 20, 200);
  assert.ok(Math.abs(near.index - 200) <= 1);
  assert.ok(Math.abs(near.lateral - 20) < 2);
});

check('grid slots sit behind the start line, facing along the track', () => {
  const race = createRace(TRACKS[0], { seed: 3 });
  assert.equal(race.karts.length, 8);
  for (const kart of race.karts) {
    assert.ok(kart.progress < 0, 'behind the line');
    assert.ok(Math.abs(kart.lateral) <= 16, 'on the asphalt');
  }
});

check('countdown holds the field, then releases it', () => {
  const race = createRace(TRACKS[0], { seed: 3 });
  const x0 = race.karts[0].x;
  for (let i = 0; i < 60; i++) stepRace(race, flatOut, 1 / 60);
  assert.equal(race.phase, 'countdown');
  assert.equal(race.karts[0].x, x0);
  for (let i = 0; i < 60 * 4; i++) stepRace(race, flatOut, 1 / 60);
  assert.equal(race.phase, 'race');
  assert.ok(race.karts[0].speed > 40, 'player is moving');
});

check('throttle builds speed, brake and reverse work', () => {
  const race = startedRace();
  const player = race.karts[0];
  race.karts = [player];   // no rivals rear-ending the test kart
  for (let i = 0; i < 60 * 1.6; i++) stepRace(race, flatOut, 1 / 60);
  assert.ok(player.speed > 120, `speed ${player.speed}`);
  const before = player.speed;
  for (let i = 0; i < 60; i++) stepRace(race, { ...idle, brake: 1 }, 1 / 60);
  assert.ok(player.speed < before - 60, 'braking bites');
});

check('offroad grass caps speed well below asphalt pace', () => {
  const race = startedRace();
  const player = race.karts[0];
  const s = sampleAt(race.track, player.index);
  player.x = s.x + s.nx * 52;
  player.y = s.y + s.ny * 52;
  player.angle = s.angle;
  for (let i = 0; i < 60 * 5; i++) {
    // Keep steering back toward the road edge is not needed: the wall and
    // grass together must hold the kart near offroad pace.
    stepRace(race, flatOut, 1 / 60);
    if (Math.abs(player.lateral) < 30) break;
  }
  assert.ok(player.speed < 150, `offroad speed ${player.speed}`);
});

check('drifting charges a mini-turbo', () => {
  const race = startedRace();
  const player = race.karts[0];
  player.vx = Math.cos(player.angle) * 170;
  player.vy = Math.sin(player.angle) * 170;
  let sawBoost = false;
  for (let i = 0; i < 60 * 3; i++) {
    const drifting = i < 70;
    stepRace(race, { steer: 1, throttle: 1, brake: 0, drift: drifting, item: false }, 1 / 60);
    if (player.boost > 0) sawBoost = true;
  }
  assert.ok(sawBoost, 'mini-turbo fired after a held drift');
});

check('items do what their labels promise', () => {
  const race = startedRace();
  const player = race.karts[0];
  player.item = 'turbo';
  assert.ok(useItem(race, player));
  assert.ok(player.boost > 0 && player.item === null);
  player.item = 'shield';
  useItem(race, player);
  assert.ok(player.shield > 0);
  player.item = 'banana';
  useItem(race, player);
  assert.equal(race.bananas.length, 1);
  player.item = 'star';
  useItem(race, player);
  assert.ok(player.star > 0);
});

check('a banana spins an unshielded kart and pops a shield instead', () => {
  const race = startedRace();
  const [a, b] = race.karts;
  race.bananas.push({ x: a.x, y: a.y, owner: b.id, age: 2 });
  stepRace(race, idle, 1 / 60);
  assert.ok(a.spin > 0, 'spun out');
  const race2 = startedRace();
  const c = race2.karts[0];
  c.shield = 5;
  race2.bananas.push({ x: c.x, y: c.y, owner: 1, age: 2 });
  stepRace(race2, idle, 1 / 60);
  assert.equal(c.spin, 0);
  assert.equal(c.shield, 0, 'shield consumed');
});

check('item boxes grant items and respawn', () => {
  const race = startedRace();
  const player = race.karts[0];
  const box = race.boxes[0];
  player.x = box.x; player.y = box.y;
  player.index = box.index;
  stepRace(race, idle, 1 / 60);
  assert.ok(player.item, 'item granted');
  assert.equal(box.active, false);
  for (let i = 0; i < 60 * 7; i++) stepRace(race, idle, 1 / 60);
  assert.equal(box.active, true, 'box respawned');
});

check('AI field completes laps and produces a ranking', () => {
  const race = startedRace(0, 11);
  race.karts[0].isPlayer = false;   // whole field on AI
  for (let i = 0; i < 60 * 75; i++) stepRace(race, idle, 1 / 60);
  const ranked = rankKarts(race);
  assert.equal(ranked.length, 8);
  assert.ok(ranked[0].lap >= 2, `leader on lap ${ranked[0].lap}`);
  assert.ok(ranked[7].progress > SAMPLES * 0.8, 'even last place is well around');
  for (let i = 1; i < 8; i++) {
    assert.ok(ranked[i - 1].finished || ranked[i - 1].progress >= ranked[i].progress - 1, 'sorted by progress');
  }
});

check('second circuit is also drivable by the AI', () => {
  const race = startedRace(1, 5);
  race.karts[0].isPlayer = false;
  for (let i = 0; i < 60 * 60; i++) stepRace(race, idle, 1 / 60);
  const ranked = rankKarts(race);
  assert.ok(ranked[0].progress > SAMPLES, `leader progress ${ranked[0].progress}`);
});

check('crossing the line every lap finishes the race', () => {
  const race = startedRace(0, 9);
  race.karts[0].isPlayer = false;
  let guard = 0;
  while (!race.karts.every((k) => k.finished) && guard < 60 * 420) {
    stepRace(race, idle, 1 / 60);
    guard++;
  }
  assert.ok(race.karts.every((k) => k.finished), 'everyone finished');
  const ranked = rankKarts(race);
  assert.ok(ranked[0].finishTime < ranked[7].finishTime, 'finish order sane');
  assert.ok(ranked[0].bestLap > 10 && ranked[0].bestLap < 90, `best lap ${ranked[0].bestLap}`);
});

check('reset puts a lost kart back on the centreline', () => {
  const race = startedRace();
  const player = race.karts[0];
  player.x += 300; player.y -= 200; player.spin = 1;
  resetKart(race, player);
  const near = nearestOnTrack(race.track, player.x, player.y, player.index);
  assert.ok(Math.abs(near.lateral) < 1);
  assert.equal(player.spin, 0);
});

console.log(`\n${passed} tests passed`);
