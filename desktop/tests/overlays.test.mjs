/** The anatomical outlines on constructed heads: exact at the landmarks, same shape whichever way the head faces, teeth in proportion. */
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { P, go } from './head.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { outputFiles } = await build({ entryPoints: [path.join(root, 'src/lib/services/ceph/overlays.ts')], bundle: true, write: false, format: 'esm' });
const m = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`);

const head = { ...P, Go: go(P.T2, 180 + 25, 180), Pm: { x: 985, y: 1300 } };
const draw = (pts) => m.buildOverlays(new Map(Object.entries(pts)));
/** End points of every curve piece of one outline. */
const nodes = (paths, key, kind = 'line') =>
	paths.filter((p) => p.key === key && p.kind === kind).flatMap((p) =>
		p.d.split(/(?=[MLC])/).map((s) => (s.match(/-?[\d.]+/g) ?? []).map(Number)).filter((n) => n.length >= 2).map((n) => ({ x: n.at(-2), y: n.at(-1) })));
const near = (list, p) => Math.min(...list.map((q) => Math.hypot(q.x - p.x, q.y - p.y)));

const all = draw(head);
assert.deepEqual([...new Set(all.map((p) => p.key))].sort(), [...m.OVERLAY_KEYS].sort(), 'every outline is drawn');
assert.ok(all.every((p) => p.d.startsWith('M ') && !/NaN|Infinity|undefined/.test(p.d)), 'valid paths');
const through = {
	mandible: ['Ar', 'Co', 'T1', 'T2', 'Me', 'Gn', 'Pog', 'Pm', 'B'], nasalFloor: ['Spa', 'Spp', 'A'], cranialBase: ['Ba'], nasalBone: ['N'], orbit: ['Or'],
	pterygoid: ['Pt'], earCanal: ['Po'], upperIncisor: ['OK IS1', 'OK Ap1'], lowerIncisor: ['UK IS1', 'UK AP1'], lowerMolar: ['LM Cusp'],
};
for (const [key, names] of Object.entries(through)) for (const n of names) assert.ok(near(nodes(all, key), head[n]) < 0.02, `${key} runs through ${n}`);
console.log('✓ outlines run exactly through the landmarks');

const flip = (p) => ({ x: 1500 - p.x, y: p.y });
const mirrored = draw(Object.fromEntries(Object.entries(head).map(([n, p]) => [n, flip(p)])));
for (const key of m.OVERLAY_KEYS) {
	const there = nodes(mirrored, key);
	for (const p of nodes(all, key)) assert.ok(near(there, flip(p)) < 0.05, `${key} is the same facing left`);
}
console.log('✓ same outlines when the head faces left');

/** Greatest width across the tooth's axis. */
const width = (deg) => {
	const e = head['OK IS1'];
	const list = nodes(draw({ ...head, 'OK Ap1': go(e, deg, 230) }), 'upperIncisor');
	const d = go({ x: 0, y: 0 }, deg, 1);
	const off = list.map((p) => (p.x - e.x) * -d.y + (p.y - e.y) * d.x);
	return Math.max(...off) - Math.min(...off);
};
for (const deg of [230, 250, 270, 290]) assert.ok(Math.abs(width(deg) - width(250)) < 0.1 && width(deg) > 55 && width(deg) < 75, `tooth thickness at ${deg}°`);
console.log('✓ teeth keep their thickness at every angle');

const { Pm, ...noPm } = head;
assert.deepEqual(draw({ ...head, Pm: { x: 700, y: 1300 } }), draw(noPm), 'a misplaced Pm is ignored');
assert.deepEqual([...new Set(draw({ S: head.S, Ba: head.Ba }).map((p) => p.key))], ['cranialBase']);
assert.deepEqual(draw({}), []);
assert.ok(draw(Object.fromEntries(Object.keys(head).map((n) => [n, { x: 5, y: 5 }]))).every((p) => !/NaN|Infinity/.test(p.d)), 'points on one spot');
console.log('✓ missing and misplaced points are handled');
