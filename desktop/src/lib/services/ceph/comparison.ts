/**
 * Comparison of cephalometric analyses — port of classic Cephalyzer's `comparison-render.ts`
 * and `comparison-data.ts`, plus the measurement trend over all of a patient's analyses.
 *
 * Superimposition (classic's rules): each tracing is anchored at its own S point; rotated
 * about S so a reference line is parallel across tracings (palatal plane Spa–Spp, falling
 * back to S–N; S–N; or no rotation), rotations above 45° are ignored (misplaced landmarks
 * or opposite facing); scaled to a common mm scale when both are calibrated, else
 * normalised on S–N length; the default view fits and centres the union of the tracings.
 * Drawn are the anatomical outlines (`overlays.ts`) and the soft-tissue profile. Each tracing
 * is drawn on its own canvas; where both lie on each other the line turns grey, so only
 * what differs has a colour and the second never hides the first.
 */
import type { CephAnalysisChartData, CephFreehandDistance, CephLandmark, CephMeasurementGroup, CephMeasurementResult, CephMeasurementStatus, CephTemplate, CephUnit, TimelineEntry } from '$lib/types';
import { smoothPath, type XY } from './geometry';
import { allPoints, calibrationScale, computeResults, geometryAnchor, highlightGeometry, vertexArc, type HighlightGeometry } from './analysis';
import { buildOverlays, isToothOverlay, type CephOverlayPath } from './overlays';
import { unitSuffix } from './units';
import { i18n } from '$lib/i18n';
import { num, shownResults } from '$lib/i18n/clinical';

/** Classic's layer colours: first analysis red, second blue. */
/** Lines lying on each other in both tracings. */
export const SAME_COLOR = '#8d979d';
export const COMPARE_COLORS = ['#ef4444', '#3b82f6'] as const;

/** One analysis as the comparison sees it. */
export interface CompareSource {
	/** Stable key: the timeline entry id, or `file:<path>` for a .ceph picked from outside the patient. */
	key: string;
	label: string;
	/** YYYY-MM-DD when known (the analysis' timeline date). */
	date: string | null;
	fileName: string;
	/** Vault-relative .ceph path when the analysis belongs to this patient. */
	file: string | null;
	definition: CephTemplate;
	landmarks: Record<string, CephLandmark>;
	calibrationMm: number | null;
	freehand: CephFreehandDistance[];
	imageWidth: number;
	imageHeight: number;
}

export type ComparisonAlignment = 'NL' | 'SN' | 'S';

export interface ComparisonRenderFile {
	/** Placed + calculated points with their template type. */
	points: { name: string; type: string; x: number; y: number }[];
	overlays: CephOverlayPath[];
	/** Coordinates of the outlines, for fitting the view (they reach beyond the landmarks). */
	outlineExtent: XY[];
	imageSize: { width: number; height: number };
	/** Image px per mm when calibrated. */
	scaleFactor: number | null;
}

export interface ComparisonViewport {
	scale: number;
	translateX: number;
	translateY: number;
}

export interface ComparisonRenderLayer {
	file: ComparisonRenderFile;
	color: string;
	visible: boolean;
	/** The measurement clicked in the list: its construction and value in this analysis. */
	highlight?: { geometry: HighlightGeometry; label: string } | null;
}

/** What the comparison shows — the same on screen and in the PDF. */
export interface CompareView {
	alignment: ComparisonAlignment;
	show: { bone: boolean; teeth: boolean; soft: boolean };
	/** Key of the measurement drawn on both tracings. */
	selected: string | null;
}

export const defaultCompareView = (): CompareView => ({ alignment: 'NL', show: { bone: true, teeth: true, soft: true }, selected: null });

export const IDENTITY_VIEWPORT: ComparisonViewport = { scale: 1, translateX: 0, translateY: 0 };

export function toRenderFile(src: CompareSource): ComparisonRenderFile {
	const pts = allPoints(src.definition, src.landmarks);
	const typeOf = new Map(src.definition.points.map((p) => [p.name, p.type]));
	// Outlines only: tints and inner lines of two tracings on top of each other can't be read
	const overlays = buildOverlays(pts).filter((p) => p.kind === 'line');
	return {
		// Template order (the soft-tissue profile runs in this order)
		points: src.definition.points
			.filter((p) => pts.has(p.name))
			.map((p) => ({ name: p.name, type: typeOf.get(p.name) ?? 'standard', ...pts.get(p.name)! })),
		overlays,
		outlineExtent: overlays.flatMap((o) => [...o.d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((m) => ({ x: +m[1], y: +m[2] }))),
		imageSize: { width: src.imageWidth || 800, height: src.imageHeight || 600 },
		scaleFactor: calibrationScale(src.landmarks, src.calibrationMm)?.scaleFactor ?? null,
	};
}

const softTissue = (f: ComparisonRenderFile) => f.points.filter((p) => p.type === 'soft_tissue');

/** Whether a file contributes anything visible (outlines or a soft-tissue profile). */
export function hasRenderableContent(f: ComparisonRenderFile | null | undefined): boolean {
	return !!f && (f.overlays.length > 0 || softTissue(f).length > 2);
}

const pointOf = (f: ComparisonRenderFile, name: string): XY | null => f.points.find((p) => p.name === name) ?? null;
const anchorOf = (f: ComparisonRenderFile): XY => pointOf(f, 'S') ?? { x: f.imageSize.width / 2, y: f.imageSize.height / 2 };
const fitScale = (s: { width: number; height: number }, w: number, h: number) => Math.min(w / s.width, h / s.height);

/** Canvas px per image px per layer: common mm scale, else S–N normalised, else own fit. */
function contentScales(layers: ComparisonRenderLayer[], w: number, h: number): number[] {
	const fits = layers.map((l) => fitScale(l.file.imageSize, w, h));
	if (layers.length < 2) return fits;
	const calibrated = layers.map((l, i) => ({ sf: l.file.scaleFactor, i })).filter((e) => typeof e.sf === 'number' && e.sf > 0);
	if (calibrated.length >= 2) {
		const target = Math.min(...calibrated.map(({ sf, i }) => fits[i] * sf!));
		const out = [...fits];
		for (const { sf, i } of calibrated) out[i] = target / sf!;
		return out;
	}
	const sn = layers.map((l) => {
		const s = pointOf(l.file, 'S');
		const n = pointOf(l.file, 'N');
		return s && n ? Math.hypot(n.x - s.x, n.y - s.y) : 0;
	});
	if (sn.some((len) => !(len > 0))) return fits;
	const target = Math.min(...sn.map((len, i) => fits[i] * len));
	return sn.map((len) => target / len);
}

function lineAngle(f: ComparisonRenderFile, pair: [string, string]): number | null {
	const a = pointOf(f, pair[0]);
	const b = pointOf(f, pair[1]);
	if (!a || !b || (a.x === b.x && a.y === b.y)) return null;
	return Math.atan2(b.y - a.y, b.x - a.x);
}

const MAX_ALIGNMENT_ROTATION = Math.PI / 4;

/** Rotation about S aligning every layer's reference line with the first layer's. */
function rotations(layers: ComparisonRenderLayer[], alignment: ComparisonAlignment): number[] {
	const none = layers.map(() => 0);
	if (alignment === 'S' || layers.length < 2) return none;
	const pairs: [string, string][] = alignment === 'NL' ? [['Spa', 'Spp'], ['S', 'N']] : [['S', 'N']];
	const pair = pairs.find((p) => layers.every((l) => lineAngle(l.file, p) !== null));
	if (!pair) return none;
	const angles = layers.map((l) => lineAngle(l.file, pair)!);
	return angles.map((a) => {
		let r = angles[0] - a;
		if (r > Math.PI) r -= 2 * Math.PI;
		if (r <= -Math.PI) r += 2 * Math.PI;
		return Math.abs(r) <= MAX_ALIGNMENT_ROTATION ? r : 0;
	});
}

/** Which reference line the rotation actually used (for the legend), or null. */
export function alignmentUsed(files: ComparisonRenderFile[], alignment: ComparisonAlignment): 'NL' | 'SN' | null {
	if (alignment === 'S' || files.length < 2) return null;
	if (alignment === 'NL' && files.every((f) => lineAngle(f, ['Spa', 'Spp']) !== null)) return 'NL';
	return files.every((f) => lineAngle(f, ['S', 'N']) !== null) ? 'SN' : null;
}

/** How the tracings were sized against each other (for the legend). */
export function scaleMode(files: ComparisonRenderFile[]): 'mm' | 'sn' | 'own' {
	if (files.filter((f) => typeof f.scaleFactor === 'number' && f.scaleFactor > 0).length >= 2) return 'mm';
	return files.every((f) => pointOf(f, 'S') && pointOf(f, 'N')) ? 'sn' : 'own';
}

interface LayerTransform {
	contentScale: number;
	rotation: number;
	offset: XY;
}

interface RenderOptions {
	width: number;
	height: number;
	layers: ComparisonRenderLayer[];
	viewport: ComparisonViewport;
	view: CompareView;
	background: string;
	lineWidth?: number;
	/** Canvas px kept free for the controls lying on the picture. */
	inset?: { top: number; bottom: number };
}

function layerTransforms(o: RenderOptions): LayerTransform[] {
	const scales = contentScales(o.layers, o.width, o.height);
	const rots = rotations(o.layers, o.view.alignment);
	let minX = Infinity;
	let minY = Infinity;
	let maxX = -Infinity;
	let maxY = -Infinity;
	o.layers.forEach((l, i) => {
		if (!l.visible || !hasRenderableContent(l.file)) return;
		const a = anchorOf(l.file);
		const cos = Math.cos(rots[i]);
		const sin = Math.sin(rots[i]);
		// Anatomical points only — the ruler marks would pull the centring off the tracing
		for (const p of [...l.file.points.filter((p) => p.type !== 'reference' && p.type !== 'freehand'), ...l.file.outlineExtent]) {
			const dx = p.x - a.x;
			const dy = p.y - a.y;
			const x = scales[i] * (cos * dx - sin * dy);
			const y = scales[i] * (sin * dx + cos * dy);
			minX = Math.min(minX, x);
			maxX = Math.max(maxX, x);
			minY = Math.min(minY, y);
			maxY = Math.max(maxY, y);
		}
	});
	let offset = { x: 0, y: 0 };
	let fit = 1;
	if (maxX - minX > 1 && maxY - minY > 1) {
		const { top, bottom } = o.inset ?? { top: 0, bottom: 0 };
		// 0.92 leaves a margin around the tracing
		fit = Math.min((o.width * 0.92) / (maxX - minX), (Math.max(80, o.height - top - bottom) * 0.92) / (maxY - minY));
		offset = { x: (-fit * (minX + maxX)) / 2, y: (-fit * (minY + maxY)) / 2 + (top - bottom) / 2 };
	}
	return o.layers.map((_, i) => ({ contentScale: scales[i] * fit, rotation: rots[i], offset }));
}

function applyTransform(ctx: CanvasRenderingContext2D, f: ComparisonRenderFile, t: LayerTransform, o: RenderOptions) {
	const a = anchorOf(f);
	ctx.translate(o.width / 2 + o.viewport.translateX, o.height / 2 + o.viewport.translateY);
	ctx.scale(o.viewport.scale, o.viewport.scale);
	ctx.translate(t.offset.x, t.offset.y);
	ctx.scale(t.contentScale, t.contentScale);
	ctx.rotate(t.rotation);
	ctx.translate(-a.x, -a.y);
}

/** The clicked measurement in one tracing: construction, arc at the angle, value. `u` = one canvas px. */
function drawHighlight(ctx: CanvasRenderingContext2D, l: ComparisonRenderLayer, index: number, u: number, rotation: number, o: RenderOptions) {
	if (!l.highlight) return;
	const { geometry: g, label } = l.highlight;
	const w = o.lineWidth ?? 2;
	const line = (a: XY, b: XY, dash: number[]) => {
		ctx.setLineDash(dash.map((v) => v * u * w));
		ctx.beginPath();
		ctx.moveTo(a.x, a.y);
		ctx.lineTo(b.x, b.y);
		ctx.stroke();
	};
	ctx.lineWidth = w * 1.3 * u;
	for (const [a, b] of g.segments) line(a, b, []);
	for (const [a, b] of g.extensions) line(a, b, [3, 2.5]);
	if (g.perpendicular) line(g.perpendicular.from, g.perpendicular.foot, [2, 1.6]);
	ctx.setLineDash([]);
	const arc = vertexArc(g);
	if (arc) {
		ctx.beginPath();
		ctx.arc(arc.v.x, arc.v.y, (16 + index * 7) * w * u, arc.start, arc.start + arc.sweep, arc.sweep < 0);
		ctx.stroke();
	}
	const at = geometryAnchor(g);
	if (!at) return;
	// Upright text, 1 above the construction and 2 below it, so the values never cover each other
	ctx.translate(at.x, at.y);
	ctx.rotate(-rotation);
	const size = 6.5 * w * u;
	ctx.font = `600 ${size}px sans-serif`;
	const [x, y] = [8 * w * u, (index ? 1.9 : -0.9) * size];
	ctx.fillStyle = o.background;
	ctx.globalAlpha = 0.85;
	ctx.fillRect(x - size * 0.4, y - size * 1.05, ctx.measureText(label).width + size * 0.8, size * 1.45);
	ctx.globalAlpha = 1;
	ctx.fillStyle = l.color;
	ctx.fillText(label, x, y);
}

export function renderComparisonScene(ctx: CanvasRenderingContext2D, o: RenderOptions) {
	ctx.fillStyle = o.background;
	ctx.fillRect(0, 0, o.width, o.height);
	const transforms = layerTransforms(o);
	const { show } = o.view;
	const drawn = o.layers.map((l, i) => ({ l, i, t: transforms[i], u: 1 / (o.viewport.scale * transforms[i].contentScale) })).filter(({ l }) => l.visible && hasRenderableContent(l.file));
	const dimmed = drawn.some(({ l }) => l.highlight);
	const tracings: HTMLCanvasElement[] = [];
	for (const { l, t, u } of drawn) {
		const own = document.createElement('canvas');
		own.width = ctx.canvas.width;
		own.height = ctx.canvas.height;
		const c = own.getContext('2d');
		if (!c) continue;
		c.setTransform(ctx.getTransform());
		applyTransform(c, l.file, t, o);
		c.strokeStyle = l.color;
		c.lineWidth = (o.lineWidth ?? 2) * u;
		c.lineCap = 'round';
		c.lineJoin = 'round';
		for (const p of l.file.overlays) if (isToothOverlay(p.key) ? show.teeth : show.bone) c.stroke(new Path2D(p.d));
		const soft = softTissue(l.file);
		if (show.soft && soft.length > 2) c.stroke(new Path2D(smoothPath(soft)));
		tracings.push(own);
	}
	const [first, second] = tracings;
	if (second) {
		// The second gets the first drawn under it, then what both have in common in one grey
		const both = second.getContext('2d')!;
		const shared = document.createElement('canvas');
		shared.width = first.width;
		shared.height = first.height;
		const c = shared.getContext('2d')!;
		c.drawImage(first, 0, 0);
		c.globalCompositeOperation = 'destination-in';
		c.drawImage(second, 0, 0);
		c.globalCompositeOperation = 'source-in';
		c.fillStyle = SAME_COLOR;
		c.fillRect(0, 0, shared.width, shared.height);
		both.setTransform(1, 0, 0, 1, 0, 0);
		both.globalCompositeOperation = 'destination-over';
		both.drawImage(first, 0, 0);
		both.globalCompositeOperation = 'source-over';
		both.drawImage(shared, 0, 0);
	}
	ctx.save();
	ctx.setTransform(1, 0, 0, 1, 0, 0);
	ctx.globalAlpha = dimmed ? 0.45 : 1;
	if (first) ctx.drawImage(second ?? first, 0, 0);
	ctx.restore();
	for (const { l, i, t, u } of drawn) {
		ctx.save();
		applyTransform(ctx, l.file, t, o);
		ctx.strokeStyle = l.color;
		ctx.lineCap = 'round';
		drawHighlight(ctx, l, i, u, t.rotation, o);
		ctx.restore();
	}
}

/** Offscreen render for the PDF (white background, default zoom). */
export function renderComparisonToDataUrl(layers: ComparisonRenderLayer[], width: number, height: number, view: CompareView): string | null {
	const canvas = document.createElement('canvas');
	canvas.width = width;
	canvas.height = height;
	const ctx = canvas.getContext('2d');
	if (!ctx) return null;
	renderComparisonScene(ctx, { width, height, layers, viewport: IDENTITY_VIEWPORT, view, lineWidth: Math.max(3, width / 330), background: '#ffffff' });
	return canvas.toDataURL('image/png');
}

/** The chosen analyses as drawable layers (colour by side, also when only one is chosen). */
export function compareLayers(sources: (CompareSource | null)[], files: (ComparisonRenderFile | null)[], visible: boolean[], view: CompareView): ComparisonRenderLayer[] {
	return sources.flatMap((s, i) => {
		const file = files[i];
		if (!s || !file) return [];
		const geometry = view.selected ? highlightGeometry(s.definition, view.selected, s.landmarks) : null;
		const r = geometry ? resultsOf(s).find((x) => x.key === view.selected) : undefined;
		const label = r && r.value !== null ? `${r.label} ${num(Math.round(r.value * 10) / 10)}${unitSuffix(r.unit)}` : '';
		return [{ file, color: COMPARE_COLORS[i], visible: visible[i], highlight: geometry && label ? { geometry, label } : null }];
	});
}

/** How the tracings lie on each other and how they were sized, in words. */
export function compareLegend(files: (ComparisonRenderFile | null)[], alignment: ComparisonAlignment): string[] {
	const t = i18n.t.cephCompare;
	const both = files.filter((f): f is ComparisonRenderFile => !!f);
	if (both.length < 2) return [];
	const used = alignmentUsed(both, alignment);
	const size = scaleMode(both);
	return [
		alignment === 'S' ? t.legendS : used === 'NL' ? t.legendNL : used === 'SN' ? t.legendSN : t.legendNoLine,
		size === 'mm' ? t.scaleMm : size === 'sn' ? t.scaleSn : t.scaleOwn,
	];
}

// ── Measurements side by side ───────────────────────────────────────────────

export interface ComparisonRow {
	key: string;
	label: string;
	group: CephMeasurementGroup;
	unit: CephUnit;
	a: number | null;
	b: number | null;
	/** b − a */
	diff: number | null;
	norm: number | null;
	sd: number | null;
	statusA: CephMeasurementStatus | null;
	statusB: CephMeasurementStatus | null;
}

const GROUP_ORDER: CephMeasurementGroup[] = ['skeletal', 'dental', 'soft_tissue', 'custom', 'freehand'];

function statusFor(value: number | null, norm: number | null, sd: number | null): CephMeasurementStatus | null {
	if (value === null || norm === null || !(sd !== null && sd > 0)) return null;
	const d = Math.abs(value - norm);
	return d <= sd ? 'normal' : d <= 2 * sd ? 'warning' : 'alert';
}

/**
 * One row per measurement either analysis has (freehand distances excluded — they are
 * per-image, not comparable). The norm comes from the first analysis that defines it
 * (classic) and judges both values.
 */
export function compareResults(a: CephMeasurementResult[], b: CephMeasurementResult[]): ComparisonRow[] {
	const keys: string[] = [];
	for (const r of [...a, ...b]) if (r.group !== 'freehand' && !keys.includes(r.key)) keys.push(r.key);
	const rows = keys.map((key) => {
		const ra = a.find((r) => r.key === key);
		const rb = b.find((r) => r.key === key);
		const src = ra?.norm != null ? ra : rb?.norm != null ? rb : (ra ?? rb)!;
		const va = ra?.value ?? null;
		const vb = rb?.value ?? null;
		const norm = src.norm ?? null;
		const sd = src.sd ?? null;
		return {
			key,
			label: (ra ?? rb)!.label,
			group: (ra ?? rb)!.group,
			unit: (ra ?? rb)!.unit,
			a: va,
			b: vb,
			diff: va !== null && vb !== null ? Math.round((vb - va) * 10) / 10 : null,
			norm,
			sd,
			statusA: statusFor(va, norm, sd),
			statusB: statusFor(vb, norm, sd),
		} satisfies ComparisonRow;
	});
	// Group order, template order inside a group
	return rows.sort((x, y) => GROUP_ORDER.indexOf(x.group) - GROUP_ORDER.indexOf(y.group));
}

/** Number of normal / warning / alert values per analysis; `good` = the change is an improvement (null = none). */
export const compareSummary = (rows: ComparisonRow[]) =>
	(['normal', 'warning', 'alert'] as const).map((s) => {
		const a = rows.filter((r) => r.statusA === s).length;
		const b = rows.filter((r) => r.statusB === s).length;
		return { s, a, b, change: b - a, good: a === b ? null : s === 'normal' ? b > a : b < a };
	});

export const resultsOf = (s: CompareSource) => shownResults(computeResults(s.definition, s.landmarks, s.calibrationMm, s.freehand));

/** Classic's change threshold for highlighting a difference between the two analyses. */
export const NOTABLE_CHANGE = 2;
export const isNotable = (diff: number | null) => diff !== null && Math.abs(diff) > NOTABLE_CHANGE;

// ── Trend over all analyses ─────────────────────────────────────────────────

export interface TrendColumn {
	entryId: number;
	date: string;
	file: string;
}

export interface TrendRow {
	key: string;
	label: string;
	group: CephMeasurementGroup;
	unit: CephUnit;
	norm: number | null;
	sd: number | null;
	/** One value per column (null = not measured in that analysis). */
	values: (number | null)[];
	statuses: (CephMeasurementStatus | null)[];
	/** Last measured − first measured, when measured at least twice. */
	change: number | null;
}

/**
 * Measurements of every analysis of the patient, oldest first, from the values stored in
 * each `ceph_analysis` entry (the same values the timeline card and the export show).
 */
export function trendTable(entries: { entry: TimelineEntry; data: CephAnalysisChartData }[]): { columns: TrendColumn[]; rows: TrendRow[] } {
	const sorted = [...entries].sort((x, y) => (x.entry.entry_date ?? '').localeCompare(y.entry.entry_date ?? '') || x.entry.id - y.entry.id);
	const columns = sorted.map((x) => ({ entryId: x.entry.id, date: x.entry.entry_date ?? '', file: x.data.file }));
	const rows: TrendRow[] = [];
	sorted.forEach((x, col) => {
		for (const m of x.data.measurements) {
			if (m.group === 'freehand') continue;
			let row = rows.find((r) => r.key === m.key);
			if (!row) {
				row = { key: m.key, label: m.label, group: m.group, unit: m.unit, norm: m.norm, sd: m.sd, values: columns.map(() => null), statuses: columns.map(() => null), change: null };
				rows.push(row);
			}
			row.values[col] = m.value;
			row.statuses[col] = m.status;
			// The newest analysis' norm is the one shown
			if (m.norm != null) {
				row.norm = m.norm;
				row.sd = m.sd;
			}
		}
	});
	for (const r of rows) {
		const measured = r.values.filter((v): v is number => v !== null);
		r.change = measured.length >= 2 ? Math.round((measured[measured.length - 1] - measured[0]) * 10) / 10 : null;
	}
	rows.sort((x, y) => GROUP_ORDER.indexOf(x.group) - GROUP_ORDER.indexOf(y.group));
	return { columns, rows };
}
