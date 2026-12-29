// Track geometry and race rules, shared by the browser and the server.
export const LAPS = 3;
export const HALF_WIDTH = 7;      // metres of asphalt each side of the centre line
export const RUNOFF = 6;          // grass before the barrier
export const MAX_SPEED = 62;      // m/s (about 223 km/h)
export const NITRO_SPEED = 80;    // m/s

const CONTROL = [
  [0, -160], [110, -165], [190, -120], [195, -30], [130, 10], [120, 70],
  [185, 120], [150, 185], [50, 180], [0, 120], [-70, 100], [-120, 165],
  [-200, 140], [-205, 50], [-140, 10], [-145, -60], [-200, -105], [-150, -165],
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [0, 1].map(i => 0.5 * (2 * p1[i] + (-p0[i] + p2[i]) * t +
    (2 * p0[i] - 5 * p1[i] + 4 * p2[i] - p3[i]) * t2 +
    (-p0[i] + 3 * p1[i] - 3 * p2[i] + p3[i]) * t3));
}

function build(perSegment = 40) {
  const n = CONTROL.length, raw = [];
  for (let s = 0; s < n; s++) {
    const [a, b, c, d] = [-1, 0, 1, 2].map(k => CONTROL[(s + k + n) % n]);
    for (let i = 0; i < perSegment; i++) raw.push(catmullRom(a, b, c, d, i / perSegment));
  }
  return raw.map(([x, z], i) => {
    const [px, pz] = raw[(i - 1 + raw.length) % raw.length];
    const [nx, nz] = raw[(i + 1) % raw.length];
    const len = Math.hypot(nx - px, nz - pz);
    const tx = (nx - px) / len, tz = (nz - pz) / len;
    return { x, z, tx, tz, nx: -tz, nz: tx };
  });
}

export const SAMPLES = build();
export const COUNT = SAMPLES.length;
export const LENGTH = SAMPLES.reduce((sum, p, i) => {
  const q = SAMPLES[(i + 1) % COUNT];
  return sum + Math.hypot(q.x - p.x, q.z - p.z);
}, 0);

export const wrap = i => ((i % COUNT) + COUNT) % COUNT;

// Nearest sample. With a hint only nearby samples are searched, which stops shortcuts.
export function nearest(x, z, hint = null, range = 40) {
  let best = 0, bestD = Infinity;
  const from = hint === null ? 0 : hint - range;
  const to = hint === null ? COUNT - 1 : hint + range;
  for (let i = from; i <= to; i++) {
    const p = SAMPLES[wrap(i)];
    const d = (p.x - x) ** 2 + (p.z - z) ** 2;
    if (d < bestD) { bestD = d; best = wrap(i); }
  }
  return best;
}
