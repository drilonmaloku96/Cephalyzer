/**
 * The built-in templates and their norms. The Standard template (default for new
 * analyses) uses the German norms the practice works with; the others are the common
 * international analyses with their published norms.
 *
 * Built-in templates share one id namespace with user templates; ids never change — analyses
 * refer to them. Each norm is `[name, mean, SD]`; where an author published a range, the
 * mean is its middle and the "SD" half its width.
 */
import type { CephTemplate } from '$lib/types';
import { constructionInputs, constructionOf } from './analysis';
import { EXTRA_MEASUREMENTS, MEASUREMENT_GEOMETRY, defaultStandards } from './engine';
import { ALL_LINES, ALL_POINTS, CALIBRATION_POINTS, DESCRIPTIONS } from './standard-template';

export const STANDARD_TEMPLATE_ID = 'standard-cephalometric';

type Norm = [name: string, mean: number, sd: number];

const THREE_POINT = new Set(['H-Winkel', 'Nasolabialwinkel', "G'-Sn-Pog'", 'Mentolabial Angle']);
const isDistance = (name: string) =>
	EXTRA_MEASUREMENTS[name] ? EXTRA_MEASUREMENTS[name].unit !== 'deg' : defaultStandards[name]?.unit === 'mm';

const ALL_PARTS = { points: ALL_POINTS, lines: ALL_LINES } as unknown as CephTemplate;

/** The landmarks and lines a set of measurements needs. */
function partsFor(names: string[]): { points: Set<string>; lines: Set<string> } {
	// S and N always: they tell which way the patient faces and anchor the superimposition
	const points = new Set<string>([...CALIBRATION_POINTS, 'S', 'N']);
	const lines = new Set<string>(['S-N Line', 'IP1-IP2 Reference']);
	const want = (n: string) => {
		if (points.has(n)) return;
		points.add(n);
		const def = ALL_POINTS.find((p) => p.name === n);
		const rule = def ? constructionOf(def) : null;
		if (def?.type !== 'intersection' || !rule) return;
		for (const l of rule.type === 'line-line' ? rule.lineNames : [rule.lineName]) lines.add(l);
		constructionInputs(ALL_PARTS, n).forEach(want);
	};
	for (const name of names) {
		const g = MEASUREMENT_GEOMETRY[name];
		const pairs = [...g.segments, ...(g.perpendicular ? [g.perpendicular.to] : []), ...(g.referenceLine ? [g.referenceLine.line] : [])];
		if (g.perpendicular) want(g.perpendicular.from);
		for (const [a, b] of pairs) {
			want(a);
			want(b);
			const line = ALL_LINES.find((l) => l.pointNames.includes(a) && l.pointNames.includes(b));
			if (line) lines.add(line.name);
		}
	}
	return { points, lines };
}

/** `also`: landmarks beyond what the measurements need (the soft-tissue profile). */
function template(id: string, name: string, description: string, norms: Norm[], also: string[] = []): CephTemplate {
	const names = norms.map((n) => n[0]);
	const { points, lines } = partsFor(names);
	also.forEach((n) => points.add(n));
	return {
		id,
		name,
		description,
		version: 2,
		points: ALL_POINTS.filter((p) => points.has(p.name)),
		lines: ALL_LINES.filter((l) => lines.has(l.name) || l.pointNames.every((n) => points.has(n))),
		angles: names.filter((n) => !isDistance(n)).map((n) => ({ name: n, type: THREE_POINT.has(n) ? 'three_point' : 'line_line', visible: true })),
		distances: names.filter(isDistance).map((n) => ({ name: n, type: 'specific', visible: true })),
		analysisStandards: Object.fromEntries(norms.map(([n, value, deviation]) => [n, { value, deviation }])),
		measurementDescriptions: Object.fromEntries(names.filter((n) => DESCRIPTIONS[n]).map((n) => [n, DESCRIPTIONS[n]])),
		createdAt: '2024-01-01T00:00:00.000Z',
	};
}

const PROFILE = ALL_POINTS.filter((p) => p.type === 'soft_tissue').map((p) => p.name);

/**
 * German norms: the German textbook table (user decision, Dec 2026). What it doesn't list
 * has the mean of the practice's analysis sheet and the former Standard's SD (SNPg,
 * H angle, nasolabial, Wits). The posterior ratio is
 * Jarabak's 62–65 %. The last two soft-tissue angles are Legan-Burstone.
 */
export const STANDARD_TEMPLATE = template(
	STANDARD_TEMPLATE_ID,
	'Standard (German norms)',
	'Complete analysis with the norms used in German practices (Hasund school): skeletal, incisors, face height ratios and soft-tissue profile.',
	[
		['SNA', 82, 3],
		['SNB', 80, 3],
		['ANB', 2, 2],
		['SNPg', 82, 2],
		['NSBa', 130, 6],
		['Ar-Go-Me', 126, 10],
		['ML-NSL', 32, 6],
		['NL-NSL', 8.5, 3],
		['ML-NL', 23.5, 3],
		['H-NB', 9.2, 4],
		['Nasolabialwinkel', 102, 8],
		['Interinzisalwinkel', 131, 6],
		['1er-NA', 22, 3],
		['1er-NB', 25, 3],
		['U1-NL', 112.5, 3],
		['L1-ML', 90, 3],
		["G'-Sn-Pog'", 12, 4],
		['Mentolabial Angle', 122, 11],
		['Wits', 0.5, 2],
		['N-Sp:Sp-Me (%)', 79, 5],
		['S-Go:N-Me (%)', 63.5, 1.5],
		['1er-NA (mm)', 4, 2],
		['1er-NB (mm)', 4, 2],
		['Kinngrübchen-NB (mm)', 4, 2],
		['Holdaway (mm)', 0, 2],
		['Overjet (mm)', 2, 2],
		['Overbite (mm)', 2, 2],
	],
	PROFILE,
);

/** The Standard template before the German norms became the standard — unchanged. */
const FORMER_STANDARD = template(
	'former-standard',
	'Former standard (international mix)',
	'The standard template used before the German norms: Steiner and Bergen values, gonial angle at Gn, H angle to the soft-tissue facial line.',
	Object.entries(defaultStandards).map(([n, s]): Norm => [n, s.value, s.deviation]),
	PROFILE,
);

export const BUILTIN_TEMPLATES: CephTemplate[] = [
	STANDARD_TEMPLATE,
	template('german-textbook', 'German textbook norms', 'Means and standard deviations of the German textbook table: skeletal, incisors, overjet and overbite.', [
		['SNA', 82, 3],
		['SNB', 80, 3],
		['ANB', 2, 2],
		['NSBa', 130, 6],
		['NL-NSL', 8.5, 3],
		['ML-NSL', 32, 6],
		['ML-NL', 23.5, 3],
		['N-Sp:Sp-Me (%)', 79, 5],
		['Ar-Go-Me', 126, 10],
		['Interinzisalwinkel', 131, 6],
		['U1-NL', 112.5, 3],
		['1er-NA', 22, 3],
		['L1-ML', 90, 3],
		['1er-NB', 25, 3],
		['1er-NA (mm)', 4, 2],
		['1er-NB (mm)', 4, 2],
		['Kinngrübchen-NB (mm)', 4, 2],
		['Holdaway (mm)', 0, 2],
		['Overjet (mm)', 2, 2],
		['Overbite (mm)', 2, 2],
	]),
	FORMER_STANDARD,
	template('steiner', 'Steiner analysis', 'Jaws and incisors related to the cranial base S–N (USA, 1953).', [
		['SNA', 82, 2],
		['SNB', 80, 2],
		['ANB', 2, 2],
		['SND', 76, 2],
		['GoGn-SN', 32, 5],
		['OcP-SN', 14, 4],
		['Interinzisalwinkel', 131, 6],
		['1er-NA', 22, 2],
		['1er-NB', 25, 2],
		['1er-NA (mm)', 4, 2],
		['1er-NB (mm)', 4, 2],
	]),
	template('downs', 'Downs analysis', 'Skeletal and denture pattern related to the Frankfort horizontal (USA, 1948).', [
		['FH-NPog', 87.8, 3.6],
		['N-A-Pog', 0, 5.1],
		['AB-NPog', -4.6, 4.6],
		['FMA', 21.9, 5],
		['Y-Axis', 59.4, 3.8],
		['OcP-FH', 9.3, 3.8],
		['Interinzisalwinkel', 135.4, 5.8],
		['L1-OcP', 14.5, 3.5],
		['L1-ML', 91.4, 3.8],
		['U1-APog (mm)', 2.7, 1.8],
	]),
	template('tweed', 'Tweed triangle', 'FMA, FMIA and IMPA — lower incisor position for treatment planning (USA, 1954).', [
		['FMA', 25, 5],
		['FMIA', 65, 5],
		['L1-ML', 90, 5],
	]),
	template('ricketts', 'Ricketts analysis (age 9)', 'Norms for 9-year-olds. With growth the facial angle rises about 1° in 3 years, the mandibular plane falls about 1° in 3 years and convexity falls about 0.2 mm a year.', [
		['Facial axis', 90, 3.5],
		['FH-NPog', 87, 3],
		['FMA', 26, 4],
		['Spa-Xi-Pm', 47, 4],
		['DC-Xi-Pm', 26, 4],
		['L1-APog', 22, 4],
		['U1-FH', 111, 6],
		['Interinzisalwinkel', 130, 10],
		['Convexity (mm)', 2, 2],
		['L1-APog (mm)', 1, 2],
		['Li-ELine (mm)', -2, 2],
	]),
	template('mcnamara-female', 'McNamara analysis (women)', 'Adult norms (Ann Arbor, 1984). The published lengths include 8 % X-ray enlargement — on a calibrated image, lengths come out about 7 % shorter.', [
		['SNA', 82.4, 3],
		['FMA', 22.7, 4.3],
		['Facial axis', 90.2, 3.2],
		['A-NPerp (mm)', 0.4, 2.3],
		['Pog-NPerp (mm)', -1.8, 4.5],
		['Co-A (mm)', 91, 4.3],
		['Co-Gn (mm)', 120.2, 5.3],
		['CoGn-CoA (mm)', 29.2, 3.3],
		['Spa-Me (mm)', 66.7, 4.1],
		['U1-AVert (mm)', 5.4, 1.7],
		['L1-APog (mm)', 2.7, 1.7],
	]),
	template('mcnamara-male', 'McNamara analysis (men)', 'Adult norms (Ann Arbor, 1984). The published lengths include 8 % X-ray enlargement — on a calibrated image, lengths come out about 7 % shorter.', [
		['SNA', 83.9, 3.2],
		['FMA', 21.3, 3.9],
		['Facial axis', 90.5, 3.5],
		['A-NPerp (mm)', 1.1, 2.7],
		['Pog-NPerp (mm)', -0.3, 3.8],
		['Co-A (mm)', 99.8, 6],
		['Co-Gn (mm)', 134.3, 6.8],
		['CoGn-CoA (mm)', 34.5, 4],
		['Spa-Me (mm)', 74.6, 5],
		['U1-AVert (mm)', 5.3, 2],
		['L1-APog (mm)', 2.3, 2.1],
	]),
	template('bjork-jarabak', 'Björk–Jarabak analysis', 'Growth pattern from the saddle, articular and gonial angles and the face height ratio.', [
		['N-S-Ar', 123, 5],
		['S-Ar-Go', 143, 6],
		['Ar-Go-Me', 130, 7],
		['Björk sum', 396, 6],
		['Ar-Go-N', 53.5, 1.5],
		['N-Go-Me', 72.5, 2.5],
		['S-Go:N-Me (%)', 63.5, 1.5],
	]),
];

export const builtinTemplate = (id: string | undefined): CephTemplate | null => BUILTIN_TEMPLATES.find((t) => t.id === id) ?? null;

/** Built-in template whose norms "Reset to default" restores; copies from before `basedOn` existed came from the former Standard. */
export const baseTemplate = (t: CephTemplate): CephTemplate => builtinTemplate(t.basedOn) ?? builtinTemplate(t.id) ?? FORMER_STANDARD;

const firstOf = <T extends { name: string }>(lists: T[][]): T[] => lists.flat().filter((x, i, all) => all.findIndex((y) => y.name === x.name) === i);

/** Every built-in landmark, line and measurement in one template (the editor's "add built-in measurement"); norms from the first template that has one. */
export const CATALOG: CephTemplate = {
	...STANDARD_TEMPLATE,
	points: ALL_POINTS,
	lines: ALL_LINES,
	angles: firstOf(BUILTIN_TEMPLATES.map((t) => t.angles)),
	distances: firstOf(BUILTIN_TEMPLATES.map((t) => t.distances ?? [])),
	analysisStandards: Object.assign({}, ...BUILTIN_TEMPLATES.map((t) => t.analysisStandards).reverse()),
	measurementDescriptions: DESCRIPTIONS,
};
