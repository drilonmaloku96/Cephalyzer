/**
 * Cephalometric analysis report — A4 landscape PDF (jsPDF), modelled on the facial
 * analysis report: header, traced radiograph left, grouped measurement table right,
 * measured distances, clinical notes, optional Harmony Box page, page numbers.
 * All text goes through pdfText() (jsPDF's standard fonts are WinAnsi only).
 */
import { jsPDF } from 'jspdf';
import type { CephFreehandDistance, CephMeasurementGroup, CephMeasurementResult, CephTemplate } from '$lib/types';
import { pdfText } from '$lib/services/pdf-text';
import { i18n } from '$lib/i18n';
import { freehandMm, geometryAnchor, vertexArc, type CephScale, type ShownMeasurement } from './analysis';
import type { XY } from './geometry';
import { CALIBRATION_POINTS, landmarkCode } from './standard-template';
import { HARMONY_COLUMNS, SNA_BANDS, bandPct, entryPct, harmonyLinePct, valuePct } from './harmony';
import { OVERLAY_FILL, OVERLAY_STROKE, OVERLAY_STROKE_WIDTH, type CephOverlayPath } from './overlays';

const PAGE_W = 297;
const PAGE_H = 210;
const MARGIN = 14;
const IMAGE_COL_W = 118;
const GAP = 8;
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

/** Flattens the radiograph + tracing onto a canvas (JPEG data URL) for the PDF. */
export async function renderTracingImage(input: TracingImageInput): Promise<{ dataUrl: string; width: number; height: number }> {
	const img = new Image();
	img.src = input.imageDataUrl;
	await img.decode();
	const k = Math.min(1, MAX_RENDER_EDGE / Math.max(input.width, input.height));
	const canvas = document.createElement('canvas');
	canvas.width = Math.round(input.width * k);
	canvas.height = Math.round(input.height * k);
	const ctx = canvas.getContext('2d');
	if (!ctx) return { dataUrl: input.imageDataUrl, width: input.width, height: input.height };
	ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
	ctx.scale(k, k);

	const u = Math.max(input.width, input.height) / 900; // one "screen pixel" at report size
	const at = (n: string) => input.points.get(n);
	ctx.lineCap = 'round';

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
		ctx.beginPath();
		ctx.moveTo(soft[0].x, soft[0].y);
		for (let i = 1; i < soft.length - 1; i++) {
			ctx.quadraticCurveTo(soft[i].x, soft[i].y, (soft[i].x + soft[i + 1].x) / 2, (soft[i].y + soft[i + 1].y) / 2);
		}
		ctx.lineTo(soft[soft.length - 1].x, soft[soft.length - 1].y);
		ctx.stroke();
	}

	// Anatomical overlays
	for (const o of input.overlays) {
		const path = new Path2D(o.d);
		ctx.save();
		ctx.strokeStyle = OVERLAY_STROKE;
		ctx.lineWidth = OVERLAY_STROKE_WIDTH * u;
		ctx.lineJoin = 'round';
		ctx.setLineDash(o.dash.map((v) => v * u));
		if (o.filled) {
			ctx.fillStyle = OVERLAY_FILL;
			ctx.fill(path);
		}
		ctx.stroke(path);
		ctx.restore();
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
		ctx.fillText(`${input.scale.realWorldDistance}mm`, (c1.x + c2.x) / 2, (c1.y + c2.y) / 2 - 8 * u);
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
		const label = `${f.name}${mm === null ? '' : ` ${mm} mm`}`;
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

const fmt = (v: number) => (Math.round(v * 10) / 10).toString();
const unitOf = (r: CephMeasurementResult) => (r.unit === 'deg' ? '°' : ' mm');

/** Returns the PDF as base64 without a data: prefix. */
export function generateCephPdf(input: CephPdfInput): string {
	const t = i18n.t.ceph;
	const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
	const contentBottom = PAGE_H - MARGIN - 6; // room for the page footer
	const T = (s: string) => pdfText(s);

	/** Title block (classic's report header): title + date, then patient / image / template. */
	function header(cont: boolean): number {
		let y = MARGIN;
		doc.setTextColor(0, 0, 0);
		doc.setFont('helvetica', 'bold');
		doc.setFontSize(cont ? 10 : 15);
		doc.text(T(cont ? input.patientName || t.pdf.reportTitle : t.pdf.reportTitle), MARGIN, y);
		doc.setFont('helvetica', 'normal');
		doc.setFontSize(cont ? 9 : 10);
		doc.text(T(input.dateStr), PAGE_W - MARGIN, y, { align: 'right' });
		if (!cont) {
			y += 6.5;
			doc.setFontSize(9);
			let x = MARGIN;
			for (const [label, value] of [
				[t.pdf.patient, input.patientName],
				[t.pdf.image, input.imageName],
				[t.pdf.template, input.templateName],
			] as const) {
				if (!value) continue;
				doc.setTextColor(120, 120, 120);
				doc.text(T(label), x, y);
				x += doc.getTextWidth(T(label)) + 2;
				doc.setTextColor(0, 0, 0);
				doc.setFont('helvetica', 'bold');
				doc.text(T(value), x, y);
				x += doc.getTextWidth(T(value)) + 8;
				doc.setFont('helvetica', 'normal');
			}
		}
		doc.setDrawColor(170, 170, 170);
		doc.setLineWidth(0.3);
		doc.line(MARGIN, y + 3.5, PAGE_W - MARGIN, y + 3.5);
		return y + 9;
	}

	// ── Page 1: tracing left ──
	const bodyTop = header(false);
	const img = input.tracedImage;
	const aspect = img.width / img.height;
	let drawW = IMAGE_COL_W;
	let drawH = drawW / aspect;
	const maxH = contentBottom - bodyTop;
	if (drawH > maxH) {
		drawH = maxH;
		drawW = drawH * aspect;
	}
	doc.addImage(img.dataUrl, 'JPEG', MARGIN + (IMAGE_COL_W - drawW) / 2, bodyTop, drawW, drawH);
	doc.setDrawColor(190, 190, 190);
	doc.setLineWidth(0.2);
	doc.rect(MARGIN + (IMAGE_COL_W - drawW) / 2, bodyTop, drawW, drawH);

	// ── Tables (right of the image; full width on later pages) ──
	let x0 = MARGIN + IMAGE_COL_W + GAP;
	let width = PAGE_W - MARGIN - x0;
	let y = bodyTop;
	const ROW_H = 6;
	const PAD = 1.6;

	/**
	 * A bordered table in classic's style: grey header band, column separators, outer border,
	 * alternating rows. Columns are fractions of the table width. Rows are drawn by the
	 * caller via `row()`; `close()` draws the grid for the part on the current page.
	 */
	function table(cols: { label: string; frac: number; align?: 'right' }[]) {
		let segTop = y;
		/** Group bands on the current page — column lines stop at them. */
		let bands: [number, number][] = [];
		const xs = () => {
			const out: number[] = [];
			let acc = x0;
			for (const c of cols) {
				out.push(acc);
				acc += c.frac * width;
			}
			return out;
		};
		const head = () => {
			segTop = y;
			bands = [];
			doc.setFillColor(228, 231, 231);
			doc.rect(x0, y, width, ROW_H, 'F');
			doc.setFont('helvetica', 'bold');
			doc.setFontSize(8.3);
			doc.setTextColor(40, 40, 40);
			const p = xs();
			cols.forEach((c, i) => {
				const cx = c.align === 'right' ? p[i] + c.frac * width - PAD : p[i] + PAD;
				doc.text(T(c.label), cx, y + ROW_H / 2 + 1.1, { align: c.align ?? 'left' });
			});
			y += ROW_H;
		};
		const close = () => {
			if (y <= segTop) return;
			doc.setDrawColor(200, 200, 200);
			doc.setLineWidth(0.2);
			for (const cx of xs().slice(1)) {
				let from = segTop;
				for (const [b0, b1] of bands) {
					if (b0 > from) doc.line(cx, from, cx, b0);
					from = b1;
				}
				if (y > from) doc.line(cx, from, cx, y);
			}
			doc.setDrawColor(140, 140, 140);
			doc.setLineWidth(0.3);
			doc.rect(x0, segTop, width, y - segTop);
			doc.line(x0, segTop + ROW_H, x0 + width, segTop + ROW_H);
		};
		const breakIfNeeded = (h: number) => {
			if (y + h <= contentBottom) return;
			close();
			doc.addPage('a4', 'landscape');
			y = header(true);
			x0 = MARGIN;
			width = PAGE_W - MARGIN * 2;
			head();
		};
		/** Full-width shaded group row. */
		const groupRow = (label: string) => {
			breakIfNeeded(ROW_H * 2);
			doc.setFillColor(242, 246, 245);
			doc.rect(x0, y, width, ROW_H - 0.8, 'F');
			doc.setFont('helvetica', 'bold');
			doc.setFontSize(7.5);
			doc.setTextColor(18, 122, 111);
			doc.text(T(label.toUpperCase()), x0 + PAD, y + (ROW_H - 0.8) / 2 + 1);
			doc.setDrawColor(215, 215, 215);
			doc.setLineWidth(0.2);
			doc.line(x0, y + ROW_H - 0.8, x0 + width, y + ROW_H - 0.8);
			bands.push([y, y + ROW_H - 0.8]);
			y += ROW_H - 0.8;
		};
		/** One body row; `cells[i]` = text (or wrapped lines) with optional style. */
		const row = (
			cells: { text: string | string[]; bold?: boolean; rgb?: [number, number, number]; italic?: boolean }[],
			shade: boolean,
		) => {
			const lines = cells.map((c) => (Array.isArray(c.text) ? c.text : [c.text]));
			const h = Math.max(ROW_H, Math.max(...lines.map((l) => l.length)) * 3.2 + 2.6);
			breakIfNeeded(h);
			if (shade) {
				doc.setFillColor(248, 248, 248);
				doc.rect(x0, y, width, h, 'F');
			}
			const p = xs();
			cells.forEach((c, i) => {
				doc.setFont('helvetica', c.bold ? 'bold' : c.italic ? 'italic' : 'normal');
				doc.setFontSize(Array.isArray(c.text) ? 7.6 : 8.3);
				doc.setTextColor(...(c.rgb ?? [0, 0, 0]));
				const multi = lines[i].length > 1;
				const ty = multi ? y + 3.6 : y + h / 2 + 1.1;
				const col = cols[i];
				const cx = col.align === 'right' ? p[i] + col.frac * width - PAD : p[i] + PAD;
				doc.text(lines[i], cx, ty, { align: col.align ?? 'left' });
			});
			doc.setDrawColor(228, 228, 228);
			doc.setLineWidth(0.15);
			doc.line(x0, y + h, x0 + width, y + h);
			y += h;
		};
		head();
		return { row, groupRow, close, colWidth: (i: number) => cols[i].frac * width };
	}

	const statusRgb = (r: CephMeasurementResult): [number, number, number] =>
		r.status === 'alert' ? [190, 60, 50] : r.status === 'warning' ? [180, 125, 30] : r.status === 'normal' ? [25, 120, 75] : [0, 0, 0];
	const GROUPS: CephMeasurementGroup[] = ['skeletal', 'dental', 'soft_tissue', 'custom'];
	const clinical = input.results.filter((r) => r.group !== 'freehand');

	if (clinical.length) {
		const tb = table([
			{ label: t.pdf.measurement, frac: 0.27 },
			{ label: t.pdf.norm, frac: 0.17 },
			{ label: t.pdf.value, frac: 0.12, align: 'right' },
			{ label: t.pdf.difference, frac: 0.1, align: 'right' },
			{ label: t.pdf.interpretation, frac: 0.34 },
		]);
		for (const g of GROUPS) {
			const rows = clinical.filter((r) => r.group === g);
			if (!rows.length) continue;
			tb.groupRow(t.groups[g]);
			rows.forEach((r, i) => {
				const diff = r.norm !== null && r.value !== null ? r.value - r.norm : null;
				doc.setFontSize(7.6);
				const interp = r.value === null ? t.pdf.notMeasured : r.interpretation;
				const interpLines = interp ? (doc.splitTextToSize(T(interp), tb.colWidth(4) - PAD * 2) as string[]) : [''];
				doc.setFontSize(8.3);
				const labelLines = doc.splitTextToSize(T(r.label), tb.colWidth(0) - PAD * 2) as string[];
				tb.row(
					[
						{ text: labelLines.length > 1 ? labelLines : labelLines[0] },
						{ text: r.norm !== null ? `${fmt(r.norm)}${unitOf(r)} ± ${fmt(r.sd ?? 0)}` : '—', rgb: [95, 95, 95] },
						r.value === null
							? { text: '—', rgb: [150, 150, 150] }
							: { text: `${fmt(r.value)}${unitOf(r)}`, bold: true, rgb: statusRgb(r) },
						{ text: diff === null ? '' : `${diff > 0 ? '+' : ''}${fmt(diff)}`, rgb: diff === null ? undefined : statusRgb(r) },
						{ text: interpLines.length > 1 ? interpLines : interpLines[0], rgb: r.value === null ? [150, 150, 150] : [60, 60, 60], italic: r.value === null },
					],
					i % 2 === 1,
				);
			});
		}
		tb.close();
		if (!input.calibrated) {
			doc.setFont('helvetica', 'italic');
			doc.setFontSize(8);
			doc.setTextColor(120, 120, 120);
			doc.text(T(t.pdf.notCalibrated), x0, y + 4);
			doc.setTextColor(0, 0, 0);
			y += 6;
		}
	}

	// ── Measured distances (own table, same style) ──
	const freehand = input.results.filter((r) => r.group === 'freehand');
	if (freehand.length) {
		y += 5;
		if (y + ROW_H * 3 > contentBottom) {
			doc.addPage('a4', 'landscape');
			y = header(true);
			x0 = MARGIN;
			width = PAGE_W - MARGIN * 2;
		}
		const tb = table([
			{ label: t.pdf.distances, frac: 0.7 },
			{ label: t.pdf.value, frac: 0.3, align: 'right' },
		]);
		freehand.forEach((r, i) =>
			tb.row([{ text: T(r.label) }, r.value === null ? { text: '—', rgb: [150, 150, 150] } : { text: `${fmt(r.value)} mm`, bold: true }], i % 2 === 1),
		);
		tb.close();
	}

	// ── Clinical notes (classic: bordered box under the X-ray; else full width after the tables) ──
	const notes = input.notes.trim();
	if (notes) {
		const pad = 3.5;
		const fit = (w: number) => notes.split('\n').flatMap((p) => (p ? (doc.splitTextToSize(T(p), w - pad * 2) as string[]) : ['']));
		doc.setFont('helvetica', 'normal');
		doc.setFontSize(9.5);
		let box = { x: MARGIN, y: bodyTop + drawH + 6, w: IMAGE_COL_W };
		let lines = fit(box.w);
		const heightOf = (n: number) => 8 + n * 4.6 + pad;
		// Under the X-ray on page 1 whenever the whole box fits there, even if the tables continue
		if (box.y + heightOf(lines.length) > contentBottom) {
			// Doesn't fit under the image: full width after the tables
			doc.setPage(doc.getNumberOfPages());
			box = { x: MARGIN, y: y + 7, w: PAGE_W - MARGIN * 2 };
			lines = fit(box.w);
			if (box.y + Math.min(heightOf(lines.length), 40) > contentBottom) {
				doc.addPage('a4', 'landscape');
				box.y = header(true);
			}
		} else {
			doc.setPage(1);
		}
		let ly = box.y;
		let start = box.y;
		const frame = (endY: number) => {
			doc.setDrawColor(150, 150, 150);
			doc.setLineWidth(0.3);
			doc.rect(box.x, start, box.w, endY - start);
		};
		doc.setFont('helvetica', 'bold');
		doc.setFontSize(10.5);
		doc.setTextColor(0, 0, 0);
		doc.text(T(t.pdf.notes), box.x + pad, ly + 6);
		ly += 10;
		doc.setFont('helvetica', 'normal');
		doc.setFontSize(9.5);
		for (const line of lines) {
			if (ly + 4.6 > contentBottom) {
				frame(ly + 1);
				doc.addPage('a4', 'landscape');
				start = ly = header(true);
				ly += 5;
				doc.setFont('helvetica', 'normal');
				doc.setFontSize(9.5);
			}
			if (line) doc.text(line, box.x + pad, ly);
			ly += 4.6;
		}
		frame(ly);
		doc.setPage(doc.getNumberOfPages());
	}

	if (input.includeHarmony) drawHarmonyPage(doc, input, header);

	// ── Page numbers ──
	const total = doc.getNumberOfPages();
	for (let p = 1; p <= total; p++) {
		doc.setPage(p);
		doc.setFont('helvetica', 'normal');
		doc.setFontSize(8);
		doc.setTextColor(140, 140, 140);
		doc.text(T(t.pdf.page.replace('{n}', String(p)).replace('{total}', String(total))), PAGE_W - MARGIN, PAGE_H - MARGIN + 4, { align: 'right' });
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
