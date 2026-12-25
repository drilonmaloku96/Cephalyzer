/**
 * Comparison of cephalometric analyses — port of classic Cephalyzer's `comparison-render.ts`
 * and `comparison-data.ts`, plus the measurement trend over all of a patient's analyses.
 *
 * Superimposition (classic's rules): each tracing is anchored at its own S point; rotated
 * about S so a reference line is parallel across tracings (palatal plane Spa–Spp, falling
 * back to S–N; S–N; or no rotation), rotations above 45° are ignored (misplaced landmarks
 * or opposite facing); scaled to a common mm scale when both are calibrated, else
 * normalised on S–N length; the default view fits and centres the union of the tracings.
 * Drawn are the anatomical outlines (`overlays.ts`) and the soft-tissue profile — on
 * screen dashed on dark, in the PDF solid on white.
 */
import type { CephAnalysisChartData, CephFreehandDistance, CephLandmark, CephMeasurementGroup, CephMeasurementResult, CephMeasurementStatus, CephTemplate, CephUnit, TimelineEntry } from '$lib/types';
import type { XY } from './geometry';
import { allPoints, calibrationScale, computeResults } from './analysis';
import { buildOverlays, type CephOverlayPath } from './overlays';

/** Classic's layer colours: first analysis red, second blue. */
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
}

export const IDENTITY_VIEWPORT: ComparisonViewport = { scale: 1, translateX: 0, translateY: 0 };

export function toRenderFile(src: CompareSource): ComparisonRenderFile {
	const pts = allPoints(src.definition, src.landmarks);
	const typeOf = new Map(src.definition.points.map((p) => [p.name, p.type]));
	return {
		// Template order (the soft-tissue profile runs in this order)
		points: src.definition.points
			.filter((p) => pts.has(p.name))
			.map((p) => ({ name: p.name, type: typeOf.get(p.name) ?? 'standard', ...pts.get(p.name)! })),
		overlays: buildOverlays(pts),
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
	/** Dashed outlines (screen) vs solid (print) */
	dashed: boolean;
	alignment: ComparisonAlignment;
	lineWidth?: number;
	background?: string;
}

function layerTransforms(o: RenderOptions): LayerTransform[] {
	const scales = contentScales(o.layers, o.width, o.height);
	const rots = rotations(o.layers, o.alignment);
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
		for (const p of l.file.points) {
			if (p.type === 'reference' || p.type === 'freehand') continue;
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
		// 0.85 leaves room for outline curves bulging past the landmarks
		fit = Math.min((o.width * 0.85) / (maxX - minX), (o.height * 0.85) / (maxY - minY));
		offset = { x: (-fit * (minX + maxX)) / 2, y: (-fit * (minY + maxY)) / 2 };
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

export function renderComparisonScene(ctx: CanvasRenderingContext2D, o: RenderOptions) {
	if (o.background) {
		ctx.fillStyle = o.background;
		ctx.fillRect(0, 0, o.width, o.height);
	}
	const transforms = layerTransforms(o);
	o.layers.forEach((l, i) => {
		if (!l.visible || !hasRenderableContent(l.file)) return;
		const t = transforms[i];
		// Stroke widths / dashes in canvas px, independent of zoom and image size
		const px = o.viewport.scale * t.contentScale;
		const width = (o.lineWidth ?? 2.5) / px;
		ctx.save();
		applyTransform(ctx, l.file, t, o);
		ctx.strokeStyle = l.color;
		ctx.lineWidth = width;
		ctx.lineCap = 'round';
		ctx.lineJoin = 'round';
		ctx.setLineDash(o.dashed ? [8 / px, 4 / px] : []);
		for (const p of l.file.overlays) ctx.stroke(new Path2D(p.d));
		const soft = softTissue(l.file);
		if (soft.length > 2) {
			ctx.setLineDash([]);
			ctx.beginPath();
			ctx.moveTo(soft[0].x, soft[0].y);
			for (let k = 1; k < soft.length - 1; k++) {
				ctx.quadraticCurveTo(soft[k].x, soft[k].y, (soft[k].x + soft[k + 1].x) / 2, (soft[k].y + soft[k + 1].y) / 2);
			}
			ctx.lineTo(soft[soft.length - 1].x, soft[soft.length - 1].y);
			ctx.stroke();
		}
		ctx.restore();
	});
}

/** Offscreen render for the PDF (white background, solid lines, default view). */
export function renderComparisonToDataUrl(layers: ComparisonRenderLayer[], width: number, height: number, alignment: ComparisonAlignment): string | null {
	const canvas = document.createElement('canvas');
	canvas.width = width;
	canvas.height = height;
	const ctx = canvas.getContext('2d');
	if (!ctx) return null;
	renderComparisonScene(ctx, {
		width,
		height,
		layers,
		viewport: IDENTITY_VIEWPORT,
		dashed: false,
		alignment,
		lineWidth: Math.max(3, width / 400),
		background: '#ffffff',
	});
	return canvas.toDataURL('image/png');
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

export const resultsOf = (s: CompareSource) => computeResults(s.definition, s.landmarks, s.calibrationMm, s.freehand);

/** Classic's change threshold for highlighting a difference between the two analyses. */
export const NOTABLE_CHANGE = 2;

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
