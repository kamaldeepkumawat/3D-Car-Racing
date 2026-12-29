// Arcade car physics. Used by the player and the AI rivals alike.
import { SAMPLES, COUNT, HALF_WIDTH, RUNOFF, MAX_SPEED, NITRO_SPEED, nearest, wrap } from '/shared/track.js';

export function createCar(index, lateral) {
  const car = { lateral, startIndex: index };
  resetCar(car);
  return car;
}

export function resetCar(car) {
  const i = wrap(car.startIndex), p = SAMPLES[i];
  Object.assign(car, {
    x: p.x + p.nx * car.lateral, z: p.z + p.nz * car.lateral,
    heading: Math.atan2(p.tx, p.tz), vx: 0, vz: 0, speed: 0, steer: 0,
    index: i, progress: car.startIndex, nitro: 1, offTrack: false,
    lapTimes: [], finished: false, finishTime: 0,
  });
}

export function stepCar(car, input, dt, topSpeed = 1) {
  let fx = Math.sin(car.heading), fz = Math.cos(car.heading);
  let forward = car.vx * fx + car.vz * fz;
  let side = car.vx * -fz + car.vz * fx;

  const boosting = input.nitro && car.nitro > 0 && input.gas;
  car.nitro = boosting ? Math.max(0, car.nitro - dt / 3) : Math.min(1, car.nitro + dt / 14);
  const limit = (boosting ? NITRO_SPEED : MAX_SPEED) * topSpeed * (car.offTrack ? 0.45 : 1);

  if (input.gas && forward < limit) forward += (boosting ? 34 : 22) * (1 - 0.5 * Math.max(0, forward) / limit) * dt;
  if (input.brake) forward -= (forward > 0 ? 45 : 12) * dt;
  forward -= forward * (input.gas ? 0.02 : 0.35) * dt;
  if (forward > limit) forward -= (forward - limit) * 2.5 * dt;
  forward = Math.max(forward, -14);

  car.steer += (input.steer - car.steer) * Math.min(1, dt * 9);
  const grip = input.drift ? 2.2 : 9;
  const turnRate = Math.min(Math.abs(forward) / 9, 1) * (2.3 - 1.2 * Math.min(Math.abs(forward) / NITRO_SPEED, 1));
  car.heading -= car.steer * turnRate * Math.sign(forward) * (input.drift ? 1.35 : 1) * dt;
  side *= Math.exp(-grip * dt);

  // Carry momentum into the new heading; grip controls how quickly it follows the nose.
  fx = Math.sin(car.heading); fz = Math.cos(car.heading);
  car.vx = fx * forward - fz * side;
  car.vz = fz * forward + fx * side;
  car.x += car.vx * dt;
  car.z += car.vz * dt;
  car.speed = forward;

  const prev = car.index;
  car.index = nearest(car.x, car.z, prev);
  let delta = car.index - prev;
  if (delta > COUNT / 2) delta -= COUNT;
  if (delta < -COUNT / 2) delta += COUNT;
  car.progress += delta;

  const p = SAMPLES[car.index];
  const off = (car.x - p.x) * p.nx + (car.z - p.z) * p.nz;
  car.offTrack = Math.abs(off) > HALF_WIDTH + 0.8;
  const wall = HALF_WIDTH + RUNOFF - 1.2;
  if (Math.abs(off) > wall) {
    const s = Math.sign(off), push = Math.abs(off) - wall;
    car.x -= p.nx * s * push;
    car.z -= p.nz * s * push;
    const into = (car.vx * p.nx + car.vz * p.nz) * s;
    if (into > 0) {
      car.vx = (car.vx - p.nx * s * into * 1.3) * 0.96;
      car.vz = (car.vz - p.nz * s * into * 1.3) * 0.96;
    }
  }
}

export function collide(cars) {
  for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) {
    const a = cars[i], b = cars[j];
    const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), min = 3;
    if (d >= min || d === 0) continue;
    const nx = dx / d, nz = dz / d, push = (min - d) / 2;
    a.x -= nx * push; a.z -= nz * push; b.x += nx * push; b.z += nz * push;
    const closing = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
    if (closing <= 0) continue;
    const k = closing * 0.6;
    a.vx -= nx * k; a.vz -= nz * k; b.vx += nx * k; b.vz += nz * k;
  }
}
