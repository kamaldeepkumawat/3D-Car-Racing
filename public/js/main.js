import * as THREE from 'three';
import { SAMPLES, COUNT, LAPS, wrap } from '/shared/track.js';
import { createCar, resetCar, stepCar, collide } from './car.js';
import { LEVELS, drive } from './ai.js';
import { buildWorld, makeCar } from './world.js';
import { initInput, readInput } from './input.js';
import { initAudio, engineSound, beep, toggleMute } from './audio.js';
import * as api from './api.js';

const $ = id => document.getElementById(id);
const STEP = 1 / 120;
const isTouch = matchMedia('(pointer: coarse)').matches;

const renderer = new THREE.WebGLRenderer({ canvas: $('game'), antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(65, 1, 0.5, 1200);
const sun = buildWorld(scene);

// Grid: the player starts at the back.
const grid = [[-6, 3.2], [-12, -3.2], [-18, 3.2], [-24, -3.2]];
const cars = grid.map(([i, lat]) => createCar(i, lat)).reverse();
const player = cars[0];
const models = ['#e5243b', '#2a6fdb', '#22b573', '#f5a623'].map(c => scene.add(makeCar(c)) && scene.children.at(-1));
const ghostModel = makeCar(0xffffff, true);
scene.add(ghostModel);

const game = {
  state: 'menu', time: 0, countdown: 0, level: LEVELS.medium, camera: 0, autopilot: false,
  raceId: null, ghost: null, recording: [], acc: 0, paused: false, player, cars,
};

const fmt = ms => `${Math.floor(ms / 60000)}:${((ms % 60000) / 1000).toFixed(3).padStart(6, '0')}`;
const position = () => 1 + cars.filter(c => c !== player && (
  c.finished && player.finished ? c.finishTime < player.finishTime
    : c.finished || (!player.finished && c.progress > player.progress))).length;

async function refreshBoard() {
  let rows = [], note = 'No times yet. Set the first one.';
  try { rows = await api.getLeaderboard(); } catch { note = 'Leaderboard unavailable.'; }
  for (const list of document.querySelectorAll('.board')) {
    list.replaceChildren(...rows.map(r => {
      const li = document.createElement('li'), t = document.createElement('span');
      li.textContent = r.name;
      t.textContent = fmt(r.totalMs);
      li.append(t);
      return li;
    }));
    if (!rows.length) list.textContent = note;
  }
}

async function start() {
  $('start').disabled = true;
  initAudio();
  const [race, ghost] = await Promise.allSettled([api.startRace(), api.getGhost()]);
  game.raceId = race.value?.raceId ?? null;
  game.ghost = ghost.value ?? null;
  game.level = LEVELS[$('difficulty').value];
  models[0].paint.color.set($('color').value);
  cars.forEach(resetCar);
  Object.assign(game, { state: 'countdown', time: 0, countdown: 3.5, recording: [], acc: 0, paused: false });
  $('menu').hidden = true;
  $('results').hidden = true;
  $('hud').hidden = false;
  $('touch').hidden = !isTouch;
  $('start').disabled = false;
  document.activeElement.blur();
}

function menu() {
  game.state = 'menu';
  cars.forEach(resetCar);
  $('menu').hidden = false;
  for (const id of ['results', 'hud', 'touch']) $(id).hidden = true;
  $('banner').textContent = '';
  refreshBoard();
}

function finish() {
  game.state = 'finished';
  const total = player.lapTimes.reduce((a, b) => a + b, 0);
  const place = position();
  $('resultTitle').textContent = place === 1 ? 'You win!' : `Finished ${['', '1st', '2nd', '3rd', '4th'][place]}`;
  $('resultTime').textContent = `Total ${fmt(total)} · best lap ${fmt(Math.min(...player.lapTimes))}`;
  $('status').textContent = game.raceId ? '' : 'Offline: this time cannot be saved.';
  $('save').hidden = !game.raceId;
  $('save').querySelector('button').disabled = false;
  $('results').hidden = false;
  $('touch').hidden = true;
  refreshBoard();
}

// One fixed physics step.
function step(dt) {
  if (game.state === 'countdown') {
    const before = Math.ceil(game.countdown);
    game.countdown -= dt;
    const now = Math.ceil(game.countdown);
    if (now !== before && now > 0 && now <= 3) beep(440);
    if (game.countdown <= 0) { game.state = 'racing'; beep(880, 0.5); }
    return;
  }
  if (game.state !== 'racing' && game.state !== 'finished') return;
  game.time += dt;

  cars.forEach((car, n) => {
    const auto = n > 0 || car.finished || game.autopilot;
    const input = auto ? drive(car, n ? game.level : LEVELS.medium, [0, -3, 0, 3][n]) : readInput();
    stepCar(car, input, dt, n ? game.level.top + (n - 2) * 0.012 : 1);
  });
  collide(cars);

  for (const car of cars) {
    if (car.finished || car.progress < (car.lapTimes.length + 1) * COUNT) continue;
    const done = car.lapTimes.reduce((a, b) => a + b, 0);
    car.lapTimes.push(Math.round(game.time * 1000) - done);
    if (car === player) beep(660);
    if (car.lapTimes.length === LAPS) {
      car.finished = true;
      car.finishTime = game.time;
      if (car === player) finish();
    }
  }
  if (!player.finished && game.time * 10 >= game.recording.length && game.recording.length < 6000) {
    game.recording.push([player.x, player.z, player.heading].map(v => Math.round(v * 100) / 100));
  }
}

game.advance = seconds => { for (let t = 0; t < seconds; t += STEP) step(STEP); };

function place(model, x, z, heading) {
  model.position.set(x, 0, z);
  model.rotation.y = heading;
}

const camPos = new THREE.Vector3(0, 40, -220), look = new THREE.Vector3();
function updateView(dt) {
  cars.forEach((car, n) => {
    place(models[n], car.x, car.z, car.heading);
    for (const w of models[n].wheels) {
      w.spin.rotation.x += (car.speed * dt) / 0.48;
      if (w.front) w.pivot.rotation.y = -car.steer * 0.4;
    }
  });

  const frames = game.ghost?.frames;
  const at = game.time * 10, i = Math.floor(at);
  ghostModel.visible = game.state === 'racing' && !!frames && i + 1 < frames.length;
  if (ghostModel.visible) {
    const [a, b] = [frames[i], frames[i + 1]], t = at - i;
    const turn = Math.atan2(Math.sin(b[2] - a[2]), Math.cos(b[2] - a[2]));
    place(ghostModel, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + turn * t);
  }

  const fx = Math.sin(player.heading), fz = Math.cos(player.heading);
  const goal = new THREE.Vector3(), target = new THREE.Vector3();
  if (game.state === 'menu') {
    const a = performance.now() / 9000;
    goal.set(player.x + Math.cos(a) * 18, 7, player.z + Math.sin(a) * 18);
    target.set(player.x, 1, player.z);
  } else {
    const [back, up, ahead] = [[10, 4.2, 6], [18, 9, 8], [-0.6, 1.9, 20]][game.camera];
    goal.set(player.x - fx * back, up, player.z - fz * back);
    target.set(player.x + fx * ahead, 1.2, player.z + fz * ahead);
  }
  const k = game.camera === 2 && game.state !== 'menu' ? 1 : 1 - Math.exp(-7 * dt);
  camPos.lerp(goal, k);
  look.lerp(target, k);
  camera.position.copy(camPos);
  camera.lookAt(look);
  camera.fov = 65 + Math.max(0, player.speed - 45) * 0.5;
  camera.updateProjectionMatrix();
  sun.position.set(player.x + 60, 100, player.z + 40);
  sun.target.position.set(player.x, 0, player.z);
}

const map = $('map').getContext('2d');
const mapXY = (x, z) => [90 - x * 0.4, 90 - z * 0.4];
function updateHud() {
  if (game.state === 'menu') return;
  $('pos').textContent = `${position()}/${cars.length}`;
  $('lap').textContent = `Lap ${Math.min(LAPS, player.lapTimes.length + 1)}/${LAPS}`;
  $('time').textContent = fmt(Math.round((player.finished ? player.finishTime : game.time) * 1000));
  $('best').textContent = `Best lap ${player.lapTimes.length ? fmt(Math.min(...player.lapTimes)) : '--'}`;
  $('gap').textContent = game.ghost ? `Ghost: ${game.ghost.name} ${fmt(game.ghost.totalMs)}` : '';
  $('speed').textContent = Math.round(Math.abs(player.speed) * 3.6);
  $('nitro').style.width = `${player.nitro * 100}%`;

  const p = SAMPLES[player.index];
  const wrongWay = Math.sin(player.heading) * p.tx + Math.cos(player.heading) * p.tz < -0.3;
  $('banner').textContent = game.paused ? 'PAUSED'
    : game.state === 'countdown' ? (game.countdown > 3 ? '' : Math.ceil(game.countdown))
    : game.state === 'racing' && game.time < 0.9 ? 'GO!'
    : game.state === 'racing' && wrongWay ? 'WRONG WAY' : '';

  map.clearRect(0, 0, 180, 180);
  map.beginPath();
  SAMPLES.forEach((s, i) => i % 5 === 0 && map.lineTo(...mapXY(s.x, s.z)));
  map.closePath();
  map.strokeStyle = '#fff';
  map.lineWidth = 4;
  map.stroke();
  cars.map((c, n) => [c, n]).reverse().forEach(([c, n]) => {
    map.beginPath();
    map.arc(...mapXY(c.x, c.z), n ? 4 : 6, 0, Math.PI * 2);
    map.fillStyle = `#${models[n].paint.color.getHexString()}`;
    map.fill();
  });
}

initInput(code => {
  const racing = game.state === 'racing' || game.state === 'countdown';
  if (code === 'KeyC') game.camera = (game.camera + 1) % 3;
  if (code === 'KeyM') toggleMute();
  if ((code === 'KeyP' || code === 'Escape') && racing) game.paused = !game.paused;
  if (code === 'KeyR' && game.state === 'racing' && !game.paused) {
    const p = SAMPLES[wrap(player.index)];
    Object.assign(player, { x: p.x, z: p.z, heading: Math.atan2(p.tx, p.tz), vx: 0, vz: 0 });
  }
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && game.state === 'racing') game.paused = true;
});

$('start').onclick = start;
$('again').onclick = menu;
$('save').onsubmit = async e => {
  e.preventDefault();
  const button = e.target.querySelector('button');
  button.disabled = true;
  try {
    const { rank } = await api.submitScore({
      raceId: game.raceId, name: $('name').value, lapTimes: player.lapTimes, ghost: game.recording,
    });
    $('status').textContent = `Saved. You are ranked #${rank}.`;
    $('save').hidden = true;
    refreshBoard();
  } catch (err) {
    $('status').textContent = err.message;
    button.disabled = false;
  }
};

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

let last = performance.now();
renderer.setAnimationLoop(now => {
  const dt = Math.max(0, Math.min((now - last) / 1000, 0.1));
  last = now;
  if (!game.paused) {
    game.acc += dt;
    while (game.acc >= STEP) { step(STEP); game.acc -= STEP; }
  }
  updateView(dt);
  updateHud();
  engineSound(player.speed, !game.paused && (game.state === 'racing' || game.state === 'countdown'));
  renderer.render(scene, camera);
});

window.__game = game; // handy for debugging and automated tests
refreshBoard();
