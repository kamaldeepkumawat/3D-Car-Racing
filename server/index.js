import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { openDb } from './db.js';

const file = process.env.DB_FILE ?? fileURLToPath(new URL('../data/scores.db', import.meta.url));
const port = Number(process.env.PORT ?? 3000);
createApp(openDb(file)).listen(port, () => console.log(`Turbo Circuit running at http://localhost:${port}`));
