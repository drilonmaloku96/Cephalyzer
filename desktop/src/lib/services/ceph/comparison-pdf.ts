/**
 * Cephalometric comparison report — A4 portrait (jsPDF), after classic Cephalyzer's
 * comparison export: header, superimposed tracings (white background, solid lines) with a
 * colour legend, the side-by-side measurement table (grouped like the ceph report; header
 * repeated on new pages) and the status summary. All text goes through pdfText().
 */
import { unitSuffix } from '$lib/services/ceph/units';
import { jsPDF } from 'jspdf';
import type { CephMeasurementGroup, CephMeasurementStatus } from '$lib/types';
import { pdfText } from '$lib/services/pdf-text';
import { i18n } from '$lib/i18n';
import { COMPARE_COLORS, NOTABLE_CHANGE, type ComparisonRow } from './comparison';

const PAGE_W = 210;
const PAGE_H = 297;
const MARGIN = 15;

export interface ComparisonPdfInput {
	patientName: string;
	dateStr: string;
	labels: [string, string];
	/** "Superimposition: …" and scale lines under the title. */
	legend: string[];
	/** PNG data URL of the superimposed tracings (aspect IMAGE_W : IMAGE_H). */
	image: string | null;
	rows: ComparisonRow[];
}

/** Size of the rendered tracing image in mm (classic: 160 × 95). */
export const IMAGE_W = 160;
export const IMAGE_H = 95;

const hex = (h: string): [number, number, number] => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const fmt = (v: number) => (Math.round(v * 10) / 10).toString();
const unit = (r: ComparisonRow) => unitSuffix(r.unit);
const signed = (v: number) => `${v > 0 ? '+' : ''}${fmt(v)}`;

function statusColor(doc: jsPDF, s: CephMeasurementStatus | null) {
	if (s === 'alert') doc.setTextColor(190, 60, 50);
	else if (s === 'warning') doc.setTextColor(180, 125, 30);
	else if (s === 'normal') doc.setTextColor(30, 130, 80);
	else doc.setTextColor(0, 0, 0);
}

/** Returns the PDF as base64 without a data: prefix. */
export function generateComparisonPdf(input: ComparisonPdfInput): string {
	const t = i18n.t.cephCompare;
	const tc = i18n.t.ceph;
	const T = (s: string) => pdfText(s);
	const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
	const bottom = PAGE_H - MARGIN - 6;

	function header(cont: boolean): number {
		let y = MARGIN;
		doc.setFont('helvetica', 'bold');
		doc.setFontSize(cont ? 10 : 13);
		doc.setTextColor(0, 0, 0);
		doc.text(T(input.patientName || ''), MARGIN, y);
		doc.setFont('helvetica', 'normal');
		doc.setFontSize(cont ? 9 : 11);
		doc.text(T(input.dateStr), PAGE_W - MARGIN, y, { align: 'right' });
		if (!cont) {
			y += 5.5;
			doc.setFontSize(9.5);
			doc.setTextColor(110, 110, 110);
			doc.text(T(t.pdfTitle), MARGIN, y);
			doc.setTextColor(0, 0, 0);
		}
		doc.setDrawColor(180, 180, 180);
		doc.setLineWidth(0.3);
		doc.line(MARGIN, y + 3.5, PAGE_W - MARGIN, y + 3.5);
		return y + 10;
	}

	let y = header(false);

	// Legend: colour swatch + label per analysis, then the superimposition lines
	doc.setFontSize(8.5);
	input.labels.forEach((label, i) => {
		const x = MARGIN + i * 90;
		doc.setFillColor(...hex(COMPARE_COLORS[i]));
		doc.rect(x, y - 2.2, 6, 1.8, 'F');
		doc.setTextColor(0, 0, 0);
		doc.text(T(`${i + 1}: ${label}`), x + 8, y, { maxWidth: 80 });
	});
	y += 4.5;
	doc.setTextColor(100, 100, 100);
	doc.setFontSize(8);
	for (const line of input.legend) {
		doc.text(T(line), MARGIN, y);
		y += 3.8;
	}
	doc.setTextColor(0, 0, 0);
	y += 1.5;

	if (input.image) {
		const x = (PAGE_W - IMAGE_W) / 2;
		doc.addImage(input.image, 'PNG', x, y, IMAGE_W, IMAGE_H, undefined, 'FAST');
		doc.setDrawColor(190, 190, 190);
		doc.setLineWidth(0.2);
		doc.rect(x, y, IMAGE_W, IMAGE_H);
		y += IMAGE_H + 8;
	}

	// ── Table ──
	const width = PAGE_W - MARGIN * 2;
	const col = {
		name: MARGIN,
		norm: MARGIN + width * 0.3,
		a: MARGIN + width * 0.46,
		aVs: MARGIN + width * 0.57,
		b: MARGIN + width * 0.69,
		bVs: MARGIN + width * 0.8,
		diff: MARGIN + width * 0.92,
	};

	function tableHead() {
		doc.setFont('helvetica', 'bold');
		doc.setFontSize(8);
		doc.setTextColor(90, 90, 90);
		doc.text(T(t.colMeasurement), col.name, y);
		doc.text(T(t.colNorm), col.norm, y);
		doc.text(T('1'), col.a, y);
		doc.text(T(t.colVsNorm), col.aVs, y);
		doc.text(T('2'), col.b, y);
		doc.text(T(t.colVsNorm), col.bVs, y);
		doc.text(T(t.colChange), col.diff, y);
		doc.setDrawColor(200, 200, 200);
		doc.setLineWidth(0.2);
		doc.line(MARGIN, y + 1.6, MARGIN + width, y + 1.6);
		doc.setTextColor(0, 0, 0);
		y += 5.5;
	}

	function ensure(h: number) {
		if (y + h <= bottom) return;
		doc.addPage('a4', 'portrait');
		y = header(true);
		tableHead();
	}

	if (y + 20 > bottom) {
		doc.addPage('a4', 'portrait');
		y = header(true);
	}
	doc.setFont('helvetica', 'bold');
	doc.setFontSize(11);
	doc.text(T(t.measurements), MARGIN, y);
	y += 6;
	tableHead();

	const GROUPS: CephMeasurementGroup[] = ['skeletal', 'dental', 'soft_tissue', 'custom'];
	for (const g of GROUPS) {
		const rows = input.rows.filter((r) => r.group === g);
		if (!rows.length) continue;
		ensure(10);
		doc.setFont('helvetica', 'bold');
		doc.setFontSize(7.5);
		doc.setTextColor(18, 122, 111);
		doc.text(T(tc.groups[g].toUpperCase()), MARGIN, y);
		doc.setTextColor(0, 0, 0);
		y += 4;
		rows.forEach((r, i) => {
			ensure(5);
			if (i % 2 === 1) {
				doc.setFillColor(245, 245, 245);
				doc.rect(MARGIN, y - 3.4, width, 4.8, 'F');
			}
			doc.setFont('helvetica', 'normal');
			doc.setFontSize(8.5);
			doc.setTextColor(0, 0, 0);
			doc.text(T(r.label), col.name, y, { maxWidth: col.norm - col.name - 1.5 });
			doc.setTextColor(100, 100, 100);
			if (r.norm !== null) doc.text(T(`${fmt(r.norm)}${unit(r)} ± ${fmt(r.sd ?? 0)}`), col.norm, y);
			doc.setFont('helvetica', 'bold');
			for (const [v, s, x, xVs] of [
				[r.a, r.statusA, col.a, col.aVs],
				[r.b, r.statusB, col.b, col.bVs],
			] as const) {
				if (v === null) {
					doc.setTextColor(150, 150, 150);
					doc.text('-', x, y);
					continue;
				}
				statusColor(doc, s);
				doc.text(T(`${fmt(v)}${unit(r)}`), x, y);
				if (r.norm !== null) {
					doc.setFont('helvetica', 'normal');
					doc.text(T(signed(v - r.norm)), xVs, y);
					doc.setFont('helvetica', 'bold');
				}
			}
			doc.setFont('helvetica', r.diff !== null && Math.abs(r.diff) > NOTABLE_CHANGE ? 'bold' : 'normal');
			if (r.diff !== null && Math.abs(r.diff) > NOTABLE_CHANGE) doc.setTextColor(180, 125, 30);
			else doc.setTextColor(0, 0, 0);
			doc.text(r.diff === null ? '-' : T(`${signed(r.diff)}${unit(r)}`), col.diff, y);
			doc.setTextColor(0, 0, 0);
			y += 4.8;
		});
		y += 1.5;
	}

	// ── Status summary (classic's cards) — own page break, no table header ──
	if (y + 32 > bottom) {
		doc.addPage('a4', 'portrait');
		y = header(true);
	}
	y += 3;
	doc.setFont('helvetica', 'bold');
	doc.setFontSize(10);
	doc.text(T(t.summary), MARGIN, y);
	y += 4;
	const cards: { s: CephMeasurementStatus; label: string; up: boolean }[] = [
		{ s: 'normal', label: t.statusLegend.normal, up: true },
		{ s: 'warning', label: t.statusLegend.warning, up: false },
		{ s: 'alert', label: t.statusLegend.alert, up: false },
	];
	cards.forEach((c, i) => {
		const x = MARGIN + i * 58;
		const n1 = input.rows.filter((r) => r.statusA === c.s).length;
		const n2 = input.rows.filter((r) => r.statusB === c.s).length;
		const change = n2 - n1;
		doc.setFillColor(242, 242, 242);
		doc.roundedRect(x, y, 52, 20, 2, 2, 'F');
		doc.setFont('helvetica', 'bold');
		doc.setFontSize(8);
		statusColor(doc, c.s);
		// jsPDF's standard fonts have no "≤"
		doc.text(T(c.label.replace('≤', '<=')), x + 3, y + 5);
		doc.setTextColor(0, 0, 0);
		doc.setFont('helvetica', 'normal');
		doc.text(T(`1: ${n1}   2: ${n2}`), x + 3, y + 10.5);
		const good = change === 0 ? null : c.up ? change > 0 : change < 0;
		if (good === true) doc.setTextColor(30, 130, 80);
		else if (good === false) doc.setTextColor(190, 60, 50);
		doc.text(T(`${t.summaryChange}: ${change > 0 ? '+' : ''}${change}`), x + 3, y + 16);
		doc.setTextColor(0, 0, 0);
	});

	// Page numbers
	const pages = doc.getNumberOfPages();
	for (let p = 1; p <= pages; p++) {
		doc.setPage(p);
		doc.setFont('helvetica', 'normal');
		doc.setFontSize(8);
		doc.setTextColor(140, 140, 140);
		doc.text(T(tc.pdf.page.replace('{n}', String(p)).replace('{total}', String(pages))), PAGE_W - MARGIN, PAGE_H - MARGIN + 2, { align: 'right' });
	}

	return doc.output('datauristring').split(',')[1];
}
