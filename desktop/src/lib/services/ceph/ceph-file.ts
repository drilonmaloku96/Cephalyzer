/**
 * The portable .ceph file — read and write. Pure (no DOM, no DB, no Tauri).
 *
 * Format: classic Cephalyzer's JSON (so old files open here and files written here
 * still open in cephalyzer.com — its zod schema drops unknown keys) plus a
 * `dentvault` block with the lossless analysis. Readers use the block when present
 * and fall back to the Cephalyzer fields for classic files.
 *
 * Coordinates are stored in the ORIGINAL image's natural pixel frame
 * (`metadata.imageInfo.width/height`), even when the embedded image is smaller.
 */
import { unitSuffix } from '$lib/services/ceph/units';
import type {
	CephAngleDef,
	CephDistanceDef,
	CephFreehandDistance,
	CephLandmark,
	CephLineDef,
	CephMeasurementResult,
	CephPointDef,
	CephPointType,
	CephTemplate,
} from '$lib/types';
import { allPoints, calibrationScale, constructionOf, toIntersection } from './analysis';
import { overlaysForCephFile } from './overlays';

const POINT_TYPES: CephPointType[] = ['standard', 'intersection', 'reference', 'soft_tissue', 'freehand'];

/** The DentVault block inside a .ceph file. */
export interface CephFileBlock {
	schemaVersion: 1;
	analysisId: string;
	revision: string;
	savedAt: string;
	sourceName: string | null;
	imageWidth: number;
	imageHeight: number;
	templateId: string;
	templateName: string;
	definition: CephTemplate;
	landmarks: Record<string, CephLandmark>;
	calibrationMm: number | null;
	freehand: CephFreehandDistance[];
	notes: string;
	measurements: CephMeasurementResult[];
}

export interface EmbeddedImage {
	name: string;
	mimeType: string;
	dataUrl: string;
	/** Frame of the stored coordinates (original image size), not necessarily the embedded bitmap's size. */
	width: number;
	height: number;
}

/** Everything an analysis needs, read from a .ceph file. */
export interface CephFileContent {
	analysisId: string | null; // null for classic files
	revision: string | null;
	templateId: string;
	templateName: string;
	definition: CephTemplate;
	landmarks: Record<string, CephLandmark>;
	calibrationMm: number | null;
	freehand: CephFreehandDistance[];
	notes: string;
	patientName: string;
	sourceName: string | null;
	/** Coordinate frame of `landmarks` after optional rescaling. */
	frameWidth: number;
	frameHeight: number;
	image: EmbeddedImage | null;
}

export const IMPORTED_TEMPLATE_ID = 'imported';

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined);
const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

function readImage(meta: unknown): EmbeddedImage | null {
	if (!isObj(meta) || !isObj(meta.imageInfo)) return null;
	const info = meta.imageInfo;
	const dataUrl = str(info.data);
	const width = num(info.width);
	const height = num(info.height);
	if (!dataUrl?.startsWith('data:') || !width || !height) return null;
	return { name: str(info.name) ?? 'image', mimeType: str(info.mimeType) ?? 'image/jpeg', dataUrl, width, height };
}

/**
 * Parses a .ceph file. `targetFrame` is the natural size of the image the analysis
 * will be shown on (the sibling X-ray); stored coordinates are rescaled to it when
 * the stored frame differs. Without it, the stored frame is kept (embedded image).
 * Throws on unreadable JSON or a file with no landmarks at all.
 */
export function readCephFile(json: string, targetFrame?: { width: number; height: number }): CephFileContent {
	const raw: unknown = JSON.parse(json);
	if (!isObj(raw)) throw new Error('Not a .ceph file');
	const image = readImage(raw.metadata);
	const block = isObj(raw.dentvault) && raw.dentvault.schemaVersion === 1 ? (raw.dentvault as unknown as CephFileBlock) : null;

	const content = block ? fromBlock(block, raw) : fromClassic(raw, image);
	const stored = { width: content.frameWidth, height: content.frameHeight };
	if (targetFrame && stored.width > 0 && stored.height > 0 && (targetFrame.width !== stored.width || targetFrame.height !== stored.height)) {
		const sx = targetFrame.width / stored.width;
		const sy = targetFrame.height / stored.height;
		const scale = (p: { x: number; y: number }) => ({ x: p.x * sx, y: p.y * sy });
		for (const lm of Object.values(content.landmarks)) Object.assign(lm, scale(lm));
		for (const f of content.freehand) {
			f.a = scale(f.a);
			f.b = scale(f.b);
		}
		content.frameWidth = targetFrame.width;
		content.frameHeight = targetFrame.height;
	}
	return { ...content, image };
}

function fromBlock(b: CephFileBlock, raw: Obj): Omit<CephFileContent, 'image'> {
	return {
		analysisId: str(b.analysisId) ?? null,
		revision: str(b.revision) ?? null,
		templateId: str(b.templateId) ?? IMPORTED_TEMPLATE_ID,
		templateName: str(b.templateName) ?? '',
		definition: b.definition,
		landmarks: structuredClone(b.landmarks ?? {}),
		calibrationMm: num(b.calibrationMm) ?? null,
		freehand: structuredClone(Array.isArray(b.freehand) ? b.freehand : []),
		notes: str(b.notes) ?? '',
		patientName: str(raw.patientName) ?? '',
		sourceName: str(b.sourceName) ?? null,
		frameWidth: num(b.imageWidth) ?? 0,
		frameHeight: num(b.imageHeight) ?? 0,
	};
}

/** Classic Cephalyzer file → analysis. Tolerant: malformed entries are skipped, not fatal. */
function fromClassic(raw: Obj, image: EmbeddedImage | null): Omit<CephFileContent, 'image'> {
	const pointsRaw = arr(raw.points).filter(isObj);
	const idToName = new Map<string, string>();
	const pointNames = new Set<string>();
	for (const p of pointsRaw) {
		const name = str(p.name);
		if (!name) continue;
		pointNames.add(name);
		const id = str(p.id);
		if (id) idToName.set(id, name);
	}
	if (pointNames.size === 0) throw new Error('The .ceph file contains no landmarks');
	const pointRef = (ref: unknown): string | null => {
		const s = str(ref);
		if (!s) return null;
		return idToName.get(s) ?? (pointNames.has(s) ? s : null);
	};

	const points: CephPointDef[] = [];
	const landmarks: Record<string, CephLandmark> = {};
	const freehandPoints = new Map<string, { x: number; y: number }>();
	for (const p of pointsRaw) {
		const name = str(p.name);
		const type = POINT_TYPES.includes(p.type as CephPointType) ? (p.type as CephPointType) : 'standard';
		if (!name) continue;
		const x = num(p.x);
		const y = num(p.y);
		const placed = x !== undefined && y !== undefined && x >= 0 && y >= 0;
		if (type === 'freehand') {
			if (placed) freehandPoints.set(str(p.id) ?? name, { x: x!, y: y! });
			continue;
		}
		points.push({ name, description: str(p.description) ?? '', type, visible: true });
		if (placed && type !== 'intersection') landmarks[name] = { x: x!, y: y!, placedBy: 'human' };
	}

	const lineIdToName = new Map<string, string>();
	const lines: CephLineDef[] = [];
	for (const l of arr(raw.lines).filter(isObj)) {
		const name = str(l.name);
		const ids = arr(l.pointIds);
		const a = pointRef(ids[0]);
		const b = pointRef(ids[1]);
		if (!name || !a || !b) continue;
		const id = str(l.id);
		if (id) lineIdToName.set(id, name);
		lines.push({
			name,
			pointNames: [a, b],
			visible: l.visible !== false,
			...(str(l.color) ? { color: str(l.color) } : {}),
			...(l.extendedMode === true ? { extendedMode: true } : {}),
		});
	}
	const lineRef = (ref: unknown): string | null => {
		const s = str(ref);
		if (!s) return null;
		return lineIdToName.get(s) ?? (lines.some((l) => l.name === s) ? s : null);
	};

	// Calculated points carry their construction (custom ones from the Point Manager; Go/OA/OB too)
	for (const p of pointsRaw) {
		if (p.type !== 'intersection' || !p.intersectionData) continue;
		const def = points.find((d) => d.name === str(p.name));
		const rule = toIntersection(p.intersectionData, lineRef, pointRef);
		if (def && rule) def.intersectionData = rule;
	}

	const angles: CephAngleDef[] = [];
	for (const a of arr(raw.angles).filter(isObj)) {
		const name = str(a.name);
		if (!name) continue;
		const type = a.type === 'three_point' ? 'three_point' : 'line_line';
		const def: CephAngleDef = {
			name,
			description: str(a.description) ?? '',
			type,
			visible: a.visible !== false,
			isCustom: a.isCustom === true,
			...(num(a.standardValue) !== undefined ? { standardValue: num(a.standardValue) } : {}),
			...(num(a.standardDeviation) !== undefined ? { standardDeviation: num(a.standardDeviation) } : {}),
		};
		if (def.isCustom) {
			if (type === 'three_point') {
				const names = arr(a.pointIds).map(pointRef);
				if (names.length !== 3 || names.some((n) => !n)) continue;
				def.pointNames = names as [string, string, string];
			} else {
				const names = arr(a.lineIds).map(lineRef);
				if (names.length !== 2 || names.some((n) => !n)) continue;
				def.lineNames = names as [string, string];
			}
		}
		angles.push(def);
	}

	const distances: CephDistanceDef[] = [];
	const freehand: CephFreehandDistance[] = [];
	for (const d of arr(raw.distances).filter(isObj)) {
		const name = str(d.name);
		if (!name) continue;
		if (d.isFreehand === true) {
			const ids = arr(d.pointIds).map(str);
			const a = ids[0] ? freehandPoints.get(ids[0]) : undefined;
			const b = ids[1] ? freehandPoints.get(ids[1]) : undefined;
			if (a && b) freehand.push({ id: str(d.id) ?? `fh-${freehand.length + 1}`, name, a, b });
			continue;
		}
		const type = d.type === 'point_point' || d.type === 'point_line' ? d.type : 'specific';
		const def: CephDistanceDef = {
			name,
			description: str(d.description) ?? '',
			type,
			visible: d.visible !== false,
			isCustom: d.isCustom === true,
			...(num(d.standardValue) !== undefined ? { standardValue: num(d.standardValue) } : {}),
			...(num(d.standardDeviation) !== undefined ? { standardDeviation: num(d.standardDeviation) } : {}),
		};
		if (type === 'point_point') {
			const names = arr(d.pointIds).map(pointRef);
			if (names.length !== 2 || names.some((n) => !n)) continue;
			def.pointNames = names as [string, string];
		} else if (type === 'point_line') {
			const p = pointRef(d.pointId);
			const l = lineRef(d.lineId);
			if (!p || !l) continue;
			def.pointName = p;
			def.lineName = l;
		}
		distances.push(def);
	}

	const scale = isObj(raw.referenceScale) ? num(raw.referenceScale.realWorldDistance) : undefined;
	const templateName = str(raw.templateName) ?? 'Imported analysis';
	const definition: CephTemplate = {
		id: IMPORTED_TEMPLATE_ID,
		name: templateName,
		description: '',
		version: 2,
		points,
		lines,
		angles,
		distances,
		...(isObj(raw.analysisStandards) ? { analysisStandards: raw.analysisStandards as CephTemplate['analysisStandards'] } : {}),
		...(isObj(raw.measurementDescriptions)
			? { measurementDescriptions: raw.measurementDescriptions as CephTemplate['measurementDescriptions'] }
			: {}),
	};

	return {
		analysisId: null,
		revision: null,
		templateId: IMPORTED_TEMPLATE_ID,
		templateName,
		definition,
		landmarks,
		calibrationMm: scale && scale > 0 ? scale : null,
		freehand,
		notes: str(raw.clinicalNotes) ?? '',
		patientName: str(raw.patientName) ?? '',
		sourceName: image?.name ?? null,
		frameWidth: image?.width ?? 0,
		frameHeight: image?.height ?? 0,
	};
}

// ── Writing ─────────────────────────────────────────────────────────────────

export interface CephWriteInput {
	analysisId: string;
	revision: string;
	sourceName: string | null;
	imageWidth: number;
	imageHeight: number;
	templateId: string;
	templateName: string;
	definition: CephTemplate;
	landmarks: Record<string, CephLandmark>;
	calibrationMm: number | null;
	freehand: CephFreehandDistance[];
	notes: string;
	measurements: CephMeasurementResult[];
	patientName: string;
	fileName: string; // basename without extension
	image: EmbeddedImage;
}

/** Classic intersection wiring (ids), so cephalyzer.com recalculates the calculated points. */
function intersectionData(def: CephPointDef, lineId: (n: string) => string | undefined, pointId: (n: string) => string | undefined) {
	const rule = constructionOf(def);
	if (!rule) return undefined;
	if (rule.type === 'line-line') {
		const a = lineId(rule.lineNames[0]);
		const b = lineId(rule.lineNames[1]);
		return a && b ? { type: 'line-line' as const, lineIds: [a, b] as [string, string] } : undefined;
	}
	const p = pointId(rule.pointName);
	const l = lineId(rule.lineName);
	return p && l ? { type: 'point-line' as const, pointId: p, lineId: l } : undefined;
}

/** Builds the .ceph JSON (classic structure + dentvault block). */
export function writeCephFile(input: CephWriteInput): string {
	const t = input.definition;
	const imageId = 'dentvault';
	const constructed = allPoints(t, input.landmarks);
	const pointIds = new Map(t.points.map((p, i) => [p.name, `point-${i}`]));
	const lineIds = new Map(t.lines.map((l, i) => [l.name, `line-${i}`]));
	const pid = (n: string) => pointIds.get(n);
	const lid = (n: string) => lineIds.get(n);

	const points: Obj[] = t.points.map((p) => {
		const at = p.type === 'intersection' ? constructed.get(p.name) : input.landmarks[p.name];
		const inter = p.type === 'intersection' ? intersectionData(p, lid, pid) : undefined;
		return {
			id: pid(p.name)!,
			name: p.name,
			description: p.description ?? '',
			type: p.type,
			x: at ? at.x : -1,
			y: at ? at.y : -1,
			visible: true,
			imageId,
			...(inter ? { intersectionData: inter } : {}),
		};
	});

	const distances: Obj[] = [];
	input.freehand.forEach((f, i) => {
		const a = `fh-${i}-a`;
		const b = `fh-${i}-b`;
		points.push({ id: a, name: `Freehand ${i + 1}A`, type: 'freehand', x: f.a.x, y: f.a.y, visible: true, imageId });
		points.push({ id: b, name: `Freehand ${i + 1}B`, type: 'freehand', x: f.b.x, y: f.b.y, visible: true, imageId });
		const m = input.measurements.find((r) => r.key === f.id);
		distances.push({
			id: f.id,
			name: f.name.slice(0, 100),
			type: 'point_point',
			pointIds: [a, b],
			visible: true,
			isCustom: true,
			isFreehand: true,
			...(m?.value != null ? { value: m.value } : {}),
		});
	});

	const resultFor = (name: string) => input.measurements.find((r) => r.key === name && r.group !== 'freehand');
	const normFields = (name: string) => {
		const r = resultFor(name);
		return {
			...(r?.norm != null ? { standardValue: r.norm } : {}),
			...(r?.sd != null ? { standardDeviation: Math.max(0, r.sd) } : {}),
			...(r?.value != null ? { value: r.value } : {}),
		};
	};

	const angles: Obj[] = t.angles.map((a, i) => {
		const base: Obj = { id: `angle-${i}`, name: a.name, description: a.description ?? '', type: a.type, visible: a.visible, isCustom: !!a.isCustom, ...normFields(a.name) };
		if (a.isCustom && a.pointNames) base.pointIds = a.pointNames.map((n) => pid(n) ?? n);
		if (a.isCustom && a.lineNames) base.lineIds = a.lineNames.map((n) => lid(n) ?? n);
		return base;
	});
	(t.distances ?? []).forEach((d, i) => {
		const base: Obj = { id: `distance-${i}`, name: d.name, description: d.description ?? '', type: d.type, visible: d.visible, isCustom: !!d.isCustom, ...normFields(d.name) };
		if (d.pointNames) base.pointIds = d.pointNames.map((n) => pid(n) ?? n);
		if (d.pointName) base.pointId = pid(d.pointName) ?? d.pointName;
		if (d.lineName) base.lineId = lid(d.lineName) ?? d.lineName;
		distances.push(base);
	});

	const scale = calibrationScale(input.landmarks, input.calibrationMm);
	// Classic's comparison mode reads these outlines; DentVault regenerates them from the landmarks
	const overlays = overlaysForCephFile(constructed, Math.round(input.imageWidth), Math.round(input.imageHeight));
	const fmtStd = (r: CephMeasurementResult) =>
		r.norm == null ? 'Custom' : `${r.norm}${unitSuffix(r.unit)} ± ${r.sd ?? 0}${unitSuffix(r.unit)}`;
	const exported = (angular: boolean) =>
		input.measurements
			.filter((r) => (r.unit === 'deg') === angular && r.group !== 'freehand' && r.value != null)
			.map((r) => ({ name: r.key, value: r.value!, standard: fmtStd(r), unit: unitSuffix(r.unit).trim(), isCustom: r.group === 'custom' }));

	const block: CephFileBlock = {
		schemaVersion: 1,
		analysisId: input.analysisId,
		revision: input.revision,
		savedAt: new Date().toISOString(),
		sourceName: input.sourceName,
		imageWidth: input.imageWidth,
		imageHeight: input.imageHeight,
		templateId: input.templateId,
		templateName: input.templateName,
		definition: t,
		landmarks: input.landmarks,
		calibrationMm: input.calibrationMm,
		freehand: input.freehand,
		notes: input.notes,
		measurements: input.measurements,
	};

	const file = {
		version: '1.0',
		metadata: {
			fileName: input.fileName,
			exportDate: block.savedAt,
			application: 'DentVault',
			imageInfo: {
				name: input.image.name,
				width: Math.round(input.imageWidth),
				height: Math.round(input.imageHeight),
				url: '',
				mimeType: input.image.mimeType,
				data: input.image.dataUrl,
			},
		},
		...(input.patientName ? { patientName: input.patientName.slice(0, 200) } : {}),
		...(input.notes ? { clinicalNotes: input.notes.slice(0, 5000) } : {}),
		...(scale
			? {
					referenceScale: {
						pointIds: [pid('IP1')!, pid('IP2')!],
						realWorldDistance: scale.realWorldDistance,
						pixelDistance: scale.pixelDistance,
						scaleFactor: scale.scaleFactor,
					},
				}
			: {}),
		...(overlays ? { anatomicalOverlays: overlays } : {}),
		...(t.analysisStandards ? { analysisStandards: t.analysisStandards } : {}),
		...(t.measurementDescriptions ? { measurementDescriptions: t.measurementDescriptions } : {}),
		templateName: input.templateName,
		points,
		lines: t.lines.map((l, i) => ({
			id: `line-${i}`,
			name: l.name,
			pointIds: [pid(l.pointNames[0]) ?? l.pointNames[0], pid(l.pointNames[1]) ?? l.pointNames[1]],
			visible: l.visible,
			...(l.color ? { color: l.color } : {}),
			...(l.extendedMode ? { extendedMode: true } : {}),
		})),
		angles,
		distances,
		measurements: { angular: exported(true), linear: exported(false) },
		dentvault: block,
	};
	return JSON.stringify(file);
}
