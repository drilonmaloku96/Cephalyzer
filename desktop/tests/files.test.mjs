/** Several analyses, comparison, damaged and read-only files, closing and starting with a file. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { answer, drawXray, errors, f, launch, openFile, openNew, place, shownPdfs, snap, step, tmp, wait } from './harness.mjs';

const read = (n) => JSON.parse(fs.readFileSync(f(n), 'utf8'));
const placed = (n) => Object.keys(read(n).dentvault.landmarks).length;

let { app, page } = await launch();
try {
	const png = Buffer.from(await drawXray(page), 'base64');
	for (const n of ['anna_2024.png', 'anna_2026.png', 'broken.png']) fs.writeFileSync(f(n), png);
	fs.writeFileSync(f('broken.ceph'), '{not json');
	fs.writeFileSync(f('fake.jpg'), 'this is text');

	await step('first X-ray', async () => {
		await openNew(app, page, f('anna_2024.png'), 'Anna Müller', '2024-03-05');
		await place(page, 60);
		await wait('saved', () => fs.existsSync(f('anna_2024.ceph')) && placed('anna_2024.ceph') >= 35);
	});

	await step('second X-ray of the same patient', async () => {
		await openNew(app, page, f('anna_2026.png'), 'Anna Müller', '2026-06-01');
		await page.getByRole('button', { name: /01\/06\/2026/ }).waitFor();
		await place(page, 58);
		await wait('saved', () => fs.existsSync(f('anna_2026.ceph')) && placed('anna_2026.ceph') >= 35);
	});

	await step('comparison finds the same patient; over time; PDF', async () => {
		await page.getByRole('button', { name: 'Compare' }).click();
		await page.getByText('Status summary').waitFor();
		assert.match(await page.getByLabel('Analysis 1').locator('option:checked').innerText(), /05\/03\/2024/);
		assert.match(await page.getByLabel('Analysis 2').locator('option:checked').innerText(), /01\/06\/2026/);
		await snap(page, 'compare');
		await answer(app, { save: f('cmp.pdf') });
		await page.getByRole('button', { name: 'Generate PDF' }).click();
		await wait('comparison PDF', () => fs.existsSync(f('cmp.pdf')));
		await wait('PDF opened by itself', async () => (await shownPdfs(app)).join() === f('cmp.pdf'));
		await page.getByRole('tab', { name: 'Over time' }).click();
		await page.getByText('Measurements over time').waitFor();
		await snap(page, 'trend');
		await page.keyboard.press('Escape');
		await page.getByRole('button', { name: /01\/06\/2026/ }).waitFor();
	});

	await step('unreadable files: refused or left untouched', async () => {
		await openFile(app, f('fake.jpg'));
		await page.getByText('fake.jpg is not a readable image').waitFor();
		await openFile(app, f('broken.png'));
		await page.getByRole('button', { name: 'Continue' }).click();
		await page.getByText('left untouched').waitFor();
		await place(page, 3);
		await wait('own name', () => fs.existsSync(f('broken_1.ceph')));
		assert.equal(fs.readFileSync(f('broken.ceph'), 'utf8'), '{not json');
	});

	await step('opening does not write; a moved analysis works without its X-ray', async () => {
		const away = path.join(tmp, 'away');
		fs.mkdirSync(away);
		fs.copyFileSync(f('anna_2024.ceph'), path.join(away, 'copy.ceph'));
		const before = fs.readFileSync(path.join(away, 'copy.ceph'), 'utf8');
		await openFile(app, path.join(away, 'copy.ceph'));
		await page.getByRole('button', { name: /05\/03\/2024/ }).waitFor();
		await page.waitForTimeout(1300);
		assert.equal(fs.readFileSync(path.join(away, 'copy.ceph'), 'utf8'), before);
	});

	await step('save failure is reported and Save As… rescues it', async () => {
		const locked = path.join(tmp, 'locked');
		fs.mkdirSync(locked);
		fs.copyFileSync(f('anna_2024.png'), path.join(locked, 'ro.png'));
		fs.chmodSync(locked, 0o555);
		await openFile(app, path.join(locked, 'ro.png'));
		await page.getByRole('button', { name: 'Continue' }).click();
		await place(page, 3);
		await page.getByText('could not be saved').first().waitFor();
		await answer(app, { save: f('rescued.ceph') });
		await page.getByRole('button', { name: 'Save as…' }).click();
		await wait('rescued', () => fs.existsSync(f('rescued.ceph')));
		fs.chmodSync(locked, 0o755);
	});

	await step('closing the window writes the last change', async () => {
		await openFile(app, f('anna_2026.ceph'));
		await page.getByRole('button', { name: /01\/06\/2026/ }).waitFor();
		await page.getByPlaceholder('Findings, treatment considerations…').fill('Last words');
		await app.evaluate(({ app: a }) => a.quit()).catch(() => {});
		await wait('notes on disk', () => read('anna_2026.ceph').dentvault.notes === 'Last words', 9000);
	});
	await app.close().catch(() => {});

	await step('started with a file: opens it, preferences kept', async () => {
		({ app, page } = await launch(f('anna_2026.ceph')));
		await page.getByRole('button', { name: /01\/06\/2026/ }).waitFor();
		assert.equal(await page.getByPlaceholder('Findings, treatment considerations…').inputValue(), 'Last words');
		assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'dark');
		await page.keyboard.press('Escape');
		await page.keyboard.press('Escape');
		await page.getByRole('button', { name: 'Choose folder…' }).waitFor();
		await snap(page, 'home');
	});

	const unexpected = errors.filter((e) => !/not readable|not a readable|Saving the analysis failed/.test(e));
	assert.deepEqual(unexpected, []);
	console.log('Files passed');
} catch (e) {
	await snap(page, 'failed').catch(() => {});
	console.error(e, '\nPage errors:', errors);
	process.exitCode = 1;
} finally {
	await app.close().catch(() => {});
	fs.rmSync(tmp, { recursive: true, force: true });
}
