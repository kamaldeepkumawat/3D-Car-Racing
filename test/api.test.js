import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp, validateScore } from '../server/app.js';
import { openDb } from '../server/db.js';
import { SAMPLES, COUNT, HALF_WIDTH, RUNOFF } from '../shared/track.js';

const good = { name: 'Ada', lapTimes: [30000, 29000, 28000], ghost: [[0, 0, 0]] };

test('score validation', () => {
  assert.equal(validateScore(good, 90000), null);
  assert.match(validateScore(good, 5000), /faster than real time/);
  assert.match(validateScore({ ...good, lapTimes: [10, 10, 10] }, 90000), /lap times/);
  assert.match(validateScore({ ...good, name: '<img>' }, 90000), /Name/);
});

test('barrier corridors never overlap (no shortcuts)', () => {
  const min = 2 * (HALF_WIDTH + RUNOFF);
  for (let i = 0; i < COUNT; i += 4) for (let j = 0; j < COUNT; j += 4) {
    const gap = Math.min(Math.abs(i - j), COUNT - Math.abs(i - j));
    if (gap < 80) continue;
    assert.ok(Math.hypot(SAMPLES[i].x - SAMPLES[j].x, SAMPLES[i].z - SAMPLES[j].z) > min, `${i} / ${j}`);
  }
});

test('API: race, submit, leaderboard, ghost, replay rejected', async () => {
  const db = openDb(':memory:');
  const server = createApp(db).listen(0);
  const url = `http://localhost:${server.address().port}/api`;
  const post = (path, body) => fetch(url + path, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
  try {
    const { raceId } = await (await post('/races', {})).json();
    db.prepare('UPDATE races SET started_at = started_at - 100000').run();
    const res = await post('/scores', { ...good, raceId });
    assert.equal(res.status, 201);
    assert.equal((await res.json()).rank, 1);
    assert.equal((await post('/scores', { ...good, raceId })).status, 409);
    assert.equal((await (await fetch(url + '/leaderboard')).json())[0].totalMs, 87000);
    assert.equal((await (await fetch(url + '/ghost')).json()).name, 'Ada');
  } finally { server.close(); }
});
