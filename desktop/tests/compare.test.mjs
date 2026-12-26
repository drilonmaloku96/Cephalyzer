/** The comparison of two complete tracings: everything on one screen, clicking a value, filters, keys, PDF. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { P } from './head.mjs';
import { answer, errors, f, launch, openFile, snap, step, tmp, wait } from './harness.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { outputFiles } = await build({
	stdin: { contents: `export * from '$lib/services/ceph/builtin-templates'; export { writeCephFile } from '$lib/services/ceph/ceph-file'; export { computeResults } from '$lib/services/ceph/analysis';`, resolveDir: root },
	alias: { $lib: path.join(root, 'src/lib') },
	bundle: true, write: false, format: 'esm',
});
const m = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`);

const SOFT = m.STANDARD_TEMPLATE.points.filter((p) => p.type === 'soft_tissue').map((p) => p.name);
const { app, page } = await launch();
try {
	/** Head-like picture whose skin line runs through the soft-tissue points. */
	const picture = await page.evaluate((soft) => {
		const c = Object.assign(document.createElement('canvas'), { width: 1500, height: 1750 });
		const x = c.getContext('2d');
		x.fillStyle = '#0b0b0b';
		x.fillRect(0, 0, 1500, 1750);
		const g = x.createRadialGradient(650, 700, 100, 650, 800, 900);
		g.addColorStop(0, '#8d8d8d');
		g.addColorStop(1, '#2c2c2c');
		x.fillStyle = g;
		x.beginPath();
		x.moveTo(700, 40);
		x.quadraticCurveTo(1010, 40, soft[0].x, soft[0].y);
		for (const p of soft) x.lineTo(p.x, p.y);
		x.lineTo(780, 1740);
		x.lineTo(260, 1740);
		x.quadraticCurveTo(60, 900, 120, 500);
		x.quadraticCurveTo(200, 60, 700, 40);
		x.fill();
		return c.toDataURL('image/png').split(',')[1];
	}, SOFT.map((n) => P[n]));

	const save = (name, points) => {
		const t = m.STANDARD_TEMPLATE;
		const landmarks = Object.fromEntries(Object.entries(points).map(([k, p]) => [k, { ...p, placedBy: 'human' }]));
		fs.writeFileSync(f(`${name}.ceph`), m.writeCephFile({
			schemaVersion: 1, analysisId: name, revision: '1', file: f(`${name}.ceph`), source: null, imageWidth: 1500, imageHeight: 1750,
			templateId: t.id, templateName: t.name, definition: structuredClone(t), landmarks, calibrationMm: 25, freehand: [],
			measurements: m.computeResults(t, landmarks, 25, []), notes: '', sourceName: `${name}.png`, patientName: 'Demo', fileName: name,
			image: { dataUrl: `data:image/png;base64,${picture}`, name: `${name}.png`, mimeType: 'image/png', width: 1500, height: 1750 },
		}));
	};
	/** The lower jaw with its teeth and skin turned forward about the joint, and the head tilted. */
	const LOWER = ['B', 'Pog', 'Gn', 'Me', 'Go', 'Pm', 'D', 'T1', 'T2', 'UK IS1', 'UK Ap1', "Pog'", "Me'", "Gn'", "B'", 'Li', 'UL', 'Sm'];
	const turn = (p, c, deg) => {
		const [a, x, y] = [(deg * Math.PI) / 180, p.x - c.x, p.y - c.y];
		return { x: c.x + x * Math.cos(a) - y * Math.sin(a), y: c.y + x * Math.sin(a) + y * Math.cos(a) };
	};
	save('first', P);
	save('second', Object.fromEntries(Object.entries(P).map(([k, p]) => [k, turn(LOWER.includes(k) ? turn(p, P.Ar, -5) : p, { x: 700, y: 0 }, -6)])));

	const canvas = page.locator('canvas').first();
	const pixels = () => canvas.evaluate((c) => c.toDataURL());
	const inWindow = (l) => l.evaluate((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth; });
	const row = (name) => page.getByRole('button', { name }).first();

	await step('tracings, values and summary on one screen, also in the smallest window', async () => {
		await openFile(app, f('first.ceph'));
		await page.locator('img').first().waitFor();
		await page.getByRole('button', { name: 'Compare' }).click();
		await page.getByText('Status summary').waitFor();
		await snap(page, 'compare');
		for (const [w, h] of [[1280, 800], [820, 560]]) {
			await app.evaluate(({ BrowserWindow }, s) => BrowserWindow.getAllWindows()[0].setContentSize(...s), [w, h]);
			await page.waitForTimeout(300);
			for (const l of [canvas, page.getByText('Status summary'), page.getByLabel('Analysis 2'), page.getByRole('button', { name: 'Reset View' }), row(/^SNB/)]) assert(await inWindow(l), `${w}×${h}: ${l}`);
			await snap(page, `compare-${w}`);
		}
		await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1280, 800));
		await page.waitForTimeout(300);
	});
	await step('a clicked value is drawn on both tracings; Escape clears it, then leaves', async () => {
		const plain = await pixels();
		await row(/^SNB/).click();
		await page.waitForTimeout(100);
		assert.notEqual(await pixels(), plain);
		await snap(page, 'compare-snb');
		await page.keyboard.press('Escape');
		await page.waitForTimeout(100);
		assert.equal(await pixels(), plain);
	});
	await step('filters, structures, keys and zoom', async () => {
		const plain = await pixels();
		const sna = row(/^SNA/);
		await page.getByRole('button', { name: /^Changed/ }).click();
		assert.equal(await sna.count(), 0);
		await row(/^SNB/).waitFor();
		await page.getByRole('button', { name: /^All/ }).click();
		await sna.waitFor();
		for (const [on, off] of [
			[() => page.getByRole('button', { name: 'Teeth', exact: true }).click(), () => page.getByRole('button', { name: 'Teeth', exact: true }).click()],
			[() => page.keyboard.press('1'), () => page.keyboard.press('1')],
			[() => page.getByRole('radio', { name: 'S point' }).click(), () => page.getByRole('radio', { name: 'Palate' }).click()],
			[() => page.mouse.move(400, 400).then(() => page.mouse.wheel(0, -200)), () => page.keyboard.press('0')],
		]) {
			await on();
			await page.waitForTimeout(100);
			assert((await pixels()) !== plain, String(on));
			await off();
			await page.waitForTimeout(100);
			assert((await pixels()) === plain, String(off));
		}
	});
	await step('swap and PDF', async () => {
		const before = await page.getByLabel('Analysis 1').inputValue();
		await page.getByRole('button', { name: 'Swap' }).click();
		assert.equal(await page.getByLabel('Analysis 2').inputValue(), before);
		await page.getByRole('button', { name: 'Swap' }).click();
		await row(/^SNB/).click();
		await answer(app, { save: f('cmp.pdf') });
		await page.getByRole('button', { name: 'Generate PDF' }).click();
		await wait('comparison PDF', () => fs.existsSync(f('cmp.pdf')));
		assert.equal(fs.readFileSync(f('cmp.pdf'), 'latin1').match(/\/Type \/Page\b/g).length, 1);
		if (process.env.SHOTS) fs.copyFileSync(f('cmp.pdf'), path.join(process.env.SHOTS, 'cmp.pdf'));
		await page.getByText('Comparison PDF saved').waitFor();
		await snap(page, 'compare-pdf-saved');
	});
	await step('over time', async () => {
		await page.getByRole('tab', { name: 'Over time' }).click();
		await page.getByText('Measurements over time').waitFor();
		await snap(page, 'trend');
	});
	assert.deepEqual(errors, []);
	console.log('Comparison passed');
} finally {
	await app.close().catch(() => {});
	fs.rmSync(tmp, { recursive: true, force: true });
}
