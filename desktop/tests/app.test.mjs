/** Folder list, tool, magnifier, export, templates and Settings. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { answer, drawXray, errors, f, files, launch, menu, place, shownPdfs, snap, step, tmp, wait } from './harness.mjs';

const read = (n) => JSON.parse(fs.readFileSync(f(n), 'utf8'));
const placed = (n) => Object.keys(read(n).dentvault.landmarks).length;

const { app, page } = await launch();
try {
	fs.writeFileSync(f('anna_2024.png'), Buffer.from(await drawXray(page), 'base64'));

	await step('start screen lists the chosen folder', async () => {
		await answer(app, { open: [files] });
		await page.getByRole('button', { name: 'Choose folder…' }).click();
		await page.getByRole('button', { name: /anna_2024\.png/ }).waitFor();
		await snap(page, 'home');
	});

	await step('new X-ray: patient dialog, landmarks, saved beside the X-ray', async () => {
		await page.getByRole('button', { name: /anna_2024\.png/ }).click();
		await page.getByLabel('Patient name').fill('Anna Müller');
		await page.getByLabel('Date of the X-ray').fill('2024-03-05');
		await page.getByRole('button', { name: 'Continue' }).click();
		await page.getByRole('button', { name: /Anna Müller/ }).waitFor();
		await page.waitForTimeout(1300);
		assert(!fs.existsSync(f('anna_2024.ceph')), 'nothing is written before the first change');
		await place(page, 60);
		await wait('analysis file', () => fs.existsSync(f('anna_2024.ceph')));
		await wait('all landmarks saved', () => placed('anna_2024.ceph') >= 35);
		const j = read('anna_2024.ceph');
		assert.equal(j.patientName, 'Anna Müller');
		assert.equal(j.xrayDate, '2024-03-05');
		assert(j.metadata.imageInfo.data.startsWith('data:image/png'));
		assert(Array.isArray(j.points) && j.points.length, 'classic part present');
		await snap(page, 'tool');
	});

	await step('magnifier toggles with G, its plus sits on the pointer', async () => {
		const box = await page.locator('img').first().boundingBox();
		const at = { x: box.x + box.width * 0.6, y: box.y + box.height * 0.4 };
		await page.keyboard.press('g');
		await page.getByRole('button', { name: 'Magnifier: On' }).waitFor();
		await page.mouse.move(at.x, at.y);
		await page.mouse.move(at.x + 1, at.y);
		const c = await page.locator('canvas').first().boundingBox();
		assert(Math.abs(c.x + c.width / 2 - at.x - 1) < 1.5 && Math.abs(c.y + c.height / 2 - at.y) < 1.5, 'circle centred on the pointer');
		await snap(page, 'magnifier');
		await page.keyboard.press('g');
		await page.getByRole('button', { name: 'Magnifier: Off' }).waitFor();
	});

	await step('undo / redo, layers and measure tool', async () => {
		const before = placed('anna_2024.ceph');
		await page.keyboard.press('ControlOrMeta+z');
		await wait('undo saved', () => placed('anna_2024.ceph') === before - 1);
		await page.keyboard.press('ControlOrMeta+Shift+z');
		await wait('redo saved', () => placed('anna_2024.ceph') === before);
		for (const k of ['p', 'l', 't', 'p', 'l', 't', 'o']) await page.keyboard.press(k);
		await page.keyboard.press('m');
		await place(page, 2);
		await wait('distance saved', () => read('anna_2024.ceph').dentvault.freehand.length === 1);
		await page.keyboard.press('Enter');
		await page.keyboard.press('Escape');
	});

	await step('export: PDF and .ceph copy, name from patient + pattern', async () => {
		await menu(app, 'Export…');
		assert.equal(await page.getByLabel('File name').inputValue(), 'Anna_Müller_cephalometric-analysis');
		await page.getByLabel('Copy of the .ceph analysis').check();
		await snap(page, 'export');
		await page.getByRole('button', { name: 'Export', exact: true }).click();
		await page.getByText('Exported Anna_Müller').waitFor({ timeout: 15000 });
		const pdf = fs.readFileSync(f('Anna_Müller_cephalometric-analysis.pdf'));
		assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
		assert(pdf.length > 20000);
		await wait('PDF opened by itself', async () => (await shownPdfs(app)).join() === f('Anna_Müller_cephalometric-analysis.pdf'));
		assert.equal(read('Anna_Müller_cephalometric-analysis.ceph').patientName, 'Anna Müller');
		if (process.env.SHOTS) fs.copyFileSync(f('Anna_Müller_cephalometric-analysis.pdf'), path.join(process.env.SHOTS, 'report.pdf'));
		fs.rmSync(f('Anna_Müller_cephalometric-analysis.ceph'));
	});

	await step('built-in templates: German norms by default, landmarks kept when switching', async () => {
		const names = (j) => [...j.dentvault.definition.angles, ...j.dentvault.definition.distances].map((x) => x.name);
		assert.equal(read('anna_2024.ceph').dentvault.definition.analysisStandards['H-NB'].value, 9.2);
		const picker = page.getByLabel('Template', { exact: true });
		assert.equal(await picker.inputValue(), 'standard-cephalometric');
		const ids = await picker.locator('option').evaluateAll((o) => o.map((x) => x.value));
		assert.equal(ids.length, 10);
		const before = placed('anna_2024.ceph');
		for (const id of ids.slice(1)) {
			await picker.selectOption(id);
			await wait(`${id} saved`, () => read('anna_2024.ceph').dentvault.templateId === id);
			assert.equal(placed('anna_2024.ceph'), before);
		}
		const j = read('anna_2024.ceph');
		assert(names(j).includes('S-Go:N-Me (%)'));
		assert.equal(j.measurements.linear.find((x) => x.name === 'S-Go:N-Me (%)').unit, '%');
		await snap(page, 'jarabak');
		await picker.selectOption(ids[0]);
		await wait('back to Standard', () => read('anna_2024.ceph').dentvault.templateId === ids[0]);
	});

	await step('template editor and Settings over the tool, state kept', async () => {
		await page.getByRole('button', { name: 'Template editor' }).click();
		await page.getByText('Saved templates').waitFor();
		await snap(page, 'template-editor');
		await page.getByRole('link', { name: 'Manage templates in Settings' }).click();
		await page.getByRole('heading', { name: 'Cephalometric templates' }).waitFor();
		await snap(page, 'settings');
		await page.getByRole('button', { name: 'Duplicate' }).first().click();
		await page.getByRole('button', { name: 'Back', exact: false }).last().click();
		await page.getByRole('button', { name: 'Light' }).click();
		await page.keyboard.press('Escape');
		await page.getByText('Saved templates').waitFor();
		assert.equal(await page.getByText('Standard', { exact: false }).count() > 1, true);
		await page.getByRole('button', { name: 'Close', exact: true }).last().click();
		await page.getByText('Saved templates').waitFor({ state: 'detached' });
		await page.getByRole('button', { name: /Anna Müller/ }).waitFor();
		await snap(page, 'tool-light');
	});

	assert.deepEqual(errors, []);
	console.log('Tool passed');
} catch (e) {
	await snap(page, 'failed').catch(() => {});
	console.error(e, '\nPage errors:', errors);
	process.exitCode = 1;
} finally {
	await app.close().catch(() => {});
	fs.rmSync(tmp, { recursive: true, force: true });
}
