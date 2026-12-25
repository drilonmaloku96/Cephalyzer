/**
 * Cephalometric template handling shared by the template store, the template editor
 * (ceph tool and Settings) and import/export: parsing stored/imported templates,
 * content comparison, and the editing operations of classic Cephalyzer's Point / Line /
 * Angle / Distance managers.
 *
 * Templates reference points and lines by NAME (classic used session ids), so renaming
 * cascades through every reference here, and deleting removes what can no longer be
 * built. Editing functions mutate the template in place (callers hold it in `$state`)
 * and save afterwards.
 */
import type { CephAngleDef, CephDistanceDef, CephLineDef, CephMeasurementDescription, CephPointDef, CephTemplate } from '$lib/types';
import { CALIBRATION_POINTS } from './standard-template';
import { CATALOG, STANDARD_TEMPLATE, baseTemplate, builtinTemplate } from './builtin-templates';
import { constructionInputs, constructionOf, normFor, normalizeTemplate, toIntersection } from './analysis';
import { MEASUREMENT_GEOMETRY } from './engine';
import { readCephFile } from './ceph-file';

/**
 * Landmarks the measurement engine looks up by name (classic's PROTECTED_LANDMARK_NAMES):
 * they can't be renamed and no other point may take their name.
 */
export const PROTECTED_LANDMARK_NAMES = new Set([
	'IP1', 'IP2', 'S', 'N', 'A', 'B', 'Ba', 'Ar', 'T1', 'T2',
	'Me', 'Pog', 'Gn', 'Go', 'Spa', 'Spp',
	'OK IS1', 'OK Ap1', 'UK IS1', 'UK AP1', 'LM Cusp', 'OA', 'OB',
	'Po', 'Or', 'Co', 'D', 'Pt', 'Xi', 'Pm', 'DC', 'Sp', 'cGn',
	"G'", "N'", 'Prn', 'Sn', 'Ls', 'Li', 'Infralabiale', "Pog'",
]);

/** The ruler marks — never renamed or deleted (classic: "permanent reference points"). */
export const isPermanentPoint = (name: string) => (CALIBRATION_POINTS as readonly string[]).includes(name);

/** Classic's line colour presets ('' = default grey/white). */
export const LINE_COLORS = [
	{ key: 'default', value: '', swatch: '#9ca3af' },
	{ key: 'blue', value: '#3b82f6', swatch: '#3b82f6' },
	{ key: 'red', value: '#ef4444', swatch: '#ef4444' },
	{ key: 'orange', value: '#f97316', swatch: '#f97316' },
	{ key: 'yellow', value: '#eab308', swatch: '#eab308' },
] as const;

export const newTemplateId = () => `tpl-${crypto.randomUUID()}`;

/** Deep copy (templates are plain JSON; also strips Svelte state proxies). */
export function cloneTemplate(t: CephTemplate): CephTemplate {
	return JSON.parse(JSON.stringify(t)) as CephTemplate;
}

// ── Parsing ──────────────────────────────────────────────────────────────────

/** Line → landmark pairs for classic v1 templates that saved lines without `pointNames`. */
const LEGACY_LINE_POINTS: Record<string, [string, string]> = {
	'S-N Line': ['S', 'N'],
	'N-A Line': ['N', 'A'],
	'N-B Line': ['N', 'B'],
	'N-Pg Line': ['N', 'Pog'],
	'S-Ba Line': ['S', 'Ba'],
	'Spa-Spp Line': ['Spa', 'Spp'],
	'T1-Ar Line': ['T1', 'Ar'],
	'T2-Me Line': ['T2', 'Me'],
	'Go-Gn Line': ['Go', 'Gn'],
	'Gn-Ar Line': ['Gn', 'Ar'],
	'OK Incisor Long Axis': ['OK IS1', 'OK Ap1'],
	'UK Incisor Long Axis': ['UK IS1', 'UK AP1'],
	'Occlusal Plane': ['LM Cusp', 'UK IS1'],
	'IP1-IP2 Reference': ['IP1', 'IP2'],
	"N'-Pog' Line": ["N'", "Pog'"],
	"Prn-Pog' Line": ['Prn', "Pog'"],
	'OK IS1-OK Ap1': ['OK IS1', 'OK Ap1'],
	'UK IS1-UK AP1': ['UK IS1', 'UK AP1'],
};

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);

/** Defensive parse of one stored or imported template (classic Template JSON); null when unusable. */
export function sanitizeTemplate(raw: unknown): CephTemplate | null {
	if (!isObj(raw) || typeof raw.id !== 'string' || typeof raw.name !== 'string' || !Array.isArray(raw.points)) return null;
	const points = (raw.points as unknown[]).filter(isObj).filter((p) => typeof p.name === 'string') as unknown as CephTemplate['points'];
	const lines = (Array.isArray(raw.lines) ? (raw.lines as unknown[]) : [])
		.filter(isObj)
		.map((l) => {
			const pointNames = Array.isArray(l.pointNames) ? (l.pointNames as [string, string]) : LEGACY_LINE_POINTS[String(l.name)];
			return pointNames ? { ...(l as object), pointNames } : null;
		})
		.filter(Boolean) as CephTemplate['lines'];
	// Calculated points: keep a construction only when its lines/points resolve by name
	// (classic templates saved session ids for custom ones, which can't be resolved)
	for (const p of points) {
		if (!p.intersectionData) continue;
		const rule = toIntersection(
			p.intersectionData,
			(ref) => (lines.some((l) => l.name === ref) ? ref : null),
			(ref) => (points.some((q) => q.name === ref) ? ref : null),
		);
		if (rule) p.intersectionData = rule;
		else delete p.intersectionData;
	}
	return normalizeTemplate({
		id: raw.id,
		name: raw.name,
		description: typeof raw.description === 'string' ? raw.description : '',
		version: typeof raw.version === 'number' ? raw.version : 1,
		points,
		lines,
		angles: (Array.isArray(raw.angles) ? raw.angles : []) as CephTemplate['angles'],
		// Classic v1 templates without distances fall back to its standard ones (as classic did)
		distances: (Array.isArray(raw.distances) && (raw.distances.length || raw.version === 2) ? raw.distances : builtinTemplate('former-standard')!.distances) as CephTemplate['distances'],
		...(isObj(raw.analysisStandards) ? { analysisStandards: raw.analysisStandards as CephTemplate['analysisStandards'] } : {}),
		...(isObj(raw.measurementDescriptions)
			? { measurementDescriptions: raw.measurementDescriptions as CephTemplate['measurementDescriptions'] }
			: {}),
		...(typeof raw.basedOn === 'string' ? { basedOn: raw.basedOn } : {}),
		createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : undefined,
	});
}

/**
 * Reads a template file: classic's template export (`{ template: {...} }`) or a `.ceph`
 * analysis, whose configuration becomes a template (classic's Import accepted both).
 * The result gets a new id; null when the file is neither.
 */
export function importTemplateJson(json: string, fallbackName: string): CephTemplate | null {
	let data: unknown;
	try {
		data = JSON.parse(json);
	} catch {
		return null;
	}
	if (!isObj(data)) return null;
	let t: CephTemplate | null = null;
	if (isObj(data.template)) {
		t = sanitizeTemplate({ ...data.template, id: newTemplateId() });
	} else if (Array.isArray(data.points) || isObj(data.dentvault)) {
		try {
			const c = readCephFile(json);
			const name = (typeof data.templateName === 'string' && data.templateName) || c.templateName || fallbackName;
			t = { ...cloneTemplate(c.definition), id: newTemplateId(), name, description: '' };
		} catch {
			return null;
		}
	}
	if (!t) return null;
	if (builtinTemplate(t.id)) t.id = newTemplateId();
	t.createdAt = new Date().toISOString();
	return t;
}

/** Classic's template export file (`{version, metadata, template}`). */
export function exportTemplateJson(t: CephTemplate): string {
	return JSON.stringify(
		{
			version: '1.0',
			metadata: { exportDate: new Date().toISOString(), application: 'DentVault', templateName: t.name },
			template: cloneTemplate(t),
		},
		null,
		2,
	);
}

export const templateFileName = (t: CephTemplate) => `${t.name.replace(/[^a-zA-Z0-9]/g, '_')}_template.json`;

/** Classic's "Start from scratch": only the two ruler marks. */
export function emptyTemplate(name: string): CephTemplate {
	return {
		id: newTemplateId(),
		name,
		description: '',
		version: 2,
		points: cloneTemplate(STANDARD_TEMPLATE).points.filter((p) => isPermanentPoint(p.name)),
		lines: [],
		angles: [],
		distances: [],
		analysisStandards: {},
		measurementDescriptions: {},
		createdAt: new Date().toISOString(),
	};
}

// ── Comparison ───────────────────────────────────────────────────────────────

const cleanDesc = (d: CephMeasurementDescription | undefined) => {
	const out: CephMeasurementDescription = {};
	for (const k of ['negative2SD', 'negative1SD', 'positive1SD', 'positive2SD'] as const) if (d?.[k]?.trim()) out[k] = d[k]!.trim();
	return Object.keys(out).length ? out : null;
};

/**
 * What a template defines, for "does this analysis still match its template?". Visibility
 * toggles are left out — showing/hiding a line or measurement doesn't modify the
 * configuration (classic didn't count them either). Norms are compared as resolved.
 */
export function contentSignature(t: CephTemplate): string {
	const measurements = [...t.angles, ...(t.distances ?? [])];
	return JSON.stringify({
		points: t.points.map((p) => [p.name, p.type, p.description ?? '', p.intersectionData ?? null]),
		lines: t.lines.map((l) => [l.name, l.pointNames, l.color ?? '', !!l.extendedMode]),
		angles: t.angles.map((a) => [a.name, a.type, a.pointNames ?? null, a.lineNames ?? null, !!a.isCustom, a.description ?? '']),
		distances: (t.distances ?? []).map((d) => [d.name, d.type, d.pointNames ?? null, d.pointName ?? null, d.lineName ?? null, !!d.isCustom, d.description ?? '']),
		norms: measurements.map((m) => [m.name, normFor(t, m)]),
		descriptions: measurements.map((m) => [m.name, cleanDesc(t.measurementDescriptions?.[m.name])]),
	});
}

export const sameContent = (a: CephTemplate, b: CephTemplate) => contentSignature(a) === contentSignature(b);

// ── Name checks ──────────────────────────────────────────────────────────────

export type NameProblem = 'empty' | 'taken' | 'protected' | 'reserved';

/** Problem with naming a point `name` (renaming `current` when given), else null. */
export function pointNameProblem(t: CephTemplate, name: string, current?: string): NameProblem | null {
	const n = name.trim();
	if (!n) return 'empty';
	if (current !== undefined && n === current) return null;
	if (current !== undefined && PROTECTED_LANDMARK_NAMES.has(current)) return 'protected';
	if (current !== undefined && PROTECTED_LANDMARK_NAMES.has(n)) return 'reserved';
	if (t.points.some((p) => p.name === n)) return 'taken';
	return null;
}

export function lineNameProblem(t: CephTemplate, name: string, current?: string): NameProblem | null {
	const n = name.trim();
	if (!n) return 'empty';
	if (current !== undefined && n === current) return null;
	return t.lines.some((l) => l.name === n) ? 'taken' : null;
}

/** Angles and distances share one namespace (norms and interpretation texts are keyed by name). */
export function measurementNameProblem(t: CephTemplate, name: string, current?: string): NameProblem | null {
	const n = name.trim();
	if (!n) return 'empty';
	if (current !== undefined && n === current) return null;
	return [...t.angles, ...(t.distances ?? [])].some((m) => m.name === n) ? 'taken' : null;
}

// ── Points ───────────────────────────────────────────────────────────────────

export function addPoint(t: CephTemplate, def: CephPointDef): void {
	t.points.push(def);
}

/** Renames a point and every reference to it. */
export function renamePoint(t: CephTemplate, from: string, to: string): void {
	const swap = (n: string) => (n === from ? to : n);
	for (const p of t.points) {
		if (p.name === from) p.name = to;
		if (p.intersectionData?.type === 'point-line' && p.intersectionData.pointName === from) p.intersectionData.pointName = to;
	}
	for (const l of t.lines) l.pointNames = [swap(l.pointNames[0]), swap(l.pointNames[1])];
	for (const a of t.angles) if (a.pointNames) a.pointNames = a.pointNames.map(swap) as [string, string, string];
	for (const d of t.distances ?? []) {
		if (d.pointNames) d.pointNames = d.pointNames.map(swap) as [string, string];
		if (d.pointName === from) d.pointName = to;
	}
}

export function movePoint(t: CephTemplate, from: number, to: number): void {
	if (from === to || from < 0 || to < 0 || from >= t.points.length || to >= t.points.length) return;
	const [p] = t.points.splice(from, 1);
	t.points.splice(to, 0, p);
}

export interface Dependents {
	points: string[];
	lines: string[];
	measurements: string[];
}

/**
 * What would go when deleting `points` / `lines`: lines through a deleted point, custom
 * measurements built on deleted points or lines, and calculated points whose own
 * construction uses them (recursively). Built-in measurements are never removed — they
 * just show "needs …" — and neither are the built-in constructions (Go, OA, OB).
 */
export function dependentsOf(t: CephTemplate, start: { points?: string[]; lines?: string[] }): Dependents {
	const points = new Set(start.points ?? []);
	const lines = new Set(start.lines ?? []);
	let grew = true;
	while (grew) {
		grew = false;
		for (const l of t.lines) {
			if (!lines.has(l.name) && l.pointNames.some((n) => points.has(n))) {
				lines.add(l.name);
				grew = true;
			}
		}
		for (const p of t.points) {
			const r = p.intersectionData;
			if (points.has(p.name) || !r) continue;
			const uses = r.type === 'line-line' ? r.lineNames.some((n) => lines.has(n)) : lines.has(r.lineName) || points.has(r.pointName);
			if (uses) {
				points.add(p.name);
				grew = true;
			}
		}
	}
	const measurements = [
		...t.angles.filter((a) => a.isCustom && (a.pointNames?.some((n) => points.has(n)) || a.lineNames?.some((n) => lines.has(n)))),
		...(t.distances ?? []).filter(
			(d) =>
				d.isCustom &&
				(d.pointNames?.some((n) => points.has(n)) || (d.pointName && points.has(d.pointName)) || (d.lineName && lines.has(d.lineName))),
		),
	].map((m) => m.name);
	for (const n of start.points ?? []) points.delete(n);
	for (const n of start.lines ?? []) lines.delete(n);
	return { points: [...points], lines: [...lines], measurements };
}

/** Deletes points and lines together with their dependents (see `dependentsOf`). */
export function deleteItems(t: CephTemplate, start: { points?: string[]; lines?: string[] }): void {
	const dep = dependentsOf(t, start);
	const points = new Set([...(start.points ?? []), ...dep.points].filter((n) => !isPermanentPoint(n)));
	const lines = new Set([...(start.lines ?? []), ...dep.lines]);
	t.points = t.points.filter((p) => !points.has(p.name));
	t.lines = t.lines.filter((l) => !lines.has(l.name));
	for (const m of dep.measurements) deleteMeasurement(t, m);
}

// ── Lines ────────────────────────────────────────────────────────────────────

export function addLine(t: CephTemplate, def: CephLineDef): void {
	t.lines.push(def);
}

export function renameLine(t: CephTemplate, from: string, to: string): void {
	const swap = (n: string) => (n === from ? to : n);
	for (const l of t.lines) if (l.name === from) l.name = to;
	for (const p of t.points) {
		const r = p.intersectionData;
		if (r?.type === 'line-line') r.lineNames = [swap(r.lineNames[0]), swap(r.lineNames[1])];
		else if (r?.type === 'point-line' && r.lineName === from) r.lineName = to;
	}
	for (const a of t.angles) if (a.lineNames) a.lineNames = [swap(a.lineNames[0]), swap(a.lineNames[1])];
	for (const d of t.distances ?? []) if (d.lineName === from) d.lineName = to;
}

// ── Measurements ─────────────────────────────────────────────────────────────

export function addAngle(t: CephTemplate, def: CephAngleDef, norm: { value: number; deviation: number } | null): void {
	t.angles.push(def);
	if (norm) setNorm(t, def.name, norm);
}

export function addDistance(t: CephTemplate, def: CephDistanceDef, norm: { value: number; deviation: number } | null): void {
	t.distances = [...(t.distances ?? []), def];
	if (norm) setNorm(t, def.name, norm);
}

/** Renames a measurement and moves its norm and interpretation texts along. */
export function renameMeasurement(t: CephTemplate, from: string, to: string): void {
	for (const m of [...t.angles, ...(t.distances ?? [])]) if (m.name === from) m.name = to;
	for (const store of [t.analysisStandards, t.measurementDescriptions] as Record<string, unknown>[]) {
		if (store && from in store) {
			store[to] = store[from];
			delete store[from];
		}
	}
}

export function deleteMeasurement(t: CephTemplate, name: string): void {
	t.angles = t.angles.filter((a) => a.name !== name);
	t.distances = (t.distances ?? []).filter((d) => d.name !== name);
	if (t.analysisStandards) delete t.analysisStandards[name];
	if (t.measurementDescriptions) delete t.measurementDescriptions[name];
}

export function setNorm(t: CephTemplate, name: string, norm: { value: number; deviation: number }): void {
	t.analysisStandards = { ...(t.analysisStandards ?? {}), [name]: norm };
}

/**
 * Adds a built-in (engine) measurement of any built-in template together with everything
 * it needs, so it can be measured right away in a template started from scratch: its
 * landmarks, calculated points with their inputs (Go ← T1, Ar, T2, Me; OA / OB ← A / B +
 * occlusal plane) and the Standard lines along its construction, plus its norm and
 * interpretation texts when the template has none. New points keep the Standard order.
 * Returns what was added besides the measurement, or null when there is nothing to add.
 */
export function addBuiltinMeasurement(t: CephTemplate, name: string): { points: string[]; lines: string[] } | null {
	const std = CATALOG;
	const angle = std.angles.find((a) => a.name === name && !a.isCustom);
	const dist = (std.distances ?? []).find((d) => d.name === name && !d.isCustom);
	if (!angle && !dist) return null;
	if ([...t.angles, ...(t.distances ?? [])].some((m) => m.name === name)) return null;

	const g = MEASUREMENT_GEOMETRY[name];
	const wanted = new Set<string>();
	const wantedLines = new Set<string>();
	const lineFor = (a: string, b: string) => std.lines.find((l) => (l.pointNames[0] === a && l.pointNames[1] === b) || (l.pointNames[0] === b && l.pointNames[1] === a));
	const want = (n: string) => {
		if (wanted.has(n)) return;
		wanted.add(n);
		const def = std.points.find((p) => p.name === n);
		const rule = def ? constructionOf(def) : null;
		if (!def || !rule) return;
		// A calculated point brings its inputs and the lines it is built from
		for (const ln of rule.type === 'line-line' ? rule.lineNames : [rule.lineName]) wantedLines.add(ln);
		for (const input of constructionInputs(std, n)) want(input);
	};
	const pairs: [string, string][] = [];
	if (g) {
		for (const [a, b] of g.segments) pairs.push([a, b]);
		if (g.perpendicular) {
			want(g.perpendicular.from);
			pairs.push(g.perpendicular.to);
		}
		if (g.referenceLine) pairs.push(g.referenceLine.line);
	}
	for (const [a, b] of pairs) {
		want(a);
		want(b);
		const l = lineFor(a, b);
		if (l) wantedLines.add(l.name);
	}

	const addedPoints: string[] = [];
	for (const p of std.points) {
		if (!wanted.has(p.name) || t.points.some((q) => q.name === p.name)) continue;
		// Insert after the nearest Standard predecessor the template already has
		const stdIdx = std.points.indexOf(p);
		let at = t.points.length;
		for (let k = stdIdx - 1; k >= 0; k--) {
			const i = t.points.findIndex((q) => q.name === std.points[k].name);
			if (i >= 0) {
				at = i + 1;
				break;
			}
		}
		t.points.splice(at, 0, structuredClone(p));
		addedPoints.push(p.name);
	}
	const addedLines: string[] = [];
	for (const l of std.lines) {
		if (!wantedLines.has(l.name) || t.lines.some((x) => x.name === l.name)) continue;
		t.lines.push(structuredClone(l));
		addedLines.push(l.name);
	}

	if (angle) t.angles.push(structuredClone(angle));
	else t.distances = [...(t.distances ?? []), structuredClone(dist!)];
	const norm = std.analysisStandards?.[name];
	if (norm && !t.analysisStandards?.[name]) setNorm(t, name, { ...norm });
	const desc = std.measurementDescriptions?.[name];
	if (desc && !t.measurementDescriptions?.[name]) t.measurementDescriptions = { ...(t.measurementDescriptions ?? {}), [name]: { ...desc } };
	return { points: addedPoints, lines: addedLines };
}

/** Built-in (engine) measurements of all built-in templates that `t` doesn't have — for re-adding them. */
export function missingBuiltins(t: CephTemplate): { angles: CephAngleDef[]; distances: CephDistanceDef[] } {
	const have = new Set([...t.angles, ...(t.distances ?? [])].map((m) => m.name));
	return {
		angles: CATALOG.angles.filter((a) => !a.isCustom && !have.has(a.name)),
		distances: (CATALOG.distances ?? []).filter((d) => !d.isCustom && !have.has(d.name)),
	};
}

// ── Built-in defaults ("Settings modified" / Reset to default) ──────────────

/** The built-in norm and texts of a measurement: from the template `t` is based on, else from the catalogue. */
function builtinDefaults(t: CephTemplate, name: string) {
	const find = (x: CephTemplate) => [...x.angles, ...(x.distances ?? [])].find((m) => m.name === name && !m.isCustom);
	const base = baseTemplate(t);
	const src = find(base) ? base : CATALOG;
	const def = find(src);
	return def ? { norm: normFor(src, def), desc: cleanDesc(src.measurementDescriptions?.[name]) } : null;
}

/** Measurements whose norm or interpretation texts differ from the built-in defaults. */
export function modifiedDefaults(t: CephTemplate): string[] {
	const out: string[] = [];
	for (const m of [...t.angles, ...(t.distances ?? [])]) {
		const std = m.isCustom ? null : builtinDefaults(t, m.name);
		if (!std) continue;
		const n = normFor(t, m);
		const normDiffers = n?.value !== std.norm?.value || n?.deviation !== std.norm?.deviation;
		const textDiffers = JSON.stringify(cleanDesc(t.measurementDescriptions?.[m.name])) !== JSON.stringify(std.desc);
		if (normDiffers || textDiffers) out.push(m.name);
	}
	return out;
}

/** Classic's "Reset to default": built-in norms and interpretation texts for the built-in measurements. */
export function resetToDefaults(t: CephTemplate): void {
	for (const name of modifiedDefaults(t)) {
		const std = builtinDefaults(t, name)!;
		if (std.norm) setNorm(t, name, { ...std.norm });
		else if (t.analysisStandards) delete t.analysisStandards[name];
		t.measurementDescriptions = { ...(t.measurementDescriptions ?? {}), [name]: { ...std.desc } };
	}
}
