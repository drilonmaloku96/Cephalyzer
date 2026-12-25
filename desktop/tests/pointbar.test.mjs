/** The point bar under the X-ray: back / skip, its three sizes, moving it, what it remembers. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { errors, f, launch, openFile, drawXray, snap, step, tmp } from './harness.mjs';

const { app, page } = await launch();
const bar = page.getByRole('region', { name: 'Landmarks' });
const name = () => bar.locator('[aria-live]').innerText().then((s) => s.split('\n')[0].trim());
const btn = (n) => bar.getByRole('button', { name: n, exact: false });
const click = async (fx, fy) => {
	const b = await page.locator('img').first().boundingBox();
	await page.mouse.click(b.x + b.width * fx, b.y + b.height * fy);
	await page.waitForTimeout(60);
};
try {
	fs.writeFileSync(f('bar.png'), Buffer.from(await drawXray(page), 'base64'));
	await openFile(app, f('bar.png'));
	await page.getByRole('button', { name: 'Continue', exact: true }).click();
	await bar.waitFor();

	await step('guided placing, Back places the previous point again and goes on', async () => {
		assert.match(await name(), /Ruler mark 1/);
		await click(0.2, 0.3);
		assert.match(await name(), /Ruler mark 2/);
		await click(0.2, 0.4);
		const third = await name();
		await btn('Back').click();
		assert.match(await name(), /Ruler mark 2/);
		await click(0.2, 0.5);
		assert.equal(await name(), third);
		await btn('Skip').click();
		assert.notEqual(await name(), third);
	});

	await step('large: whole list, scrolls without zooming the X-ray, a choice goes back to normal', async () => {
		await btn('Full description and all points').click();
		await bar.getByRole('button', { name: 'Nasion N', exact: true }).waitFor();
		const before = await page.locator('img').first().boundingBox();
		await bar.getByRole('button', { name: 'Nasion N', exact: true }).hover();
		await page.mouse.wheel(0, 200);
		await page.waitForTimeout(150);
		assert.deepEqual(await page.locator('img').first().boundingBox(), before);
		await bar.getByRole('button', { name: 'Nasion N', exact: true }).click();
		assert.match(await name(), /Nasion/);
		assert.equal(await btn('Full description and all points').count(), 1);
	});

	await step('moves, stays on the X-ray, small size and place are remembered', async () => {
		await btn('Show only the name').click();
		const grip = bar.getByTitle('Drag to move', { exact: false });
		const g = await grip.boundingBox();
		await page.mouse.move(g.x + 5, g.y + 10);
		await page.mouse.down();
		await page.mouse.move(g.x - 100, g.y - 100, { steps: 4 });
		await page.mouse.move(-400, -400, { steps: 4 });
		await page.mouse.up();
		const stage = await page.locator('[data-viewport]').boundingBox();
		const b = await bar.boundingBox();
		assert.ok(b.x >= stage.x && b.y >= stage.y, 'on the stage');
		assert.ok(b.y < g.y - 200, 'moved');
		await snap(page, 'pointbar-moved');
		const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('ceph_point_bar')));
		assert.equal(kept.size, 'small');
		assert.ok(kept.y < -100);
		await grip.dblclick();
		assert.ok(Math.abs((await bar.boundingBox()).y - g.y) < 6, 'back in place');
	});

	await step('nothing overlaps the lower edge of the X-ray', async () => {
		await btn('Normal size').click();
		await page.waitForTimeout(100);
		const img = await page.locator('img').first().boundingBox();
		const b = await bar.boundingBox();
		assert.ok(img.y + img.height <= b.y + 14, `${img.y + img.height} / ${b.y}`);
	});

	assert.deepEqual(errors, []);
	console.log('Point bar passed');
} catch (e) {
	await snap(page, 'pointbar-failed').catch(() => {});
	console.error(e, errors);
	process.exitCode = 1;
} finally {
	await app.close().catch(() => {});
	fs.rmSync(tmp, { recursive: true, force: true });
}
