/** `npm test`: the test files at the same time, each with its own app, profile and folder. SHOTS=<folder> keeps screenshots. */
import { spawn } from 'node:child_process';
import { readdirSync } from 'node:fs';

const dir = new URL('.', import.meta.url);
const codes = await Promise.all(
	readdirSync(dir)
		.filter((n) => n.endsWith('.test.mjs'))
		.map((n) => new Promise((done) => spawn(process.execPath, [new URL(n, dir).pathname], { stdio: 'inherit' }).on('exit', (c) => done(c ?? 1)))),
);
process.exitCode = codes.some(Boolean) ? 1 : 0;
