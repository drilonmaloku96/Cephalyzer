/** Starts the built app with a throw-away profile and folder. APP=<executable> tests a packaged app. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { _electron as electron } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'cephalyzer-test-')));
export const files = path.join(tmp, 'X-rays');
const profile = path.join(tmp, 'profile');
fs.mkdirSync(files);
export const f = (n) => path.join(files, n);
const packaged = process.env.APP;
export const launch = async (...args) => {
	const app = await electron.launch({
		...(packaged ? { executablePath: packaged } : {}),
		args: [...(packaged ? [] : [root]), `--user-data-dir=${profile}`, ...args],
	});
	// PDFs open by themselves after an export: note which, don't start the viewer
	await app.evaluate(({ shell }) => {
		globalThis.shownPdfs = [];
		shell.openPath = async (p) => (globalThis.shownPdfs.push(p), '');
	});
	const page = await app.firstWindow();
	page.setDefaultTimeout(5000);
	page.on('pageerror', (e) => errors.push(String(e)));
	page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
	page.on('dialog', (d) => d.accept());
	await page.waitForFunction(() => document.querySelector('#app')?.children.length);
	return { app, page };
};
export const shownPdfs = (app) => app.evaluate(() => globalThis.shownPdfs);
export const errors = [];
let shot = 0;
export const snap = async (page, name) => process.env.SHOTS && page.screenshot({ path: path.join(process.env.SHOTS, `${String(++shot).padStart(2, '0')}-${name}.png`) });
export const wait = async (what, fn, ms = 6000) => {
	const end = Date.now() + ms;
	for (;;) {
		const v = await fn();
		if (v) return v;
		if (Date.now() > end) throw new Error(`Timed out: ${what}`);
		await new Promise((r) => setTimeout(r, 50));
	}
};
export const step = async (name, fn) => {
	await fn();
	console.log(`✓ ${name}`);
};
/** Next answers of the native dialogs. */
export const answer = (app, { open, save }) =>
	app.evaluate(({ dialog }, a) => {
		if (a.open) dialog.showOpenDialog = async () => ({ canceled: false, filePaths: a.open });
		if (a.save) dialog.showSaveDialog = async () => ({ canceled: false, filePath: a.save });
	}, { open, save });
export const menu = (app, label) =>
	app.evaluate(({ Menu }, l) => {
		const find = (items) => items.flatMap((i) => [i, ...(i.submenu ? find(i.submenu.items) : [])]);
		find(Menu.getApplicationMenu().items).find((i) => i.label === l).click();
	}, label);
export const openFile = (app, p) => app.evaluate(({ BrowserWindow }, x) => BrowserWindow.getAllWindows()[0].webContents.send('open-file', x), p);
/** Clicks spread over the X-ray, clear of the floating panel and the bars. */
export const place = async (page, count) => {
	const img = page.locator('img').first();
	await img.waitFor();
	const box = await img.boundingBox();
	for (let i = 0; i < count; i++) {
		await page.mouse.click(box.x + box.width * (0.55 + 0.38 * ((i * 37) % 100) / 100), box.y + box.height * (0.15 + 0.6 * ((i * 61) % 100) / 100));
		await page.waitForTimeout(15);
	}
};
/** A drawn X-ray (no patient image) as PNG, base64. */
export const drawXray = async (page) => {
	return page.evaluate(() => {
		const c = document.createElement('canvas');
		c.width = 1200;
		c.height = 1500;
		const x = c.getContext('2d');
		x.fillStyle = '#111';
		x.fillRect(0, 0, 1200, 1500);
		x.strokeStyle = '#bbb';
		x.lineWidth = 6;
		x.beginPath();
		x.ellipse(560, 560, 380, 440, 0, 0, 7);
		x.stroke();
		x.strokeRect(620, 900, 260, 320);
		return c.toDataURL('image/png').split(',')[1];
	});
};
/** Opens a new X-ray and answers the patient dialog. */
export const openNew = async (app, page, file, patient, date) => {
	await openFile(app, file);
	if (patient) await page.getByLabel('Patient name').fill(patient);
	if (date) await page.getByLabel('Date of the X-ray').fill(date);
	await page.getByRole('button', { name: 'Continue' }).click();
};
