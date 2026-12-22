// Race simulation: kart physics, rival AI, items, laps and ranking.
// Pure state + step function (no DOM, no canvas) so node tests can drive a
// whole race headlessly and the screenshot scenes can pose exact moments.

import { ITEM_BOX_FRACTIONS, ITEM_BOX_LANES, KART_R, LAPS, RACERS, ROAD_HALF, makeRng } from './config.js';
import { SAMPLES, buildTrack, indexDelta, nearestOnTrack, sampleAt } from './track.js';

const TOP_SPEED = 196;        // world units / second on asphalt
const BOOST_SPEED = 268;
const OFFROAD_SPEED = 96;
const ENGINE = 150;
const BRAKE = 260;
const REVERSE_SPEED = 62;

export function createRace(trackDef, { seed = 1, laps = LAPS, playerIndex = 0 } = {}) {
  const track = buildTrack(trackDef);
  const rng = makeRng(seed);
  const karts = RACERS.map((def, i) => {
    // Staggered two-wide grid behind the start line (sample 0).
    const row = Math.floor(i / 2);
    const lane = i % 2 === 0 ? -15 : 15;
    const back = 26 + row * 30;
    const idx = SAMPLES - Math.round((back / track.length) * SAMPLES);
    const s = sampleAt(track, idx);
    return {
      id: i, def, isPlayer: i === playerIndex,
      x: s.x + s.nx * lane, y: s.y + s.ny * lane,
      angle: s.angle, vx: 0, vy: 0,
      index: idx, lateral: lane, progress: -back / track.length * SAMPLES,
      lap: 1, lapStart: 0, bestLap: null, lastLap: null,
      finished: false, finishTime: null, place: i + 1,
      item: null, itemCooldown: 0,
      boost: 0, shield: 0, star: 0, spin: 0, spinDir: 1,
      drifting: false, driftCharge: 0, offroad: false, wrongWay: false,
      aiOffset: (rng() - 0.5) * 26, aiThink: rng() * 0.4, steerVis: 0,
      speed: 0,
    };
  });
  const boxes = [];
  for (const f of ITEM_BOX_FRACTIONS) {
    for (const lane of ITEM_BOX_LANES) {
      const idx = Math.floor(f * SAMPLES);
      const s = sampleAt(track, idx);
      boxes.push({ x: s.x + s.nx * lane, y: s.y + s.ny * lane, index: idx, lane, active: true, respawn: 0 });
    }
  }
  return {
    track, karts, boxes, bananas: [], particles: [], skids: [],
    phase: 'countdown',           // countdown -> race -> finished (player done, rivals roll on)
    countdown: 3.6, time: 0, laps, rng,
    banner: null, bannerUntil: 0,
    events: [],                   // sounds / flashes the shell drains each frame
  };
}

function grantItem(race, kart) {
  // Catch-up weighting: the further back you are, the better the box.
  const r = race.rng();
  const back = (kart.place - 1) / (race.karts.length - 1);
  if (r < 0.18 + back * 0.3) return 'star';
  if (r < 0.52) return 'turbo';
  if (r < 0.78) return 'banana';
  return 'shield';
}

export function useItem(race, kart) {
  if (!kart.item || kart.spin > 0) return false;
  const item = kart.item;
  kart.item = null;
  if (item === 'turbo') { kart.boost = Math.max(kart.boost, 1.5); }
  if (item === 'star') { kart.star = 5; kart.boost = Math.max(kart.boost, 5); }
  if (item === 'shield') { kart.shield = 9; }
  if (item === 'banana') {
    race.bananas.push({
      x: kart.x - Math.cos(kart.angle) * 22,
      y: kart.y - Math.sin(kart.angle) * 22,
      owner: kart.id, age: 0,
    });
  }
  race.events.push({ type: 'item', item, kart: kart.id });
  return true;
}

function spinOut(race, kart) {
  if (kart.shield > 0) { kart.shield = 0; race.events.push({ type: 'shieldPop', kart: kart.id }); return; }
  if (kart.star > 0 || kart.spin > 0) return;
  kart.spin = 1.15;
  kart.spinDir = race.rng() < 0.5 ? -1 : 1;
  kart.vx *= 0.25; kart.vy *= 0.25;
  race.events.push({ type: 'spin', kart: kart.id });
}

// Rival driving: aim at a point up the road, brake for the curvature ahead,
// wander the line a little, use items with personality.
function aiControl(race, kart, dt) {
  const { track } = race;
  kart.aiThink -= dt;
  if (kart.aiThink <= 0) {
    kart.aiThink = 0.5 + race.rng() * 0.9;
    const wander = kart.def.wobble;
    kart.aiOffset = Math.max(-24, Math.min(24, kart.aiOffset + (race.rng() - 0.5) * wander * 4));
    if (kart.item && race.rng() < kart.def.aggression) useItem(race, kart);
  }
  const lookAhead = 26 + kart.speed * 0.34;
  const idxAhead = kart.index + (lookAhead / track.length) * SAMPLES;
  // Racing line: lean toward the inside of the coming corner.
  const ahead = sampleAt(track, idxAhead + 30);
  const line = Math.max(-22, Math.min(22, kart.aiOffset - ahead.curve * 46));
  const target = sampleAt(track, idxAhead);
  const tx = target.x + target.nx * line;
  const ty = target.y + target.ny * line;
  let want = Math.atan2(ty - kart.y, tx - kart.x);
  let diff = want - kart.angle;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  const steer = Math.max(-1, Math.min(1, diff * 2.4));
  // Brake by the sharpest curvature in the next stretch of road.
  let worst = 0;
  for (let k = 8; k < 64; k += 8) {
    const c = Math.abs(sampleAt(track, kart.index + k).curve);
    if (c > worst) worst = c;
  }
  const cornerSpeed = TOP_SPEED * kart.def.skill * Math.max(0.42, 1 - worst * 0.62);
  const throttle = kart.speed < cornerSpeed ? 1 : 0;
  const brake = kart.speed > cornerSpeed * 1.12 ? 1 : 0;
  const drift = Math.abs(diff) > 0.62 && kart.speed > 120;
  return { steer, throttle, brake, drift, item: false };
}

function stepKart(race, kart, control, dt) {
  const fx = Math.cos(kart.angle), fy = Math.sin(kart.angle);
  const forwardSpeed = kart.vx * fx + kart.vy * fy;
  kart.speed = forwardSpeed;

  if (kart.spin > 0) {
    kart.spin -= dt;
    kart.angle += kart.spinDir * 9 * dt * Math.min(1, kart.spin);
    kart.vx *= Math.exp(-2.2 * dt);
    kart.vy *= Math.exp(-2.2 * dt);
  } else {
    const steerAuthority = 2.55 * Math.min(1, Math.abs(forwardSpeed) / 55 + 0.12)
      * (1 - Math.min(0.32, Math.abs(forwardSpeed) / 720));
    kart.drifting = !!control.drift && forwardSpeed > 80 && Math.abs(control.steer) > 0.25;
    const turn = control.steer * steerAuthority * (kart.drifting ? 1.22 : 1) * (forwardSpeed < -1 ? -1 : 1);
    kart.angle += turn * dt;
    kart.steerVis = control.steer;

    const top = kart.boost > 0 || kart.star > 0 ? BOOST_SPEED
      : kart.offroad ? OFFROAD_SPEED : TOP_SPEED * (kart.isPlayer ? 1 : kart.def.skill);
    if (control.throttle > 0) {
      const push = ENGINE * (kart.boost > 0 ? 1.7 : 1) * Math.max(0, 1 - forwardSpeed / (top * 1.06));
      kart.vx += Math.cos(kart.angle) * push * dt;
      kart.vy += Math.sin(kart.angle) * push * dt;
    }
    if (control.brake > 0) {
      if (forwardSpeed > 8) {
        kart.vx -= fx * BRAKE * dt;
        kart.vy -= fy * BRAKE * dt;
      } else if (forwardSpeed > -REVERSE_SPEED) {
        kart.vx -= fx * ENGINE * 0.55 * dt;
        kart.vy -= fy * ENGINE * 0.55 * dt;
      }
    }
    // Grip: kill sideways velocity. Drifting keeps some slide and charges a
    // mini-turbo that fires when the drift ends cleanly.
    const nfx = Math.cos(kart.angle), nfy = Math.sin(kart.angle);
    const fwd = kart.vx * nfx + kart.vy * nfy;
    let latx = kart.vx - nfx * fwd, laty = kart.vy - nfy * fwd;
    const grip = kart.drifting ? 1.35 : kart.offroad ? 4.2 : 9.5;
    const keep = Math.exp(-grip * dt);
    latx *= keep; laty *= keep;
    kart.vx = nfx * fwd + latx;
    kart.vy = nfy * fwd + laty;
    if (kart.drifting) {
      kart.driftCharge = Math.min(1.6, kart.driftCharge + dt);
      if (race.rng() < 0.75) {
        race.particles.push({
          x: kart.x - nfx * 12, y: kart.y - nfy * 12,
          vx: -kart.vx * 0.12 + (race.rng() - 0.5) * 26,
          vy: -kart.vy * 0.12 + (race.rng() - 0.5) * 26,
          life: 0.55, maxLife: 0.55, size: 5 + race.rng() * 6,
          color: kart.driftCharge > 0.5 ? '#ffb02e' : '#ffffff', kind: 'smoke',
        });
      }
      race.skids.push({ x: kart.x - nfx * 10 - nfy * 7, y: kart.y - nfy * 10 + nfx * 7, a: kart.angle, life: 7 });
      race.skids.push({ x: kart.x - nfx * 10 + nfy * 7, y: kart.y - nfy * 10 - nfx * 7, a: kart.angle, life: 7 });
    } else if (kart.driftCharge > 0.5) {
      kart.boost = Math.max(kart.boost, 0.75);
      kart.driftCharge = 0;
      race.events.push({ type: 'miniTurbo', kart: kart.id });
    } else {
      kart.driftCharge = Math.max(0, kart.driftCharge - dt * 2);
    }
  }

  // Drag and soft top-speed clamp (boosts may exceed it briefly).
  const drag = kart.offroad ? 0.85 : 0.16;
  kart.vx *= Math.exp(-drag * dt);
  kart.vy *= Math.exp(-drag * dt);
  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;

  // Where are we on the circuit now?
  const near = nearestOnTrack(race.track, kart.x, kart.y, kart.index);
  const delta = indexDelta(kart.index, near.index);
  kart.progress += delta;
  kart.index = near.index;
  kart.lateral = near.lateral;
  kart.offroad = Math.abs(near.lateral) > ROAD_HALF - 2;
  kart.wrongWay = Math.abs(kart.speed) > 30 &&
    (Math.cos(kart.angle) * near.sample.tx + Math.sin(kart.angle) * near.sample.ty) < -0.45;

  // Tyre-wall barrier a little beyond the kerb: slide along it, never through.
  const wall = ROAD_HALF + 26;
  if (Math.abs(near.lateral) > wall) {
    const s = near.sample;
    const side = Math.sign(near.lateral);
    kart.x = s.x + s.nx * wall * side;
    kart.y = s.y + s.ny * wall * side;
    const vn = kart.vx * s.nx + kart.vy * s.ny;
    if (vn * side > 0) {
      kart.vx -= s.nx * vn * 1.35;
      kart.vy -= s.ny * vn * 1.35;
      if (Math.abs(vn) > 55) race.events.push({ type: 'bump', kart: kart.id });
    }
    // Nose-in against the tyres should scrub along, not stick: ease the
    // heading back toward the direction of travel while in contact.
    let headingDiff = s.angle - kart.angle;
    while (headingDiff > Math.PI) headingDiff -= 2 * Math.PI;
    while (headingDiff < -Math.PI) headingDiff += 2 * Math.PI;
    if (Math.abs(headingDiff) < Math.PI / 2) kart.angle += headingDiff * Math.min(1, dt * 3.2);
  }

  for (const key of ['boost', 'shield', 'star', 'itemCooldown']) {
    if (kart[key] > 0) kart[key] = Math.max(0, kart[key] - dt);
  }
  if (kart.boost > 0 && race.rng() < 0.9) {
    race.particles.push({
      x: kart.x - Math.cos(kart.angle) * 15, y: kart.y - Math.sin(kart.angle) * 15,
      vx: -kart.vx * 0.35 + (race.rng() - 0.5) * 30,
      vy: -kart.vy * 0.35 + (race.rng() - 0.5) * 30,
      life: 0.3, maxLife: 0.3, size: 6 + race.rng() * 5,
      color: kart.star > 0 ? '#ffe45e' : '#ff8a3d', kind: 'flame',
    });
  }
}

function updateLaps(race, kart) {
  if (kart.finished) return;
  const lapNow = Math.floor(kart.progress / SAMPLES) + 1;
  if (lapNow > kart.lap) {
    const lapTime = race.time - kart.lapStart;
    if (kart.lap >= 1 && race.time > 1) {
      kart.lastLap = lapTime;
      if (kart.bestLap == null || lapTime < kart.bestLap) kart.bestLap = lapTime;
    }
    kart.lapStart = race.time;
    kart.lap = lapNow;
    if (kart.isPlayer) {
      race.events.push({ type: 'lap', lap: lapNow });
      if (lapNow === race.laps) { race.banner = 'finalLap'; race.bannerUntil = race.time + 2.2; }
      else if (lapNow <= race.laps) { race.banner = `lap${lapNow}`; race.bannerUntil = race.time + 1.8; }
    }
    if (lapNow > race.laps) {
      kart.finished = true;
      kart.finishTime = race.time;
      race.events.push({ type: 'finish', kart: kart.id });
      if (kart.isPlayer) race.phase = 'finished';
    }
  }
}

function collideKarts(race) {
  const ks = race.karts;
  for (let i = 0; i < ks.length; i++) {
    for (let j = i + 1; j < ks.length; j++) {
      const a = ks[i], b = ks[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      const min = KART_R * 2;
      if (d2 > min * min || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const nx = dx / d, ny = dy / d;
      const push = (min - d) / 2;
      a.x -= nx * push; a.y -= ny * push;
      b.x += nx * push; b.y += ny * push;
      // A star kart bowls rivals over; otherwise it is a friendly shove.
      if (a.star > 0 && b.star <= 0) spinOut(race, b);
      else if (b.star > 0 && a.star <= 0) spinOut(race, a);
      else {
        const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (rel < 0) {
          a.vx += nx * rel * 0.55; a.vy += ny * rel * 0.55;
          b.vx -= nx * rel * 0.55; b.vy -= ny * rel * 0.55;
          if (rel < -60) race.events.push({ type: 'bump', kart: a.id });
        }
      }
    }
  }
}

function updatePickups(race, dt) {
  for (const box of race.boxes) {
    if (!box.active) {
      box.respawn -= dt;
      if (box.respawn <= 0) box.active = true;
      continue;
    }
    for (const kart of race.karts) {
      if (kart.item || kart.finished) continue;
      if ((kart.x - box.x) ** 2 + (kart.y - box.y) ** 2 < 20 ** 2) {
        kart.item = grantItem(race, kart);
        box.active = false;
        box.respawn = 6;
        race.events.push({ type: 'pickup', kart: kart.id, item: kart.item });
        break;
      }
    }
  }
  for (let i = race.bananas.length - 1; i >= 0; i--) {
    const banana = race.bananas[i];
    banana.age += dt;
    let eaten = banana.age > 45;
    for (const kart of race.karts) {
      if (banana.age < 0.7 && kart.id === banana.owner) continue;
      if ((kart.x - banana.x) ** 2 + (kart.y - banana.y) ** 2 < 17 ** 2) {
        spinOut(race, kart);
        eaten = true;
        break;
      }
    }
    if (eaten) race.bananas.splice(i, 1);
  }
}

export function rankKarts(race) {
  const sorted = [...race.karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  sorted.forEach((kart, i) => { kart.place = i + 1; });
  return sorted;
}

// Advance the whole race. `playerControl` is {steer, throttle, brake, drift,
// item}; during the countdown nobody moves but engines may rev.
export function stepRace(race, playerControl, dt) {
  race.events.length = 0;
  if (race.phase === 'countdown') {
    const before = Math.ceil(race.countdown);
    race.countdown -= dt;
    const after = Math.ceil(race.countdown);
    if (after !== before && after >= 0) race.events.push({ type: 'count', n: after });
    if (race.countdown <= 0) {
      race.phase = 'race';
      race.time = 0;
      for (const kart of race.karts) kart.lapStart = 0;
      race.events.push({ type: 'go' });
    }
    return race;
  }
  race.time += dt;
  for (const kart of race.karts) {
    const control = kart.finished
      ? aiControl(race, kart, dt)                       // victory lap, gently
      : kart.isPlayer ? playerControl : aiControl(race, kart, dt);
    if (kart.isPlayer && control.item) useItem(race, kart);
    stepKart(race, kart, control, dt);
    updateLaps(race, kart);
  }
  collideKarts(race);
  updatePickups(race, dt);
  rankKarts(race);
  for (let i = race.particles.length - 1; i >= 0; i--) {
    const p = race.particles[i];
    p.life -= dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.life <= 0) race.particles.splice(i, 1);
  }
  for (let i = race.skids.length - 1; i >= 0; i--) {
    race.skids[i].life -= dt;
    if (race.skids[i].life <= 0) race.skids.splice(i, 1);
  }
  if (race.skids.length > 900) race.skids.splice(0, race.skids.length - 900);
  return race;
}

// Put a kart back on the centreline, facing the right way (the R key).
export function resetKart(race, kart) {
  const s = sampleAt(race.track, kart.index);
  kart.x = s.x; kart.y = s.y;
  kart.angle = s.angle;
  kart.vx = 0; kart.vy = 0;
  kart.spin = 0;
}
