// Shell: canvas sizing, keyboard/touch input, the frame loop, screen flow,
// and the ?shot= scenes the maker uses for screenshots. All game rules live
// in sim.js; all drawing lives in render.js.

import { TRACKS, VIEW } from './config.js';
import { createRace, resetKart, stepRace } from './sim.js';
import { drawScene } from './render.js';
import { KartAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const seed = Number(params.get('seed') || 7);

const ui = {
  screen: 'title',
  lang: params.get('lang') === 'zh' ? 'zh' : 'en',
  trackIndex: params.get('track') === '2' ? 1 : 0,
  paused: false,
  goAge: null,
  cam: { x: 0, y: 0, zoom: 1 },
};
const audio = new KartAudio();
let race = null;
let attract = null;

function newAttract() {
  attract = createRace(TRACKS[ui.trackIndex], { seed, playerIndex: -1 });
  attract.phase = 'race';
  // Let the demo field spread out before the title is seen.
  for (let i = 0; i < 60 * 14; i++) stepRace(attract, idleControl(), 1 / 60);
}

function idleControl() {
  return { steer: 0, throttle: 0, brake: 0, drift: false, item: false };
}

function startRace() {
  race = createRace(TRACKS[ui.trackIndex], { seed: (Math.random() * 1e9) | 0 });
  ui.screen = 'race';
  ui.paused = false;
  ui.goAge = null;
  const player = race.karts[0];
  ui.cam.x = player.x;
  ui.cam.y = player.y;
}

// ---- input ---------------------------------------------------------------
const keys = new Set();
let itemQueued = false;

addEventListener('keydown', (e) => {
  audio.ensure();
  if (audio.ctx && audio.ctx.state === 'suspended') audio.ctx.resume();
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  if (e.repeat) return;
  keys.add(k);
  if (k === 'l') ui.lang = ui.lang === 'en' ? 'zh' : 'en';
  if (k === 'm') audio.setMuted(!audio.muted);
  if (ui.screen === 'title') {
    if (k === '1' || k === '2') {
      ui.trackIndex = Number(k) - 1;
      newAttract();
    }
    if (k === 'enter' || k === ' ') startRace();
    return;
  }
  if (k === 'p' || k === 'escape') ui.paused = !ui.paused;
  if (k === 'e' || k === 'shift') itemQueued = true;
  if (k === 'r' && race) resetKart(race, race.karts[0]);
  if (race && race.phase === 'finished') {
    if (k === 'enter') startRace();
    if (k === 't') { ui.screen = 'title'; newAttract(); }
  }
});
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
addEventListener('pointerdown', () => {
  audio.ensure();
  if (audio.ctx && audio.ctx.state === 'suspended') audio.ctx.resume();
});

// Touch: left/right halves steer, top-right is the item button, holding
// anywhere else accelerates. Simple, but enough to finish a race on a phone.
const touches = new Map();
canvas.addEventListener('touchstart', (e) => {
  e.preventDefault();
  audio.ensure();
  if (ui.screen === 'title') { startRace(); return; }
  for (const t of e.changedTouches) touches.set(t.identifier, { x: t.clientX, y: t.clientY });
}, { passive: false });
canvas.addEventListener('touchmove', (e) => {
  e.preventDefault();
  for (const t of e.changedTouches) touches.set(t.identifier, { x: t.clientX, y: t.clientY });
}, { passive: false });
const endTouch = (e) => {
  for (const t of e.changedTouches) touches.delete(t.identifier);
};
canvas.addEventListener('touchend', endTouch);
canvas.addEventListener('touchcancel', endTouch);

function playerControl() {
  const left = keys.has('arrowleft') || keys.has('a');
  const right = keys.has('arrowright') || keys.has('d');
  const up = keys.has('arrowup') || keys.has('w');
  const down = keys.has('arrowdown') || keys.has('s');
  let steer = (right ? 1 : 0) - (left ? 1 : 0);
  let throttle = up ? 1 : 0;
  let brake = down ? 1 : 0;
  let drift = keys.has(' ');
  for (const t of touches.values()) {
    const fx = t.x / innerWidth, fy = t.y / innerHeight;
    if (fx < 0.32 && fy > 0.45) steer = -1;
    else if (fx > 0.68 && fy > 0.45) steer = 1;
    else if (fx > 0.8 && fy < 0.3) itemQueued = true;
    else throttle = 1;
    if (fy > 0.82 && fx >= 0.32 && fx <= 0.68) drift = true;
  }
  const control = { steer, throttle, brake, drift, item: itemQueued };
  itemQueued = false;
  return control;
}

// ---- sizing ---------------------------------------------------------------
function resize() {
  const scale = Math.min(innerWidth / VIEW.w, innerHeight / VIEW.h);
  canvas.width = VIEW.w;
  canvas.height = VIEW.h;
  canvas.style.width = `${Math.floor(VIEW.w * scale)}px`;
  canvas.style.height = `${Math.floor(VIEW.h * scale)}px`;
}
addEventListener('resize', resize);
resize();

// ---- screenshot scenes -----------------------------------------------------
// ?shot=start|grid|race|finish&seed=1 poses a deterministic moment using the
// real simulation, then holds it still. The maker's renderer drives the same
// scenes headlessly; in a browser they are handy for checking framing.
function poseShot(name) {
  ui.lang = params.get('lang') === 'zh' ? 'zh' : 'en';
  if (name === 'start') {
    ui.screen = 'title';
    newAttract();
    return attract;
  }
  ui.screen = 'race';
  race = createRace(TRACKS[ui.trackIndex], { seed });
  const player = race.karts[0];
  if (name === 'grid') {
    race.countdown = 2.2;   // two red lights lit, karts on their slots
    ui.cam.x = player.x;
    ui.cam.y = player.y - 30;
    return race;
  }
  race.phase = 'race';
  // Drive the whole field with the AI (player included) into the pack, then
  // hand the hero kart a turbo and light it for the camera.
  const hero = race.karts[0];
  hero.isPlayer = false;
  const seconds = name === 'finish' ? 26 : 17;
  for (let i = 0; i < 60 * seconds; i++) stepRace(race, idleControl(), 1 / 60);
  hero.isPlayer = true;
  if (name === 'race') {
    hero.item = 'turbo';
    hero.boost = 1.4;
    const rival = race.karts[3];
    rival.item = 'banana';
    race.bananas.push({ x: hero.x + Math.cos(hero.angle) * 70, y: hero.y + Math.sin(hero.angle) * 70, owner: rival.id, age: 3 });
    race.banner = 'lap2';
    race.bannerUntil = race.time + 5;
  }
  if (name === 'finish') {
    // Pose the chequered moment: hero home first, field ranked behind.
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
  return race;
}

// ---- main loop --------------------------------------------------------------
let last = performance.now();
let clock = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  clock += dt;

  if (shot) {
    const posed = poseShot(shot);
    drawScene(ctx, posed, ui, 2.4);
    return;
  }

  if (ui.screen === 'title') {
    if (!attract) newAttract();
    stepRace(attract, idleControl(), dt);
    const focus = attract.karts[2];
    ui.cam.x += (focus.x - ui.cam.x) * Math.min(1, dt * 2.2);
    ui.cam.y += (focus.y - ui.cam.y) * Math.min(1, dt * 2.2);
    drawScene(ctx, attract, ui, clock);
    audio.engineAt(0, false);
    return;
  }

  if (!race) startRace();
  if (!ui.paused) {
    // Fixed substeps keep physics stable on slow frames.
    let remaining = dt;
    const control = playerControl();
    while (remaining > 0) {
      const step = Math.min(remaining, 1 / 120);
      stepRace(race, control, step);
      remaining -= step;
      for (const event of race.events) {
        if (event.kart === undefined || event.kart === 0 || event.type === 'count' || event.type === 'go') {
          audio.play(event);
        }
        if (event.type === 'go') ui.goAge = 0;
      }
    }
    if (ui.goAge != null) {
      ui.goAge += dt;
      if (ui.goAge > 1) ui.goAge = null;
    }
  }
  const player = race.karts[0];
  const lookX = player.x + player.vx * 0.32;
  const lookY = player.y + player.vy * 0.32;
  ui.cam.x += (lookX - ui.cam.x) * Math.min(1, dt * 5);
  ui.cam.y += (lookY - ui.cam.y) * Math.min(1, dt * 5);
  drawScene(ctx, race, ui, clock);
  audio.engineAt(player.speed / 240, race.phase === 'race');
}

newAttract();
const focus0 = attract.karts[2];
ui.cam.x = focus0.x;
ui.cam.y = focus0.y;
requestAnimationFrame(frame);
