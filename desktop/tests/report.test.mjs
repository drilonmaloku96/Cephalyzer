/** A complete tracing: the soft-tissue line on the points, and the PDF's page count per template. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { P } from './head.mjs';
import { errors, f, launch, menu, openFile, snap, step, tmp } from './harness.mjs';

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

	/** The same head in a wide X-ray, with empty film on both sides. */
	const wide = await page.evaluate(async (b64) => {
		const img = new Image();
		img.src = `data:image/png;base64,${b64}`;
		await img.decode();
		const c = Object.assign(document.createElement('canvas'), { width: 2300, height: 1750 });
		const x = c.getContext('2d');
		x.fillStyle = '#0b0b0b';
		x.fillRect(0, 0, 2300, 1750);
		x.drawImage(img, 500, 0);
		return c.toDataURL('image/png').split(',')[1];
	}, picture);

	const save = (name, t, over = {}) => {
		const [W, dx, pic] = over.wide ? [2300, 500, wide] : [1500, 0, picture];
		const known = new Set(t.points.map((p) => p.name));
		const landmarks = Object.fromEntries(Object.entries(P).filter(([k]) => known.has(k) || k.startsWith('IP')).map(([k, p]) => [k, { x: p.x + dx, y: p.y, placedBy: 'human' }]));
		const freehand = over.freehand ?? [];
		fs.writeFileSync(f(`${name}.ceph`), m.writeCephFile({
			schemaVersion: 1, analysisId: name, revision: '1', file: f(`${name}.ceph`), source: null, imageWidth: W, imageHeight: 1750,
			templateId: t.id, templateName: t.name, definition: structuredClone(t), landmarks, calibrationMm: 25, freehand,
			measurements: m.computeResults(t, landmarks, 25, freehand), notes: over.notes ?? '', sourceName: `${name}.png`, patientName: over.patient ?? name, fileName: name,
			image: { dataUrl: `data:image/png;base64,${pic}`, name: `${name}.png`, mimeType: 'image/png', width: W, height: 1750 },
		}));
	};
	const report = async (name, harmony) => {
		await openFile(app, f(`${name}.ceph`));
		await page.locator('img').first().waitFor();
		await page.waitForTimeout(400);
		await menu(app, 'Export…');
		const box = page.getByLabel(/Harmony/).last();
		if ((await box.isVisible()) && (await box.isChecked()) !== harmony) await box.click();
		await page.getByLabel('File name').fill(name);
		await page.getByRole('button', { name: 'Export', exact: true }).click();
		await page.getByText(`Exported ${name}`).waitFor({ timeout: 15000 });
		if (process.env.SHOTS) fs.copyFileSync(f(`${name}.pdf`), path.join(process.env.SHOTS, `${name}.pdf`));
		return (fs.readFileSync(f(`${name}.pdf`), 'latin1').match(/\/Type \/Page\b/g) ?? []).length;
	};
	const freehand = [{ id: 'a', name: 'Upper airway', a: { x: 420, y: 760 }, b: { x: 530, y: 770 } }, { id: 'b', name: 'Lower airway', a: { x: 400, y: 1160 }, b: { x: 500, y: 1170 } }];

	await step('Standard report: every value, distances and notes on one page', async () => {
		save('Standard', m.STANDARD_TEMPLATE, { freehand, notes: 'Class II tendency, neutral growth pattern.\nControl in six months.' });
		assert.equal(await report('Standard', false), 1);
		await snap(page, 'traced');
	});
	await step('X-ray from the top to the bottom margin, not distorted, tall or wide', async () => {
		save('Wide', m.STANDARD_TEMPLATE, { wide: true });
		assert.equal(await report('Wide', false), 1);
		for (const n of ['Standard', 'Wide']) {
			const raw = fs.readFileSync(f(`${n}.pdf`));
			const px = raw.toString('latin1').match(/\/Width (\d+)\s*\/Height (\d+)/);
			const [w, , , h] = raw.toString('latin1').match(/([\d.]+) (\S+) (\S+) ([\d.]+) \S+ \S+ cm\s*\/I0 Do/).slice(1).map(Number);
			assert.ok(Math.abs(h - (186 * 72) / 25.4) < 1, `${n}: ${h} pt high`);
			assert.ok(Math.abs(w / h - px[1] / px[2]) < 0.003, `${n}: distorted`);
		}
	});
	await step('the Harmony Box adds one page', async () => assert.equal(await report('Standard', true), 2));
	await step('the other built-in templates fit one page, too', async () => {
		for (const t of m.BUILTIN_TEMPLATES.slice(1)) {
			save(t.id, t);
			assert.equal(await report(t.id, false), 1, t.id);
		}
	});
	await step('a very long table continues on a second page', async () => {
		save('Catalogue', m.CATALOG, { freehand, notes: 'Long note. '.repeat(120) });
		assert((await report('Catalogue', false)) <= 3);
	});
	assert.deepEqual(errors, []);
	console.log('Report passed');
} finally {
	await app.close().catch(() => {});
	fs.rmSync(tmp, { recursive: true, force: true });
}
