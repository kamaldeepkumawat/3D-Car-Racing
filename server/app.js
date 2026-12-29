import express from 'express';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { LAPS, LENGTH, NITRO_SPEED } from '../shared/track.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const MIN_LAP_MS = Math.floor((LENGTH * 0.92 / NITRO_SPEED) * 1000);
const RACE_TTL_MS = 60 * 60 * 1000;

export function validateScore(body, elapsedMs) {
  const { name, lapTimes, ghost } = body ?? {};
  if (typeof name !== 'string' || !/^[\p{L}\p{N} _.-]{1,16}$/u.test(name.trim()))
    return 'Name must be 1-16 letters, numbers, spaces, dots, dashes or underscores';
  if (!Array.isArray(lapTimes) || lapTimes.length !== LAPS ||
      !lapTimes.every(t => Number.isInteger(t) && t >= MIN_LAP_MS && t < 600000))
    return 'Invalid lap times';
  const total = lapTimes.reduce((a, b) => a + b, 0);
  if (total > elapsedMs + 1500) return 'Race finished faster than real time';
  if (!Array.isArray(ghost) || ghost.length > 6000 ||
      !ghost.every(f => Array.isArray(f) && f.length === 3 && f.every(Number.isFinite)))
    return 'Invalid ghost data';
  return null;
}

export function createApp(db) {
  const app = express();
  app.use(express.json({ limit: '300kb' }));

  app.post('/api/races', (req, res) => {
    db.prepare('DELETE FROM races WHERE started_at < ?').run(Date.now() - RACE_TTL_MS);
    const raceId = randomUUID();
    db.prepare('INSERT INTO races (id, started_at) VALUES (?, ?)').run(raceId, Date.now());
    res.status(201).json({ raceId });
  });

  app.post('/api/scores', (req, res) => {
    const race = db.prepare('SELECT * FROM races WHERE id = ?').get(String(req.body?.raceId));
    if (!race || race.used) return res.status(409).json({ error: 'Unknown or already submitted race' });
    const error = validateScore(req.body, Date.now() - race.started_at);
    if (error) return res.status(400).json({ error });

    const { name, lapTimes, ghost } = req.body;
    const total = lapTimes.reduce((a, b) => a + b, 0);
    db.prepare('UPDATE races SET used = 1 WHERE id = ?').run(race.id);
    const { lastInsertRowid } = db
      .prepare('INSERT INTO scores (name, total_ms, best_lap_ms, ghost) VALUES (?, ?, ?, ?)')
      .run(name.trim(), total, Math.min(...lapTimes), JSON.stringify(ghost));
    const { rank } = db.prepare('SELECT COUNT(*) + 1 AS rank FROM scores WHERE total_ms < ?').get(total);
    res.status(201).json({ id: Number(lastInsertRowid), rank });
  });

  app.get('/api/leaderboard', (req, res) => {
    res.json(db.prepare(`SELECT name, total_ms AS totalMs, best_lap_ms AS bestLapMs, created_at AS date
      FROM scores ORDER BY total_ms, id LIMIT 10`).all());
  });

  app.get('/api/ghost', (req, res) => {
    const row = db.prepare('SELECT name, total_ms, ghost FROM scores ORDER BY total_ms, id LIMIT 1').get();
    res.json(row ? { name: row.name, totalMs: row.total_ms, frames: JSON.parse(row.ghost) } : null);
  });

  app.use(express.static(`${root}public`));
  app.use('/shared', express.static(`${root}shared`));
  app.use('/vendor/three', express.static(`${root}node_modules/three/build`));
  return app;
}
