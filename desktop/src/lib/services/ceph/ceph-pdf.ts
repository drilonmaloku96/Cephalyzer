/**
 * Cephalometric analysis report — A4 landscape PDF (jsPDF): traced radiograph on the left from the
 * top to the bottom margin; right of it the title block, one compact table with striped rows
 * (measurements, then measured distances) and the notes; optional Harmony Box page, page numbers. The table picks the largest type size at which every row fits
 * page 1; only when even the smallest doesn't, it continues — always in the same column widths,
 * never stretched over the page, so the values stay next to their names.
 * All text goes through pdfText() (jsPDF's standard fonts are WinAnsi only).
 */
import { unitSuffix } from '$lib/services/ceph/units';
import { jsPDF } from 'jspdf';
import type { CephFreehandDistance, CephMeasurementGroup, CephMeasurementResult, CephTemplate } from '$lib/types';
import { pdfText } from '$lib/services/pdf-text';
import { i18n } from '$lib/i18n';
import { num } from '$lib/i18n/clinical';
import { freehandMm, geometryAnchor, vertexArc, type CephScale, type ShownMeasurement } from './analysis';
import { smoothPath, type XY } from './geometry';
import { CALIBRATION_POINTS, landmarkCode } from './standard-template';
import { HARMONY_COLUMNS, SNA_BANDS, bandPct, entryPct, harmonyLinePct, valuePct } from './harmony';
import { OVERLAY_HALO, overlayStyle, type CephOverlayPath } from './overlays';

const PAGE_W = 297;
const PAGE_H = 210;
const MARGIN = 12;
/** The radiograph takes the full height of the page; what is wider than this is cut at the sides. */
const IMAGE_H = PAGE_H - MARGIN * 2;
const IMAGE_MAX_W = 128;
const GAP = 6;
/** Table density: 1 = 8.2 pt body text. */
const DENSITIES = [1, 0.95, 0.9, 0.85, 0.8, 0.76];
const MAX_RENDER_EDGE = 2400;

// ── Traced image ────────────────────────────────────────────────────────────

export interface TracingImageInput {
	imageDataUrl: string;
	/** Coordinate frame (original natural size). */
	width: number;
	height: number;
	definition: CephTemplate;
	points: Map<string, XY>;
	freehand: CephFreehandDistance[];
	scale: CephScale | null;
	/** Layers as shown on screen (classic's PDF drew what was visible). */
	layers: { lines: boolean; softTissue: boolean };
	overlays: CephOverlayPath[];
	/** Measurement constructions shown on screen — printed the same way. */
	shown: ShownMeasurement[];
}

/**
 * Part of the radiograph that is printed, in image px: its full height, and as much of its width
 * as the report's image column has room for, centred on the tracing — never distorted. The tracing
 * is never cut: where it is wider than that, the picture keeps it whole with black above and below.
 */
function printedPart(input: TracingImageInput): { x: number; y: number; w: number; h: number } {
	const { width, height } = input;
	const aspect = IMAGE_MAX_W / IMAGE_H;
	if (width <= height * aspect) return { x: 0, y: 0, w: width, h: height };
	const span = (pts: XY[]) => {
		const pad = height * 0.05; // room for the codes beside the points
		const xs = pts.map((p) => p.x);
		return { from: Math.max(0, Math.min(...xs) - pad), to: Math.min(width, Math.max(...xs) + pad) };
	};
	const marks = CALIBRATION_POINTS as readonly string[];
	const anatomy = [...[...input.points].filter(([n]) => !marks.includes(n)).map(([, p]) => p), ...input.freehand.flatMap((f) => [f.a, f.b])];
	// The nose stays in the picture when its points aren't part of the template
	const [n, sella] = [input.points.get('N'), input.points.get('S')];
	if (n && sella) anatomy.push({ x: n.x + (n.x - sella.x) * 0.35, y: n.y });
	const all = [...anatomy, ...marks.flatMap((n) => input.points.get(n) ?? [])];
	if (!all.length) return { x: (width - height * aspect) / 2, y: 0, w: height * aspect, h: height };
	let w = height * aspect;
	// With the ruler marks when they fit, too
	let keep = span(all);
	if (keep.to - keep.from > w && anatomy.length) keep = span(anatomy);
	w = Math.max(w, keep.to - keep.from);
	const h = w / aspect;
	const x = Math.min(width - w, Math.max(0, (keep.from + keep.to - w) / 2));
	return { x, y: (height - h) / 2, w, h };
}

/** Flattens the radiograph + tracing onto a canvas (JPEG data URL) for the PDF. */
export async function renderTracingImage(input: TracingImageInput): Promise<{ dataUrl: string; width: number; height: number }> {
	const img = new Image();
	img.src = input.imageDataUrl;
	await img.decode();
	const part = printedPart(input);
	// Small pictures are enlarged, so lines and codes stay sharp in print
	const k = MAX_RENDER_EDGE / Math.max(part.w, part.h);
	const canvas = document.createElement('canvas');
	canvas.width = Math.round(part.w * k);
	canvas.height = Math.round(part.h * k);
	const ctx = canvas.getContext('2d');
	if (!ctx) return { dataUrl: input.imageDataUrl, width: input.width, height: input.height };
	ctx.fillStyle = '#000';
	ctx.fillRect(0, 0, canvas.width, canvas.height);
	ctx.scale(k, k);
	ctx.translate(-part.x, -part.y);
	ctx.drawImage(img, 0, 0, input.width, input.height);

	const u = Math.max(part.w, part.h) / 900; // one "screen pixel" at report size
	const at = (n: string) => input.points.get(n);
	ctx.lineCap = 'round';
	ctx.lineJoin = 'round';

	// Template lines
	for (const l of input.layers.lines ? input.definition.lines : []) {
		const a = at(l.pointNames[0]);
		const b = at(l.pointNames[1]);
		if (!l.visible || !a || !b) continue;
		ctx.strokeStyle = l.color ?? 'rgba(255,255,255,0.7)';
		ctx.lineWidth = 1.4 * u;
		ctx.beginPath();
		ctx.moveTo(a.x, a.y);
		ctx.lineTo(b.x, b.y);
		ctx.stroke();
	}

	// Soft-tissue profile (same curve as on screen)
	const soft = input.definition.points.filter((p) => p.type === 'soft_tissue').map((p) => at(p.name)).filter((p): p is XY => !!p);
	if (input.layers.softTissue && soft.length >= 3) {
		ctx.strokeStyle = 'rgba(255,255,255,0.85)';
		ctx.lineWidth = 1.6 * u;
		ctx.stroke(new Path2D(smoothPath(soft)));
	}

	// Anatomical overlays
	for (const o of input.overlays) {
		const path = new Path2D(o.d);
		const s = overlayStyle(o);
		if (s.fill) {
			ctx.fillStyle = s.fill;
			ctx.fill(path);
		}
		for (const [color, width] of [[s.halo ? OVERLAY_HALO : null, s.halo], [s.stroke, s.width]] as const) {
			if (!color) continue;
			ctx.strokeStyle = color;
			ctx.lineWidth = width * u;
			ctx.stroke(path);
		}
	}

	// Calibration bar
	const c1 = at(CALIBRATION_POINTS[0]);
	const c2 = at(CALIBRATION_POINTS[1]);
	if (c1 && c2 && input.scale) {
		ctx.strokeStyle = 'rgba(255,255,255,0.7)';
		ctx.lineWidth = 1.6 * u;
		ctx.beginPath();
		ctx.moveTo(c1.x, c1.y);
		ctx.lineTo(c2.x, c2.y);
		ctx.stroke();
		ctx.font = `500 ${11 * u}px sans-serif`;
		ctx.textAlign = 'center';
		ctx.fillStyle = 'rgba(255,255,255,0.9)';
		ctx.fillText(`${num(input.scale.realWorldDistance)}mm`, (c1.x + c2.x) / 2, (c1.y + c2.y) / 2 - 8 * u);
		ctx.textAlign = 'start';
	}

	// Freehand distances
	ctx.font = `600 ${11 * u}px sans-serif`;
	for (const f of input.freehand) {
		ctx.strokeStyle = '#34d399';
		ctx.lineWidth = 1.8 * u;
		ctx.beginPath();
		ctx.moveTo(f.a.x, f.a.y);
		ctx.lineTo(f.b.x, f.b.y);
		ctx.stroke();
		const mm = freehandMm(f, input.scale);
		const label = `${f.name}${mm === null ? '' : ` ${num(mm)} mm`}`;
		ctx.fillStyle = '#a7f3d0';
		ctx.fillText(label, (f.a.x + f.b.x) / 2 + 4 * u, (f.a.y + f.b.y) / 2 - 4 * u);
	}

	// Shown measurement constructions (as on screen: colour, dashed extensions, arc, value)
	for (const m of input.shown) {
		const g = m.geometry;
		ctx.save();
		ctx.strokeStyle = m.color;
		ctx.setLineDash([5 * u, 4 * u]);
		ctx.lineWidth = 1.5 * u;
		for (const [a, b] of g.extensions) {
			ctx.beginPath();
			ctx.moveTo(a.x, a.y);
			ctx.lineTo(b.x, b.y);
			ctx.stroke();
		}
		ctx.setLineDash([]);
		for (const [a, b] of g.segments) {
			ctx.strokeStyle = 'rgba(0,0,0,0.55)';
			ctx.lineWidth = 4.5 * u;
			ctx.beginPath();
			ctx.moveTo(a.x, a.y);
			ctx.lineTo(b.x, b.y);
			ctx.stroke();
			ctx.strokeStyle = m.color;
			ctx.lineWidth = 2.2 * u;
			ctx.stroke();
		}
		if (g.perpendicular) {
			ctx.setLineDash([4 * u, 3 * u]);
			ctx.lineWidth = 2 * u;
			ctx.beginPath();
			ctx.moveTo(g.perpendicular.from.x, g.perpendicular.from.y);
			ctx.lineTo(g.perpendicular.foot.x, g.perpendicular.foot.y);
			ctx.stroke();
			ctx.setLineDash([]);
		}
		const arc = vertexArc(g);
		if (arc) {
			ctx.setLineDash([3 * u, 3 * u]);
			ctx.lineWidth = 1.6 * u;
			ctx.beginPath();
			ctx.arc(arc.v.x, arc.v.y, 34 * u, arc.start, arc.start + arc.sweep, arc.sweep < 0);
			ctx.stroke();
			ctx.setLineDash([]);
		}
		ctx.restore();
	}

	// Landmarks: crosshair + code
	for (const p of input.definition.points) {
		const m = at(p.name);
		if (!m || p.type === 'soft_tissue' || p.type === 'freehand') continue;
		const color = p.type === 'intersection' ? '#fbbf24' : p.type === 'reference' ? '#f87171' : '#ffffff';
		const arm = 5 * u;
		ctx.strokeStyle = 'rgba(0,0,0,0.6)';
		ctx.lineWidth = 3.4 * u;
		ctx.beginPath();
		ctx.moveTo(m.x - arm, m.y);
		ctx.lineTo(m.x + arm, m.y);
		ctx.moveTo(m.x, m.y - arm);
		ctx.lineTo(m.x, m.y + arm);
		ctx.stroke();
		ctx.strokeStyle = color;
		ctx.lineWidth = 1.4 * u;
		ctx.stroke();
		const code = landmarkCode(p.name);
		ctx.lineWidth = 3 * u;
		ctx.strokeStyle = 'rgba(0,0,0,0.75)';
		ctx.strokeText(code, m.x + arm + 2 * u, m.y - arm);
		ctx.fillStyle = 'rgba(255,255,255,0.95)';
		ctx.fillText(code, m.x + arm + 2 * u, m.y - arm);
	}

	// Values of the shown measurements last, so landmark codes never cover them
	for (const m of input.shown) {
		const anchor = geometryAnchor(m.geometry);
		if (!anchor) continue;
		ctx.font = `600 ${10 * u}px sans-serif`;
		const w = ctx.measureText(m.label).width;
		const lx = anchor.x + 14 * u;
		const ly = anchor.y + 20 * u;
		ctx.fillStyle = 'rgba(0,0,0,0.7)';
		ctx.fillRect(lx - 4 * u, ly - 10 * u, w + 8 * u, 14 * u);
		ctx.fillStyle = m.color;
		ctx.fillText(m.label, lx, ly);
	}

	return { dataUrl: canvas.toDataURL('image/jpeg', 0.92), width: canvas.width, height: canvas.height };
}

// ── PDF ─────────────────────────────────────────────────────────────────────

export interface CephPdfInput {
	tracedImage: { dataUrl: string; width: number; height: number };
	patientName: string;
	dateStr: string;
	templateName: string;
	/** File name of the X-ray (or .ceph) shown in the header. */
	imageName: string;
	results: CephMeasurementResult[];
	calibrated: boolean;
	notes: string;
	includeHarmony: boolean;
	harmonyOffset: number;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
	const bytes = new Uint8Array(buffer);
	let binary = '';
	for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
	return btoa(binary);
}

const fmt = (v: number) => num(Math.round(v * 10) / 10);
const unitOf = (r: CephMeasurementResult) => unitSuffix(r.unit);

/** Returns the PDF as base64 without a data: prefix. */
export function generateCephPdf(input: CephPdfInput): string {
	const t = i18n.t.ceph;
	const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
	const contentBottom = PAGE_H - MARGIN; // the page number stands in the margin
	const T = (s: string) => pdfText(s);

	// ── Page 1: tracing left, full height ──
	const img = input.tracedImage;
	const drawW = Math.min(IMAGE_MAX_W, (IMAGE_H * img.width) / img.height);
	const drawH = (drawW * img.height) / img.width;
	doc.addImage(img.dataUrl, 'JPEG', MARGIN, MARGIN + (IMAGE_H - drawH) / 2, drawW, drawH);
	const width = PAGE_W - MARGIN * 2 - drawW - GAP;
	let x0 = MARGIN + drawW + GAP;

	/** Title block: title + date, then patient / image / template — right of the tracing on page 1, across the page later. */
	function header(cont: boolean): number {
		const left = cont ? MARGIN : x0;
		let y = MARGIN + 4;
		doc.setTextColor(0, 0, 0);
		doc.setFont('helvetica', 'bold');
		doc.setFontSize(cont ? 10 : 14);
		doc.text(T(cont ? input.patientName || t.pdf.reportTitle : t.pdf.reportTitle), left, y);
		doc.setFont('helvetica', 'normal');
		doc.setFontSize(9);
		doc.text(T(input.dateStr), PAGE_W - MARGIN, y, { align: 'right' });
		if (!cont) {
			y += 5.5;
			doc.setFontSize(8.5);
			let x = left;
			for (const [label, value] of [
				[t.pdf.patient, input.patientName],
				[t.pdf.image, input.imageName],
				[t.pdf.template, input.templateName],
			] as const) {
				if (!value) continue;
				doc.setFont('helvetica', 'bold');
				let text = T(value);
				const room = PAGE_W - MARGIN - left - doc.getTextWidth(T(label)) - 3;
				while (text.length > 4 && doc.getTextWidth(text) > room) text = `${text.slice(0, -4)}...`;
				const w = doc.getTextWidth(text);
				doc.setFont('helvetica', 'normal');
				const lw = doc.getTextWidth(T(label)) + 2;
				if (x > left && x + lw + w > PAGE_W - MARGIN) {
					x = left;
					y += 4.2;
				}
				doc.setTextColor(120, 120, 120);
				doc.text(T(label), x, y);
				doc.setTextColor(0, 0, 0);
				doc.setFont('helvetica', 'bold');
				doc.text(text, x + lw, y);
				x += lw + w + 7;
			}
			doc.setFont('helvetica', 'normal');
			return y + 3.5;
		}
		doc.setDrawColor(170, 170, 170);
		doc.setLineWidth(0.3);
		doc.line(MARGIN, y + 3, PAGE_W - MARGIN, y + 3);
		return y + 7;
	}

	// ── Table (right of the image; same widths on later pages) ──
	const bodyTop = header(false);
	const PAD = 1.6;
	let y = bodyTop;
	let contTop = bodyTop;
	type Rgb = [number, number, number];
	const GREY: Rgb = [105, 105, 105];

	const statusRgb = (r: CephMeasurementResult): Rgb =>
		r.status === 'alert' ? [190, 60, 50] : r.status === 'warning' ? [170, 112, 20] : r.status === 'normal' ? [25, 120, 75] : [0, 0, 0];
	const GROUPS: CephMeasurementGroup[] = ['skeletal', 'dental', 'soft_tissue', 'custom', 'freehand'];
	const groups = GROUPS.map((g) => ({ g, rows: input.results.filter((r) => r.group === g) })).filter((x) => x.rows.length);

	// The order of the clinic's own sheet: name, norm, value, difference; the interpretation takes what is left
	const COLS = [
		{ label: t.pdf.measurement, w: 38, align: 'left' },
		{ label: t.pdf.norm, w: 24, align: 'left' },
		{ label: t.pdf.value, w: 16, align: 'right' },
		{ label: t.pdf.difference, w: 15, align: 'right' },
		{ label: t.pdf.interpretation, w: width - 93, align: 'left' },
	] as const;
	const colX = (i: number) => x0 + COLS.slice(0, i).reduce((sum, c) => sum + c.w, 0);

	/** All measures of one density: type size (pt), row height, wrapped texts, total height. */
	function layout(k: number) {
		const size = 8.2 * k;
		const lead = 3.05 * k; // line distance
		const pad = 1.75 * k; // row height beyond its lines
		const head = lead + pad + 0.8;
		const band = lead + 1.5 * k;
		const wrap = (s: string, w: number, pt: number) => {
			doc.setFont('helvetica', 'normal');
			doc.setFontSize(pt);
			return s ? (doc.splitTextToSize(T(s), w - PAD * 2) as string[]) : [];
		};
		const body = groups.map(({ g, rows }) => ({
			g,
			rows: rows.map((r) => {
				const label = wrap(r.label, COLS[0].w, size);
				const text = wrap(r.value === null ? t.pdf.notMeasured : (r.interpretation ?? ''), COLS[4].w, size * 0.92);
				return { r, label, text, h: Math.max(1, label.length, text.length) * lead + pad };
			}),
		}));
		return { size, lead, pad, head, band, body, height: head + body.reduce((sum, b) => sum + band + b.rows.reduce((h, r) => h + r.h, 0), 0) };
	}

	const notes = input.notes.trim();
	const NOTES_GAP = 3;
	const notesPad = 3;
	const notesHeight = (lines: number) => 8 + lines * 3.7 + 1;
	function notesLines(w: number): string[] {
		doc.setFont('helvetica', 'normal');
		doc.setFontSize(8.2);
		return notes.split('\n').flatMap((p) => (p ? (doc.splitTextToSize(T(p), w - notesPad * 2) as string[]) : ['']));
	}

	if (groups.length) {
		const room = contentBottom - bodyTop - (input.calibrated ? 0 : 6);
		const candidates = DENSITIES.map(layout);
		const forNotes = notes ? NOTES_GAP + notesHeight(notesLines(width).length) : 0;
		// Largest type at which the notes fit under it, else the table alone; when it needs a
		// second page anyway, there is no point in small type
		const L = candidates.find((c) => c.height + forNotes <= room) ?? candidates.find((c) => c.height <= room) ?? candidates[1];
		let segTop = y;
		let striped = false;

		const head = () => {
			segTop = y;
			doc.setFillColor(38, 66, 64);
			doc.rect(x0, y, width, L.head, 'F');
			doc.setFont('helvetica', 'bold');
			doc.setFontSize(L.size);
			doc.setTextColor(255, 255, 255);
			COLS.forEach((c, i) => doc.text(T(c.label), c.align === 'right' ? colX(i) + c.w - PAD : colX(i) + PAD, y + L.head / 2, { align: c.align, baseline: 'middle' }));
			y += L.head;
		};
		const close = () => {
			doc.setDrawColor(150, 160, 158);
			doc.setLineWidth(0.25);
			doc.rect(x0, segTop, width, y - segTop);
		};
		const breakIfNeeded = (h: number) => {
			if (y + h <= contentBottom) return;
			close();
			doc.addPage('a4', 'landscape');
			y = contTop = header(true);
			x0 = MARGIN;
			head();
		};

		head();
		for (const { g, rows } of L.body) {
			breakIfNeeded(L.band + rows[0].h);
			doc.setFillColor(203, 221, 217);
			doc.rect(x0, y, width, L.band, 'F');
			doc.setFont('helvetica', 'bold');
			doc.setFontSize(L.size * 0.9);
			doc.setTextColor(14, 78, 71);
			doc.text(T((g === 'freehand' ? t.pdf.distances : t.groups[g]).toUpperCase()), x0 + PAD, y + L.band / 2, { baseline: 'middle' });
			y += L.band;
			striped = false;
			for (const { r, label, text, h } of rows) {
				breakIfNeeded(h);
				// Every other row darker across the whole table: name, value and norm stay on one line for the eye
				if (striped) {
					doc.setFillColor(229, 236, 235);
					doc.rect(x0, y, width, h, 'F');
				}
				striped = !striped;
				const cell = (i: number, lines: string[], o: { bold?: boolean; italic?: boolean; rgb?: Rgb; size?: number } = {}) => {
					if (!lines.length) return;
					doc.setFont('helvetica', o.bold ? 'bold' : o.italic ? 'italic' : 'normal');
					doc.setFontSize(o.size ?? L.size);
					doc.setTextColor(...(o.rgb ?? ([20, 20, 20] as Rgb)));
					const c = COLS[i];
					const top = y + (h - (lines.length - 1) * L.lead) / 2;
					lines.forEach((line, n) => doc.text(line, c.align === 'right' ? colX(i) + c.w - PAD : colX(i) + PAD, top + n * L.lead, { align: c.align, baseline: 'middle' }));
				};
				const diff = r.norm !== null && r.value !== null ? r.value - r.norm : null;
				cell(0, label);
				cell(1, [r.norm !== null ? T(`${fmt(r.norm)}${unitOf(r)} ± ${fmt(r.sd ?? 0)}`) : '-'], { rgb: GREY });
				if (r.value === null) cell(2, ['-'], { rgb: [150, 150, 150] });
				else cell(2, [T(`${fmt(r.value)}${unitOf(r)}`)], { bold: true, rgb: statusRgb(r) });
				if (diff !== null) cell(3, [T(`${diff > 0 ? '+' : ''}${fmt(diff)}`)], { rgb: statusRgb(r) });
				cell(4, text, { size: L.size * 0.92, italic: r.value === null, rgb: r.value === null ? [120, 120, 120] : [50, 50, 50] });
				y += h;
			}
		}
		close();
		if (!input.calibrated) {
			doc.setFont('helvetica', 'italic');
			doc.setFontSize(8);
			doc.setTextColor(120, 120, 120);
			doc.text(T(t.pdf.notCalibrated), x0, y + 4);
			doc.setTextColor(0, 0, 0);
			y += 6;
		}
	}

	// ── Clinical notes: under the table, or beside it where it continued on a later page ──
	if (notes) {
		const beside = x0 === MARGIN && y > contTop;
		let box = beside ? { x: MARGIN + width + GAP, y: contTop, w: drawW } : { x: x0, y: y + NOTES_GAP, w: width };
		let lines = notesLines(box.w);
		if (box.y + Math.min(notesHeight(lines.length), 40) > contentBottom) {
			doc.addPage('a4', 'landscape');
			box = { x: MARGIN, y: header(true), w: PAGE_W - MARGIN * 2 };
			lines = notesLines(box.w);
		}
		let ly = box.y;
		let start = box.y;
		const frame = (endY: number) => {
			doc.setDrawColor(150, 160, 158);
			doc.setLineWidth(0.25);
			doc.rect(box.x, start, box.w, endY - start);
		};
		doc.setFont('helvetica', 'bold');
		doc.setFontSize(9);
		doc.setTextColor(0, 0, 0);
		doc.text(T(t.pdf.notes), box.x + notesPad, ly + 4.5);
		ly += 8.5;
		doc.setFont('helvetica', 'normal');
		doc.setFontSize(8.2);
		for (const line of lines) {
			if (ly > contentBottom - 1) {
				frame(ly - 2);
				doc.addPage('a4', 'landscape');
				start = ly = header(true);
				box.x = MARGIN;
				ly += 5;
				doc.setFont('helvetica', 'normal');
				doc.setFontSize(8.2);
			}
			if (line) doc.text(line, box.x + notesPad, ly);
			ly += 3.7;
		}
		frame(ly - 0.5);
	}

	if (input.includeHarmony) drawHarmonyPage(doc, input, header);

	// ── Page numbers ──
	const total = doc.getNumberOfPages();
	for (let p = 1; p <= total; p++) {
		doc.setPage(p);
		doc.setFont('helvetica', 'normal');
		doc.setFontSize(8);
		doc.setTextColor(140, 140, 140);
		doc.text(T(t.pdf.page.replace('{n}', String(p)).replace('{total}', String(total))), PAGE_W - MARGIN, PAGE_H - MARGIN + 6, { align: 'right' });
	}
	doc.setTextColor(0, 0, 0);
	return arrayBufferToBase64(doc.output('arraybuffer'));
}

/** Harmony Box page, drawn with the same layout math as the on-screen panel. */
function drawHarmonyPage(doc: jsPDF, input: CephPdfInput, header: (cont: boolean) => number) {
	const t = i18n.t.ceph;
	doc.addPage('a4', 'landscape');
	const top0 = header(true);
	doc.setFont('helvetica', 'bold');
	doc.setFontSize(12);
	doc.text(pdfText(t.harmonyBox), MARGIN, top0 + 2);

	const values: Record<string, number | null> = {};
	for (const col of HARMONY_COLUMNS) values[col.key] = input.results.find((r) => r.key === col.key)?.value ?? null;

	const left = MARGIN + 46;
	const right = PAGE_W - MARGIN - 40;
	const top = top0 + 16;
	const bottom = PAGE_H - MARGIN - 8;
	const colW = (right - left) / HARMONY_COLUMNS.length;
	const ladderH = bottom - top;
	const yAt = (pct: number) => top + (pct / 100) * ladderH;
	const cx = (i: number) => left + colW * i + colW / 2;
	const linePct = harmonyLinePct(values['SNA'], input.harmonyOffset);

	// Band
	doc.setFillColor(214, 237, 224);
	HARMONY_COLUMNS.forEach((col, i) => {
		const band = bandPct(col.key, linePct);
		if (band) doc.rect(left + colW * i + 1, yAt(band.top), colW - 2, (band.height / 100) * ladderH, 'F');
	});

	// SNA classification
	const bandRgb = { retrognathic: [209, 73, 63], orthognathic: [207, 155, 52], prognathic: [59, 127, 212] } as const;
	for (const b of SNA_BANDS) {
		const [r, g, bl] = bandRgb[b.key];
		doc.setFillColor(r, g, bl);
		doc.rect(left - 6, yAt(b.top), 1.2, yAt(b.bottom) - yAt(b.top), 'F');
		doc.setTextColor(r, g, bl);
		doc.setFont('helvetica', 'bold');
		doc.setFontSize(9);
		doc.text(pdfText(t[b.key]), left - 8, (yAt(b.top) + yAt(b.bottom)) / 2, { align: 'right', baseline: 'middle' });
	}
	doc.setTextColor(0, 0, 0);

	HARMONY_COLUMNS.forEach((col, i) => {
		doc.setFont('helvetica', 'bold');
		doc.setFontSize(10);
		doc.text(col.key, cx(i), top - 5, { align: 'center' });
		doc.setFont('helvetica', 'normal');
		doc.setFontSize(8.5);
		col.values.forEach((v, j) => {
			if (typeof v === 'number') doc.text(String(v), cx(i), yAt(entryPct(j, col.values.length)), { align: 'center', baseline: 'middle' });
		});
		const cur = values[col.key];
		const p = cur === null ? null : valuePct(cur, col);
		if (p !== null) {
			doc.setDrawColor(18, 122, 111);
			doc.setLineWidth(0.5);
			doc.rect(cx(i) - 5, yAt(p) - 2.4, 10, 4.8);
		}
	});

	doc.setDrawColor(194, 103, 63);
	doc.setLineWidth(0.6);
	doc.line(left - 4, yAt(linePct), right, yAt(linePct));
}
