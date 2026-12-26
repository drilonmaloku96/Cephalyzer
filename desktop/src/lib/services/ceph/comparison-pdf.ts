/**
 * Cephalometric comparison report — A4 landscape (jsPDF), laid out like the analysis report:
 * superimposed tracings on the left from top to bottom, on the right title, both analyses in
 * their colours, the striped table and the status summary. The largest type that fits one page;
 * a longer table continues on the next. All text goes through pdfText().
 */
import { unitSuffix } from '$lib/services/ceph/units';
import { jsPDF } from 'jspdf';
import type { CephMeasurementGroup, CephMeasurementStatus } from '$lib/types';
import { pdfText } from '$lib/services/pdf-text';
import { i18n } from '$lib/i18n';
import { num } from '$lib/i18n/clinical';
import { COMPARE_COLORS, SAME_COLOR, compareSummary, isNotable, type ComparisonRow } from './comparison';

const PAGE_W = 297;
const PAGE_H = 210;
const MARGIN = 12;
const GAP = 6;

export interface ComparisonPdfInput {
	patientName: string;
	dateStr: string;
	labels: [string, string];
	/** Superimposition and scale, printed under the two analyses. */
	legend: string[];
	/** PNG data URL of the superimposed tracings (aspect IMAGE_W : IMAGE_H). */
	image: string | null;
	rows: ComparisonRow[];
}

/** Size of the rendered tracing image in mm. */
export const IMAGE_W = 132;
export const IMAGE_H = PAGE_H - MARGIN * 2;

type Rgb = [number, number, number];
const INK: Rgb = [20, 20, 20];
const GREY: Rgb = [105, 105, 105];
const hex = (h: string): Rgb => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const fmt = (v: number) => num(Math.round(v * 10) / 10);
const signed = (v: number) => `${v > 0 ? '+' : ''}${fmt(v)}`;
const statusRgb = (s: CephMeasurementStatus | null): Rgb => (s === 'alert' ? [190, 60, 50] : s === 'warning' ? [170, 112, 20] : s === 'normal' ? [25, 120, 75] : INK);

/** Returns the PDF as base64 without a data: prefix. */
export function generateComparisonPdf(input: ComparisonPdfInput): string {
	const t = i18n.t.cephCompare;
	const tc = i18n.t.ceph;
	const T = (s: string) => pdfText(s);
	const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
	const bottom = PAGE_H - MARGIN;
	const x0 = MARGIN + IMAGE_W + GAP;
	const width = PAGE_W - MARGIN - x0;
	const right = x0 + width;

	const text = (s: string, x: number, y: number, o: { size: number; rgb?: Rgb; bold?: boolean; align?: 'left' | 'right'; max?: number }) => {
		doc.setFont('helvetica', o.bold ? 'bold' : 'normal');
		doc.setFontSize(o.size);
		doc.setTextColor(...(o.rgb ?? INK));
		let line = T(s);
		if (o.max && doc.getTextWidth(line) > o.max) {
			while (line.length > 4 && doc.getTextWidth(`${line}...`) > o.max) line = line.slice(0, -1);
			line += '...';
		}
		doc.text(line, x, y, { align: o.align ?? 'left', baseline: 'middle' });
	};

	// ── Tracings ──
	if (input.image) doc.addImage(input.image, 'PNG', MARGIN, MARGIN, IMAGE_W, IMAGE_H, undefined, 'FAST');
	doc.setDrawColor(190, 190, 190);
	doc.setLineWidth(0.2);
	doc.rect(MARGIN, MARGIN, IMAGE_W, IMAGE_H);

	// ── Title and the two analyses ──
	let y = MARGIN + 3;
	text(t.pdfTitle, x0, y, { size: 13, bold: true });
	text(input.dateStr, right, y, { size: 9, align: 'right' });
	y += 6.5;
	if (input.patientName) {
		text(input.patientName, x0, y, { size: 10, bold: true, max: width });
		y += 5.5;
	}
	const key = (label: string, color: string, rgb?: Rgb) => {
		doc.setFillColor(...hex(color));
		doc.roundedRect(x0, y - 0.6, 7, 1.2, 0.6, 0.6, 'F');
		text(label, x0 + 9, y, { size: 8.5, rgb, max: width - 9 });
		y += 4.3;
	};
	input.labels.forEach((label, i) => key(`${i + 1}: ${label}`, COMPARE_COLORS[i]));
	key(t.same, SAME_COLOR, GREY);
	if (input.legend.length) {
		text(input.legend.join(' · '), x0, y, { size: 7.5, rgb: GREY, max: width });
		y += 4;
	}

	// ── Table ──
	const GROUPS: CephMeasurementGroup[] = ['skeletal', 'dental', 'soft_tissue', 'custom'];
	const groups = GROUPS.map((g) => ({ g, rows: input.rows.filter((r) => r.group === g) })).filter((x) => x.rows.length);
	const PAD = 1.6;
	/** Right edges of the number columns; the name takes what is left. */
	const ends = [0, 17, 32, 45, 60].map((d) => right - PAD - d);
	const [cDiff, cBvs, cB, cAvs, cA] = ends;
	const cNorm = cA - 15;
	const nameW = cNorm - 21 - x0;
	const SUMMARY_H = 21;
	const rowCount = groups.reduce((n, g) => n + g.rows.length, 0);
	/** Row heights for the space there is: between 5.4 mm (roomy) and 3.7 mm (still legible). */
	const rowH = Math.max(3.7, Math.min(5.4, (bottom - y - SUMMARY_H) / (rowCount + 1.15 + groups.length * 0.95)));
	const size = Math.min(8.4, rowH * 1.75);
	let segTop = y;

	const head = () => {
		segTop = y;
		const h = rowH * 1.15;
		doc.setFillColor(38, 66, 64);
		doc.rect(x0, y, width, h, 'F');
		const white: Rgb = [255, 255, 255];
		const m = y + h / 2;
		text(t.colMeasurement, x0 + PAD, m, { size, bold: true, rgb: white });
		for (const [label, x] of [[t.colNorm, cNorm], ['1', cA], [t.colVsNorm, cAvs], ['2', cB], [t.colVsNorm, cBvs], [t.colChange, cDiff]] as const)
			text(label, x, m, { size, bold: true, rgb: white, align: 'right' });
		y += h;
	};
	const close = () => {
		doc.setDrawColor(150, 160, 158);
		doc.setLineWidth(0.25);
		doc.rect(x0, segTop, width, y - segTop);
	};
	const newPage = () => {
		doc.addPage('a4', 'landscape');
		y = MARGIN + 3;
		text(input.patientName || t.pdfTitle, x0, y, { size: 10, bold: true, max: width - 30 });
		text(input.dateStr, right, y, { size: 9, align: 'right' });
		y += 5;
	};

	if (groups.length) head();
	for (const { g, rows } of groups) {
		const breakIfNeeded = (h: number) => {
			if (y + h <= bottom) return;
			close();
			newPage();
			head();
		};
		const band = rowH * 0.95;
		breakIfNeeded(band + rowH);
		doc.setFillColor(203, 221, 217);
		doc.rect(x0, y, width, band, 'F');
		text(tc.groups[g].toUpperCase(), x0 + PAD, y + band / 2, { size: size * 0.9, bold: true, rgb: [14, 78, 71] });
		y += band;
		rows.forEach((r, i) => {
			breakIfNeeded(rowH);
			if (i % 2 === 1) {
				doc.setFillColor(229, 236, 235);
				doc.rect(x0, y, width, rowH, 'F');
			}
			const m = y + rowH / 2;
			const unit = unitSuffix(r.unit);
			text(r.label, x0 + PAD, m, { size, max: nameW });
			text(r.norm !== null ? `${fmt(r.norm)}${unit} ± ${fmt(r.sd ?? 0)}` : '-', cNorm, m, { size, rgb: GREY, align: 'right' });
			for (const [v, s, x, xVs] of [[r.a, r.statusA, cA, cAvs], [r.b, r.statusB, cB, cBvs]] as const) {
				text(v === null ? '-' : `${fmt(v)}${unit}`, x, m, { size, bold: v !== null, rgb: v === null ? GREY : statusRgb(s), align: 'right' });
				if (v !== null && r.norm !== null) text(signed(v - r.norm), xVs, m, { size: size * 0.92, rgb: statusRgb(s), align: 'right' });
			}
			text(r.diff === null ? '-' : `${signed(r.diff)}${unit}`, cDiff, m, { size, bold: isNotable(r.diff), rgb: isNotable(r.diff) ? INK : GREY, align: 'right' });
			y += rowH;
		});
	}
	if (groups.length) close();

	// ── Status summary ──
	if (y + SUMMARY_H > bottom + 0.5) newPage();
	y += 5;
	text(t.summary, x0, y, { size: 8.5, bold: true });
	['1', '2', t.colChange].forEach((label, i) => text(label, x0 + 62 + i * 18, y, { size: 8, bold: true, rgb: GREY, align: 'right' }));
	for (const c of compareSummary(input.rows)) {
		y += 4.2;
		// jsPDF's standard fonts have no "≤"
		text(t.statusLegend[c.s].replace('≤', '<='), x0, y, { size: 8, rgb: statusRgb(c.s) });
		[c.a, c.b].forEach((n, i) => text(String(n), x0 + 62 + i * 18, y, { size: 8, align: 'right' }));
		text(signed(c.change), x0 + 98, y, { size: 8, bold: c.change !== 0, rgb: c.good === null ? GREY : statusRgb(c.good ? 'normal' : 'alert'), align: 'right' });
	}

	const pages = doc.getNumberOfPages();
	for (let p = 1; p <= pages; p++) {
		doc.setPage(p);
		text(tc.pdf.page.replace('{n}', String(p)).replace('{total}', String(pages)), right, PAGE_H - MARGIN + 6, { size: 8, rgb: [140, 140, 140], align: 'right' });
	}
	return doc.output('datauristring').split(',')[1];
}
