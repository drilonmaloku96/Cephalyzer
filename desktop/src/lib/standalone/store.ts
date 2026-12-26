/**
 * Analyses as files anywhere on this computer. An analysis is one .ceph file, by default
 * `{x-ray}.ceph` next to the X-ray — there is no database, patient folder or index.
 *
 * - An X-ray with a .ceph of the same name opens that analysis.
 * - Opening never writes; the first change does (a colleague's file stays as it is until then).
 * - An unreadable .ceph next to the X-ray is never overwritten: the analysis gets a free name.
 */
import type { CephAnalysisChartData, CephTemplate } from '$lib/types';
import { DEFAULT_CALIBRATION_MM, computeResults } from '$lib/services/ceph/analysis';
import { readCephFile, writeCephFile, type CephFileContent, type EmbeddedImage } from '$lib/services/ceph/ceph-file';
import type { CompareSource } from '$lib/services/ceph/comparison';
import { cloneTemplate } from '$lib/services/ceph/templates';
import { imageDataUrl } from '$lib/services/image-data';
import { baseName, dirOf, exists, fileName, joinPath } from '$lib/services/files';
import { toLocalISODate } from '$lib/utils';
import { i18n } from '$lib/i18n';
import { num } from '$lib/i18n/clinical';

export const IMAGE_EXTENSIONS = ['png', 'jpg', 'jpeg', 'gif', 'tif', 'tiff'];
export const MAX_IMAGE_MB = 100;
const EMBED_MAX_BYTES = 5 * 1024 * 1024;
const EMBED_MAX_EDGE = 3000;

export const isCephPath = (p: string) => /\.ceph$/i.test(p);
export const isImagePath = (p: string) => IMAGE_EXTENSIONS.includes(p.split('.').pop()?.toLowerCase() ?? '');

/** Something the user can act on; its message is shown as it is. */
export class OpenError extends Error {}

export interface LoadedImage {
	dataUrl: string;
	name: string;
	mimeType: string;
	/** Natural size of the ORIGINAL image = the coordinate frame. */
	width: number;
	height: number;
	byteSize: number;
}

export interface OpenedAnalysis {
	data: CephAnalysisChartData;
	image: LoadedImage;
	/** Kept from the file when there is no X-ray beside it; else built from the X-ray on the first save. */
	embedded: EmbeddedImage | null;
	patientName: string;
	/** Date of the X-ray, YYYY-MM-DD. */
	date: string;
	/** The .ceph exists already (else it is written with the first change). */
	onDisk: boolean;
	/** An unreadable .ceph that was left alone. */
	unreadable: string | null;
}

const newId = () => crypto.randomUUID();

/** Files are recognised by their first bytes, not only by their name (1.x did, too). */
function looksLikeImage(base64: string): boolean {
	const head = atob(base64.slice(0, 12));
	return head.startsWith('\x89PNG') || head.startsWith('\xff\xd8\xff') || head.startsWith('GIF8') || head.startsWith('II*\0') || head.startsWith('MM\0*');
}

async function loadImage(path: string): Promise<LoadedImage> {
	const name = fileName(path);
	const stat = await window.desktop.stat(path);
	if (!stat) throw new OpenError(i18n.t.app.openFailed.replace('{file}', name));
	const mb = stat.size / 1024 / 1024;
	if (mb > MAX_IMAGE_MB) throw new OpenError(i18n.t.app.tooLarge.replace('{size}', num(mb.toFixed(1))).replace('{mb}', String(MAX_IMAGE_MB)));
	const base64 = await window.desktop.readBase64(path);
	try {
		if (!looksLikeImage(base64)) throw new Error('unknown signature');
		const { dataUrl, mimeType } = imageDataUrl(base64, name);
		const img = new Image();
		img.src = dataUrl;
		await img.decode();
		return { dataUrl, name, mimeType, width: img.naturalWidth, height: img.naturalHeight, byteSize: stat.size };
	} catch (e) {
		console.error('Image not readable:', e);
		throw new OpenError(i18n.t.app.unreadableImage.replace('{file}', name));
	}
}

/**
 * The copy of the X-ray inside the .ceph, so a colleague can open it without the image:
 * the original up to 5 MB, else a JPEG of at most 3000 px. Width / height stay the
 * original's — stored coordinates are in that frame.
 */
export async function prepareEmbeddedImage(img: LoadedImage): Promise<EmbeddedImage> {
	const frame = { name: img.name, width: img.width, height: img.height };
	if (img.byteSize <= EMBED_MAX_BYTES) return { ...frame, mimeType: img.mimeType, dataUrl: img.dataUrl };
	const k = Math.min(1, EMBED_MAX_EDGE / Math.max(img.width, img.height));
	const el = new Image();
	el.src = img.dataUrl;
	await el.decode();
	const canvas = document.createElement('canvas');
	canvas.width = Math.round(img.width * k);
	canvas.height = Math.round(img.height * k);
	canvas.getContext('2d')?.drawImage(el, 0, 0, canvas.width, canvas.height);
	return { ...frame, mimeType: 'image/jpeg', dataUrl: canvas.toDataURL('image/jpeg', 0.9) };
}

async function siblingImage(cephPath: string, sourceName: string | null): Promise<string | null> {
	const dir = dirOf(cephPath);
	// The X-ray the analysis was made on (exports are named after the patient), else one of the same name
	const names = [
		...(sourceName && isImagePath(sourceName) ? [fileName(sourceName)] : []),
		...IMAGE_EXTENSIONS.flatMap((e) => [`${baseName(cephPath)}.${e}`, `${baseName(cephPath)}.${e.toUpperCase()}`]),
	];
	for (const n of names) {
		const p = joinPath(dir, n);
		if (await exists(p)) return p;
	}
	return null;
}

/** `{base}.ceph`, or `{base}_1.ceph` … when taken. */
async function freeCephPath(dir: string, base: string): Promise<string> {
	let p = joinPath(dir, `${base}.ceph`);
	for (let n = 1; await exists(p); n++) p = joinPath(dir, `${base}_${n}.ceph`);
	return p;
}

/** The X-ray's date is an extra field of the file (other readers ignore it); without it, the file's own date. */
function dateIn(json: string, fallback: number): string {
	const d = (JSON.parse(json) as { xrayDate?: unknown }).xrayDate;
	return typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : toLocalISODate(new Date(fallback));
}

function toData(c: CephFileContent, file: string, source: string | null): CephAnalysisChartData {
	return {
		schemaVersion: 1,
		analysisId: c.analysisId ?? newId(),
		revision: c.revision ?? '',
		file,
		source,
		imageWidth: c.frameWidth,
		imageHeight: c.frameHeight,
		templateId: c.templateId,
		templateName: c.templateName,
		definition: c.definition,
		landmarks: c.landmarks,
		calibrationMm: c.calibrationMm,
		freehand: c.freehand,
		measurements: computeResults(c.definition, c.landmarks, c.calibrationMm, c.freehand),
		notes: c.notes,
	};
}

async function openCeph(path: string): Promise<OpenedAnalysis> {
	const stat = await window.desktop.stat(path);
	if (!stat) throw new OpenError(i18n.t.app.openFailed.replace('{file}', fileName(path)));
	const json = await window.desktop.readText(path);
	let content = readCephFile(json);
	let source = await siblingImage(path, content.sourceName ?? content.image?.name ?? null);
	let image: LoadedImage | null = null;
	if (source) {
		try {
			image = await loadImage(source);
			// A different picture that only shares the name (other proportions) is not this analysis' X-ray
			const same = !content.frameWidth || Math.abs(image.width / image.height - content.frameWidth / content.frameHeight) < 0.01;
			if (!same && content.image) image = source = null;
		} catch {
			source = null;
		}
	}
	if (image) content = readCephFile(json, { width: image.width, height: image.height });
	else if (content.image) {
		const e = content.image;
		image = { dataUrl: e.dataUrl, name: e.name, mimeType: e.mimeType, width: content.frameWidth || e.width, height: content.frameHeight || e.height, byteSize: 0 };
	} else throw new Error('No image in the analysis file');
	return {
		data: toData(content, path, source),
		image,
		embedded: source ? null : content.image,
		patientName: content.patientName,
		date: dateIn(json, stat.mtime),
		onDisk: true,
		unreadable: null,
	};
}

export async function openAnalysis(path: string, template: CephTemplate): Promise<OpenedAnalysis> {
	if (isCephPath(path)) {
		try {
			return await openCeph(path);
		} catch (e) {
			if (e instanceof OpenError) throw e;
			console.error('Analysis not readable:', e);
			throw new OpenError(i18n.t.app.unreadableCeph.replace('{file}', fileName(path)));
		}
	}
	if (!isImagePath(path)) throw new OpenError(i18n.t.app.unsupported);

	const dir = dirOf(path);
	const own = joinPath(dir, `${baseName(path)}.ceph`);
	let unreadable: string | null = null;
	if (await exists(own)) {
		try {
			return await openCeph(own);
		} catch (e) {
			console.error('The .ceph beside the X-ray is not readable:', e);
			unreadable = fileName(own);
		}
	}
	const image = await loadImage(path);
	const stat = await window.desktop.stat(path);
	return {
		data: {
			schemaVersion: 1,
			analysisId: newId(),
			revision: '',
			file: await freeCephPath(dir, baseName(path)),
			source: path,
			imageWidth: image.width,
			imageHeight: image.height,
			templateId: template.id,
			templateName: template.name,
			// A copy: the analysis keeps its own definition, edits never reach the template object
			definition: cloneTemplate(template),
			landmarks: {},
			calibrationMm: DEFAULT_CALIBRATION_MM,
			freehand: [],
			measurements: computeResults(template, {}, DEFAULT_CALIBRATION_MM, []),
			notes: '',
		},
		image,
		embedded: null,
		patientName: '',
		date: toLocalISODate(new Date(stat?.mtime ?? Date.now())),
		onDisk: false,
		unreadable,
	};
}

export interface SaveInput {
	data: CephAnalysisChartData;
	patientName: string;
	date: string;
	embedded: EmbeddedImage;
}

/** Writes the analysis to `path` (default: its own file) and returns the new revision. */
export async function saveAnalysis({ data, patientName, date, embedded }: SaveInput, path = data.file): Promise<string> {
	const revision = newId();
	const json = writeCephFile({
		...data,
		revision,
		measurements: computeResults(data.definition, data.landmarks, data.calibrationMm, data.freehand),
		sourceName: embedded.name,
		patientName,
		fileName: baseName(path),
		image: embedded,
	});
	await window.desktop.writeText(path, JSON.stringify({ ...JSON.parse(json), xrayDate: date }));
	return revision;
}

// ── Comparison ──────────────────────────────────────────────────────────────

/** One analysis in the comparison (`entry` = its place in time, as the shared trend table expects). */
export interface ComparedAnalysis {
	entry: { id: number; entry_date: string };
	data: CephAnalysisChartData;
	patientName: string;
}

let nextId = 1;

export async function readForComparison(path: string): Promise<ComparedAnalysis> {
	const stat = await window.desktop.stat(path);
	const json = await window.desktop.readText(path);
	const c = readCephFile(json);
	return { entry: { id: nextId++, entry_date: dateIn(json, stat?.mtime ?? Date.now()) }, data: toData(c, path, null), patientName: c.patientName };
}

export function compareSource(x: ComparedAnalysis): CompareSource {
	const d = x.data;
	return {
		key: String(x.entry.id),
		label: x.entry.entry_date,
		date: x.entry.entry_date,
		fileName: fileName(d.file),
		file: d.file,
		definition: d.definition,
		landmarks: d.landmarks,
		calibrationMm: d.calibrationMm,
		freehand: d.freehand,
		imageWidth: d.imageWidth,
		imageHeight: d.imageHeight,
	};
}

/** The other analyses of the same patient in the folder of `path` (nobody named = none). */
export async function samePatientInFolder(path: string, patientName: string): Promise<ComparedAnalysis[]> {
	const name = patientName.trim().toLowerCase();
	if (!name) return [];
	const out: ComparedAnalysis[] = [];
	for (const f of await window.desktop.listDir(dirOf(path))) {
		if (f.isDir || f.path === path || !isCephPath(f.path)) continue;
		try {
			const x = await readForComparison(f.path);
			if (x.patientName.trim().toLowerCase() === name) out.push(x);
		} catch {
			/* not a readable analysis — not offered */
		}
	}
	return out;
}
