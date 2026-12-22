// Painter: everything the player sees, drawn with plain Canvas2D shapes.
// No images, no fonts to load - the whole festival is vector confetti, which
// keeps the game offline and lets the screenshot tool render real frames.

import { ROAD_HALF, TEXT, TRACKS, VIEW, formatTime, makeRng } from './config.js';
import { SAMPLES, sampleAt } from './track.js';
import { rankKarts } from './sim.js';

const FONT = '"Noto Sans","PingFang SC","Microsoft YaHei",sans-serif';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, fill = 'rgba(16,24,40,0.78)') {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;
  rr(ctx, x, y, w, h, 18);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.restore();
  rr(ctx, x, y, w, h, 18);
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

// Scenery is generated once per circuit from a fixed seed: trees and flower
// beds away from the asphalt, lantern poles along it, tyre stacks on the
// outside of fast corners, and a grandstand by the start line.
const decorCache = new Map();
function decorFor(track) {
  if (decorCache.has(track.def.id)) return decorCache.get(track.def.id);
  const rng = makeRng(track.def.id.length * 7919 + 13);
  const { bounds } = track;
  const farFromRoad = (x, y, margin) => {
    for (let i = 0; i < SAMPLES; i += 10) {
      const s = track.samples[i];
      if ((s.x - x) ** 2 + (s.y - y) ** 2 < margin * margin) return false;
    }
    return true;
  };
  const trees = [];
  for (let tries = 0; tries < 900 && trees.length < 130; tries++) {
    const x = bounds.minX - 260 + rng() * (bounds.maxX - bounds.minX + 520);
    const y = bounds.minY - 260 + rng() * (bounds.maxY - bounds.minY + 520);
    const pond = track.def.pond;
    if (((x - pond.x) / (pond.rx + 26)) ** 2 + ((y - pond.y) / (pond.ry + 26)) ** 2 < 1) continue;
    if (!farFromRoad(x, y, ROAD_HALF + 34)) continue;
    trees.push({ x, y, r: 13 + rng() * 15, hue: rng() });
  }
  const flowers = [];
  for (let tries = 0; tries < 500 && flowers.length < 90; tries++) {
    const x = bounds.minX - 200 + rng() * (bounds.maxX - bounds.minX + 400);
    const y = bounds.minY - 200 + rng() * (bounds.maxY - bounds.minY + 400);
    if (!farFromRoad(x, y, ROAD_HALF + 14)) continue;
    flowers.push({ x, y, c: ['#ffd23f', '#ff8fb2', '#ffffff', '#c4b5fd'][Math.floor(rng() * 4)] });
  }
  const lanterns = [];
  for (let i = 0; i < SAMPLES; i += 45) {
    const s = sampleAt(track, i);
    const side = (i / 45) % 2 === 0 ? 1 : -1;
    lanterns.push({
      x: s.x + s.nx * (ROAD_HALF + 17) * side,
      y: s.y + s.ny * (ROAD_HALF + 17) * side,
      c: ['#ff5d47', '#ffb02e', '#ff8fb2', '#37c8b0'][(i / 45) % 4],
    });
  }
  const tyres = [];
  for (let i = 0; i < SAMPLES; i += 14) {
    const s = track.samples[i];
    if (Math.abs(s.curve) < 0.34) continue;
    const side = s.curve > 0 ? -1 : 1;    // outside of the bend
    tyres.push({
      x: s.x + s.nx * (ROAD_HALF + 13) * side,
      y: s.y + s.ny * (ROAD_HALF + 13) * side,
      c: tyres.length % 2 ? '#f8fafc' : '#e33f3f',
    });
  }
  const decor = { trees, flowers, lanterns, tyres };
  decorCache.set(track.def.id, decor);
  return decor;
}

function trackPath(ctx, track) {
  ctx.beginPath();
  track.samples.forEach((s, i) => {
    if (i === 0) ctx.moveTo(s.x, s.y);
    else ctx.lineTo(s.x, s.y);
  });
  ctx.closePath();
}

function drawWorld(ctx, race, cam) {
  const { track } = race;
  const def = track.def;
  const viewW = VIEW.w / cam.zoom, viewH = VIEW.h / cam.zoom;
  const x0 = cam.x - viewW / 2 - 80, y0 = cam.y - viewH / 2 - 80;
  const x1 = cam.x + viewW / 2 + 80, y1 = cam.y + viewH / 2 + 80;

  // Mown grass stripes.
  ctx.fillStyle = def.grass[0];
  ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
  ctx.fillStyle = def.grass[1];
  const stripe = 92;
  for (let x = Math.floor(x0 / stripe) * stripe; x < x1; x += stripe * 2) {
    ctx.fillRect(x, y0, stripe, y1 - y0);
  }

  // Festival pond with lily pads and a little jetty.
  const pond = def.pond;
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(pond.x, pond.y, pond.rx, pond.ry, 0, 0, Math.PI * 2);
  const water = ctx.createRadialGradient(pond.x - 40, pond.y - 30, 20, pond.x, pond.y, pond.rx);
  water.addColorStop(0, '#8fd8ef');
  water.addColorStop(1, '#3d9bc4');
  ctx.fillStyle = water;
  ctx.fill();
  ctx.strokeStyle = '#e8d9a8';
  ctx.lineWidth = 7;
  ctx.stroke();
  ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  for (let i = 0; i < 7; i++) {
    ctx.beginPath();
    ctx.ellipse(pond.x - pond.rx * 0.55 + i * pond.rx * 0.18, pond.y - pond.ry * 0.35 + (i % 3) * 26, 26, 5, -0.3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#3f9e57';
  for (const [lx, ly] of [[-0.4, 0.25], [0.15, -0.45], [0.5, 0.3], [-0.05, 0.55]]) {
    ctx.beginPath();
    ctx.arc(pond.x + lx * pond.rx, pond.y + ly * pond.ry, 11, 0.4, Math.PI * 2 - 0.4);
    ctx.fill();
  }
  ctx.fillStyle = '#ff8fb2';
  ctx.beginPath();
  ctx.arc(pond.x - 0.4 * pond.rx, pond.y + 0.25 * pond.ry - 4, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const decor = decorFor(track);
  for (const f of decor.flowers) {
    if (f.x < x0 || f.x > x1 || f.y < y0 || f.y > y1) continue;
    ctx.fillStyle = f.c;
    ctx.beginPath(); ctx.arc(f.x, f.y, 3.2, 0, Math.PI * 2); ctx.fill();
  }

  // Kerbs, asphalt, centre dashes.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  trackPath(ctx, track);
  ctx.strokeStyle = '#f3f4f6';
  ctx.lineWidth = ROAD_HALF * 2 + 13;
  ctx.stroke();
  trackPath(ctx, track);
  ctx.strokeStyle = '#d63a34';
  ctx.lineWidth = ROAD_HALF * 2 + 13;
  ctx.setLineDash([26, 26]);
  ctx.stroke();
  ctx.setLineDash([]);
  trackPath(ctx, track);
  ctx.strokeStyle = '#3c4351';
  ctx.lineWidth = ROAD_HALF * 2;
  ctx.stroke();
  trackPath(ctx, track);
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 3;
  ctx.setLineDash([16, 22]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Start / finish chequer line and the painted grid slots behind it.
  const s0 = sampleAt(track, 0);
  ctx.save();
  ctx.translate(s0.x, s0.y);
  ctx.rotate(s0.angle);
  const cell = (ROAD_HALF * 2) / 8;
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 8; c++) {
      ctx.fillStyle = (r + c) % 2 ? '#111827' : '#f9fafb';
      ctx.fillRect(-cell + r * cell, -ROAD_HALF + c * cell, cell, cell);
    }
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2.5;
  for (let i = 0; i < 8; i++) {
    const row = Math.floor(i / 2), lane = i % 2 === 0 ? -15 : 15;
    const back = 26 + row * 30;
    const idx = SAMPLES - Math.round((back / track.length) * SAMPLES);
    const s = sampleAt(track, idx);
    ctx.save();
    ctx.translate(s.x + s.nx * lane, s.y + s.ny * lane);
    ctx.rotate(s.angle);
    ctx.strokeRect(-15, -10, 30, 20);
    ctx.restore();
  }

  // Grandstand beside the start straight.
  const gs = sampleAt(track, SAMPLES - 30);
  const gx = gs.x + gs.nx * (ROAD_HALF + 62), gy = gs.y + gs.ny * (ROAD_HALF + 62);
  ctx.save();
  ctx.translate(gx, gy);
  ctx.rotate(gs.angle);
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  rr(ctx, -78, -26 + 7, 156, 52, 8); ctx.fill();
  ctx.fillStyle = '#7c4a2d';
  rr(ctx, -78, -26, 156, 52, 8); ctx.fill();
  const crowd = ['#ffd23f', '#ff8fb2', '#8fd8ef', '#ffffff', '#ffb02e', '#c4b5fd'];
  const crng = makeRng(42);
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 26; c++) {
      ctx.fillStyle = crowd[Math.floor(crng() * crowd.length)];
      ctx.beginPath();
      ctx.arc(-70 + c * 5.6 + (r % 2) * 2.5, -17 + r * 11, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.fillStyle = '#b91c1c';
  rr(ctx, -84, -34, 168, 13, 6); ctx.fill();
  ctx.fillStyle = '#fff7ed';
  ctx.font = `800 10px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('★ LANTERN GP ★', 0, -27);
  ctx.restore();

  // Tyre stacks and lantern poles.
  for (const t of decor.tyres) {
    if (t.x < x0 || t.x > x1 || t.y < y0 || t.y > y1) continue;
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath(); ctx.arc(t.x + 2, t.y + 3, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = t.c;
    ctx.beginPath(); ctx.arc(t.x, t.y, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1f2937';
    ctx.beginPath(); ctx.arc(t.x, t.y, 3.6, 0, Math.PI * 2); ctx.fill();
  }
  for (const l of decor.lanterns) {
    if (l.x < x0 || l.x > x1 || l.y < y0 || l.y > y1) continue;
    ctx.strokeStyle = '#5b4632';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(l.x, l.y + 8); ctx.lineTo(l.x, l.y - 9); ctx.stroke();
    const glow = ctx.createRadialGradient(l.x, l.y - 13, 1, l.x, l.y - 13, 17);
    glow.addColorStop(0, l.c);
    glow.addColorStop(1, 'rgba(255,220,150,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(l.x, l.y - 13, 17, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = l.c;
    ctx.beginPath(); ctx.ellipse(l.x, l.y - 13, 6.5, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(120,40,20,0.55)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.ellipse(l.x, l.y - 13, 3.2, 8, 0, 0, Math.PI * 2); ctx.stroke();
  }

  // Skid marks under everything that moves.
  ctx.strokeStyle = 'rgba(20,20,26,0.4)';
  ctx.lineWidth = 4.5;
  ctx.lineCap = 'round';
  for (const skid of race.skids) {
    ctx.beginPath();
    ctx.moveTo(skid.x, skid.y);
    ctx.lineTo(skid.x + Math.cos(skid.a) * 7, skid.y + Math.sin(skid.a) * 7);
    ctx.stroke();
  }

  // Trees last among scenery so canopies overhang the kerbs a little.
  for (const tree of decor.trees) {
    if (tree.x < x0 - 40 || tree.x > x1 + 40 || tree.y < y0 - 40 || tree.y > y1 + 40) continue;
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath(); ctx.ellipse(tree.x + 7, tree.y + 9, tree.r, tree.r * 0.72, 0, 0, Math.PI * 2); ctx.fill();
    const greens = tree.hue < 0.09 ? ['#e58bb1', '#f2a9c4'] : ['#2f7d3c', '#43a355'];
    ctx.fillStyle = greens[0];
    ctx.beginPath(); ctx.arc(tree.x, tree.y, tree.r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = greens[1];
    ctx.beginPath(); ctx.arc(tree.x - tree.r * 0.3, tree.y - tree.r * 0.32, tree.r * 0.62, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath(); ctx.arc(tree.x - tree.r * 0.42, tree.y - tree.r * 0.45, tree.r * 0.3, 0, Math.PI * 2); ctx.fill();
  }
}

function drawItemBox(ctx, box, time) {
  const bob = Math.sin(time * 3.2 + box.x * 0.05) * 2.5;
  ctx.save();
  ctx.translate(box.x, box.y + bob);
  ctx.rotate(Math.sin(time * 1.7 + box.y * 0.04) * 0.16);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  rr(ctx, -11, -8 + 5, 22, 22, 5); ctx.fill();
  const g = ctx.createLinearGradient(-11, -11, 11, 11);
  g.addColorStop(0, '#7dd3fc');
  g.addColorStop(0.55, '#c084fc');
  g.addColorStop(1, '#f472b6');
  ctx.fillStyle = g;
  rr(ctx, -11, -11, 22, 22, 5); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 2;
  rr(ctx, -11, -11, 22, 22, 5); ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 16px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('?', 0, 1);
  ctx.restore();
}

function drawBanana(ctx, banana) {
  ctx.save();
  ctx.translate(banana.x, banana.y);
  ctx.rotate(banana.x * 0.13 + banana.y * 0.07);
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.beginPath(); ctx.ellipse(2, 3, 10, 5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  for (const a of [-0.7, 0, 0.7]) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(Math.cos(a) * 8, Math.sin(a) * 8 - 3, Math.cos(a) * 12, Math.sin(a) * 12 + 3);
    ctx.stroke();
  }
  ctx.fillStyle = '#a16207';
  ctx.beginPath(); ctx.arc(0, 0, 3, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawKart(ctx, kart, time) {
  ctx.save();
  ctx.translate(kart.x, kart.y);
  // Soft shadow first, unrotated offset.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath(); ctx.ellipse(4, 6, 17, 11, kart.angle, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(kart.angle);

  // Wheels (front pair follows the steering).
  ctx.fillStyle = '#171a21';
  for (const [wx, wy, front] of [[10, -11, 1], [10, 11, 1], [-10, -12, 0], [-10, 12, 0]]) {
    ctx.save();
    ctx.translate(wx, wy);
    if (front) ctx.rotate(kart.steerVis * 0.42);
    rr(ctx, -5.5, -3.4, 11, 6.8, 3);
    ctx.fill();
    ctx.fillStyle = '#9ca3af';
    ctx.beginPath(); ctx.arc(0, 0, 2.1, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#171a21';
    ctx.restore();
  }
  // Chassis and nose.
  ctx.fillStyle = kart.def.color;
  rr(ctx, -14, -9.5, 28, 19, 7); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(12, -7); ctx.lineTo(21, 0); ctx.lineTo(12, 7);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  rr(ctx, -3, -9.5, 5, 19, 2); ctx.fill();
  // Rear wing.
  ctx.fillStyle = '#1f2937';
  rr(ctx, -17.5, -12, 5, 24, 2); ctx.fill();
  ctx.fillStyle = kart.def.color;
  rr(ctx, -17.5, -12, 5, 6, 2); ctx.fill();
  rr(ctx, -17.5, 6, 5, 6, 2); ctx.fill();
  // Seat and driver: suit, helmet with visor, little arms to the wheel.
  ctx.fillStyle = '#111827';
  rr(ctx, -9, -7, 12, 14, 5); ctx.fill();
  ctx.fillStyle = kart.def.suit;
  ctx.beginPath(); ctx.arc(-2, 0, 6.4, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = kart.def.suit;
  ctx.lineWidth = 3.4;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(1, -5); ctx.lineTo(7, -4); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(1, 5); ctx.lineTo(7, 4); ctx.stroke();
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(8.5, 0, 4.6, -1.2, 1.2); ctx.stroke();
  ctx.fillStyle = kart.def.color;
  ctx.beginPath(); ctx.arc(-2.5, 0, 5.6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath(); ctx.arc(-2.5, 0, 5.6, -0.65, 0.65); ctx.lineTo(-2.5, 0); ctx.fill();
  ctx.fillStyle = '#1e3a5f';
  rr(ctx, 0.5, -3.6, 3.4, 7.2, 1.6); ctx.fill();

  if (kart.shield > 0) {
    ctx.strokeStyle = 'rgba(125,211,252,0.9)';
    ctx.fillStyle = 'rgba(125,211,252,0.18)';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(0, 0, 24 + Math.sin(time * 6) * 1.6, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
  if (kart.star > 0) {
    ctx.fillStyle = '#ffe45e';
    for (let i = 0; i < 5; i++) {
      const a = time * 7 + (i / 5) * Math.PI * 2;
      const sx = Math.cos(a) * 24, sy = Math.sin(a) * 24;
      ctx.beginPath(); ctx.arc(sx, sy, 3.4, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();

  if (kart.isPlayer) {
    // Bouncing marker so you never lose yourself in the pack.
    const bob = Math.sin(time * 5) * 3;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#e33f3f';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(kart.x - 8, kart.y - 34 + bob);
    ctx.lineTo(kart.x + 8, kart.y - 34 + bob);
    ctx.lineTo(kart.x, kart.y - 22 + bob);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
  }
}

function drawMinimap(ctx, race, x, y, w, h) {
  const { bounds } = race.track;
  const scale = Math.min(w / (bounds.maxX - bounds.minX), h / (bounds.maxY - bounds.minY));
  const ox = x + w / 2 - ((bounds.minX + bounds.maxX) / 2) * scale;
  const oy = y + h / 2 - ((bounds.minY + bounds.maxY) / 2) * scale;
  panel(ctx, x - 8, y - 8, w + 16, h + 16, 'rgba(16,24,40,0.62)');
  ctx.beginPath();
  race.track.samples.forEach((s, i) => {
    const px = ox + s.x * scale, py = oy + s.y * scale;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.strokeStyle = '#3c4351';
  ctx.lineWidth = 3;
  ctx.stroke();
  for (const kart of race.karts) {
    ctx.fillStyle = kart.def.color;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = kart.isPlayer ? 2 : 1;
    ctx.beginPath();
    ctx.arc(ox + kart.x * scale, oy + kart.y * scale, kart.isPlayer ? 5 : 3.6, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
}

const ITEM_ICON = { turbo: '»', banana: '🍌', shield: '◯', star: '★' };

function drawHud(ctx, race, lang) {
  const t = TEXT[lang];
  const player = race.karts.find((k) => k.isPlayer);
  ctx.textBaseline = 'middle';

  // Position and lap, top-left.
  panel(ctx, 22, 20, 196, 96);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#fbbf24';
  ctx.font = `900 46px ${FONT}`;
  ctx.fillText(`${player.place}`, 40, 58);
  ctx.fillStyle = '#e5e7eb';
  ctx.font = `700 17px ${FONT}`;
  ctx.fillText(`/ ${race.karts.length}  ${t.position}`, 82, 66);
  ctx.font = `800 21px ${FONT}`;
  ctx.fillStyle = '#ffffff';
  const lapShown = Math.min(player.lap, race.laps);
  ctx.fillText(`${t.lap} ${lapShown}/${race.laps}`, 40, 96);

  // Race clock, top-right.
  panel(ctx, VIEW.w - 238, 20, 216, 96);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#9fb3c8';
  ctx.font = `700 14px ${FONT}`;
  ctx.fillText(t.time, VIEW.w - 44, 42);
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 34px ${FONT}`;
  ctx.fillText(formatTime(race.time), VIEW.w - 44, 72);
  ctx.fillStyle = '#9fb3c8';
  ctx.font = `700 15px ${FONT}`;
  ctx.fillText(`${t.best} ${formatTime(player.bestLap)}`, VIEW.w - 44, 100);

  drawMinimap(ctx, race, VIEW.w - 212, 138, 188, 128);

  // Held item, bottom-left.
  panel(ctx, 22, VIEW.h - 122, 104, 100);
  ctx.textAlign = 'center';
  if (player.item) {
    ctx.font = `900 44px ${FONT}`;
    ctx.fillStyle = player.item === 'star' ? '#ffe45e' : '#ffffff';
    ctx.fillText(ITEM_ICON[player.item], 74, VIEW.h - 84);
    ctx.font = `800 15px ${FONT}`;
    ctx.fillStyle = '#fbbf24';
    ctx.fillText(t.itemNames[player.item], 74, VIEW.h - 42);
  } else {
    ctx.font = `900 34px ${FONT}`;
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillText('?', 74, VIEW.h - 74);
  }

  // Speedometer, bottom-right: an arc, a needle and honest numbers.
  const cx = VIEW.w - 118, cy = VIEW.h - 96, radius = 74;
  panel(ctx, cx - 92, cy - 88, 184, 168, 'rgba(16,24,40,0.62)');
  const kmh = Math.round(Math.abs(player.speed) * 0.92);
  const frac = Math.min(1, kmh / 260);
  ctx.lineWidth = 11;
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath(); ctx.arc(cx, cy, radius, Math.PI * 0.78, Math.PI * 2.22); ctx.stroke();
  ctx.strokeStyle = player.boost > 0 ? '#ff8a3d' : '#37c8b0';
  ctx.beginPath(); ctx.arc(cx, cy, radius, Math.PI * 0.78, Math.PI * (0.78 + 1.44 * frac)); ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 40px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(`${kmh}`, cx, cy + 6);
  ctx.fillStyle = '#9fb3c8';
  ctx.font = `700 14px ${FONT}`;
  ctx.fillText(t.speed, cx, cy + 36);
  if (player.driftCharge > 0.15) {
    ctx.fillStyle = player.driftCharge > 0.5 ? '#ffb02e' : 'rgba(255,255,255,0.5)';
    rr(ctx, cx - 46, cy + 50, 92 * Math.min(1, player.driftCharge / 0.5), 7, 3.5);
    ctx.fill();
  }

  // Centre banners: lap calls, wrong way, the finish.
  ctx.textAlign = 'center';
  if (race.banner && race.time < race.bannerUntil) {
    const label = race.banner === 'finalLap' ? t.finalLap
      : t.lapBanner(Number(race.banner.replace('lap', '')));
    ctx.font = `900 54px ${FONT}`;
    ctx.lineWidth = 10;
    ctx.strokeStyle = 'rgba(16,24,40,0.75)';
    ctx.strokeText(label, VIEW.w / 2, 128);
    ctx.fillStyle = '#ffd23f';
    ctx.fillText(label, VIEW.w / 2, 128);
  }
  if (player.wrongWay && race.phase === 'race') {
    ctx.font = `900 40px ${FONT}`;
    ctx.lineWidth = 9;
    ctx.strokeStyle = 'rgba(120,10,10,0.8)';
    ctx.strokeText(t.wrongWay, VIEW.w / 2, 196);
    ctx.fillStyle = '#ff6b5e';
    ctx.fillText(t.wrongWay, VIEW.w / 2, 196);
  }
}

function drawCountdown(ctx, race, lang) {
  const t = TEXT[lang];
  const lit = race.phase === 'countdown' ? Math.max(0, 3 - Math.ceil(race.countdown - 0.6)) : 3;
  const cx = VIEW.w / 2, cy = 150;
  panel(ctx, cx - 160, cy - 46, 320, 92, 'rgba(16,24,40,0.85)');
  for (let i = 0; i < 3; i++) {
    const on = i < lit;
    ctx.fillStyle = on ? '#ef4444' : '#374151';
    ctx.beginPath(); ctx.arc(cx - 62 + i * 62, cy - 8, 24, 0, Math.PI * 2); ctx.fill();
    if (on) {
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath(); ctx.arc(cx - 70 + i * 62, cy - 16, 8, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#e5e7eb';
  ctx.font = `700 16px ${FONT}`;
  ctx.fillText(t.gridNote, cx, cy + 30);
}

function drawGoFlash(ctx, lang, age) {
  if (age > 0.9) return;
  const t = TEXT[lang];
  ctx.save();
  ctx.globalAlpha = Math.max(0, 1 - age / 0.9);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 ${92 + age * 40}px ${FONT}`;
  ctx.lineWidth = 14;
  ctx.strokeStyle = 'rgba(10,60,30,0.8)';
  ctx.strokeText(t.countdownGo, VIEW.w / 2, 210);
  ctx.fillStyle = '#4ade80';
  ctx.fillText(t.countdownGo, VIEW.w / 2, 210);
  ctx.restore();
}

function drawTitle(ctx, ui, time) {
  const t = TEXT[ui.lang];
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  grad.addColorStop(0, 'rgba(10,18,36,0.55)');
  grad.addColorStop(0.55, 'rgba(10,18,36,0.25)');
  grad.addColorStop(1, 'rgba(10,18,36,0.72)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);

  // Hanging lanterns across the top.
  for (let i = 0; i < 9; i++) {
    const x = 90 + i * 137;
    const sway = Math.sin(time * 1.4 + i * 1.3) * 7;
    const y = 52 + (i % 2) * 26;
    ctx.strokeStyle = 'rgba(255,240,200,0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.quadraticCurveTo(x + sway * 0.4, y * 0.55, x + sway, y - 16); ctx.stroke();
    const colors = ['#ff5d47', '#ffb02e', '#ff8fb2', '#37c8b0'];
    const c = colors[i % 4];
    const glow = ctx.createRadialGradient(x + sway, y, 2, x + sway, y, 34);
    glow.addColorStop(0, c);
    glow.addColorStop(1, 'rgba(255,220,150,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(x + sway, y, 34, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = c;
    ctx.beginPath(); ctx.ellipse(x + sway, y, 15, 18, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(120,40,20,0.6)';
    ctx.lineWidth = 1.4;
    for (const f of [-0.55, 0, 0.55]) {
      ctx.beginPath(); ctx.ellipse(x + sway, y, Math.abs(15 * f) + 0.1, 18, 0, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.fillStyle = '#facc15';
    ctx.fillRect(x + sway - 5, y - 21, 10, 5);
    ctx.fillRect(x + sway - 5, y + 16, 10, 5);
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 84px ${FONT}`;
  ctx.lineWidth = 16;
  ctx.strokeStyle = 'rgba(90,20,10,0.85)';
  ctx.strokeText(t.title, VIEW.w / 2, 168);
  const titleGrad = ctx.createLinearGradient(0, 120, 0, 215);
  titleGrad.addColorStop(0, '#fff7d6');
  titleGrad.addColorStop(0.55, '#ffd23f');
  titleGrad.addColorStop(1, '#ff8a3d');
  ctx.fillStyle = titleGrad;
  ctx.fillText(t.title, VIEW.w / 2, 168);
  ctx.font = `700 23px ${FONT}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(t.subtitle, VIEW.w / 2, 226);

  // Circuit cards.
  TRACKS.forEach((trackDef, i) => {
    const x = VIEW.w / 2 - 430 + i * 445, y = 268, w = 415, h = 118;
    const selected = ui.trackIndex === i;
    panel(ctx, x, y, w, h, selected ? 'rgba(124,45,18,0.88)' : 'rgba(16,24,40,0.78)');
    if (selected) {
      rr(ctx, x, y, w, h, 18);
      ctx.strokeStyle = '#ffd23f';
      ctx.lineWidth = 3.5;
      ctx.stroke();
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffd23f';
    ctx.font = `900 27px ${FONT}`;
    ctx.fillText(`${i + 1}  ${trackDef.name[ui.lang]}`, x + 24, y + 34);
    ctx.fillStyle = '#e5e7eb';
    ctx.font = `500 16.5px ${FONT}`;
    wrapText(ctx, trackDef.tagline[ui.lang], x + 24, y + 66, w - 48, 22);
  });

  panel(ctx, VIEW.w / 2 - 430, 412, 860, 168, 'rgba(16,24,40,0.72)');
  ctx.textAlign = 'left';
  t.controls.forEach(([keys, what], i) => {
    const col = i < 3 ? 0 : 1;
    const row = i < 3 ? i : i - 3;
    const x = VIEW.w / 2 - 398 + col * 448;
    const y = 448 + row * 40;
    ctx.fillStyle = '#ffd23f';
    ctx.font = `800 18px ${FONT}`;
    ctx.fillText(keys, x, y);
    ctx.fillStyle = '#e5e7eb';
    ctx.font = `600 17px ${FONT}`;
    ctx.fillText(what, x + 208, y);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = '#a5f3fc';
  ctx.font = `700 17px ${FONT}`;
  ctx.fillText(t.itemsLegend, VIEW.w / 2, 552);

  const pulse = 1 + Math.sin(time * 4) * 0.035;
  ctx.save();
  ctx.translate(VIEW.w / 2, 642);
  ctx.scale(pulse, pulse);
  ctx.font = `900 36px ${FONT}`;
  ctx.lineWidth = 9;
  ctx.strokeStyle = 'rgba(90,20,10,0.8)';
  ctx.strokeText(t.pressStart, 0, 0);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(t.pressStart, 0, 0);
  ctx.restore();
  ctx.font = `700 16px ${FONT}`;
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillText(t.chooseTrack, VIEW.w / 2, 686);
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '', cy = y;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      ctx.fillText(line, x, cy);
      line = word;
      cy += lineHeight;
    } else line = trial;
  }
  if (line) ctx.fillText(line, x, cy);
}

function drawResults(ctx, race, lang) {
  const t = TEXT[lang];
  const ranked = rankKarts(race);
  const player = race.karts.find((k) => k.isPlayer);
  ctx.fillStyle = 'rgba(10,18,36,0.45)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  const w = 560, h = 96 + ranked.length * 46 + 108;
  const x = (VIEW.w - w) / 2, y = (VIEW.h - h) / 2;
  panel(ctx, x, y, w, h, 'rgba(16,24,40,0.92)');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 44px ${FONT}`;
  ctx.fillStyle = '#ffd23f';
  ctx.fillText(`🏁 ${t.results}`, VIEW.w / 2, y + 48);
  ranked.forEach((kart, i) => {
    const ry = y + 104 + i * 46;
    if (kart.isPlayer) {
      rr(ctx, x + 22, ry - 20, w - 44, 40, 10);
      ctx.fillStyle = 'rgba(255,210,63,0.2)';
      ctx.fill();
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = i === 0 ? '#ffd23f' : '#e5e7eb';
    ctx.font = `900 24px ${FONT}`;
    ctx.fillText(`${i + 1}`, x + 44, ry);
    ctx.fillStyle = kart.def.color;
    ctx.beginPath(); ctx.arc(x + 92, ry, 11, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = kart.isPlayer ? '#ffffff' : '#dbe4ef';
    ctx.font = `${kart.isPlayer ? '900' : '700'} 22px ${FONT}`;
    ctx.fillText(kart.def.name[lang], x + 118, ry);
    ctx.textAlign = 'right';
    ctx.font = `700 21px ${FONT}`;
    ctx.fillStyle = '#9fb3c8';
    ctx.fillText(kart.finished ? formatTime(kart.finishTime) : '…', x + w - 44, ry);
  });
  const footY = y + 104 + ranked.length * 46 + 26;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 20px ${FONT}`;
  const trophyLine = t.trophy[Math.min(player.place - 1, 3)];
  ctx.fillText(`${trophyLine}  ${t.yourTime} ${formatTime(player.finishTime)} · ${t.bestLap} ${formatTime(player.bestLap)}`, VIEW.w / 2, footY);
  ctx.fillStyle = '#a5f3fc';
  ctx.font = `700 18px ${FONT}`;
  ctx.fillText(t.pressAgain, VIEW.w / 2, footY + 38);
}

// One frame. ui: {screen: 'title'|'race', lang, trackIndex, paused, goAge}
export function drawScene(ctx, race, ui, time) {
  const player = race.karts.find((k) => k.isPlayer);
  const focus = ui.screen === 'title' ? race.karts[2] : player;
  const speedZoom = ui.screen === 'title' ? 0.62 : 1.28 - Math.min(0.34, Math.abs(player.speed) / 820);
  const cam = ui.cam || { x: focus.x, y: focus.y, zoom: speedZoom };
  cam.zoom = speedZoom;

  ctx.save();
  ctx.fillStyle = race.track.def.grass[0];
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.translate(VIEW.w / 2, VIEW.h / 2);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x, -cam.y);

  drawWorld(ctx, race, cam);
  for (const box of race.boxes) if (box.active) drawItemBox(ctx, box, time);
  for (const banana of race.bananas) drawBanana(ctx, banana);
  for (const p of race.particles) {
    const f = Math.max(0, p.life / p.maxLife);
    ctx.globalAlpha = p.kind === 'smoke' ? 0.4 * f : 0.85 * f;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (p.kind === 'smoke' ? 1.7 - f * 0.7 : f), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  const drawOrder = [...race.karts].sort((a, b) => a.y - b.y);
  for (const kart of drawOrder) drawKart(ctx, kart, time);
  ctx.restore();

  if (ui.screen === 'title') {
    drawTitle(ctx, ui, time);
    return;
  }
  drawHud(ctx, race, ui.lang);
  if (race.phase === 'countdown') drawCountdown(ctx, race, ui.lang);
  if (ui.goAge != null) drawGoFlash(ctx, ui.lang, ui.goAge);
  if (race.phase === 'finished') drawResults(ctx, race, ui.lang);
  if (ui.paused) {
    ctx.fillStyle = 'rgba(10,18,36,0.55)';
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `900 44px ${FONT}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(TEXT[ui.lang].paused, VIEW.w / 2, VIEW.h / 2);
  }
}
