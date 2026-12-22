// Track geometry: a closed Catmull-Rom spline through the control polygon,
// resampled evenly so "sample index" is a fair unit of race progress.
// Pure math, no DOM - the tests and the screenshot renderer use it too.

export const SAMPLES = 720;

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack(def) {
  const pts = def.points;
  const n = pts.length;
  // Dense spline first, then walk it at even arc-length steps.
  const dense = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    for (let j = 0; j < 60; j++) dense.push(catmull(p0, p1, p2, p3, j / 60));
  }
  const cum = [0];
  for (let i = 1; i <= dense.length; i++) {
    const a = dense[i - 1], b = dense[i % dense.length];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const length = cum[cum.length - 1];
  const samples = [];
  let seg = 0;
  for (let i = 0; i < SAMPLES; i++) {
    const target = (i / SAMPLES) * length;
    while (seg < dense.length - 1 && cum[seg + 1] < target) seg++;
    const a = dense[seg % dense.length], b = dense[(seg + 1) % dense.length];
    const segLen = Math.max(1e-6, cum[seg + 1] - cum[seg]);
    const f = Math.min(1, Math.max(0, (target - cum[seg]) / segLen));
    samples.push({ x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f });
  }
  for (let i = 0; i < SAMPLES; i++) {
    const prev = samples[(i - 1 + SAMPLES) % SAMPLES];
    const next = samples[(i + 1) % SAMPLES];
    const dx = next.x - prev.x, dy = next.y - prev.y;
    const m = Math.hypot(dx, dy) || 1;
    samples[i].tx = dx / m; samples[i].ty = dy / m;       // tangent (direction of travel)
    samples[i].nx = -dy / m; samples[i].ny = dx / m;      // left normal
    samples[i].angle = Math.atan2(dy, dx);
  }
  for (let i = 0; i < SAMPLES; i++) {
    // Signed curvature from the tangent turn over a short window; the AI and
    // the racing line both read this to brake before a corner, not in it.
    const a = samples[(i - 6 + SAMPLES) % SAMPLES].angle;
    const b = samples[(i + 6) % SAMPLES].angle;
    let d = b - a;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    samples[i].curve = d;
  }
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const s of samples) {
    minX = Math.min(minX, s.x); maxX = Math.max(maxX, s.x);
    minY = Math.min(minY, s.y); maxY = Math.max(maxY, s.y);
  }
  return { def, samples, length, bounds: { minX, maxX, minY, maxY } };
}

export function sampleAt(track, indexFloat) {
  const n = track.samples.length;
  const i = ((Math.floor(indexFloat) % n) + n) % n;
  const j = (i + 1) % n;
  const f = indexFloat - Math.floor(indexFloat);
  const a = track.samples[i], b = track.samples[j];
  return {
    x: a.x + (b.x - a.x) * f,
    y: a.y + (b.y - a.y) * f,
    tx: a.tx, ty: a.ty, nx: a.nx, ny: a.ny, angle: a.angle, curve: a.curve,
  };
}

// Nearest centreline sample, searching only a window around `hint` so a kart
// that spins or cuts a corner can never teleport its progress across the
// circuit. Returns the signed lateral offset too (positive = left of travel).
export function nearestOnTrack(track, x, y, hint = 0, window = 90) {
  const n = track.samples.length;
  let best = hint, bestD2 = Infinity;
  for (let k = -window; k <= window; k++) {
    const i = (((hint + k) % n) + n) % n;
    const s = track.samples[i];
    const d2 = (s.x - x) ** 2 + (s.y - y) ** 2;
    if (d2 < bestD2) { bestD2 = d2; best = i; }
  }
  const s = track.samples[best];
  const lateral = (x - s.x) * s.nx + (y - s.y) * s.ny;
  return { index: best, lateral, dist: Math.sqrt(bestD2), sample: s };
}

// Shortest signed step between two sample indices on the ring.
export function indexDelta(from, to, n = SAMPLES) {
  let d = (to - from) % n;
  if (d > n / 2) d -= n;
  if (d < -n / 2) d += n;
  return d;
}
