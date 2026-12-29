// Everything you see: scenery, track and car models.
import * as THREE from 'three';
import { SAMPLES, COUNT, HALF_WIDTH, RUNOFF, wrap } from '/shared/track.js';

const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...extra });

// A flat strip following the track between two lateral offsets.
function ribbon(from, to, y, colorAt) {
  const pos = [], col = [], c = new THREE.Color();
  for (let i = 0; i < COUNT; i++) {
    const a = SAMPLES[i], b = SAMPLES[wrap(i + 1)];
    const q = [[a, from], [a, to], [b, from], [a, to], [b, to], [b, from]];
    c.set(colorAt(i));
    for (const [p, o] of q) { pos.push(p.x + p.nx * o, y, p.z + p.nz * o); col.push(c.r, c.g, c.b); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, mat(0xffffff, { vertexColors: true, side: THREE.DoubleSide }));
  mesh.receiveShadow = true;
  return mesh;
}

function box(w, h, d, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

export function buildWorld(scene) {
  scene.background = new THREE.Color(0x87c5ff);
  scene.fog = new THREE.Fog(0x87c5ff, 180, 620);
  scene.add(new THREE.HemisphereLight(0xdcefff, 0x4a6b35, 1.6));
  const sun = new THREE.DirectionalLight(0xfff2d6, 2.2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, far: 300 });
  scene.add(sun, sun.target);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600), mat(0x4f9a45));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.05;
  ground.receiveShadow = true;
  scene.add(ground);

  scene.add(ribbon(-HALF_WIDTH, HALF_WIDTH, 0.02, () => 0x3b3f46));
  for (const s of [-1, 1]) {
    scene.add(ribbon(s * HALF_WIDTH, s * (HALF_WIDTH + 1.1), 0.04, i => (i >> 2) % 2 ? 0xffffff : 0xd7263d));
  }
  scene.add(ribbon(-0.15, 0.15, 0.05, i => (i >> 2) % 3 ? 0x3b3f46 : 0xf5f5f5));

  // Barriers on both sides.
  const posts = [];
  for (let i = 0; i < COUNT; i += 3) for (const s of [-1, 1]) posts.push([i, s]);
  const rail = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.9, 3.6), mat(0xffffff), posts.length);
  const d = new THREE.Object3D(), color = new THREE.Color();
  posts.forEach(([i, s], k) => {
    const p = SAMPLES[i], o = s * (HALF_WIDTH + RUNOFF);
    d.position.set(p.x + p.nx * o, 0.45, p.z + p.nz * o);
    d.rotation.set(0, Math.atan2(p.tx, p.tz), 0);
    d.updateMatrix();
    rail.setMatrixAt(k, d.matrix);
    rail.setColorAt(k, color.set((i / 3) % 2 ? 0xdfe6ee : 0x2a6fdb));
  });
  scene.add(rail);

  // Trees, placed with a fixed seed so the circuit always looks the same.
  let seed = 7;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const spots = [];
  while (spots.length < 450) {
    const x = rand() * 600 - 300, z = rand() * 560 - 280;
    if (SAMPLES.every((p, i) => i % 4 || Math.hypot(p.x - x, p.z - z) > HALF_WIDTH + RUNOFF + 7)) spots.push([x, z, 0.7 + rand()]);
  }
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.35, 0.5, 2, 6), mat(0x6b4226), spots.length);
  const crowns = new THREE.InstancedMesh(new THREE.ConeGeometry(2.2, 5.5, 8), mat(0x2f6e3b), spots.length);
  spots.forEach(([x, z, s], k) => {
    d.rotation.set(0, 0, 0); d.scale.setScalar(s);
    d.position.set(x, s, z); d.updateMatrix(); trunks.setMatrixAt(k, d.matrix);
    d.position.set(x, 4.5 * s, z); d.updateMatrix(); crowns.setMatrixAt(k, d.matrix);
  });
  scene.add(trunks, crowns);

  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * Math.PI * 2, h = 50 + rand() * 80;
    const m = new THREE.Mesh(new THREE.ConeGeometry(70 + rand() * 40, h, 6), mat(0x6f86a8));
    m.position.set(Math.cos(a) * 450, h / 2 - 5, Math.sin(a) * 450);
    scene.add(m);
  }

  // Start line, gantry and grandstand.
  const start = new THREE.Group(), p = SAMPLES[0];
  start.position.set(p.x, 0, p.z);
  start.rotation.y = Math.atan2(p.tx, p.tz);
  for (let i = 0; i < 14; i++) for (let j = 0; j < 2; j++) {
    const tile = box(1, 0.02, 1, mat((i + j) % 2 ? 0x111111 : 0xffffff), -6.5 + i, 0.06, j - 0.5);
    tile.castShadow = false;
    start.add(tile);
  }
  const steel = mat(0x222b3a);
  for (const s of [-1, 1]) start.add(box(0.8, 8, 0.8, steel, s * (HALF_WIDTH + 2), 4, 0));
  start.add(box(2 * HALF_WIDTH + 5, 1.8, 0.8, mat(0xffcc33), 0, 8, 0));
  for (let row = 0; row < 5; row++) {
    start.add(box(2.5, 1, 40, mat(0x9aa4b2), HALF_WIDTH + RUNOFF + 5 + row * 2.5, 0.5 + row, 0));
    for (let n = 0; n < 45; n++) {
      start.add(box(0.5, 0.9, 0.5, mat(new THREE.Color().setHSL(rand(), 0.7, 0.55)),
        HALF_WIDTH + RUNOFF + 5 + row * 2.5, 1.45 + row, rand() * 38 - 19));
    }
  }
  scene.add(start);
  return sun;
}

export function makeCar(color, ghost = false) {
  const car = new THREE.Group();
  const look = ghost ? { transparent: true, opacity: 0.3, depthWrite: false } : {};
  const paint = mat(color, { metalness: 0.35, roughness: 0.3, ...look });
  const dark = mat(0x15171c, look);
  car.add(box(2, 0.55, 4.1, paint, 0, 0.7, 0));
  car.add(box(1.7, 0.25, 1.3, paint, 0, 1.05, 1.25));
  car.add(box(1.6, 0.6, 1.7, mat(0x1d2c44, { metalness: 0.7, roughness: 0.15, ...look }), 0, 1.25, -0.35));
  car.add(box(1.65, 0.12, 1.2, paint, 0, 1.6, -0.45));
  car.add(box(2.2, 0.12, 0.6, dark, 0, 1.45, -1.95));
  for (const x of [-0.75, 0.75]) {
    car.add(box(0.12, 0.5, 0.2, dark, x, 1.15, -1.95));
    car.add(box(0.4, 0.18, 0.08, mat(0xffffcc, { emissive: 0xffffaa, ...look }), x, 0.75, 2.07));
    car.add(box(0.45, 0.18, 0.08, mat(0xff2222, { emissive: 0xaa0000, ...look }), x, 0.8, -2.07));
  }
  const tyre = new THREE.CylinderGeometry(0.48, 0.48, 0.45, 18).rotateZ(Math.PI / 2);
  car.wheels = [];
  for (const [x, z] of [[-1.08, 1.35], [1.08, 1.35], [-1.08, -1.35], [1.08, -1.35]]) {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.48, z);
    const spin = new THREE.Group();
    const w = new THREE.Mesh(tyre, dark);
    w.castShadow = !ghost;
    spin.add(w, box(0.47, 0.55, 0.14, mat(0xc9ced6, { metalness: 0.8, ...look })));
    pivot.add(spin);
    car.add(pivot);
    car.wheels.push({ pivot, spin, front: z > 0 });
  }
  if (ghost) car.traverse(o => (o.castShadow = false));
  car.paint = paint;
  return car;
}
