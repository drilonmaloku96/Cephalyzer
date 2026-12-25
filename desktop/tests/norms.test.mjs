/** Built-in templates and the measurement formulas, on constructed heads with known answers (no app needed). */
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { outputFiles } = await build({
	stdin: {
		contents: `export * from '$lib/services/ceph/builtin-templates'; export * from '$lib/services/ceph/analysis'; export * from '$lib/services/ceph/engine'; export { MEASUREMENT_LABELS, LANDMARK_LABELS, DESCRIPTIONS } from '$lib/services/ceph/standard-template';`,
		resolveDir: root,
	},
	alias: { $lib: path.join(root, 'src/lib') },
	bundle: true,
	write: false,
	format: 'esm',
});
const m = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`);

const step = (name, fn) => (fn(), console.log(`✓ ${name}`));
const near = (a, b, what, tol = 0.11) => assert(a !== null && a !== undefined && Math.abs(a - b) <= tol, `${what}: ${a}, expected ${b}`);
const rad = (d) => (d * Math.PI) / 180;
/** From a point: `deg` clockwise from straight ahead (0 = anterior, 90 = down), patient facing right. */
const go = (p, deg, len) => ({ x: p.x + len * Math.cos(rad(deg)), y: p.y + len * Math.sin(rad(deg)) });
const cross = (a, da, b, db) => {
	const [u, v] = [go({ x: 0, y: 0 }, da, 1), go({ x: 0, y: 0 }, db, 1)];
	const t = ((b.x - a.x) * v.y - (b.y - a.y) * v.x) / (u.x * v.y - u.y * v.x);
	return go(a, da, t);
};

// 10 px = 1 mm; Frankfort horizontal = image horizontal; S-N rises 7° to the front.
const N = { x: 1000, y: 300 };
const S = go(N, 180 - 7, 700);
const P = { N, S, Po: { x: 200, y: 600 }, Or: { x: 900, y: 600 } };
P.A = go(N, 90 + 1, 580); // N-A 1° behind the vertical → SNA 82
P.B = go(N, 90 + 3, 950); // SNB 80
P.Pog = go(N, 90 + 2, 1100); // SNPg 81, facial angle 88
P.D = go(N, 90 + 7, 1100); // SND 76
P.Me = go(P.Pog, 130, 120);
P.Gn = go(P.Pog, 110, 70);
P.T2 = go(P.Me, 180 + 25, 600); // mandibular plane 25° to Frankfort, 32° to S-N
P.Ar = { x: S.x - 130, y: S.y + 330 };
P.T1 = go(P.Ar, 95, 300);
P.Ba = go(N, 180 - 27, 1080);
P.Spa = { x: 1010, y: 800 };
P.Spp = go(P.Spa, 180 + 1.5, 520); // palatal plane 8.5° to S-N
P.IP1 = { x: 50, y: 100 };
P.IP2 = { x: 50, y: 350 };
P['LM Cusp'] = go({ x: 1000, y: 1100 }, 180 + 9, 330); // occlusal plane 9° to Frankfort
P['UK IS1'] = { x: 1000, y: 1100 };
P['UK AP1'] = go(P['UK IS1'], 25 + 95, 220); // 95° to the mandibular plane
const ocp = 9;
P['OK IS1'] = go(go(P['UK IS1'], ocp, 30), ocp + 90, 25); // overjet 3, overbite 2.5
P['OK Ap1'] = go(P['OK IS1'], 180 + 70, 230); // 110° to Frankfort
P.Prn = { x: 1200, y: 800 };
P["Pog'"] = { x: 1080, y: 1400 };
P.Ls = go(P["Pog'"], 180 + 93 + 9, 330); // H line 9° to N-B
P["N'"] = { x: 1050, y: 300 };
P.Sn = { x: 1090, y: 880 };
P["G'"] = { x: 1060, y: 200 };
P.Li = { x: 1100, y: 1180 };
P.Infralabiale = { x: 1050, y: 1280 };
P.Co = { x: P.Ar.x + 20, y: P.Ar.y - 100 };
P.Pt = { x: 480, y: 650 };
P.Xi = { x: 420, y: 1000 };
P.Pm = go(P.Xi, 40, 500);
P.DC = go(P.Xi, 180 + 40 + 26, 300); // mandibular arc 26°

const variants = {
	'facing right': (p) => p,
	'facing left': (p) => ({ x: 1500 - p.x, y: p.y }),
	'head tilted 12°': (p) => ({ x: p.x * Math.cos(rad(12)) - p.y * Math.sin(rad(12)) + 500, y: p.x * Math.sin(rad(12)) + p.y * Math.cos(rad(12)) }),
};
const measure = (turn, t = m.CATALOG, mm = 25) =>
	Object.fromEntries(m.computeResults(t, Object.fromEntries(Object.entries(P).map(([k, p]) => [k, turn(p)])), mm, []).map((r) => [r.key, r]));

const Go = cross(P.Ar, 95, P.Me, 25);
const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) / 10;
const Sp = cross(P.Spa, 1.5, N, (Math.atan2(P.Me.y - N.y, P.Me.x - N.x) * 180) / Math.PI);
const lineX = (a, b, y) => a.x + ((b.x - a.x) * (y - a.y)) / (b.y - a.y);
const ahead = (p, a, b) => ((p.x - lineX(a, b, p.y)) / 10) * Math.abs(Math.cos(Math.atan2(b.x - a.x, b.y - a.y)));
const dirDeg = (a, b) => (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
const inner = (a, v, b) => {
	const x = Math.abs(dirDeg(v, a) - dirDeg(v, b));
	return x > 180 ? 360 - x : x;
};
const expected = {
	SNA: 82, SNB: 80, ANB: 2, SNPg: 81, SND: 76, 'ML-NSL': 32, 'NL-NSL': 8.5, 'ML-NL': 23.5,
	NSBa: inner(N, S, P.Ba), Interinzisalwinkel: 130, '1er-NA': 21, '1er-NB': 27,
	'1er-NA (mm)': ahead(P['OK IS1'], N, P.A), '1er-NB (mm)': ahead(P['UK IS1'], N, P.B), 'Kinngrübchen-NB (mm)': ahead(P.Pog, N, P.B),
	Wits: ((P.A.x - P.B.x) * Math.cos(rad(ocp)) + (P.A.y - P.B.y) * Math.sin(rad(ocp))) / 10,
	Nasolabialwinkel: inner(P.Prn, P.Sn, P.Ls),
	'H-NB': 9, 'Ar-Go-Me': 110, 'GoGn-SN': dirDeg(Go, P.Gn) + 7, 'OcP-SN': 16,
	'FH-NPog': 88, FMA: 25, 'L1-ML': 95, FMIA: 60, 'OcP-FH': 9, 'L1-OcP': 21, 'U1-FH': 110, 'U1-NL': 111.5,
	'Y-Axis': dirDeg(S, P.Gn), 'N-A-Pog': dirDeg(P.A, P.Pog) - 91, 'AB-NPog': 92 - dirDeg(P.A, P.B),
	'Overjet (mm)': 3, 'Overbite (mm)': 2.5,
	'A-NPerp (mm)': (P.A.x - N.x) / 10, 'Pog-NPerp (mm)': (P.Pog.x - N.x) / 10, 'U1-AVert (mm)': (P['OK IS1'].x - P.A.x) / 10,
	'Co-A (mm)': d(P.Co, P.A), 'Co-Gn (mm)': d(P.Co, P.Gn), 'CoGn-CoA (mm)': d(P.Co, P.Gn) - d(P.Co, P.A), 'Spa-Me (mm)': d(P.Spa, P.Me),
	'Convexity (mm)': ahead(P.A, N, P.Pog), 'U1-APog (mm)': ahead(P['OK IS1'], P.A, P.Pog), 'L1-APog (mm)': ahead(P['UK IS1'], P.A, P.Pog),
	'L1-APog': 120 - dirDeg(P.A, P.Pog), 'Li-ELine (mm)': ahead(P.Li, P.Prn, P["Pog'"]),
	'Holdaway (mm)': ahead(P['UK IS1'], N, P.B) - ahead(P.Pog, N, P.B),
	'DC-Xi-Pm': 26, 'N-Sp:Sp-Me (%)': (100 * d(N, Sp)) / d(Sp, P.Me), 'S-Go:N-Me (%)': (100 * d(S, Go)) / d(N, P.Me),
};

step('formulas give the constructed values, whichever way the head faces or tilts', () => {
	for (const [what, turn] of Object.entries(variants)) {
		const r = measure(turn);
		for (const [k, v] of Object.entries(expected)) near(r[k]?.value, v, `${k} (${what})`);
		near(r['Björk sum'].value, r['N-S-Ar'].value + r['S-Ar-Go'].value + r['Ar-Go-Me'].value, 'sum', 0.16);
		near(r['Ar-Go-N'].value + r['N-Go-Me'].value, r['Ar-Go-Me'].value, 'gonial parts', 0.16);
		const cGn = cross(N, 92, P.Me, 25);
		near(r['Facial axis'].value, Math.abs(dirDeg(N, P.Ba) - dirDeg(P.Pt, cGn)), `facial axis (${what})`, 0.2);
	}
});

step('retroclined incisors and reversed planes come out negative', () => {
	const Q = {
		...P,
		'OK Ap1': go(P['OK IS1'], 180 + 91 + 20, 230), // 20° behind N-A
		'UK AP1': go(P['UK IS1'], 93 - 15, 220), // 15° behind N-B
		Spp: go(P.Spa, 180 - 12, 520), // palatal plane rises 5° more than S-N
		T2: go(P.Me, 180 - 20, 600), // mandibular plane rises 13° more than S-N
		Ls: go(P["Pog'"], dirDeg(P["Pog'"], P["N'"]) - 6, 330), // lip 6° behind N'-Pog'
	};
	for (const [what, turn] of Object.entries(variants)) {
		const pts = Object.fromEntries(Object.entries(Q).map(([k, p]) => [k, turn(p)]));
		const r = Object.fromEntries(m.computeResults(m.CATALOG, pts, 25, []).map((x) => [x.key, x.value]));
		const want = { '1er-NA': -20, '1er-NB': -15, 'NL-NSL': -5, 'ML-NSL': -13, 'ML-NL': -8, 'H-Winkel': -6, Interinzisalwinkel: 213 };
		for (const [k, v] of Object.entries(want)) near(r[k], v, `${k} (${what})`);
	}
});

step('lengths need the ruler, ratios do not', () => {
	const r = measure((p) => p, m.CATALOG, null);
	assert.equal(r['Overjet (mm)'].value, null);
	assert.equal(r['S-Go:N-Me (%)'].unit, 'percent');
	near(r['S-Go:N-Me (%)'].value, expected['S-Go:N-Me (%)'], 'ratio');
});

step('Standard template = the German norms', () => {
	const t = m.BUILTIN_TEMPLATES[0];
	assert.equal(t.id, 'standard-cephalometric');
	const mean = Object.fromEntries(Object.entries(t.analysisStandards).map(([k, v]) => [k, v.value]));
	const sheet = {
		SNA: 82, SNB: 80, ANB: 2, SNPg: 82, NSBa: 130, 'Ar-Go-Me': 126, 'ML-NSL': 32, 'NL-NSL': 8.5, 'ML-NL': 23.5, 'H-NB': 9.2,
		Nasolabialwinkel: 102, Wits: 0.5, Interinzisalwinkel: 131, '1er-NA': 22, '1er-NB': 25, '1er-NA (mm)': 4, '1er-NB (mm)': 4,
		'Kinngrübchen-NB (mm)': 4, 'N-Sp:Sp-Me (%)': 79, 'S-Go:N-Me (%)': 63.5,
	};
	for (const [k, v] of Object.entries(sheet)) assert.equal(mean[k], v, k);
});

step('German textbook norms = the textbook table, mean and SD', () => {
	const table = {
		SNA: [82, 3], SNB: [80, 3], ANB: [2, 2], NSBa: [130, 6], 'NL-NSL': [8.5, 3], 'ML-NSL': [32, 6], 'ML-NL': [23.5, 3],
		'N-Sp:Sp-Me (%)': [79, 5], 'Ar-Go-Me': [126, 10], Interinzisalwinkel: [131, 6], 'U1-NL': [112.5, 3], '1er-NA': [22, 3],
		'L1-ML': [90, 3], '1er-NB': [25, 3], '1er-NA (mm)': [4, 2], '1er-NB (mm)': [4, 2], 'Kinngrübchen-NB (mm)': [4, 2],
		'Holdaway (mm)': [0, 2], 'Overjet (mm)': [2, 2], 'Overbite (mm)': [2, 2],
	};
	const t = m.BUILTIN_TEMPLATES.find((x) => x.id === 'german-textbook');
	assert.deepEqual(Object.fromEntries(Object.entries(t.analysisStandards).map(([k, v]) => [k, [v.value, v.deviation]])), table);
});

step('every built-in template is complete and measurable', () => {
	assert.equal(new Set(m.BUILTIN_TEMPLATES.map((t) => t.id)).size, m.BUILTIN_TEMPLATES.length);
	for (const t of m.BUILTIN_TEMPLATES) {
		const names = new Set(t.points.map((p) => p.name));
		for (const l of t.lines) for (const n of l.pointNames) assert(names.has(n), `${t.id}: ${l.name} needs ${n}`);
		const r = measure((p) => p, t);
		// Only the template's own landmarks
		const own = Object.fromEntries(Object.entries(P).filter(([n]) => names.has(n)));
		for (const x of m.computeResults(t, own, 25, [])) {
			assert.notEqual(x.value, null, `${t.id}: ${x.key}`);
			assert.equal(x.value, r[x.key].value);
			assert(x.norm !== null && x.sd > 0, `${t.id}: norm of ${x.key}`);
			assert(m.MEASUREMENT_LABELS[x.key], `label of ${x.key}`);
			if (m.EXTRA_MEASUREMENTS[x.key]) assert(m.DESCRIPTIONS[x.key], `texts of ${x.key}`);
			assert(m.highlightGeometry(t, x.key, own)?.segments.length, `construction of ${x.key}`);
		}
		for (const p of t.points) assert(m.LANDMARK_LABELS[p.name], `label of ${p.name}`);
	}
});
console.log('Norms passed');
