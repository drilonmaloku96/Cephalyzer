/**
 * The built-in "Standard Cephalometric Analysis" template plus the English display
 * labels, hints and groups for its landmark and measurement keys.
 *
 * Ported from Cephalyzer (src/data/default-templates.ts, default-descriptions.ts,
 * stores/slices/defaults.ts). The template keeps Cephalyzer's names as KEYS — the
 * engine looks landmarks up by name and old .ceph files reference them — and the
 * tables below give each key its English label. Like the Facial Analysis templates,
 * these clinical names live with the template data, not in i18n.
 */
import type {
	CephAngleDef,
	CephDistanceDef,
	CephMeasurementDescription,
	CephMeasurementGroup,
	CephPointDef,
	CephTemplate,
} from '$lib/types';
import { defaultStandards } from './engine';

export const STANDARD_TEMPLATE_ID = 'standard-cephalometric';

/** Ruler marks used for calibration (permanent in every template). */
export const CALIBRATION_POINTS = ['IP1', 'IP2'] as const;

const POINTS: CephPointDef[] = [
	{ name: 'IP1', description: 'Initial reference point for measurement standardization', type: 'reference', visible: true },
	{ name: 'IP2', description: 'Secondary reference point for angular and linear measurements', type: 'reference', visible: true },
	{ name: 'N', description: 'Nasion - Most anterior point of frontonasal suture', type: 'standard', visible: true },
	{ name: 'S', description: 'Sella - Center of sella turcica', type: 'standard', visible: true },
	{ name: 'A', description: 'A Point (Subspinale) - Deepest point on anterior maxillary alveolar process', type: 'standard', visible: true },
	{ name: 'B', description: 'B Point (Supramentale) - Deepest point on anterior mandibular symphysis', type: 'standard', visible: true },
	{ name: 'Ba', description: 'Basion - Lowest point on anterior rim of foramen magnum', type: 'standard', visible: true },
	{ name: 'Ar', description: 'Articulare - Intersection of posterior ramus and inferior cranial base', type: 'standard', visible: true },
	{ name: 'T1', description: 'First temporal reference point', type: 'reference', visible: true },
	{ name: 'T2', description: 'Second temporal reference point', type: 'reference', visible: true },
	{ name: 'Me', description: 'Menton - Most inferior point of mandibular symphysis', type: 'standard', visible: true },
	{ name: 'Pog', description: 'Pogonion - Most anterior point of mandibular symphysis', type: 'standard', visible: true },
	{ name: 'Gn', description: 'Gnathion - Most anterior-inferior point of mandibular symphysis', type: 'standard', visible: true },
	{ name: 'Go', description: 'Gonion - Most posterior-inferior point of mandibular angle (calculated as intersection of T1-Ar and T2-Me lines)', type: 'intersection', visible: true },
	{ name: 'Spa', description: 'Spina Nasalis Anterior - Tip of anterior nasal spine', type: 'standard', visible: true },
	{ name: 'Spp', description: 'Spina Nasalis Posterior - Tip of posterior nasal spine', type: 'standard', visible: true },
	{ name: 'OK IS1', description: 'Upper Central Incisor Edge - Incisal edge of maxillary central incisor', type: 'standard', visible: true },
	{ name: 'OK Ap1', description: 'Upper Central Incisor Apex - Root apex of maxillary central incisor', type: 'standard', visible: true },
	{ name: 'UK IS1', description: 'Lower Central Incisor Edge - Incisal edge of mandibular central incisor', type: 'standard', visible: true },
	{ name: 'UK AP1', description: 'Lower Central Incisor Apex - Root apex of mandibular central incisor', type: 'standard', visible: true },
	{ name: 'LM Cusp', description: 'Lower Molar Cusp - Mesial cusp tip of mandibular first molar (essential for occlusal plane and Wits calculations)', type: 'standard', visible: true },
	{ name: 'OA', description: 'Intersection point with A Point line', type: 'intersection', visible: true },
	{ name: 'OB', description: 'Intersection point with B Point line', type: 'intersection', visible: true },
	{ name: "G'", description: 'Soft Tissue Glabella - Most prominent point of soft tissue forehead (Starting point)', type: 'soft_tissue', visible: true },
	{ name: "N'", description: 'Soft Tissue Nasion - Deepest point of nasofrontal angle (Forehead-nose transition)', type: 'soft_tissue', visible: true },
	{ name: 'NSp', description: 'Nasal Spine - Soft tissue nasal spine point', type: 'soft_tissue', visible: true },
	{ name: 'Prn', description: 'Pronasale - Most protruded point of nose tip (Nasal apex)', type: 'soft_tissue', visible: true },
	{ name: 'Columella', description: 'Base of nasal columella (Nose base transition point)', type: 'soft_tissue', visible: true },
	{ name: 'Columella 2', description: 'Secondary columella reference point', type: 'soft_tissue', visible: true },
	{ name: 'Sn', description: 'Subnasale - Junction between nose and upper lip (Nose-lip transition)', type: 'soft_tissue', visible: true },
	{ name: 'Supralabiale', description: 'Upper lip curve point (Upper lip contour control)', type: 'soft_tissue', visible: true },
	{ name: 'Ls', description: 'Labrale Superius - Most anterior point of upper lip (Upper lip prominence)', type: 'soft_tissue', visible: true },
	{ name: 'Ls2', description: 'Secondary upper lip reference point', type: 'soft_tissue', visible: true },
	{ name: 'Stomion', description: 'Junction point where lips meet (Lip separation point)', type: 'soft_tissue', visible: true },
	{ name: 'Li', description: 'Labrale Inferius - Most anterior point of lower lip (Lower lip prominence)', type: 'soft_tissue', visible: true },
	{ name: 'Li2', description: 'Secondary lower lip reference point', type: 'soft_tissue', visible: true },
	{ name: 'Infralabiale', description: 'Lower lip curve point (Lower lip contour control)', type: 'soft_tissue', visible: true },
	{ name: "Pog'", description: 'Pogonion Mollis - Most anterior point of soft tissue chin (Chin prominence)', type: 'soft_tissue', visible: true },
	{ name: "Gn'", description: 'Soft Tissue Gnathion - Most anterior-inferior point of soft tissue chin', type: 'soft_tissue', visible: true },
	{ name: "Me'", description: 'Menton Mollis - Most inferior point of soft tissue chin (Endpoint)', type: 'soft_tissue', visible: true },
];

const LINES = [
	{ name: 'S-N Line', pointNames: ['S', 'N'], visible: false },
	{ name: 'N-A Line', pointNames: ['N', 'A'], visible: false },
	{ name: 'N-B Line', pointNames: ['N', 'B'], visible: false },
	{ name: 'N-Pg Line', pointNames: ['N', 'Pog'], visible: false },
	{ name: 'S-Ba Line', pointNames: ['S', 'Ba'], visible: false },
	{ name: 'Spa-Spp Line', pointNames: ['Spa', 'Spp'], visible: false },
	{ name: 'T1-Ar Line', pointNames: ['T1', 'Ar'], visible: false },
	{ name: 'T2-Me Line', pointNames: ['T2', 'Me'], visible: false },
	{ name: 'Go-Gn Line', pointNames: ['Go', 'Gn'], visible: false },
	{ name: 'Gn-Ar Line', pointNames: ['Gn', 'Ar'], visible: false },
	{ name: 'OK Incisor Long Axis', pointNames: ['OK IS1', 'OK Ap1'], visible: false },
	{ name: 'UK Incisor Long Axis', pointNames: ['UK IS1', 'UK AP1'], visible: false },
	{ name: 'Occlusal Plane', pointNames: ['LM Cusp', 'UK IS1'], visible: false },
	{ name: 'IP1-IP2 Reference', pointNames: ['IP1', 'IP2'], visible: false },
	{ name: "N'-Pog' Line", pointNames: ["N'", "Pog'"], visible: false },
	{ name: "Prn-Pog' Line", pointNames: ['Prn', "Pog'"], visible: true, color: 'orange' },
] satisfies CephTemplate['lines'];

/** Named clinical angles, computed by the engine by name (template order = display order). */
const ANGLES: CephAngleDef[] = [
	'SNA', 'SNB', 'ANB', 'SNPg', 'NSBa', 'Gn-Go-Ar', 'ML-NSL', 'NL-NSL', 'ML-NL',
	'H-Winkel', 'Nasolabialwinkel', 'Interinzisalwinkel', '1er-NA', '1er-NB',
	"G'-Sn-Pog'", 'Mentolabial Angle',
].map((name) => ({
	name,
	type: ['H-Winkel', 'Nasolabialwinkel', "G'-Sn-Pog'", 'Mentolabial Angle'].includes(name) ? 'three_point' : 'line_line',
	visible: true,
}));

/** Named clinical distances (mm, need calibration). */
const DISTANCES: CephDistanceDef[] = ['Wits', '1er-NA (mm)', '1er-NB (mm)', 'Kinngrübchen-NB (mm)'].map((name) => ({
	name,
	type: 'specific',
	visible: true,
}));

const DESCRIPTIONS: Record<string, CephMeasurementDescription> = {
	SNA: {
		negative2SD: 'Severe maxillary retrognathism indicating Class III skeletal pattern.',
		negative1SD: 'Moderate maxillary retrognathism, consider advancement procedures.',
		positive1SD: 'Mild maxillary prognathism within acceptable limits.',
		positive2SD: 'Significant maxillary prognathism indicating Class II skeletal pattern.',
	},
	SNB: {
		negative2SD: 'Severe mandibular retrognathism with Class II skeletal pattern.',
		negative1SD: 'Moderate mandibular retrognathism, consider advancement treatment.',
		positive1SD: 'Mild mandibular prognathism, monitor growth pattern.',
		positive2SD: 'Significant mandibular prognathism with Class III pattern.',
	},
	ANB: {
		negative2SD: 'Severe Class III skeletal pattern, surgical intervention often required.',
		negative1SD: 'Moderate Class III pattern, growth modification indicated.',
		positive1SD: 'Mild Class II pattern, functional appliances may help.',
		positive2SD: 'Severe Class II pattern with significant jaw discrepancy.',
	},
	SNPg: {
		negative2SD: 'Severe chin retrusion with poor facial projection.',
		negative1SD: 'Moderate chin retrusion, consider advancement procedures.',
		positive1SD: 'Mild chin prominence with good facial balance.',
		positive2SD: 'Excessive chin prominence affecting facial harmony.',
	},
	NSBa: {
		negative2SD: 'Acute cranial base angle predisposing to Class II pattern.',
		negative1SD: 'Moderately acute cranial base, monitor jaw relationships.',
		positive1SD: 'Mildly obtuse cranial base, favorable for development.',
		positive2SD: 'Significantly obtuse cranial base predisposing to Class III.',
	},
	'Gn-Go-Ar': {
		negative2SD: 'Severe horizontal growth pattern with deep bite tendency.',
		negative1SD: 'Moderate horizontal growth with good muscle function.',
		positive1SD: 'Mild vertical growth tendency, monitor for open bite.',
		positive2SD: 'Strong vertical growth pattern with open bite risk.',
	},
	'ML-NSL': {
		negative2SD: 'Low mandibular plane with deep bite tendency.',
		negative1SD: 'Moderate horizontal growth with efficient function.',
		positive1SD: 'Mild vertical tendency, monitor posterior bite.',
		positive2SD: 'High mandibular plane with open bite tendency.',
	},
	'NL-NSL': {
		negative2SD: 'Severely upward tilted maxillary plane, associated with deep bite tendency.',
		negative1SD: 'Moderately upward tilted maxillary plane, monitor vertical dimension.',
		positive1SD: 'Mildly downward tilted maxillary plane, acceptable variation.',
		positive2SD: 'Severely downward tilted maxillary plane with open bite tendency.',
	},
	'ML-NL': {
		negative2SD: 'Severely convergent jaw bases with deep bite pattern.',
		negative1SD: 'Moderately convergent jaw bases, deep bite tendency.',
		positive1SD: 'Mildly divergent jaw bases, open bite tendency.',
		positive2SD: 'Severely divergent jaw bases with open bite pattern.',
	},
	'H-Winkel': {
		negative2SD: 'Severely concave profile with Class III characteristics.',
		negative1SD: 'Moderately concave profile, slight Class III tendency.',
		positive1SD: 'Mildly convex profile with acceptable harmony.',
		positive2SD: 'Severely convex profile with Class II characteristics.',
	},
	Nasolabialwinkel: {
		negative2SD: 'Acute nasolabial angle with lip protrusion.',
		negative1SD: 'Moderately acute angle, monitor lip competence.',
		positive1SD: 'Mildly obtuse angle with good facial harmony.',
		positive2SD: 'Severely obtuse angle indicating lip retrusion.',
	},
	Interinzisalwinkel: {
		negative2SD: 'Severely proclined incisors with lip incompetence risk.',
		negative1SD: 'Moderately proclined incisors, monitor stability.',
		positive1SD: 'Mildly retroclined incisors, stable occlusion.',
		positive2SD: 'Severely retroclined incisors indicating over-retraction.',
	},
	'1er-NA': {
		negative2SD: 'Severely retroclined upper incisors affecting function.',
		negative1SD: 'Moderately retroclined upper incisors.',
		positive1SD: 'Mildly proclined upper incisors, acceptable range.',
		positive2SD: 'Severely proclined upper incisors with trauma risk.',
	},
	'1er-NB': {
		negative2SD: 'Severely retroclined lower incisors affecting support.',
		negative1SD: 'Moderately retroclined lower incisors.',
		positive1SD: 'Mildly proclined lower incisors, acceptable range.',
		positive2SD: 'Severely proclined lower incisors with periodontal risk.',
	},
	Wits: {
		negative2SD: 'Severe Class III appraisal, surgical correction often needed.',
		negative1SD: 'Moderate Class III appraisal, functional treatment indicated.',
		positive1SD: 'Mild Class II appraisal, functional treatment may help.',
		positive2SD: 'Severe Class II appraisal requiring combined treatment.',
	},
	'1er-NA (mm)': {
		negative2SD: 'Upper incisor excessively retruded behind NA line.',
		negative1SD: 'Upper incisor moderately retruded, monitor function.',
		positive1SD: 'Upper incisor mildly protruded, acceptable range.',
		positive2SD: 'Upper incisor excessively protruded with trauma risk.',
	},
	'1er-NB (mm)': {
		negative2SD: 'Lower incisor excessively retruded affecting guidance.',
		negative1SD: 'Lower incisor moderately retruded, monitor function.',
		positive1SD: 'Lower incisor mildly protruded, maintain hygiene.',
		positive2SD: 'Lower incisor excessively protruded with periodontal risk.',
	},
	'Kinngrübchen-NB (mm)': {
		negative2SD: 'Severe chin retrusion affecting facial profile.',
		negative1SD: 'Moderate chin retrusion, consider advancement.',
		positive1SD: 'Mild chin prominence with good balance.',
		positive2SD: 'Excessive chin prominence requiring reduction.',
	},
};

export const STANDARD_TEMPLATE: CephTemplate = {
	id: STANDARD_TEMPLATE_ID,
	name: 'Standard Cephalometric Analysis',
	description: 'Complete cephalometric analysis with all primary landmarks, reference lines, and angular measurements',
	version: 2,
	points: POINTS,
	lines: LINES,
	angles: ANGLES,
	distances: DISTANCES,
	analysisStandards: Object.fromEntries(
		Object.entries(defaultStandards).map(([name, s]) => [name, { value: s.value, deviation: s.deviation }]),
	),
	measurementDescriptions: DESCRIPTIONS,
	createdAt: '2024-01-01T00:00:00.000Z',
};

// ── English labels ─────────────────────────────────────────────────────────

export interface CephLabel {
	label: string;
	hint: string;
}

/** Display names for the standard landmark keys (custom points fall back to their own name). */
export const LANDMARK_LABELS: Record<string, CephLabel> = {
	IP1: { label: 'Ruler mark 1', hint: "First mark on the radiograph's ruler — calibration" },
	IP2: { label: 'Ruler mark 2', hint: 'Second ruler mark, a known distance from the first' },
	N: { label: 'Nasion', hint: 'Most anterior point of the frontonasal suture' },
	S: { label: 'Sella', hint: 'Centre of the sella turcica' },
	A: { label: 'A point', hint: 'Subspinale — deepest point of the anterior maxillary alveolar process' },
	B: { label: 'B point', hint: 'Supramentale — deepest point of the anterior mandibular symphysis' },
	Ba: { label: 'Basion', hint: 'Lowest point on the anterior rim of the foramen magnum' },
	Ar: { label: 'Articulare', hint: 'Intersection of the posterior ramus border and the inferior cranial base' },
	T1: { label: 'Ramus tangent point', hint: 'Point on the posterior ramus border — T1–Ar is the ramus tangent' },
	T2: { label: 'Mandibular tangent point', hint: 'Point on the lower mandibular border — T2–Me is the mandibular plane' },
	Me: { label: 'Menton', hint: 'Most inferior point of the mandibular symphysis' },
	Pog: { label: 'Pogonion', hint: 'Most anterior point of the mandibular symphysis' },
	Gn: { label: 'Gnathion', hint: 'Most anterior-inferior point of the mandibular symphysis' },
	Go: { label: 'Gonion', hint: 'Calculated: intersection of the ramus tangent (T1–Ar) and the mandibular plane (T2–Me)' },
	Spa: { label: 'Anterior nasal spine', hint: 'Tip of the anterior nasal spine (ANS)' },
	Spp: { label: 'Posterior nasal spine', hint: 'Tip of the posterior nasal spine (PNS)' },
	'OK IS1': { label: 'U1 incisal edge', hint: 'Incisal edge of the most prominent upper central incisor' },
	'OK Ap1': { label: 'U1 root apex', hint: 'Root apex of the upper central incisor' },
	'UK IS1': { label: 'L1 incisal edge', hint: 'Incisal edge of the most prominent lower central incisor' },
	'UK AP1': { label: 'L1 root apex', hint: 'Root apex of the lower central incisor' },
	'LM Cusp': { label: 'Lower molar cusp', hint: 'Mesial cusp tip of the lower first molar — defines the occlusal plane with L1' },
	OA: { label: 'A on occlusal plane', hint: 'Calculated: A point projected onto the occlusal plane (Wits)' },
	OB: { label: 'B on occlusal plane', hint: 'Calculated: B point projected onto the occlusal plane (Wits)' },
	"G'": { label: 'Soft-tissue glabella', hint: 'Most prominent point of the soft-tissue forehead — start of the profile' },
	"N'": { label: 'Soft-tissue nasion', hint: 'Deepest point of the nasofrontal angle' },
	NSp: { label: 'Nasal dorsum', hint: 'Soft-tissue point on the nasal dorsum' },
	Prn: { label: 'Pronasale', hint: 'Most protruded point of the nose tip' },
	Columella: { label: 'Columella', hint: 'Base of the nasal columella' },
	'Columella 2': { label: 'Columella 2', hint: 'Second columella point, towards subnasale' },
	Sn: { label: 'Subnasale', hint: 'Junction of the columella and the upper lip' },
	Supralabiale: { label: 'Supralabiale', hint: 'Deepest point of the upper lip contour' },
	Ls: { label: 'Labrale superius', hint: 'Most anterior point of the upper lip' },
	Ls2: { label: 'Upper lip 2', hint: 'Upper lip point towards stomion' },
	Stomion: { label: 'Stomion', hint: 'Point where the lips meet' },
	Li: { label: 'Labrale inferius', hint: 'Most anterior point of the lower lip' },
	Li2: { label: 'Lower lip 2', hint: 'Lower lip point towards the mentolabial sulcus' },
	Infralabiale: { label: 'Infralabiale', hint: 'Deepest point of the mentolabial sulcus' },
	"Pog'": { label: 'Soft-tissue pogonion', hint: 'Most anterior point of the soft-tissue chin' },
	"Gn'": { label: 'Soft-tissue gnathion', hint: 'Most anterior-inferior point of the soft-tissue chin' },
	"Me'": { label: 'Soft-tissue menton', hint: 'Most inferior point of the soft-tissue chin — end of the profile' },
};

export interface CephMeasurementLabel extends CephLabel {
	group: Exclude<CephMeasurementGroup, 'custom' | 'freehand'>;
}

/** Display names, explanations and groups for the engine's named measurements. */
export const MEASUREMENT_LABELS: Record<string, CephMeasurementLabel> = {
	SNA: { label: 'SNA', hint: 'Sagittal position of the maxilla relative to the cranial base', group: 'skeletal' },
	SNB: { label: 'SNB', hint: 'Sagittal position of the mandible relative to the cranial base', group: 'skeletal' },
	ANB: { label: 'ANB', hint: 'Sagittal jaw relationship (SNA − SNB); negative = Class III', group: 'skeletal' },
	SNPg: { label: 'SNPg', hint: 'Sagittal position of the bony chin', group: 'skeletal' },
	NSBa: { label: 'NSBa', hint: 'Cranial base angle', group: 'skeletal' },
	'Gn-Go-Ar': { label: 'Gonial angle', hint: 'Gn-Go-Ar — angle of the mandible', group: 'skeletal' },
	'ML-NSL': { label: 'ML-NSL', hint: 'Mandibular plane to cranial base', group: 'skeletal' },
	'NL-NSL': { label: 'NL-NSL', hint: 'Palatal plane to cranial base', group: 'skeletal' },
	'ML-NL': { label: 'ML-NL', hint: 'Mandibular plane to palatal plane (intermaxillary angle)', group: 'skeletal' },
	Wits: { label: 'Wits appraisal', hint: 'A and B projected onto the occlusal plane; positive = Class II', group: 'skeletal' },
	'Kinngrübchen-NB (mm)': { label: 'Pog–NB', hint: 'Pogonion to the N-B line', group: 'skeletal' },
	Interinzisalwinkel: { label: 'Interincisal angle', hint: 'Angle between the upper and lower incisor long axes', group: 'dental' },
	'1er-NA': { label: 'U1–NA', hint: 'Upper incisor inclination to the N-A line', group: 'dental' },
	'1er-NB': { label: 'L1–NB', hint: 'Lower incisor inclination to the N-B line', group: 'dental' },
	'1er-NA (mm)': { label: 'U1–NA (mm)', hint: 'Upper incisor edge to the N-A line', group: 'dental' },
	'1er-NB (mm)': { label: 'L1–NB (mm)', hint: 'Lower incisor edge to the N-B line', group: 'dental' },
	'H-Winkel': { label: 'Holdaway H angle', hint: "H line (Ls–Pog') to the soft-tissue facial line (N'–Pog')", group: 'soft_tissue' },
	Nasolabialwinkel: { label: 'Nasolabial angle', hint: 'Prn–Sn–Ls', group: 'soft_tissue' },
	"G'-Sn-Pog'": { label: 'Facial convexity', hint: "G'–Sn–Pog' (Legan-Burstone); positive = convex", group: 'soft_tissue' },
	'Mentolabial Angle': { label: 'Mentolabial angle', hint: "Li–Infralabiale–Pog' (Legan-Burstone)", group: 'soft_tissue' },
};

/**
 * On-image codes: the classic key, except the German incisor keys (OK = upper,
 * UK = lower jaw), which show the English abbreviations.
 */
const LANDMARK_CODES: Record<string, string> = {
	'OK IS1': 'U1',
	'OK Ap1': 'U1 apex',
	'UK IS1': 'L1',
	'UK AP1': 'L1 apex',
};

export function landmarkCode(name: string): string {
	return LANDMARK_CODES[name] ?? name;
}

const DENTAL_LANDMARKS = new Set(['OK IS1', 'OK Ap1', 'UK IS1', 'UK AP1', 'LM Cusp']);

export type CephLandmarkGroup = 'calibration' | 'skeletal' | 'dental' | 'soft_tissue' | 'constructed';

export function landmarkGroup(p: CephPointDef): CephLandmarkGroup {
	if ((CALIBRATION_POINTS as readonly string[]).includes(p.name)) return 'calibration';
	if (p.type === 'intersection') return 'constructed';
	if (p.type === 'soft_tissue') return 'soft_tissue';
	if (DENTAL_LANDMARKS.has(p.name)) return 'dental';
	return 'skeletal';
}

/** English label + hint for a landmark; custom points use their own name and description. */
export function landmarkLabel(p: CephPointDef): CephLabel {
	const known = LANDMARK_LABELS[p.name];
	if (known) return known;
	const desc = p.description ?? '';
	const dash = desc.indexOf(' - ');
	return { label: p.name, hint: dash >= 0 ? desc.slice(dash + 3) : desc };
}
