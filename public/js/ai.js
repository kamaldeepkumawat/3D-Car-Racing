import { SAMPLES, MAX_SPEED, wrap } from '/shared/track.js';

export const LEVELS = {
  easy:   { top: 0.80, corner: 17 },
  medium: { top: 0.90, corner: 22 },
  hard:   { top: 0.99, corner: 27 },
};

function curvature(i) {
  const a = SAMPLES[wrap(i)], b = SAMPLES[wrap(i + 8)];
  const angle = Math.acos(Math.min(1, a.tx * b.tx + a.tz * b.tz));
  return angle / Math.max(1, Math.hypot(b.x - a.x, b.z - a.z));
}

// Produces the same input a human would: steer, gas, brake.
export function drive(car, level, lane) {
  const look = 6 + Math.round(Math.abs(car.speed) * 0.22);
  const t = SAMPLES[wrap(car.index + look)];
  const want = Math.atan2(t.x + t.nx * lane - car.x, t.z + t.nz * lane - car.z);
  const diff = Math.atan2(Math.sin(want - car.heading), Math.cos(want - car.heading));

  let target = MAX_SPEED * level.top;
  for (let ahead = 0; ahead < 80; ahead += 6) {
    const corner = Math.sqrt(level.corner / Math.max(curvature(car.index + ahead), 1e-4));
    target = Math.min(target, Math.sqrt(corner * corner + 2 * 28 * ahead * 1.3));
  }
  return {
    steer: Math.max(-1, Math.min(1, -diff * 3)),
    gas: car.speed < target,
    brake: car.speed > target + 4,
    nitro: false, drift: false,
  };
}
