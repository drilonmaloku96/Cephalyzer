/** German: every text has its translation, the switch works with an analysis open, files stay the same in both languages. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { P } from './head.mjs';
import { answer, errors, f, launch, menu, openFile, snap, step, tmp, wait } from './harness.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// The app's own texts, outside the app: runes and browser objects as far as they are needed
globalThis.$state = (v) => v;
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.document = { documentElement: {} };
globalThis.window = { desktop: { platform: process.platform, setLanguage() {} } };
const { outputFiles } = await build({
	stdin: {
		contents: `
			export { i18n } from '$lib/i18n';
			export { language } from '$lib/i18n/language.svelte';
			export * from '$lib/i18n/clinical';
			export * as dictionary from '$lib/i18n/clinical-de';
			export * from '$lib/services/ceph/builtin-templates';
			export * from '$lib/services/ceph/standard-template';
			export { writeCephFile } from '$lib/services/ceph/ceph-file';
			export { computeResults } from '$lib/services/ceph/analysis';`,
		resolveDir: root,
	},
	alias: { $lib: path.join(root, 'src/lib') },
	bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'error',
});
// From a file: a data: address would print the whole bundle with every error
fs.writeFileSync(path.join(tmp, 'texts.mjs'), outputFiles[0].text);
const m = await import(path.join(tmp, 'texts.mjs'));

const leaves = (o, at = '') => Object.entries(o).flatMap(([k, v]) => (typeof v === 'string' ? [[`${at}${k}`, v]] : leaves(v, `${at}${k}.`)));
m.language.current = 'en';
const en = leaves(m.i18n.t);
m.language.current = 'de';
const de = new Map(leaves(m.i18n.t));
const templates = [...m.BUILTIN_TEMPLATES, m.CATALOG];

await step('every screen text has a German counterpart with the same placeholders', async () => {
	const slots = (s) => (s.match(/\{\w+\}/g) ?? []).sort().join();
	assert.equal(de.size, en.length);
	for (const [k, v] of en) assert.equal(slots(de.get(k)), slots(v), k);
	if (process.env.SHOTS) console.log('Same in both languages:', [...new Set(en.filter(([k, v]) => de.get(k) === v).map(([, v]) => v))].join(' | '));
});
const english = new Set();
await step('every point, measurement, line, template and interpretation is translated', async () => {
	const missing = new Set();
	const own = (o, k) => Object.hasOwn(o, k);
	for (const t of templates) {
		for (const p of t.points) if (!own(m.dictionary.LANDMARKS, p.name)) missing.add(`point ${p.name}`);
		for (const x of [...t.angles, ...(t.distances ?? [])]) if (!own(m.dictionary.MEASUREMENTS, x.name)) missing.add(`measurement ${x.name}`);
		for (const l of t.lines) if (!own(m.dictionary.TEXTS, l.name)) missing.add(`line ${l.name}`);
		for (const [k, d] of Object.entries(t.measurementDescriptions ?? {})) for (const x of Object.values(d)) if (x && m.tr(x) === x) missing.add(`${k}: ${x}`);
	}
	for (const t of m.BUILTIN_TEMPLATES) for (const x of [t.name, t.description]) if (x && !own(m.dictionary.TEXTS, x)) missing.add(x);
	for (const k of Object.keys(m.LANDMARK_LABELS)) if (!own(m.dictionary.LANDMARKS, k)) missing.add(`point ${k}`);
	for (const k of Object.keys(m.MEASUREMENT_LABELS)) if (!own(m.dictionary.MEASUREMENTS, k)) missing.add(`measurement ${k}`);
	assert.deepEqual([...missing], []);
	// A misspelt key in the dictionary would never be used
	for (const k of Object.keys(m.dictionary.LANDMARKS)) assert(m.LANDMARK_LABELS[k], k);
	for (const k of Object.keys(m.dictionary.MEASUREMENTS)) assert(m.MEASUREMENT_LABELS[k], k);
	assert.equal(m.tr('My own finding'), 'My own finding');

	const keep = new Set([...de.values(), ...Object.values(m.dictionary.TEXTS), ...Object.values(m.dictionary.LANDMARKS).flatMap(Object.values), ...Object.values(m.dictionary.MEASUREMENTS).flat()]);
	for (const [, v] of en) english.add(v);
	for (const x of [...Object.values(m.LANDMARK_LABELS), ...Object.values(m.MEASUREMENT_LABELS)]) english.add(x.label).add(x.hint);
	for (const t of templates) for (const d of Object.values(t.measurementDescriptions ?? {})) for (const x of Object.values(d)) english.add(x);
	for (const x of Object.keys(m.dictionary.TEXTS)) english.add(x);
	for (const x of keep) english.delete(x);
	english.delete('');
});

m.language.current = 'en';
const T = m.STANDARD_TEMPLATE;
const { app, page } = await launch();
try {
	const picture = await page.evaluate(() => {
		const c = Object.assign(document.createElement('canvas'), { width: 1500, height: 1750 });
		const x = c.getContext('2d');
		x.fillStyle = '#222';
		x.fillRect(0, 0, 1500, 1750);
		return c.toDataURL('image/jpeg', 0.5).split(',')[1];
	});
	const save = (name, { t = T, move = {}, points = P, freehand = [] } = {}) => {
		const landmarks = Object.fromEntries(Object.entries({ ...points, ...move }).map(([k, p]) => [k, { ...p, placedBy: 'human' }]));
		fs.writeFileSync(f(`${name}.ceph`), m.writeCephFile({
			schemaVersion: 1, analysisId: name, revision: '1', file: f(`${name}.ceph`), source: null, imageWidth: 1500, imageHeight: 1750,
			templateId: t.id, templateName: t.name, definition: structuredClone(t), landmarks, calibrationMm: 25, freehand,
			measurements: m.computeResults(t, landmarks, 25, freehand), notes: '', sourceName: `${name}.jpg`, patientName: 'Demo', fileName: name,
			image: { dataUrl: `data:image/jpeg;base64,${picture}`, name: `${name}.jpg`, mimeType: 'image/jpeg', width: 1500, height: 1750 },
		}));
	};
	const read = (n) => JSON.parse(fs.readFileSync(f(n), 'utf8'));
	/** Everything a user can read or have read out, on the page now. */
	const shownTexts = () => page.evaluate(() => {
		const out = new Set();
		const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
		for (let n = walk.nextNode(); n; n = walk.nextNode()) {
			if (n.nodeType === 3) {
				if (!['SCRIPT', 'STYLE'].includes(n.parentElement.tagName)) out.add(n.textContent.trim());
			} else {
				for (const a of ['title', 'aria-label', 'placeholder', 'alt']) if (n.getAttribute(a)) out.add(n.getAttribute(a).trim());
				if ('value' in n && typeof n.value === 'string' && n.tagName !== 'OPTION' && n.tagName !== 'SELECT') out.add(n.value.trim());
			}
		}
		return [...out].filter(Boolean);
	});
	const WORDS = /\b(the|and|of|is|with|your|this|click|show|hide|add|analysis|line|plane|angle|upper|lower|outside|slightly|clearly|mandible|maxilla)\b/i;
	const FINE = new Set(['English']);
	const leftovers = async (where) => {
		const bad = (await shownTexts()).filter((x) => !FINE.has(x) && (english.has(x) || WORDS.test(x)));
		assert.deepEqual(bad, [], `English on ${where}`);
	};
	const choose = async (name) => {
		await menu(app, name === 'Deutsch' ? 'Settings…' : 'Einstellungen…');
		await page.getByRole('button', { name, exact: true }).click();
	};
	const menuLabels = () => app.evaluate(({ Menu }) => {
		const all = (items) => items.flatMap((i) => (i.type === 'separator' ? [] : [i.label, ...(i.submenu ? all(i.submenu.items) : [])]));
		return all(Menu.getApplicationMenu().items);
	});
	/** The smallest window: German words are longer, nothing may run out of it. */
	const size = (w, h) => app.evaluate(({ BrowserWindow }, s) => BrowserWindow.getAllWindows()[0].setContentSize(...s), [w, h]);
	const small = async (name) => {
		await size(820, 560);
		await page.waitForTimeout(400);
		await snap(page, name);
		const out = await page.evaluate(() => [...document.querySelectorAll('header button, header select')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < 0); }).map((e) => e.textContent.trim()));
		assert.deepEqual(out, [], `outside the window: ${name}`);
		await size(1400, 908);
		await page.waitForTimeout(400);
	};

	// Far from the norms, so that many interpretations are printed
	save('eins', { move: { B: { x: P.B.x - 70, y: P.B.y }, 'OK IS1': { x: P['OK IS1'].x + 40, y: P['OK IS1'].y } }, freehand: [{ id: 'a', name: 'Airway', a: { x: 420, y: 760 }, b: { x: 533, y: 770 } }] });
	save('zwei');
	let before;

	await step('English until chosen otherwise; German at once, the open analysis stays', async () => {
		await openFile(app, f('eins.ceph'));
		await page.getByText('Measurements', { exact: true }).first().waitFor();
		assert((await menuLabels()).includes('Open X-ray…'));
		before = read('eins.ceph');
		await choose('Deutsch');
		await page.getByRole('heading', { name: 'Kephalometrische Vorlagen' }).waitFor();
		await snap(page, 'settings-de');
		await leftovers('Settings');
		assert.equal(await page.evaluate(() => document.documentElement.lang), 'de');
		await page.keyboard.press('Escape');
		await page.getByText('Messwerte', { exact: true }).first().waitFor();
		await page.getByText(/außerhalb der Norm: /).first().waitFor();
		await snap(page, 'tool-de');
		await small('tool-small-de');
		await leftovers('the tool');
	});
	await step('menu bar in German', async () => {
		const labels = await menuLabels();
		for (const l of ['Bearbeiten', 'Darstellung', 'Fenster', 'Hilfe', 'Röntgenbild öffnen…', 'Kopieren', 'Tastenkürzel']) assert(labels.includes(l), l);
		assert.deepEqual(labels.filter((l) => WORDS.test(l) || /^(Undo|Copy|Paste|Quit|Close|File|Edit|View|Window|Help|Save|Open|Select|Minimize|Zoom In)/.test(l)), []);
	});
	await step('points, their descriptions, interpretation texts, outlines and shortcuts', async () => {
		await page.getByRole('button', { name: 'Ganze Beschreibung und alle Punkte' }).or(page.getByRole('button', { name: 'Normale Größe' })).first().click();
		await leftovers('the point bar');
		await snap(page, 'points-de');
		await page.locator('button[title="Umrisse auswählen"]').click();
		await page.getByText('Orbita', { exact: true }).waitFor();
		await leftovers('the outline menu');
		await page.keyboard.press('Escape');
		await page.locator('button[title="Linien auswählen"]').click();
		await page.getByText('Frankfurter Horizontale', { exact: true }).or(page.getByText('S-N-Linie', { exact: true })).first().waitFor();
		await leftovers('the line menu');
		await page.keyboard.press('Escape');
		await menu(app, 'Tastenkürzel');
		await page.getByRole('dialog').waitFor();
		await leftovers('the shortcut list');
		await page.keyboard.press('Escape');
		await page.getByRole('dialog').waitFor({ state: 'detached' });
		await page.getByText('SNB', { exact: true }).first().hover();
		await page.locator('button[title="Interpretationstexte bearbeiten"]').nth(1).click({ force: true });
		await page.getByRole('dialog').waitFor();
		await page.waitForTimeout(400);
		await snap(page, 'texts-de');
		await leftovers('the interpretation texts');
		await page.getByRole('dialog').getByRole('button', { name: 'Speichern', exact: true }).click();
		await page.getByRole('dialog').waitFor({ state: 'detached' });
	});
	await step('Harmony Box and template editor, also while editing', async () => {
		await page.getByRole('button', { name: 'Harmoniebox' }).first().click();
		await leftovers('the Harmony Box');
		await snap(page, 'harmony-de');
		await page.getByRole('button', { name: 'Vorlageneditor' }).first().click();
		await page.getByText('Gespeicherte Vorlagen').waitFor();
		await leftovers('the template editor');
		await page.waitForTimeout(400);
		await snap(page, 'editor-de');
		for (const section of ['Punkte', 'Linien']) {
			const pencils = page.locator('section', { has: page.getByRole('heading', { name: section }) }).locator('button[title="Bearbeiten"]:not([disabled])');
			if (!(await pencils.count())) continue;
			await pencils.first().click();
			await leftovers(`editing ${section}`);
			// Saved without a change: the built-in English text must stay in the file
			await page.getByRole('button', { name: 'Speichern', exact: true }).last().click();
		}
		await page.getByRole('button', { name: 'Schließen', exact: true }).last().click();
		await page.getByText('Gespeicherte Vorlagen').waitFor({ state: 'detached' });
	});
	const tj = (n) => [...fs.readFileSync(f(n), 'latin1').matchAll(/\(((?:\\.|[^\\)])*)\) Tj/g)].map((x) => x[1].replace(/\\(.)/g, '$1'));
	const pages = (n) => fs.readFileSync(f(n), 'latin1').match(/\/Type \/Page\b/g).length;
	const keep = (n) => process.env.SHOTS && fs.copyFileSync(f(n), path.join(process.env.SHOTS, n));
	const report = async (name) => {
		await menu(app, 'Exportieren…');
		await page.getByRole('dialog').waitFor();
		await leftovers('the export dialog');
		const suggested = await page.getByLabel('Dateiname').inputValue();
		const box = page.getByLabel(/Harmoniebox/).last();
		if ((await box.isVisible()) && (await box.isChecked())) await box.click();
		await page.getByLabel('Dateiname').fill(name);
		await page.getByRole('button', { name: 'Exportieren', exact: true }).click();
		await page.getByText(`${name}.pdf exportiert`).first().waitFor({ timeout: 15000 });
		keep(`${name}.pdf`);
		return suggested;
	};
	await step('German report on one page, decimal commas, no English', async () => {
		assert.match(await report('Bericht'), /kephalometrische-analyse$/);
		const text = tj('Bericht.pdf');
		assert.equal(pages('Bericht.pdf'), 1);
		const all = text.join(' ');
		for (const x of ['Kephalometrische Analyse', 'Messwert', 'Interpretation', 'Standard (deutsche Normen)', 'Interinzisalwinkel', 'außerhalb der Norm']) assert(all.includes(x), x);
		assert.deepEqual(text.filter((x) => x !== 'Airway' && (english.has(x) || WORDS.test(x))), []);
		assert.match(all, /\d,\d/);
		assert.deepEqual(text.filter((x) => /\d\.\d/.test(x) && !/\d\d\.\d\d\.\d{4}/.test(x)), []);
	});
	await step('the file is the same in both languages', async () => {
		// Any change makes the app write the file
		await page.getByPlaceholder(/Befunde/).fill('Kontrolle in 6 Monaten');
		await wait('saved', () => read('eins.ceph').dentvault.notes === 'Kontrolle in 6 Monaten');
		const after = read('eins.ceph');
		assert.deepEqual(after.dentvault.measurements, before.dentvault.measurements);
		assert.deepEqual(after.dentvault.definition.points, before.dentvault.definition.points);
		assert.deepEqual(after.dentvault.definition.lines, before.dentvault.definition.lines);
		assert.deepEqual(after.dentvault.definition.measurementDescriptions, before.dentvault.definition.measurementDescriptions);
		assert.equal(after.dentvault.templateName, before.dentvault.templateName);
		assert(!/außerhalb|Schneidez/.test(JSON.stringify(after)));
	});
	await step('every built-in template: German on screen, German report on one page', async () => {
		for (const t of m.BUILTIN_TEMPLATES.slice(1)) {
			save(t.id, { t, move: { Me: { x: P.Me.x, y: P.Me.y + 60 }, Pog: { x: P.Pog.x - 60, y: P.Pog.y } } });
			await openFile(app, f(`${t.id}.ceph`));
			await page.getByText(`${t.id}.ceph`).or(page.getByText(t.id)).first().waitFor();
			await page.waitForTimeout(300);
			await leftovers(t.name);
			await report(`de-${t.id}`);
			const text = tj(`de-${t.id}.pdf`);
			assert.equal(pages(`de-${t.id}.pdf`), 1, t.id);
			assert.deepEqual(text.filter((x) => english.has(x) || WORDS.test(x)), [], t.id);
		}
	});
	await step('comparison, its PDF and the course over time', async () => {
		await openFile(app, f('eins.ceph'));
		await page.waitForTimeout(300);
		await page.getByRole('button', { name: 'Vergleichen' }).click();
		await page.getByRole('button', { name: 'PDF erstellen' }).waitFor();
		await page.getByLabel('Analyse 1').selectOption({ label: await page.getByLabel('Analyse 1').locator('option', { hasText: 'zwei.ceph' }).innerText() });
		await page.getByLabel('Analyse 2').selectOption({ label: await page.getByLabel('Analyse 2').locator('option', { hasText: 'eins.ceph' }).innerText() });
		await page.getByRole('button', { name: /^SNB/ }).first().waitFor();
		await leftovers('the comparison');
		await snap(page, 'compare-de');
		await small('compare-small-de');
		await answer(app, { save: f('Vergleich.pdf') });
		await page.getByRole('button', { name: 'PDF erstellen' }).click();
		await wait('comparison PDF', () => fs.existsSync(f('Vergleich.pdf')));
		await page.getByText('Vergleichs-PDF in').waitFor();
		keep('Vergleich.pdf');
		assert.equal(pages('Vergleich.pdf'), 1);
		const text = tj('Vergleich.pdf');
		assert(text.join(' ').includes('Vergleich kephalometrischer Analysen'));
		assert.deepEqual(text.filter((x) => english.has(x) || WORDS.test(x)), []);
		await page.getByRole('tab', { name: 'Verlauf' }).click();
		await page.getByText('Messwerte im Verlauf').waitFor();
		await leftovers('the course over time');
		await snap(page, 'trend-de');
		await page.keyboard.press('Escape');
	});
	await step('the start screen and a new X-ray', async () => {
		fs.writeFileSync(f('neu.jpg'), Buffer.from(picture, 'base64'));
		await openFile(app, f('neu.jpg'));
		await page.getByLabel('Patientenname').waitFor();
		await leftovers('the patient dialog');
		await page.getByRole('button', { name: 'Weiter', exact: true }).click();
		await page.waitForTimeout(300);
		await leftovers('an empty analysis');
		await snap(page, 'empty-de');
		await page.keyboard.press('Escape');
		await page.keyboard.press('Escape');
		await page.getByRole('heading', { name: 'Röntgenbild öffnen' }).or(page.getByText('Röntgenbild öffnen', { exact: true })).first().waitFor();
		await leftovers('the start screen');
		await snap(page, 'home-de');
		await small('home-small-de');
	});
	await step('remembered after a reload, and back to English', async () => {
		await page.reload();
		await page.getByText('Röntgenbild öffnen').first().waitFor();
		await choose('English');
		await page.getByRole('heading', { name: 'Cephalometric templates' }).waitFor();
		assert((await menuLabels()).includes('Open X-ray…'));
		await page.keyboard.press('Escape');
		await openFile(app, f('eins.ceph'));
		await page.getByText(/outside the norm: /).first().waitFor();
	});
	assert.deepEqual(errors, []);
	console.log('German passed');
} catch (e) {
	await snap(page, 'failed').catch(() => {});
	console.error(e, '\nPage errors:', errors);
	process.exitCode = 1;
} finally {
	await app.close().catch(() => {});
	fs.rmSync(tmp, { recursive: true, force: true });
}
