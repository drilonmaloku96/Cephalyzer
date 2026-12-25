/**
 * Cephalometric analysis — pure functions from (template, landmarks, calibration) to
 * constructed points and measurement results. No DOM, no DB. All math goes through
 * engine.ts; this file only wires template definitions to it.
 */
import type {
	CephAngleDef,
	CephDistanceDef,
	CephFreehandDistance,
	CephIntersection,
	CephLandmark,
	CephMeasurementResult,
	CephMeasurementStatus,
	CephPointDef,
	CephTemplate,
	CephUnit,
} from '$lib/types';
import {
	MEASUREMENT_GEOMETRY,
	calculateCephalometricAngle,
	calculateLineLineAngle,
	calculatePointLineDistanceMm,
	calculatePointPointDistanceMm,
	calculateSpecificDistance,
	calculateThreePointAngle,
	defaultStandards,
	distanceUnit,
	round1,
} from './engine';
import { distance, lineIntersection, perpendicularFoot, type XY } from './geometry';
import { CALIBRATION_POINTS, MEASUREMENT_LABELS, landmarkLabel } from './standard-template';

/** A placed or constructed point, as the engine expects it (looked up by name). */
export interface NamedPoint {
	id?: string; // = name; the engine's custom line-line helper resolves line ends by id
	name: string;
	x: number;
	y: number;
}

export interface CephScale {
	pointIds: [string, string];
	realWorldDistance: number; // mm
	pixelDistance: number;
	scaleFactor: number; // px per mm
}

/** Default ruler distance (classic Cephalyzer's auto-calibration value). */
export const DEFAULT_CALIBRATION_MM = 25;

// ── Template helpers ─────────────────────────────────────────────────────────

/** Ensures the two ruler marks exist (classic templates could omit them) and drops freehand points. */
export function normalizeTemplate(t: CephTemplate): CephTemplate {
	const points = t.points.filter((p) => p.type !== 'freehand');
	const missing: CephPointDef[] = CALIBRATION_POINTS.filter((n) => !points.some((p) => p.name === n)).map((n) => ({
		name: n,
		type: 'reference',
		visible: true,
	}));
	return { ...t, points: [...missing, ...points] };
}

/** Landmarks the user places, in template order (constructed points are calculated). */
export function placementOrder(t: CephTemplate): CephPointDef[] {
	return t.points.filter((p) => p.type !== 'intersection' && p.type !== 'freehand');
}

/** Built-in constructions (classic Cephalyzer's loadTemplate rules) for points without their own `intersectionData`. */
const BUILTIN_CONSTRUCTIONS: Record<string, CephIntersection> = {
	Go: { type: 'line-line', lineNames: ['T1-Ar Line', 'T2-Me Line'] },
	OA: { type: 'point-line', pointName: 'A', lineName: 'Occlusal Plane' },
	OB: { type: 'point-line', pointName: 'B', lineName: 'Occlusal Plane' },
};

/** Line ends for the built-in lines when a template lacks them. */
const FALLBACK_LINE_ENDS: Record<string, [string, string]> = {
	'T1-Ar Line': ['T1', 'Ar'],
	'T2-Me Line': ['T2', 'Me'],
	'Occlusal Plane': ['LM Cusp', 'UK IS1'],
};

function lineEnds(t: CephTemplate, lineName: string): [string, string] | null {
	return t.lines.find((l) => l.name === lineName)?.pointNames ?? FALLBACK_LINE_ENDS[lineName] ?? null;
}

/** The construction rule of a calculated point: its own, else the built-in one for Go/OA/OB. */
export function constructionOf(p: CephPointDef): CephIntersection | null {
	return p.intersectionData ?? BUILTIN_CONSTRUCTIONS[p.name] ?? null;
}

/**
 * Converts classic intersection data (`{type, lineIds, pointId, lineId}`, ids or names)
 * into a name-based rule; null when a reference can't be resolved.
 */
export function toIntersection(
	raw: unknown,
	lineName: (ref: string) => string | null,
	pointName: (ref: string) => string | null,
): CephIntersection | null {
	if (!raw || typeof raw !== 'object') return null;
	const r = raw as Record<string, unknown>;
	if (r.type === 'line-line') {
		const ids = Array.isArray(r.lineIds) ? r.lineIds : Array.isArray(r.lineNames) ? r.lineNames : [];
		const a = typeof ids[0] === 'string' ? lineName(ids[0]) : null;
		const b = typeof ids[1] === 'string' ? lineName(ids[1]) : null;
		return a && b ? { type: 'line-line', lineNames: [a, b] } : null;
	}
	if (r.type === 'point-line') {
		const pRef = typeof r.pointId === 'string' ? r.pointId : typeof r.pointName === 'string' ? r.pointName : null;
		const lRef = typeof r.lineId === 'string' ? r.lineId : typeof r.lineName === 'string' ? r.lineName : null;
		const pn = pRef ? pointName(pRef) : null;
		const ln = lRef ? lineName(lRef) : null;
		return pn && ln ? { type: 'point-line', pointName: pn, lineName: ln } : null;
	}
	return null;
}

/** Calculated point position, or null while any of its inputs is missing. */
function construct(t: CephTemplate, rule: CephIntersection, at: (n: string) => XY | undefined): XY | null {
	if (rule.type === 'line-line') {
		const l1 = lineEnds(t, rule.lineNames[0]);
		const l2 = lineEnds(t, rule.lineNames[1]);
		if (!l1 || !l2) return null;
		const p = [at(l1[0]), at(l1[1]), at(l2[0]), at(l2[1])];
		return p.every(Boolean) ? lineIntersection(p[0]!, p[1]!, p[2]!, p[3]!) : null;
	}
	const l = lineEnds(t, rule.lineName);
	const src = at(rule.pointName);
	const a = l ? at(l[0]) : undefined;
	const b = l ? at(l[1]) : undefined;
	return src && a && b ? perpendicularFoot(src, a, b) : null;
}

/** Inputs of a calculated point, for "needs …" hints. */
export function constructionInputs(t: CephTemplate, name: string): string[] {
	const p = t.points.find((pt) => pt.name === name);
	const rule = p ? constructionOf(p) : null;
	if (!rule) return [];
	if (rule.type === 'line-line') return rule.lineNames.flatMap((n) => lineEnds(t, n) ?? []);
	return [rule.pointName, ...(lineEnds(t, rule.lineName) ?? [])];
}

/**
 * Placed landmarks plus every calculated point the template defines and that can be
 * computed: Go = ramus tangent (T1–Ar) × mandibular plane (T2–Me), OA / OB = A / B
 * dropped onto the occlusal plane (LM Cusp–UK IS1), plus custom ones. Repeated
 * passes let a calculated point build on another one.
 */
export function allPoints(t: CephTemplate, landmarks: Record<string, CephLandmark>): Map<string, XY> {
	const out = new Map<string, XY>();
	for (const [name, lm] of Object.entries(landmarks)) out.set(name, { x: lm.x, y: lm.y });
	const pending = t.points.filter((p) => p.type === 'intersection');
	const maxPasses = pending.length;
	for (let pass = 0; pass < maxPasses && pending.length; pass++) {
		let progress = false;
		for (let i = pending.length - 1; i >= 0; i--) {
			const rule = constructionOf(pending[i]);
			const c = rule ? construct(t, rule, (n) => out.get(n)) : null;
			if (c) {
				out.set(pending[i].name, c);
				pending.splice(i, 1);
				progress = true;
			}
		}
		if (!progress) break;
	}
	return out;
}

function toNamed(points: Map<string, XY>): NamedPoint[] {
	return [...points.entries()].map(([name, p]) => ({ id: name, name, x: p.x, y: p.y }));
}

/** Ruler calibration from the two marks; null until both are placed and a distance is set. */
export function calibrationScale(landmarks: Record<string, CephLandmark>, mm: number | null): CephScale | null {
	const a = landmarks[CALIBRATION_POINTS[0]];
	const b = landmarks[CALIBRATION_POINTS[1]];
	if (!a || !b || !mm || mm <= 0) return null;
	const px = distance(a, b);
	if (px <= 0) return null;
	return { pointIds: [CALIBRATION_POINTS[0], CALIBRATION_POINTS[1]], realWorldDistance: mm, pixelDistance: px, scaleFactor: px / mm };
}

// ── Results ─────────────────────────────────────────────────────────────────

/** Norm precedence as in classic: template standards → the definition's own → engine defaults. */
/** The norm a measurement is judged against: the template's standards, the definition's own, else the engine default. */
export function normFor(t: CephTemplate, def: CephAngleDef | CephDistanceDef): { value: number; deviation: number } | null {
	const fromTemplate = t.analysisStandards?.[def.name];
	if (fromTemplate) return fromTemplate;
	if (def.standardValue != null) return { value: def.standardValue, deviation: def.standardDeviation ?? 0 };
	const engine = defaultStandards[def.name];
	return engine ? { value: engine.value, deviation: engine.deviation } : null;
}

function statusFor(value: number | null, norm: { value: number; deviation: number } | null): CephMeasurementStatus | null {
	if (value === null || !norm) return null;
	const diff = Math.abs(value - norm.value);
	if (diff > norm.deviation * 2) return 'alert';
	if (diff > norm.deviation) return 'warning';
	return 'normal';
}

/** Interpretation for values outside 1 SD: the template's text, else a generic phrase. */
function interpretationFor(t: CephTemplate, name: string, value: number | null, norm: { value: number; deviation: number } | null): string {
	if (value === null || !norm || norm.deviation <= 0) return '';
	const z = (value - norm.value) / norm.deviation;
	const abs = Math.abs(z);
	if (abs < 1) return '';
	const d = t.measurementDescriptions?.[name];
	const text = abs >= 2 ? (z >= 0 ? d?.positive2SD : d?.negative2SD) : z >= 0 ? d?.positive1SD : d?.negative1SD;
	if (text) return text;
	if (abs >= 2) return z > 0 ? 'Significantly increased' : 'Significantly decreased';
	return z > 0 ? 'Moderately increased' : 'Moderately decreased';
}

function angleValue(t: CephTemplate, def: CephAngleDef, named: NamedPoint[], pts: Map<string, XY>): number | null {
	if (!def.isCustom) return calculateCephalometricAngle(def.name, named);
	if (def.type === 'three_point' && def.pointNames) {
		const [a, b, c] = def.pointNames.map((n) => pts.get(n));
		return a && b && c ? round1(calculateThreePointAngle({ name: '', ...a }, { name: '', ...b }, { name: '', ...c })) : null;
	}
	if (def.type === 'line_line' && def.lineNames) {
		const l1 = t.lines.find((l) => l.name === def.lineNames![0]);
		const l2 = t.lines.find((l) => l.name === def.lineNames![1]);
		if (!l1 || !l2 || ![...l1.pointNames, ...l2.pointNames].every((n) => pts.has(n))) return null;
		return round1(calculateLineLineAngle({ pointIds: l1.pointNames }, { pointIds: l2.pointNames }, named));
	}
	return null;
}

function distanceValue(t: CephTemplate, def: CephDistanceDef, named: NamedPoint[], pts: Map<string, XY>, scale: CephScale | null): number | null {
	if (def.type === 'specific') return calculateSpecificDistance(def.name, named, () => null, scale); // ratios need no scale
	if (!scale) return null;
	if (def.type === 'point_point' && def.pointNames) {
		const a = pts.get(def.pointNames[0]);
		const b = pts.get(def.pointNames[1]);
		return a && b ? calculatePointPointDistanceMm({ name: '', ...a }, { name: '', ...b }, scale) : null;
	}
	if (def.type === 'point_line' && def.pointName && def.lineName) {
		const p = pts.get(def.pointName);
		const line = t.lines.find((l) => l.name === def.lineName);
		const a = line ? pts.get(line.pointNames[0]) : undefined;
		const b = line ? pts.get(line.pointNames[1]) : undefined;
		return p && a && b ? calculatePointLineDistanceMm({ name: '', ...p }, { name: '', ...a }, { name: '', ...b }, scale) : null;
	}
	return null;
}

/** Freehand distance in mm (1 decimal), null without calibration. */
export function freehandMm(f: CephFreehandDistance, scale: CephScale | null): number | null {
	return scale ? round1(distance(f.a, f.b) / scale.scaleFactor) : null;
}

/** Every visible measurement of the template (rows with missing inputs have value null), then freehand distances. */
export function computeResults(
	t: CephTemplate,
	landmarks: Record<string, CephLandmark>,
	calibrationMm: number | null,
	freehand: CephFreehandDistance[],
): CephMeasurementResult[] {
	const pts = allPoints(t, landmarks);
	const named = toNamed(pts);
	const scale = calibrationScale(landmarks, calibrationMm);
	const out: CephMeasurementResult[] = [];

	const push = (def: CephAngleDef | CephDistanceDef, unit: CephUnit, value: number | null) => {
		const norm = normFor(t, def);
		const known = def.isCustom ? undefined : MEASUREMENT_LABELS[def.name];
		out.push({
			key: def.name,
			label: known?.label ?? def.name,
			group: known?.group ?? 'custom',
			unit,
			value,
			norm: norm?.value ?? null,
			sd: norm?.deviation ?? null,
			status: statusFor(value, norm),
			interpretation: interpretationFor(t, def.name, value, norm),
		});
	};

	for (const def of t.angles) if (def.visible) push(def, 'deg', angleValue(t, def, named, pts));
	for (const def of t.distances ?? []) if (def.visible) push(def, def.isCustom ? 'mm' : distanceUnit(def.name), distanceValue(t, def, named, pts, scale));
	for (const f of freehand) {
		out.push({ key: f.id, label: f.name, group: 'freehand', unit: 'mm', value: freehandMm(f, scale), norm: null, sd: null, status: null, interpretation: '' });
	}
	return out;
}

// ── "Needs …" hints ──────────────────────────────────────────────────────────

/** Landmark names a measurement depends on (constructed points expanded to their inputs). */
function requiredLandmarks(t: CephTemplate, key: string): string[] {
	const angle = t.angles.find((a) => a.name === key);
	const dist = t.distances?.find((d) => d.name === key);
	const def = angle ?? dist;
	let names: string[] = [];
	if (def && def.isCustom) {
		if (angle?.pointNames) names = [...angle.pointNames];
		else if (angle?.lineNames) names = angle.lineNames.flatMap((n) => t.lines.find((l) => l.name === n)?.pointNames ?? []);
		else if (dist?.pointNames) names = [...dist.pointNames];
		else if (dist?.pointName && dist.lineName) names = [dist.pointName, ...(t.lines.find((l) => l.name === dist.lineName)?.pointNames ?? [])];
	} else {
		const g = MEASUREMENT_GEOMETRY[key];
		if (g) {
			names = g.segments.flat();
			if (g.perpendicular) names.push(g.perpendicular.from, ...g.perpendicular.to);
			if (g.referenceLine) names.push(...g.referenceLine.line);
		}
	}
	const expanded = names.flatMap((n) => {
		const p = t.points.find((pt) => pt.name === n);
		return p?.type === 'intersection' ? constructionInputs(t, n) : [n];
	});
	return [...new Set(expanded)];
}

/** English labels of the landmarks still missing for a measurement. */
export function missingLandmarkLabels(t: CephTemplate, key: string, landmarks: Record<string, CephLandmark>): string[] {
	return requiredLandmarks(t, key)
		.filter((n) => !landmarks[n])
		.map((n) => {
			const p = t.points.find((pt) => pt.name === n);
			return p ? landmarkLabel(p).label : n;
		});
}

/** Segments, vertex and perpendicular of a measurement, resolved to coordinates, for the on-image highlight. */
export interface HighlightGeometry {
	segments: [XY, XY][];
	vertex: XY | null;
	perpendicular: { from: XY; foot: XY } | null;
	/** Dashed extension of a reference line out to points lying on it beyond its ends. */
	extensions: [XY, XY][];
}

/** A measurement whose construction is drawn on the tracing (screen and PDF). */
export interface ShownMeasurement {
	key: string;
	color: string;
	/** "SNA 82.1°" — drawn next to the construction. */
	label: string;
	geometry: HighlightGeometry;
}

/** Where a construction's value label goes: its vertex, the foot of its perpendicular, else the middle of its first segment. */
export function geometryAnchor(g: HighlightGeometry): XY | null {
	if (g.vertex) return g.vertex;
	if (g.perpendicular) return { x: (g.perpendicular.from.x + g.perpendicular.foot.x) / 2, y: (g.perpendicular.from.y + g.perpendicular.foot.y) / 2 };
	const s = g.segments[0];
	return s ? { x: (s[0].x + s[1].x) / 2, y: (s[0].y + s[1].y) / 2 } : null;
}

/** Arc at the vertex between the first two rays: start angle and signed sweep (radians). */
export function vertexArc(g: HighlightGeometry): { v: XY; start: number; sweep: number } | null {
	if (!g.vertex || g.segments.length < 2) return null;
	const v = g.vertex;
	const other = (s: [XY, XY]) => (Math.hypot(s[0].x - v.x, s[0].y - v.y) < 1e-6 ? s[1] : s[0]);
	const p1 = other(g.segments[0]);
	const p2 = other(g.segments[1]);
	const start = Math.atan2(p1.y - v.y, p1.x - v.x);
	let sweep = Math.atan2(p2.y - v.y, p2.x - v.x) - start;
	while (sweep > Math.PI) sweep -= 2 * Math.PI;
	while (sweep < -Math.PI) sweep += 2 * Math.PI;
	return { v, start, sweep };
}

export function highlightGeometry(t: CephTemplate, key: string, landmarks: Record<string, CephLandmark>): HighlightGeometry | null {
	const pts = allPoints(t, landmarks);
	const at = (n: string) => pts.get(n);
	const def = t.angles.find((a) => a.name === key) ?? t.distances?.find((d) => d.name === key);
	if (!def) return null;

	if (def.isCustom) {
		const angle = t.angles.find((a) => a.name === key);
		const dist = t.distances?.find((d) => d.name === key);
		const segs: [XY, XY][] = [];
		const lineSeg = (n: string) => {
			const l = t.lines.find((x) => x.name === n);
			const a = l && at(l.pointNames[0]);
			const b = l && at(l.pointNames[1]);
			if (a && b) segs.push([a, b]);
		};
		if (angle?.pointNames) {
			const [a, v, c] = angle.pointNames.map(at);
			if (a && v) segs.push([v, a]);
			if (c && v) segs.push([v, c]);
			return { segments: segs, vertex: v ?? null, perpendicular: null, extensions: [] };
		}
		if (angle?.lineNames) angle.lineNames.forEach(lineSeg);
		if (dist?.pointNames) {
			const a = at(dist.pointNames[0]);
			const b = at(dist.pointNames[1]);
			if (a && b) segs.push([a, b]);
		}
		if (dist?.pointName && dist.lineName) {
			lineSeg(dist.lineName);
			const p = at(dist.pointName);
			const l = t.lines.find((x) => x.name === dist.lineName);
			const a = l && at(l.pointNames[0]);
			const b = l && at(l.pointNames[1]);
			const foot = p && a && b ? perpendicularFoot(p, a, b) : null;
			return { segments: segs, vertex: null, perpendicular: p && foot ? { from: p, foot } : null, extensions: [] };
		}
		return segs.length ? { segments: segs, vertex: null, perpendicular: null, extensions: [] } : null;
	}

	const g = MEASUREMENT_GEOMETRY[key];
	if (!g) return null;
	const segments = g.segments.map(([a, b]) => [at(a), at(b)] as const).filter((s): s is [XY, XY] => !!s[0] && !!s[1]);
	let perpendicular: HighlightGeometry['perpendicular'] = null;
	if (g.perpendicular) {
		const from = at(g.perpendicular.from);
		const a = at(g.perpendicular.to[0]);
		const b = at(g.perpendicular.to[1]);
		const foot = from && a && b ? perpendicularFoot(from, a, b) : null;
		if (from && foot) perpendicular = { from, foot };
	}
	const extensions: [XY, XY][] = [];
	if (g.referenceLine) {
		const a = at(g.referenceLine.line[0]);
		const b = at(g.referenceLine.line[1]);
		if (a && b) {
			segments.push([a, b]);
			// Extend the line to any reach point lying beyond its ends
			const len2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
			for (const r of g.referenceLine.reach.map(at)) {
				if (!r || len2 === 0) continue;
				const tt = ((r.x - a.x) * (b.x - a.x) + (r.y - a.y) * (b.y - a.y)) / len2;
				if (tt < 0) extensions.push([a, r]);
				else if (tt > 1) extensions.push([b, r]);
			}
		}
	}
	return { segments, vertex: g.vertex ? (at(g.vertex) ?? null) : null, perpendicular, extensions };
}
