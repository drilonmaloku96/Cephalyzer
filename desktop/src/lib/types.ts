// Copied from DentVault by scripts/sync-from-dentvault.mjs — do not edit.
// ── Cephalometric analysis (native; replaced the embedded Cephalyzer, Oct 2026) ──
// Template shapes mirror Cephalyzer's Template JSON so classic templates and .ceph
// files load without conversion. Landmarks, lines and measurements are keyed by NAME.

export type CephPointType = 'standard' | 'intersection' | 'reference' | 'soft_tissue' | 'freehand';

/** How a calculated ('intersection') point is constructed — by line/landmark NAME. */
export type CephIntersection =
	| { type: 'line-line'; lineNames: [string, string] }
	| { type: 'point-line'; pointName: string; lineName: string };

export interface CephPointDef {
	name: string;
	description?: string;
	type: CephPointType;
	visible: boolean;
	/** Custom calculated points (classic Point Manager). Go, OA and OB use built-in rules when absent. */
	intersectionData?: CephIntersection;
}

export interface CephLineDef {
	name: string;
	pointNames: [string, string];
	visible: boolean;
	color?: string;
	extendedMode?: boolean;
}

export interface CephAngleDef {
	name: string;
	description?: string;
	type: 'three_point' | 'line_line';
	pointNames?: [string, string, string]; // custom three-point angles
	lineNames?: [string, string]; // custom line-line angles
	visible: boolean;
	isCustom?: boolean; // false/absent = a named clinical angle computed by the engine
	standardValue?: number;
	standardDeviation?: number;
}

export interface CephDistanceDef {
	name: string;
	description?: string;
	type: 'point_point' | 'point_line' | 'specific';
	pointNames?: [string, string];
	pointName?: string;
	lineName?: string;
	visible: boolean;
	isCustom?: boolean; // false/absent + type 'specific' = a named engine distance (Wits, …)
	standardValue?: number;
	standardDeviation?: number;
}

/** Interpretation text per deviation band (template-configurable). */
export interface CephMeasurementDescription {
	negative2SD?: string;
	negative1SD?: string;
	positive1SD?: string;
	positive2SD?: string;
}

export interface CephTemplate {
	id: string;
	name: string;
	description: string;
	version?: number;
	points: CephPointDef[];
	lines: CephLineDef[];
	angles: CephAngleDef[];
	distances?: CephDistanceDef[];
	analysisStandards?: Record<string, { value: number; deviation: number }>;
	measurementDescriptions?: Record<string, CephMeasurementDescription>;
	/** Built-in template this one was copied from — "Reset to default" returns to its norms. */
	basedOn?: string;
	createdAt?: string;
}

/** A placed landmark, in the ORIGINAL image's natural pixel frame. */
export interface CephLandmark {
	x: number;
	y: number;
	placedBy: 'human' | 'ai';
}

/** A two-click distance drawn with the measure tool (patient data, never part of a template). */
export interface CephFreehandDistance {
	id: string;
	name: string;
	a: { x: number; y: number };
	b: { x: number; y: number };
	/** Hidden on the image and in the PDF (classic's per-distance eye toggle). */
	hidden?: boolean;
}

export type CephMeasurementGroup = 'skeletal' | 'dental' | 'soft_tissue' | 'custom' | 'freehand';
/** The ceph tool's three windows, each with its own colour and icon. */
export type CephToolKey = 'editor' | 'compare' | 'harmony';

/** 'percent' = a ratio of two distances; it needs no calibration. */
export type CephUnit = 'deg' | 'mm' | 'percent';
export type CephMeasurementStatus = 'normal' | 'warning' | 'alert';

export interface CephMeasurementResult {
	key: string; // engine/template name, e.g. 'SNA', 'Interinzisalwinkel'
	label: string; // English display label
	group: CephMeasurementGroup;
	unit: CephUnit;
	value: number | null; // null = landmarks missing (or no calibration for mm)
	norm: number | null;
	sd: number | null;
	status: CephMeasurementStatus | null;
	interpretation: string;
}

/**
 * chart_data of a 'ceph_analysis' timeline entry — the index + backup copy of one
 * analysis. The analysis itself lives in the portable .ceph file at `file`; when the
 * file's revision differs from this one, the file wins (see services/ceph/ceph-store.ts).
 */
export interface CephAnalysisChartData {
	schemaVersion: 1;
	analysisId: string;
	revision: string;
	file: string; // vault-relative .ceph path
	source: string | null; // vault-relative X-ray; null when only the image embedded in the file exists
	imageWidth: number; // natural px of the original image
	imageHeight: number;
	templateId: string;
	templateName: string;
	definition: CephTemplate; // frozen copy of the template used
	landmarks: Record<string, CephLandmark>; // constructed points (Go, OA, OB) are not stored
	calibrationMm: number | null; // real distance between the two ruler marks (IP1–IP2)
	freehand: CephFreehandDistance[];
	measurements: CephMeasurementResult[];
	notes: string;
	pdf?: string;
}


/** What the comparison needs of an analysis' place in time (a timeline entry in DentVault). */
export interface TimelineEntry {
	id: number;
	entry_date: string | null;
}
