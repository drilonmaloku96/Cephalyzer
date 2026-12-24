/**
 * Anatomical overlays — schematic outlines of the nasal floor, cranial base, mandible and
 * the incisors, warped onto the placed landmarks. Ported from classic Cephalyzer's
 * `overlay-generator.ts` (the image-coordinate variant it used for `.ceph` export and
 * comparison), so the outlines match classic exactly. Each outline is a hand-drawn SVG
 * path whose reference dots are mapped onto the patient's landmarks (barycentric for three
 * references, per-axis scaling for two, two triangles for the mandible).
 *
 * All output is in natural-image pixel coordinates — the same frame as the landmarks — so
 * the on-screen layer and the PDF only differ in stroke width.
 */
import type { XY } from './geometry';

export type CephOverlayKey = 'nasalFloor' | 'cranialBase' | 'mandible' | 'upperIncisor' | 'lowerIncisor';

export const OVERLAY_KEYS: CephOverlayKey[] = ['nasalFloor', 'cranialBase', 'mandible', 'upperIncisor', 'lowerIncisor'];

/** Landmarks each outline needs (classic's requirement lists). */
export const OVERLAY_REQUIRES: Record<CephOverlayKey, string[]> = {
	nasalFloor: ['Spp', 'Spa', 'A'],
	cranialBase: ['S', 'Ba'],
	mandible: ['Ar', 'Go', 'Me', 'Pog'],
	upperIncisor: ['OK Ap1', 'OK IS1'],
	lowerIncisor: ['UK IS1', 'UK AP1'],
};

export const OVERLAY_STROKE = 'rgba(59, 130, 246, 0.9)';
export const OVERLAY_FILL = 'rgba(59, 130, 246, 0.1)';
/** Classic's stroke width (screen px on screen, canvas px in the PDF). */
export const OVERLAY_STROKE_WIDTH = 3;

export interface CephOverlayPath {
	key: CephOverlayKey;
	/** SVG path data in image px. */
	d: string;
	filled: boolean;
	/** Dash pattern in units of the stroke's screen px (classic values), empty = solid. */
	dash: number[];
}

type Transform = (x: number, y: number) => XY | null;

/** Replaces every `x,y` pair in the path, in place (classic did a first-occurrence string replace). */
function mapPath(d: string, fn: Transform): string {
	return d.replace(/(\d+\.?\d*),(\d+\.?\d*)/g, (pair, xs: string, ys: string) => {
		const p = fn(parseFloat(xs), parseFloat(ys));
		return p ? `${p.x.toFixed(3)},${p.y.toFixed(3)}` : pair;
	});
}

function barycentric(p: XY, a: XY, b: XY, c: XY): [number, number, number] | null {
	const den = a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y);
	if (Math.abs(den) <= 0.001) return null;
	const w1 = (p.x * (b.y - c.y) + b.x * (c.y - p.y) + c.x * (p.y - b.y)) / den;
	const w2 = (a.x * (p.y - c.y) + p.x * (c.y - a.y) + c.x * (a.y - p.y)) / den;
	return [w1, w2, 1 - w1 - w2];
}

const mix = (w: [number, number, number], a: XY, b: XY, c: XY): XY => ({
	x: w[0] * a.x + w[1] * b.x + w[2] * c.x,
	y: w[0] * a.y + w[1] * b.y + w[2] * c.y,
});

/** Per-axis scale between two reference points (classic's two-point mapping). */
function twoPoint(svgP1: XY, svgP2: XY, cephP1: XY, cephP2: XY): (svg: XY) => XY {
	const dxs = svgP2.x - svgP1.x;
	const dys = svgP2.y - svgP1.y;
	const sx = dxs !== 0 ? (cephP2.x - cephP1.x) / dxs : 1;
	const sy = dys !== 0 ? (cephP2.y - cephP1.y) / dys : 1;
	return (svg) => ({ x: cephP1.x + (svg.x - svgP1.x) * sx, y: cephP1.y + (svg.y - svgP1.y) * sy });
}

// Reference dots of the source drawings (classic's transform matrices applied to the dot at 335.33, 263.947)
const REF = { x: 335.33, y: 263.947 };
const ref165 = (dx: number, dy: number): XY => ({ x: REF.x * 1.65788 + dx, y: REF.y * 1.65788 + dy });
const INCISOR_GROUP = { s: 1.14077, e: -63.7009, f: -59.2097 };
const refIncisor = (dx: number, dy: number): XY => ({
	x: (REF.x * 1.298 + dx) * INCISOR_GROUP.s + INCISOR_GROUP.e,
	y: (REF.y * 1.298 + dy) * INCISOR_GROUP.s + INCISOR_GROUP.f,
});

const NASAL_FLOOR_PATH =
	'M382.124,333.518C382.124,333.518 461.464,323.702 477.77,325.211C478.259,325.822 461.186,336.093 469.586,357.093C469.342,357.093 466.899,339.015 382.124,333.518Z';
const CRANIAL_BASE_PATH =
	'M360.474,245.059L341.107,253.755C341.107,253.755 347.784,264.151 342.662,268.79C337.54,273.429 328.939,273.235 325.846,269.37C322.753,265.504 327.682,259.222 328.745,255.936C329.808,252.65 324.88,249.365 322.56,255.356C320.241,261.348 292.504,333.251 292.504,333.251C292.504,333.251 290.281,338.373 290.861,341.079C291.441,343.785 296.950,340.016 300.429,336.053C303.908,332.091 328.745,308.016 346.528,300C364.31,291.984 363.344,290.148 363.344,290.148';
const MANDIBLE_PATH =
	'M345.297,323.011C345.297,323.011 332.216,322.141 331.071,311.025C329.927,299.91 327.802,289.612 319.629,292.881C311.456,296.15 311.129,304.487 316.196,322.631C321.264,340.775 323.389,344.208 323.716,363.66C324.043,383.112 334.831,397.66 354.446,404.362C374.062,411.064 442.389,451.439 457.264,453.074C469.467,454.415 472.759,441.343 473.548,436.605C473.696,435.624 473.744,434.63 473.691,433.639C473.521,430.576 472.676,422.541 469.033,414.66';
const UPPER_INCISOR_PATH =
	'M477.14,380.487C479.353,379.836 478.702,370.853 470.11,358.356C461.518,345.859 458.654,341.042 456.05,338.308C454.091,336.25 455.444,344.625 456.233,348.894C456.508,350.374 457.072,351.786 457.892,353.049C459.892,356.141 463.704,362.579 463.991,367.078C464.382,373.197 469.57,372.127 474.015,378.664C476.228,381.919 474.926,381.138 477.14,380.487Z';
const LOWER_INCISOR_PATH =
	'M477.104,380.783C477.124,380.501 476.975,380.233 476.725,380.102C476.474,379.971 476.17,380 475.949,380.177C474.255,381.521 471.31,384.05 470.11,386.329C469.092,388.264 467.78,390.408 466.871,391.847C466.157,392.979 465.639,394.222 465.339,395.526C464.283,400.085 461.745,411.104 460.927,414.658C460.762,415.376 460.904,416.13 461.318,416.738C461.319,416.739 461.319,416.739 461.319,416.739C461.474,416.966 461.725,417.109 462,417.125C462.274,417.14 462.541,417.028 462.721,416.82C462.861,416.659 463.009,416.488 463.156,416.318C463.86,415.506 464.414,414.577 464.793,413.572C465.371,412.044 466.246,409.726 466.757,408.375C467.024,407.666 467.359,406.983 467.757,406.338C469.146,404.118 471.959,399.575 472.855,396.062C473.08,395.033 473.441,394.039 473.93,393.106C474.316,392.18 474.926,391.014 475.455,390.004C476.215,388.552 476.667,386.958 476.783,385.323C476.887,383.858 477.015,382.049 477.104,380.783Z';

function nasalFloor(at: (n: string) => XY | undefined): string | null {
	const spp = at('Spp');
	const spa = at('Spa');
	const a = at('A');
	if (!spp || !spa || !a) return null;
	const sSpp = ref165(-173.811, -103.862);
	const sSpa = ref165(-78.1544, -111.687);
	const sA = ref165(-88.0469, -94.3011);
	return mapPath(NASAL_FLOOR_PATH, (x, y) => {
		const w = barycentric({ x, y }, sSpp, sSpa, sA);
		return w ? mix(w, spp, spa, a) : null;
	});
}

function cranialBase(at: (n: string) => XY | undefined): string | null {
	const s = at('S');
	const ba = at('Ba');
	if (!s || !ba) return null;
	const map = twoPoint(
		{ x: REF.x * 2.29502 - 374.019, y: REF.y * 2.29502 - 317.357 },
		{ x: REF.x * 2.29502 - 476.296, y: REF.y * 2.29502 - 138.234 },
		s,
		ba,
	);
	return mapPath(CRANIAL_BASE_PATH, (x, y) => map({ x: x * 2.29502 - 374.019, y: y * 2.29502 - 317.357 }));
}

function mandible(at: (n: string) => XY | undefined): string | null {
	const ar = at('Ar');
	const go = at('Go');
	const me = at('Me');
	const pog = at('Pog');
	if (!ar || !go || !me || !pog) return null;
	const sAr = ref165(-239.852, -117.679);
	const sGo = ref165(-222.922, -46.1733);
	const sMe = ref165(-96.4814, 16.1462);
	const sPog = ref165(-82.9325, -1.92501);
	const inside = (w: [number, number, number] | null) => !!w && w.every((v) => v >= -0.1 && v <= 1.1);
	const centre = (a: XY, b: XY, c: XY): XY => ({ x: (a.x + b.x + c.x) / 3, y: (a.y + b.y + c.y) / 3 });
	const upperC = centre(sAr, sGo, sPog);
	const lowerC = centre(sGo, sMe, sPog);
	const zero: [number, number, number] = [0, 0, 0];
	// End of the drawn outline (towards B); classic straightens the Pog → end stretch
	const svgEnd = { x: 469.033, y: 414.66 };

	let d = mapPath(MANDIBLE_PATH, (x, y) => {
		const p = { x, y };
		const up = barycentric(p, sAr, sGo, sPog);
		const lo = barycentric(p, sGo, sMe, sPog);
		const upIn = inside(up);
		const loIn = inside(lo);
		let out: XY;
		if (upIn && !loIn) out = mix(up ?? zero, ar, go, pog);
		else if (loIn && !upIn) out = mix(lo ?? zero, go, me, pog);
		else if (Math.hypot(x - upperC.x, y - upperC.y) < Math.hypot(x - lowerC.x, y - lowerC.y)) out = mix(up ?? zero, ar, go, pog);
		else out = mix(lo ?? zero, go, me, pog);

		const inPogToEnd = (x >= sPog.x && x <= svgEnd.x) || (x >= svgEnd.x && x <= sPog.x);
		if (inPogToEnd) {
			const lineLen = Math.hypot(svgEnd.x - sPog.x, svgEnd.y - sPog.y);
			const pointLen = Math.hypot(x - sPog.x, y - sPog.y);
			if (lineLen > 0 && pointLen > 0) {
				const ratio = pointLen / lineLen;
				const dot = ((svgEnd.x - sPog.x) / lineLen) * ((x - sPog.x) / pointLen) + ((svgEnd.y - sPog.y) / lineLen) * ((y - sPog.y) / pointLen);
				if (dot > 0.5 && ratio <= 1.2) {
					const endX = svgEnd.x * (pog.x / sPog.x);
					const endY = svgEnd.y * (pog.y / sPog.y);
					out = { x: pog.x + (endX - pog.x) * ratio, y: pog.y + (endY - pog.y) * ratio };
				}
			}
		}
		return out;
	});
	const b = at('B');
	if (b) d += ` L ${b.x} ${b.y}`;
	return d;
}

function incisor(path: string, svgRef1: XY, svgRef2: XY, ceph1: XY | undefined, ceph2: XY | undefined): string | null {
	if (!ceph1 || !ceph2) return null;
	const map = twoPoint(svgRef1, svgRef2, ceph1, ceph2);
	return mapPath(path, (x, y) => map({ x: x * INCISOR_GROUP.s + INCISOR_GROUP.e, y: y * INCISOR_GROUP.s + INCISOR_GROUP.f }));
}

/**
 * Outlines for every overlay whose landmarks are placed (and that `visible` doesn't switch
 * off). `points` must include constructed points (Go) — pass the analysis' `allPoints`.
 */
export function buildOverlays(points: Map<string, XY>, visible?: Partial<Record<CephOverlayKey, boolean>>): CephOverlayPath[] {
	const at = (n: string) => points.get(n);
	const out: CephOverlayPath[] = [];
	const add = (key: CephOverlayKey, d: string | null, filled: boolean, dash: number[]) => {
		if (d && visible?.[key] !== false) out.push({ key, d, filled, dash });
	};
	add('nasalFloor', nasalFloor(at), true, [4, 2]);
	add('cranialBase', cranialBase(at), false, [6, 3]);
	add('mandible', mandible(at), false, [8, 4]);
	add('upperIncisor', incisor(UPPER_INCISOR_PATH, refIncisor(19.7796, -4.61578), refIncisor(41.811, 38.4635), at('OK Ap1'), at('OK IS1')), true, []);
	add('lowerIncisor', incisor(LOWER_INCISOR_PATH, refIncisor(41.8313, 37.5341), refIncisor(25.5476, 75.4642), at('UK IS1'), at('UK AP1')), true, []);
	return out;
}

/** Classic's `.ceph` `anatomicalOverlays` block (used by classic's comparison mode). */
export function overlaysForCephFile(points: Map<string, XY>, width: number, height: number): { svgContent: string; sPoint: XY | null } | null {
	const paths = buildOverlays(points);
	if (!paths.length) return null;
	const body = paths
		.map(
			(p) =>
				`<path d="${p.d}" fill="${p.filled ? OVERLAY_FILL : 'none'}" stroke="${OVERLAY_STROKE}" stroke-width="${OVERLAY_STROKE_WIDTH}"${p.dash.length ? ` stroke-dasharray="${p.dash.join(',')}"` : ''} opacity="0.9" stroke-linecap="round" stroke-linejoin="round" />`,
		)
		.join('\n');
	const s = points.get('S');
	return {
		svgContent: `<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">\n<g id="anatomical-overlays">\n${body}\n</g>\n</svg>`,
		sPoint: s ? { x: s.x, y: s.y } : null,
	};
}
