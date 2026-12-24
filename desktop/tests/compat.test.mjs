/** What Cephalyzer 1.x left behind: its settings and templates, its .ceph files; and TIFF X-rays. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { errors, f, launch, openFile, place, step, tmp, wait } from './harness.mjs';

const { app, page } = await launch();
const read = (n) => JSON.parse(fs.readFileSync(f(n), 'utf8'));
try {
	await step('templates and settings of 1.x carry over', async () => {
		await page.evaluate(() => {
			localStorage.clear();
			localStorage.setItem(
				'cephalometric-templates',
				JSON.stringify([
					{
						id: 'template-1700000000000',
						name: 'My old template',
						description: 'From 1.x',
						points: [
							{ name: 'IP1', color: '#ff0000', type: 'reference' },
							{ name: 'IP2', color: '#ff0000', type: 'reference' },
							{ name: 'N', color: '#ffffff', type: 'standard' },
							{ name: 'S', color: '#ffffff', type: 'standard' },
						],
						lines: [{ name: 'S-N', startPointIndex: 3, endPointIndex: 2, point1Name: 'S', point2Name: 'N', color: '#00ff00', visible: true }],
						customAngles: [],
						customDistances: [],
						visibleMeasurements: [],
						measurementDescriptions: {},
					},
				]),
			);
			localStorage.setItem('normalExportTemplate', 'my-report');
		});
		await page.reload();
		await page.getByRole('button', { name: 'Settings' }).click();
		await page.getByText('My old template').waitFor();
		assert.equal(await page.getByLabel('Analysis export').inputValue(), 'my-report');
		await page.keyboard.press('Escape');
	});

	await step('TIFF X-ray is decoded, analysed and embedded', async () => {
		// Smallest plain TIFF: 8-bit grey, one strip, little endian
		const [w, h] = [400, 500];
		const tags = [[256, 3, w], [257, 3, h], [258, 3, 8], [259, 3, 1], [262, 3, 1], [273, 4, 8], [277, 3, 1], [278, 3, h], [279, 4, w * h]];
		const b = Buffer.alloc(8 + w * h + 2 + tags.length * 12 + 4);
		b.write('II*\0', 0, 'latin1');
		b.writeUInt32LE(8 + w * h, 4);
		for (let i = 0; i < w * h; i++) b[8 + i] = (i % w) / 2;
		let o = 8 + w * h;
		o = b.writeUInt16LE(tags.length, o);
		for (const [tag, type, value] of tags) {
			b.writeUInt16LE(tag, o);
			b.writeUInt16LE(type, o + 2);
			b.writeUInt32LE(1, o + 4);
			b.writeUInt32LE(value, o + 8);
			o += 12;
		}
		fs.writeFileSync(f('scan.tif'), b);
		await openFile(app, f('scan.tif'));
		await page.getByRole('button', { name: 'Continue' }).click();
		await place(page, 60);
		await wait('saved', () => fs.existsSync(f('scan.ceph')) && Object.keys(read('scan.ceph').dentvault.landmarks).length >= 35);
		assert.equal(read('scan.ceph').metadata.imageInfo.width, w);
	});

	await step('a classic .ceph (no DentVault block) opens with the same landmarks', async () => {
		const { dentvault, xrayDate, ...classic } = read('scan.ceph');
		assert(xrayDate);
		fs.mkdirSync(`${tmp}/old`);
		const old = `${tmp}/old/classic.ceph`;
		fs.writeFileSync(old, JSON.stringify(classic));
		await openFile(app, old);
		await page.getByRole('heading', { name: 'classic.ceph' }).waitFor();
		await page.getByPlaceholder('Findings, treatment considerations…').fill('checked');
		await wait('saved again', () => JSON.parse(fs.readFileSync(old, 'utf8')).dentvault);
		const now = JSON.parse(fs.readFileSync(old, 'utf8')).dentvault.landmarks;
		assert.deepEqual(Object.keys(now).sort(), Object.keys(dentvault.landmarks).sort());
		for (const [n, p] of Object.entries(dentvault.landmarks)) assert(Math.hypot(now[n].x - p.x, now[n].y - p.y) < 0.01, n);
	});

	assert.deepEqual(errors, []);
	console.log('Compatibility passed');
} catch (e) {
	console.error(e, '\nPage errors:', errors);
	process.exitCode = 1;
} finally {
	await app.close().catch(() => {});
	fs.rmSync(tmp, { recursive: true, force: true });
}
