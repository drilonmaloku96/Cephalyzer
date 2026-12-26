/**
 * Anatomical overlays — a drawn lateral tracing (cranial base, jaws, orbit, teeth …) fitted
 * to the placed landmarks. All output is in natural-image pixels, the landmarks' own frame.
 *
 * How it works (Dec 2026; replaced classic Cephalyzer's stretched SVG drawings):
 * - One reference head (`REF`, `SHAPES`) is drawn in millimetres: sella at 0/0, facing right,
 *   Frankfort horizontal level. Outlines are lists of nodes; a node given as a landmark NAME is
 *   that landmark, so the finished line passes exactly through it.
 * - Bones: the reference is laid over the patient's landmarks (position, size, rotation), then
 *   what is left over at each landmark is spread smoothly over its surroundings (`fitTo`).
 *   Every further landmark placed (T1, T2, Gn, Pm, Co, N …) makes the outline follow better.
 * - Teeth keep their proportions: only moved, turned and scaled as a whole. The alveolar
 *   process of both jaws ends at the neck of the placed incisor.
 * - Between landmarks the shape is typical anatomy, not traced from the film. Nothing is drawn
 *   that has no landmark of its own (no upper molar, no mandibular canal).
 */
import { distance, smoothPath, type XY } from './geometry';

export type CephOverlayKey =
	| 'nasalFloor'
	| 'cranialBase'
	| 'mandible'
	| 'upperIncisor'
	| 'lowerIncisor'
	| 'lowerMolar'
	| 'nasalBone'
	| 'orbit'
	| 'pterygoid'
	| 'earCanal';

/** Menu order, top of the head to the teeth. */
export const OVERLAY_KEYS: CephOverlayKey[] = [
	'nasalBone', 'orbit', 'cranialBase', 'earCanal', 'pterygoid', 'nasalFloor', 'mandible', 'upperIncisor', 'lowerIncisor', 'lowerMolar',
];

/** Landmarks each outline needs; others are used when placed (`SHAPES[key].also`). */
export const OVERLAY_REQUIRES: Record<CephOverlayKey, string[]> = {
	nasalFloor: ['Spp', 'Spa', 'A'],
	cranialBase: ['S', 'Ba'],
	mandible: ['Ar', 'Go', 'Me', 'Pog'],
	upperIncisor: ['OK Ap1', 'OK IS1'],
	lowerIncisor: ['UK IS1', 'UK AP1'],
	lowerMolar: ['LM Cusp', 'UK IS1', 'UK AP1'],
	nasalBone: ['N', 'S'],
	orbit: ['Or', 'N', 'S'],
	pterygoid: ['Pt', 'S', 'N'],
	earCanal: ['Po', 'S', 'N'],
};

/** `area` = light tint without a line, `line` = outline, `detail` = thin inner line. */
export type CephOverlayKind = 'area' | 'line' | 'detail';

export interface CephOverlayPath {
	key: CephOverlayKey;
	kind: CephOverlayKind;
	/** SVG path data in image px. */
	d: string;
}

const TEETH = new Set<CephOverlayKey>(['upperIncisor', 'lowerIncisor', 'lowerMolar']);
export const isToothOverlay = (key: CephOverlayKey) => TEETH.has(key);
const BONE_RGB = '125, 211, 252';
const TOOTH_RGB = '253, 230, 138';

/** Dark edge under every outline, so it stays readable on bright bone. */
export const OVERLAY_HALO = 'rgba(0, 0, 0, 0.45)';

/** Colour and width (screen px; the PDF scales it) of one path — screen, PDF and `.ceph` use this. */
export function overlayStyle(p: Pick<CephOverlayPath, 'key' | 'kind'>): { stroke: string | null; fill: string | null; width: number; halo: number } {
	const tooth = TEETH.has(p.key);
	const rgb = tooth ? TOOTH_RGB : BONE_RGB;
	if (p.kind === 'area') return { stroke: null, fill: `rgba(${rgb}, ${tooth ? 0.2 : 0.08})`, width: 0, halo: 0 };
	if (p.kind === 'detail') return { stroke: `rgba(${rgb}, 0.6)`, fill: null, width: 0.9, halo: 0 };
	return { stroke: `rgba(${rgb}, 0.95)`, fill: null, width: 1.7, halo: 3.6 };
}

// ── Reference head (mm, sella = 0/0, facing right, y down) ──────────────────

type Node = string | [number, number];

const REF: Record<string, [number, number]> = {
	S: [0, 0],
	N: [69.5, -8.5],
	Ba: [-24.5, 37.7],
	Po: [-22, 20],
	Or: [57, 20],
	Pt: [17, 21],
	Spa: [73, 45],
	Spp: [22, 44],
	A: [68.5, 49.5],
	B: [64.5, 86.5],
	Pm: [64, 92.5],
	Pog: [65.7, 101],
	Gn: [62, 105.2],
	Me: [53.6, 106.7],
	T2: [8, 85.5],
	Go: [-8, 78],
	T1: [-9.6, 68],
	Ar: [-15.3, 31.5],
	Co: [-14, 22],
	// Necks of the incisors where the alveolar bone ends (from the placed tooth, see `crests`)
	'U1 labial': [74.9, 61.9],
	'U1 palatal': [68.9, 64.1],
	'L1 labial': [69.8, 80.9],
	'L1 lingual': [65.1, 78.2],
};

interface Shape {
	/** Landmarks used for the fit when placed, besides the required ones. */
	also?: string[];
	parts: { kind: CephOverlayKind; closed?: boolean; /** Smooth runs; they meet in a corner. */ runs: Node[][] }[];
}

const PALATE: Node[][] = [
	['Spp', [30, 43.3], [42, 42.8], [54, 43], [64, 43.8], 'Spa'],
	['Spa', [70.4, 46.9], 'A', [69.4, 53.5], [71.6, 57.6], 'U1 labial'],
];
const PALATE_ORAL: Node[] = ['U1 palatal', [66.2, 60], [62, 55.2], [55, 51.2], [45, 49], [34, 47.8], [26.5, 46.3], 'Spp'];

const CHIN: Node[] = ['L1 labial', [66.2, 83.4], 'B', 'Pm', 'Pog', 'Gn', 'Me'];
const JAW_BORDER: Node[] = [
	'Me', [46, 103], [36, 97.4], [25, 91.6], [16, 88.2], 'T2', [1.6, 81.7], [-3.8, 78.2], [-7.6, 73.8], 'T1', [-10.1, 58], [-11.1, 49], [-13, 40],
	'Ar', [-15.7, 26.5], 'Co', [-10.2, 18.6], [-6, 20.6], [-5.2, 25], [-6.4, 30.5],
	[-3.4, 36.6], [2.4, 39.2], [8.2, 37], [12.2, 32], [16, 28.6], [18.3, 31.5], [17.4, 39], [16, 47.5], [17.6, 56.5], [22, 64], [28.5, 69.8],
];
const SYMPHYSIS: Node[] = ['L1 lingual', [61.2, 83.8], [56, 91], [52, 97], [50.4, 101.6], [51, 104.6], 'Me'];
const CREST: Node[] = [[28.5, 69.8], [35, 73.6], [44, 76.2], [55, 77.6], 'L1 lingual'];

const SHAPES: Partial<Record<CephOverlayKey, Shape>> = {
	nasalFloor: {
		also: ['U1 labial', 'U1 palatal'],
		parts: [
			{ kind: 'area', closed: true, runs: [...PALATE, PALATE_ORAL] },
			{ kind: 'line', runs: PALATE },
			{ kind: 'line', runs: [PALATE_ORAL] },
		],
	},
	mandible: {
		also: ['B', 'Pm', 'Gn', 'T1', 'T2', 'Co', 'L1 labial', 'L1 lingual'],
		parts: [
			{ kind: 'area', closed: true, runs: [CHIN, JAW_BORDER, CREST] },
			{ kind: 'line', runs: [[...CHIN, ...JAW_BORDER.slice(1)]] },
			{ kind: 'line', runs: [SYMPHYSIS] },
			{ kind: 'detail', runs: [CREST] },
		],
	},
	cranialBase: {
		also: ['N'],
		parts: [
			{
				kind: 'line',
				runs: [[
					[68.5, -25], [66.2, -20], [61.5, -15.4], [52, -12.6], [40, -11], [28, -10.2], [17, -9], [10.8, -7.8], [6.8, -5.8], [5.9, -2.6],
					[5.2, 1.6], [2.2, 4.8], [-1.8, 5], [-4.9, 2.4], [-5.8, -1.4], [-5.4, -5], [-7, -6.8], [-9, -4.6], [-10.6, 1.5], [-14, 11], [-18.4, 23], [-22.6, 33.4], 'Ba',
				]],
			},
			{ kind: 'line', runs: [['Ba', [-20.6, 36.2], [-15.8, 28.4], [-10.4, 20], [-4.4, 14.6], [3, 12.4]]] },
		],
	},
	nasalBone: {
		also: ['Or'],
		parts: [
			{ kind: 'area', closed: true, runs: [['N', [71.6, -3], [74.8, 3.4], [78.6, 10.6]], [[78.6, 10.6], [75.6, 9.4], [70.8, 3], [67.4, -2.6], [65.4, -7]], [[65.4, -7], 'N']] },
			{ kind: 'line', runs: [[[72.4, -31], [73, -24.5], [71.9, -17], 'N', [71.6, -3], [74.8, 3.4], [78.6, 10.6]], [[78.6, 10.6], [75.6, 9.4], [70.8, 3], [67.4, -2.6], [65.4, -7]]] },
			{ kind: 'detail', runs: [[[65.4, -7], 'N']] },
		],
	},
	orbit: { parts: [{ kind: 'line', runs: [[[65.5, -5], [60, -5.2], [54.4, -1.8], [50.8, 4.4], [50.2, 11.4], [52.4, 17.2], 'Or', [61.8, 18.4], [65, 15.4]]] }] },
	pterygoid: {
		also: ['Spp'],
		parts: (['area', 'line'] as const).map((kind) => ({
			kind,
			closed: true,
			runs: [[[21.2, 42.2], [19.8, 36], [17.9, 29], [16.6, 24.4], 'Pt', [19.6, 18.6], [22.8, 19.8], [24.2, 24.6], [23.4, 31], [22, 37], [21.2, 42.2]]],
		})),
	},
	earCanal: { parts: [{ kind: 'line', closed: true, runs: [['Po', [-18.9, 21.4], [-17.7, 24.6], [-19, 27.8], [-22, 29], [-25, 27.6], [-26.2, 24.4], [-25, 21.3], 'Po']] }] },
};

// ── Fitting ─────────────────────────────────────────────────────────────────

type Warp = (p: XY) => XY;
const xy = (p: [number, number]): XY => ({ x: p[0], y: p[1] });

/** 1 = faces right, −1 = left; from every front/back pair placed. */
function facing(at: (n: string) => XY | undefined): 1 | -1 {
	let votes = 0;
	for (const [front, back] of [['N', 'S'], ['Spa', 'Spp'], ['Pog', 'Go'], ['Me', 'Ar'], ['A', 'S'], ['UK IS1', 'LM Cusp'], ['Or', 'Po']]) {
		const [f, b] = [at(front), at(back)];
		if (f && b) votes += Math.sign(f.x - b.x);
	}
	return votes < 0 ? -1 : 1;
}

/** Solves M·x = r for two right-hand sides (Gauss with pivoting); null when singular. */
function solve(m: number[][], r: [number, number][]): [number, number][] | null {
	const n = m.length;
	const a = m.map((row, i) => [...row, ...r[i]]);
	for (let c = 0; c < n; c++) {
		let p = c;
		for (let i = c + 1; i < n; i++) if (Math.abs(a[i][c]) > Math.abs(a[p][c])) p = i;
		if (Math.abs(a[p][c]) < 1e-9) return null;
		[a[c], a[p]] = [a[p], a[c]];
		for (let i = 0; i < n; i++) {
			if (i === c) continue;
			const f = a[i][c] / a[c][c];
			for (let j = c; j < n + 2; j++) a[i][j] -= f * a[c][j];
		}
	}
	return a.map((row, i) => [row[n] / row[i], row[n + 1] / row[i]]);
}

/** Reference mm around a landmark within which its correction is rounded off. */
const SOFTNESS = 3;

/**
 * Best position / size / rotation of the reference over the landmarks, plus a correction that
 * is exact at every landmark and fades between them. The kernel grows with plain distance, not
 * its square: neighbouring landmarks that disagree (Pog, Gn, Me) can't make the line swing out.
 */
function fitTo(pairs: { ref: XY; to: XY }[], face: 1 | -1): Warp | null {
	const n = pairs.length;
	if (n < 2) return null;
	const ref = pairs.map((p) => ({ x: p.ref.x * face, y: p.ref.y }));
	const mean = (ps: XY[]): XY => ({ x: ps.reduce((s, p) => s + p.x, 0) / n, y: ps.reduce((s, p) => s + p.y, 0) / n });
	const c = mean(ref);
	const d = mean(pairs.map((p) => p.to));
	let [re, im, size] = [0, 0, 0];
	pairs.forEach(({ to }, i) => {
		const [ux, uy, vx, vy] = [ref[i].x - c.x, ref[i].y - c.y, to.x - d.x, to.y - d.y];
		re += ux * vx + uy * vy;
		im += ux * vy - uy * vx;
		size += ux * ux + uy * uy;
	});
	if (size < 1e-6 || Math.hypot(re, im) < 1e-6) return null;
	const [a, b] = [re / size, im / size];
	const base: Warp = (p) => {
		const [x, y] = [p.x * face - c.x, p.y - c.y];
		return { x: d.x + a * x - b * y, y: d.y + b * x + a * y };
	};
	const k = (p: XY, q: XY) => Math.sqrt(distance(p, q) ** 2 + SOFTNESS ** 2);
	const src = pairs.map((p) => p.ref);
	const w = solve(
		[...src.map((p) => [...src.map((q) => k(p, q)), 1]), [...src.map(() => 1), 0]],
		[...pairs.map((p): [number, number] => [p.to.x - base(p.ref).x, p.to.y - base(p.ref).y]), [0, 0]],
	);
	if (!w) return base;
	return (p) => {
		const q = base(p);
		let [dx, dy] = w[n];
		src.forEach((s, i) => {
			const v = k(p, s);
			dx += w[i][0] * v;
			dy += w[i][1] * v;
		});
		return { x: q.x + dx, y: q.y + dy };
	};
}

const round = (d: string) => d.replace(/-?\d+\.\d+(e-?\d+)?/g, (v) => String(Math.round(parseFloat(v) * 100) / 100));

/** Smooth runs joined in corners; every run after the first continues where the pen is. */
function outline(runs: XY[][], closed = false): string {
	// A single smooth ring: borrow neighbours across the seam, so it has no corner there
	if (closed && runs.length === 1 && runs[0].length > 3) {
		const r = runs[0].slice(0, -1);
		const segs = smoothPath([r[r.length - 2], r[r.length - 1], ...r, r[0], r[1]]).split(' C ').slice(1);
		return round(`M ${r[0].x} ${r[0].y} C ${segs.slice(2, 2 + r.length).join(' C ')} Z`);
	}
	let d = '';
	runs.forEach((r, i) => {
		const path = smoothPath(r);
		d += i ? ` L ${path.slice(2)}` : path;
	});
	return round(closed ? `${d} Z` : d);
}

// ── Teeth ───────────────────────────────────────────────────────────────────
// Incisors: [labial(+) / lingual(−) offset, distance from the incisal edge] in mm; the edge is
// 0/0 and the apex 0/length. Drawn at natural proportions and scaled by the placed length.

interface Incisor {
	length: number;
	labial: [number, number][];
	lingual: [number, number][];
	/** Neck: index of the enamel–cementum node on both sides. */
	neck: [number, number];
	pulp: [number, number][];
}

const UPPER_INCISOR: Incisor = {
	length: 23.5,
	labial: [[0.6, 0.3], [1.6, 2.6], [2.65, 5.6], [3.25, 8.4], [3.3, 11], [3.05, 14], [2.4, 18], [1.4, 21.4], [0.55, 23.1]],
	lingual: [[-0.5, 0.4], [-0.95, 2.6], [-1.65, 5], [-2.55, 7.3], [-3.15, 9.4], [-3.2, 11.6], [-2.95, 14.4], [-2.35, 18], [-1.4, 21.4], [-0.55, 23.1]],
	neck: [4, 4],
	pulp: [[0.15, 4.6], [0.75, 8], [0.75, 11.5], [0.45, 17], [0.1, 22], [-0.15, 22], [-0.4, 17], [-0.6, 11.5], [-0.45, 8], [0.15, 4.6]],
};
const LOWER_INCISOR: Incisor = {
	length: 21,
	labial: [[0.5, 0.3], [1.3, 2.4], [2.15, 4.9], [2.7, 7.4], [2.85, 9.6], [2.7, 12.5], [2.15, 16.2], [1.25, 19.2], [0.5, 20.65]],
	lingual: [[-0.45, 0.35], [-0.85, 2.3], [-1.45, 4.3], [-2.2, 6.4], [-2.7, 8.3], [-2.85, 10.2], [-2.7, 12.8], [-2.15, 16.2], [-1.25, 19.2], [-0.5, 20.65]],
	neck: [4, 4],
	pulp: [[0.1, 4.4], [0.6, 7.4], [0.6, 10.5], [0.35, 15.5], [0.1, 19.6], [-0.15, 19.6], [-0.4, 15.5], [-0.6, 10.5], [-0.45, 7.4], [0.1, 4.4]],
};

/** Tooth mm → image px: along edge → apex, labial towards the face. */
function toothFrame(edge: XY, apex: XY, length: number, face: 1 | -1, upper: boolean): Warp | null {
	const len = distance(edge, apex);
	if (len < 1e-6) return null;
	const s = len / length;
	const u = { x: (apex.x - edge.x) / len, y: (apex.y - edge.y) / len };
	const side = upper ? face : -face;
	const v = { x: -u.y * side, y: u.x * side };
	return (p) => ({ x: edge.x + s * (p.x * v.x + p.y * u.x), y: edge.y + s * (p.x * v.y + p.y * u.y) });
}

function incisorPaths(key: CephOverlayKey, tooth: Incisor, at: Warp): CephOverlayPath[] {
	const map = (ps: [number, number][]) => ps.map((p) => at(xy(p)));
	const ring = map([[0, 0], ...tooth.labial, [0, tooth.length], ...[...tooth.lingual].reverse(), [0, 0]]);
	const [l, r] = [tooth.labial[tooth.neck[0]], tooth.lingual[tooth.neck[1]]];
	const body = outline([ring], true);
	return [
		{ key, kind: 'area', d: body },
		{ key, kind: 'line', d: body },
		{ key, kind: 'detail', d: outline([map([l, [(l[0] + r[0]) / 2, (l[1] + r[1]) / 2 - 1.5], r])]) },
		{ key, kind: 'detail', d: outline([map(tooth.pulp)], true) },
	];
}

/** Lower first molar seen from the cheek: [mesial(+), distance below the mesial cusp tip] in mm. */
const MOLAR: [number, number][] = [
	[0, 0], [1.7, 1.1], [2.7, 3.4], [2, 6.9], [1.7, 11], [0.5, 16], [-1.1, 19.6], [-2.4, 19.4], [-2.7, 15.6], [-3.2, 11.8], [-4.1, 10.2],
	[-5, 11.8], [-5.9, 15.4], [-7.4, 19], [-8.7, 18.6], [-8.8, 14.8], [-8.4, 10.6], [-8.3, 6.9], [-9.1, 3.6], [-8.2, 1.2], [-6.7, 0.3], [-5.2, 1], [-3.4, 1.9], [-1.6, 1],
];
const MOLAR_NECK: [number, number][] = [[2, 6.9], [-0.6, 7.7], [-3.2, 7.3], [-5.8, 7.7], [-8.3, 6.9]];

function molarPaths(at: (n: string) => XY | undefined, face: 1 | -1): CephOverlayPath[] {
	const [cusp, edge, apex] = [at('LM Cusp'), at('UK IS1'), at('UK AP1')];
	if (!cusp || !edge || !apex) return [];
	const len = distance(cusp, edge);
	const s = distance(edge, apex) / LOWER_INCISOR.length;
	if (len < 1e-6 || s < 1e-6) return [];
	// Upright on the occlusal plane (cusp → incisal edge)
	const u = { x: (edge.x - cusp.x) / len, y: (edge.y - cusp.y) / len };
	const v = { x: -u.y * face, y: u.x * face };
	const map = (p: [number, number]): XY => ({ x: cusp.x + s * (p[0] * u.x + p[1] * v.x), y: cusp.y + s * (p[0] * u.y + p[1] * v.y) });
	const body = outline([[...MOLAR, MOLAR[0]].map(map)], true);
	return [
		{ key: 'lowerMolar', kind: 'area', d: body },
		{ key: 'lowerMolar', kind: 'line', d: body },
		{ key: 'lowerMolar', kind: 'detail', d: outline([MOLAR_NECK.map(map)]) },
	];
}

/**
 * Outlines for every overlay whose landmarks are placed (and that `visible` doesn't switch
 * off). `points` must include constructed points (Go) — pass the analysis' `allPoints`.
 */
export function buildOverlays(points: Map<string, XY>, visible?: Partial<Record<CephOverlayKey, boolean>>): CephOverlayPath[] {
	const placed = new Map(points);
	const at = (n: string) => placed.get(n);
	const face = facing(at);

	// Teeth first: the alveolar bone ends at their necks (1.5 mm below the enamel)
	const teeth = new Map<CephOverlayKey, Warp>();
	for (const [key, tooth, edge, apex, front, back] of [
		['upperIncisor', UPPER_INCISOR, 'OK IS1', 'OK Ap1', 'U1 labial', 'U1 palatal'],
		['lowerIncisor', LOWER_INCISOR, 'UK IS1', 'UK AP1', 'L1 labial', 'L1 lingual'],
	] as const) {
		const [e, a] = [at(edge), at(apex)];
		const frame = e && a && toothFrame(e, a, tooth.length, face, key === 'upperIncisor');
		if (!frame) continue;
		teeth.set(key, frame);
		const [l, r] = [tooth.labial[tooth.neck[0]], tooth.lingual[tooth.neck[1]]];
		placed.set(front, frame({ x: l[0] + 0.6, y: l[1] + 1.5 }));
		placed.set(back, frame({ x: r[0] - 0.6, y: r[1] + 1.5 }));
	}

	// Pm lies on the chin between B and Pog; placed elsewhere it would fold the outline
	const [b, pog, pm] = [at('B'), at('Pog'), at('Pm')];
	if (pm && (!b || !pog || distance(b, pm) + distance(pm, pog) > 1.25 * distance(b, pog))) placed.delete('Pm');

	const out: CephOverlayPath[] = [];
	for (const key of OVERLAY_KEYS) {
		if (visible?.[key] === false || !OVERLAY_REQUIRES[key].every((n) => placed.has(n))) continue;
		if (key === 'lowerMolar') out.push(...molarPaths(at, face));
		else if (key === 'upperIncisor' || key === 'lowerIncisor') {
			const frame = teeth.get(key);
			if (frame) out.push(...incisorPaths(key, key === 'upperIncisor' ? UPPER_INCISOR : LOWER_INCISOR, frame));
		} else {
			const shape = SHAPES[key]!;
			const names = [...OVERLAY_REQUIRES[key], ...(shape.also ?? [])].filter((n) => placed.has(n));
			const warp = fitTo(names.map((n) => ({ ref: xy(REF[n]), to: at(n)! })), face);
			if (!warp) continue;
			const node = (n: Node): XY => (typeof n === 'string' ? (names.includes(n) ? at(n)! : warp(xy(REF[n]))) : warp(xy(n)));
			for (const p of shape.parts) out.push({ key, kind: p.kind, d: outline(p.runs.map((r) => r.map(node)), p.closed) });
		}
	}
	return out;
}

/** Classic's `.ceph` `anatomicalOverlays` block (used by classic's comparison mode, which strokes every path). */
export function overlaysForCephFile(points: Map<string, XY>, width: number, height: number): { svgContent: string; sPoint: XY | null } | null {
	const paths = buildOverlays(points).filter((p) => p.kind === 'line');
	if (!paths.length) return null;
	const body = paths
		.map((p) => {
			const s = overlayStyle(p);
			return `<path d="${p.d}" fill="none" stroke="${s.stroke}" stroke-width="${s.width}" stroke-linecap="round" stroke-linejoin="round" />`;
		})
		.join('\n');
	const s = points.get('S');
	return {
		svgContent: `<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">\n<g id="anatomical-overlays">\n${body}\n</g>\n</svg>`,
		sPoint: s ? { x: s.x, y: s.y } : null,
	};
}
