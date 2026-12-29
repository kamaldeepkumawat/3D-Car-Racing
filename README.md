# Turbo Circuit

A 3D car racing game: Three.js front end, Node.js + Express API, SQLite database.

## Run it

Needs Node.js 22.13 or newer.

    npm install
    npm start

Then open http://localhost:3000. Run the API tests with `npm test`.
(Node may print an "SQLite is experimental" warning. It is harmless.)

## Controls

| Key | Action |
|---|---|
| W / Up | Accelerate |
| S / Down | Brake, reverse |
| A D / Left Right | Steer |
| Shift (with accelerate) | Nitro |
| Space | Drift |
| C | Change camera |
| R | Put the car back on the road |
| P / Esc | Pause |
| M | Mute |

Touch devices get on-screen buttons.

## Layout

    server/   Express app, SQLite setup
    shared/   track geometry and race rules (used by browser and server)
    public/   game: physics, AI, 3D world, input, sound, HUD
    test/     API and track tests

## API

| Method | Path | Purpose |
|---|---|---|
| POST | /api/races | Begin a race, returns `raceId` |
| POST | /api/scores | Submit `raceId`, `name`, `lapTimes` (ms), `ghost` |
| GET | /api/leaderboard | Top 10 |
| GET | /api/ghost | Replay of the fastest run |

Scores are stored in `data/scores.db`. Set `PORT` or `DB_FILE` to change the defaults.

## Before putting it online

The server rejects impossibly fast laps and reused races, but the race itself runs in the
browser, so a determined player can still fake a time. A public version would also need
rate limiting.

## Easy changes

- Track shape: `CONTROL` points in `shared/track.js` (run `npm test` afterwards)
- Laps and top speed: constants at the top of the same file
- AI strength: `LEVELS` in `public/js/ai.js`
