/**
 * The parts the built-in templates are made of (builtin-templates.ts): every known
 * landmark, reference line and interpretation text, plus the English display labels,
 * hints and groups for the landmark and measurement keys.
 *
 * Ported from Cephalyzer (src/data/default-templates.ts, default-descriptions.ts,
 * stores/slices/defaults.ts). The template keeps Cephalyzer's names as KEYS — the
 * engine looks landmarks up by name and old .ceph files reference them — and the
 * tables below give each key its English label. Like the Facial Analysis templates,
 * these clinical names live with the template data, not in i18n.
 */
import type { CephMeasurementDescription, CephMeasurementGroup, CephPointDef, CephTemplate } from '$lib/types';
import { codeText, landmarkText } from '$lib/i18n/clinical';

/** Ruler marks used for calibration (permanent in every template). */
export const CALIBRATION_POINTS = ['IP1', 'IP2'] as const;

/** Every landmark the engine knows, in placement order; each template takes the ones it needs. */
export const ALL_POINTS: CephPointDef[] = [
	{ name: 'IP1', description: 'Initial reference point for measurement standardization', type: 'reference', visible: true },
	{ name: 'IP2', description: 'Secondary reference point for angular and linear measurements', type: 'reference', visible: true },
	{ name: 'N', description: 'Nasion - Junction of the frontal and nasal bones at the frontonasal suture', type: 'standard', visible: true },
	{ name: 'S', description: 'Sella - Geometric centre of the sella turcica', type: 'standard', visible: true },
	{ name: 'Po', description: 'Porion - Highest point of the bony external auditory meatus', type: 'standard', visible: true },
	{ name: 'Or', description: 'Orbitale - Lowest point of the orbital rim', type: 'standard', visible: true },
	{ name: 'Pt', description: 'Pterygoid point - Upper rear edge of the pterygomaxillary fissure', type: 'standard', visible: true },
	{ name: 'A', description: 'A point - Most posterior point on the anterior contour of the upper alveolar process', type: 'standard', visible: true },
	{ name: 'B', description: 'B point - Most posterior point on the anterior contour of the lower alveolar process', type: 'standard', visible: true },
	{ name: 'Ba', description: 'Basion - Lowest and most posterior point of the anterior rim of the foramen magnum (clivus)', type: 'standard', visible: true },
	{ name: 'Ar', description: 'Articulare - Intersection of the lower border of the clivus and the posterior contour of the ascending ramus', type: 'standard', visible: true },
	{ name: 'Co', description: 'Condylion - Most posterior-superior point of the mandibular condyle', type: 'standard', visible: true },
	{ name: 'DC', description: 'Condylar neck centre on the Ba-N line', type: 'standard', visible: true },
	{ name: 'Xi', description: 'Centre of the mandibular ramus', type: 'standard', visible: true },
	{ name: 'T1', description: 'Posterior tangent point (TgP) - TgP — most posterior point of the mandibular angle: tangent from articulare to the posterior border of the ramus', type: 'reference', visible: true },
	{ name: 'T2', description: 'Anterior tangent point (TgA) - TgA — lowest point of the mandibular angle: tangent from menton to the lower border of the mandible', type: 'reference', visible: true },
	{ name: 'Me', description: 'Menton - Lowest point of the mandibular symphysis and bony chin', type: 'standard', visible: true },
	{ name: 'Pog', description: 'Pogonion - Most anterior point of the mandibular symphysis, tip of the bony chin', type: 'standard', visible: true },
	{ name: 'Pm', description: 'Protuberance menti - Symphysis contour changing from concave to convex above pogonion', type: 'standard', visible: true },
	{ name: 'D', description: 'Centre of the mandibular symphysis', type: 'standard', visible: true },
	{ name: 'Gn', description: 'Gnathion - Most anterior-inferior point of mandibular symphysis', type: 'standard', visible: true },
	{ name: 'Go', description: 'Gonion - Calculated: jaw-angle point, intersection of the tangents Ar–TgP (T1) and Me–TgA (T2)', type: 'intersection', visible: true },
	{ name: 'cGn', description: 'Constructed gnathion - Facial line N-Pog and mandibular plane T2-Me', type: 'intersection', visible: true, intersectionData: { type: 'line-line', lineNames: ['N-Pg Line', 'T2-Me Line'] } },
	{ name: 'Spa', description: 'Anterior nasal spine - Most anterior point of the bony nasal floor (SpA)', type: 'standard', visible: true },
	{ name: 'Spp', description: 'Posterior nasal spine - Most posterior point of the bony nasal floor (SpP)', type: 'standard', visible: true },
	{ name: 'Sp', description: 'Spinal plane point (Sp) - Calculated: intersection of the lines SpA–SpP and N–Me', type: 'intersection', visible: true, intersectionData: { type: 'line-line', lineNames: ['Spa-Spp Line', 'N-Me Line'] } },
	{ name: 'OK IS1', description: 'U1 incisal edge - Incisal edge of the upper central incisor', type: 'standard', visible: true },
	{ name: 'OK Ap1', description: 'U1 root apex - Root apex of the upper central incisor', type: 'standard', visible: true },
	{ name: 'UK IS1', description: 'L1 incisal edge - Incisal edge of the lower central incisor', type: 'standard', visible: true },
	{ name: 'UK AP1', description: 'L1 root apex - Root apex of the lower central incisor', type: 'standard', visible: true },
	{ name: 'LM Cusp', description: 'Lower Molar Cusp - Mesial cusp tip of mandibular first molar (essential for occlusal plane and Wits calculations)', type: 'standard', visible: true },
	{ name: 'OA', description: 'A point projected onto the occlusal plane (Wits)', type: 'intersection', visible: true },
	{ name: 'OB', description: 'B point projected onto the occlusal plane (Wits)', type: 'intersection', visible: true },
	{ name: "G'", description: 'Soft Tissue Glabella - Most prominent point of soft tissue forehead (Starting point)', type: 'soft_tissue', visible: true },
	{ name: "N'", description: 'Soft Tissue Nasion - Deepest point of nasofrontal angle (Forehead-nose transition)', type: 'soft_tissue', visible: true },
	{ name: 'NSp', description: 'Soft-tissue point on the nasal dorsum', type: 'soft_tissue', visible: true },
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

export const ALL_LINES = [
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
	{ name: 'N-Me Line', pointNames: ['N', 'Me'], visible: false },
	{ name: 'Frankfort Horizontal', pointNames: ['Po', 'Or'], visible: false },
	{ name: 'A-Pog Line', pointNames: ['A', 'Pog'], visible: false },
	{ name: 'S-Gn Line', pointNames: ['S', 'Gn'], visible: false },
	{ name: 'Ba-N Line', pointNames: ['Ba', 'N'], visible: false },
	{ name: 'Pt-Gn Line', pointNames: ['Pt', 'cGn'], visible: false },
] satisfies CephTemplate['lines'];

export const DESCRIPTIONS: Record<string, CephMeasurementDescription> = {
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

/** [below the norm, above the norm] for the measurements added to classic's set. */
const PHRASES: Record<string, [string, string]> = {
	'N-Sp:Sp-Me (%)': ['long lower face (skeletally open)', 'short lower face (skeletally deep)'],
	'S-Go:N-Me (%)': ['short posterior face, vertical growth pattern', 'long posterior face, horizontal growth pattern'],
	'U1-NL': ['retroclined upper incisors', 'proclined upper incisors'],
	'L1-ML': ['retroclined lower incisors', 'proclined lower incisors'],
	'Holdaway (mm)': ['retruded lower incisors in relation to the chin', 'protruded lower incisors in relation to the chin'],
	'Overjet (mm)': ['reduced or reverse overjet', 'increased overjet'],
	'Overbite (mm)': ['reduced overbite or open bite', 'deep bite'],
	SND: ['retrognathic mandible', 'prognathic mandible'],
	'OcP-SN': ['flat occlusal plane', 'steep occlusal plane'],
	'GoGn-SN': ['flat mandibular plane, horizontal pattern', 'steep mandibular plane, vertical pattern'],
	'FH-NPog': ['retruded chin', 'prominent chin'],
	'N-A-Pog': ['concave skeletal profile', 'convex skeletal profile'],
	'AB-NPog': ['Class II denture base relationship', 'Class III denture base relationship'],
	FMA: ['flat mandibular plane, horizontal pattern', 'steep mandibular plane, vertical pattern'],
	FMIA: ['proclined lower incisors', 'retroclined lower incisors'],
	'Y-Axis': ['forward growth direction', 'downward growth direction'],
	'OcP-FH': ['flat occlusal plane', 'steep occlusal plane'],
	'L1-OcP': ['retroclined lower incisors', 'proclined lower incisors'],
	'U1-APog (mm)': ['retruded upper incisors', 'protruded upper incisors'],
	'A-NPerp (mm)': ['retruded maxilla', 'protruded maxilla'],
	'Pog-NPerp (mm)': ['retruded mandible', 'protruded mandible'],
	'Co-A (mm)': ['short midface', 'long midface'],
	'Co-Gn (mm)': ['short mandible', 'long mandible'],
	'CoGn-CoA (mm)': ['small length difference between the jaws (Class II tendency)', 'large length difference between the jaws (Class III tendency)'],
	'Spa-Me (mm)': ['short lower face', 'long lower face'],
	'U1-AVert (mm)': ['retruded upper incisors', 'protruded upper incisors'],
	'Facial axis': ['vertical chin growth direction', 'horizontal chin growth direction'],
	'Convexity (mm)': ['concave skeletal profile', 'convex skeletal profile'],
	'Spa-Xi-Pm': ['short lower face (deep bite pattern)', 'long lower face (open bite pattern)'],
	'DC-Xi-Pm': ['obtuse mandible (dolichofacial)', 'square mandible (brachyfacial)'],
	'L1-APog (mm)': ['retruded lower incisors', 'protruded lower incisors'],
	'L1-APog': ['retroclined lower incisors', 'proclined lower incisors'],
	'U1-FH': ['retroclined upper incisors', 'proclined upper incisors'],
	'Li-ELine (mm)': ['retruded lower lip', 'protruded lower lip'],
	'N-S-Ar': ['closed saddle angle (anterior joint position)', 'open saddle angle (posterior joint position)'],
	'S-Ar-Go': ['closed articular angle, forward mandible', 'open articular angle, retruded mandible'],
	'Björk sum': ['horizontal growth pattern', 'vertical growth pattern'],
	'Ar-Go-N': ['upright ramus component, less forward growth', 'inclined ramus component, more forward growth'],
	'N-Go-Me': ['flat mandibular body, horizontal pattern', 'steep mandibular body, vertical pattern'],
};
for (const [name, [low, high]] of Object.entries(PHRASES)) {
	DESCRIPTIONS[name] = {
		negative2SD: `Clearly outside the norm: ${low}.`,
		negative1SD: `Slightly outside the norm: ${low}.`,
		positive1SD: `Slightly outside the norm: ${high}.`,
		positive2SD: `Clearly outside the norm: ${high}.`,
	};
}
DESCRIPTIONS['H-NB'] = DESCRIPTIONS['H-Winkel'];
DESCRIPTIONS['Ar-Go-Me'] = DESCRIPTIONS['Gn-Go-Ar'];

// ── English labels ─────────────────────────────────────────────────────────

export interface CephLabel {
	label: string;
	hint: string;
}

/** Display names for the standard landmark keys (custom points fall back to their own name). */
export const LANDMARK_LABELS: Record<string, CephLabel> = {
	IP1: { label: 'Ruler mark 1', hint: "First mark on the radiograph's ruler — calibration" },
	IP2: { label: 'Ruler mark 2', hint: 'Second ruler mark, a known distance from the first' },
	N: { label: 'Nasion', hint: 'Junction of the frontal and nasal bones at the frontonasal suture' },
	S: { label: 'Sella', hint: 'Geometric centre of the sella turcica' },
	Po: { label: 'Porion', hint: 'Highest point of the bony ear canal — the anatomic porion, not the ear rod' },
	Or: { label: 'Orbitale', hint: 'Lowest point of the orbital rim — Po–Or is the Frankfort horizontal' },
	Pt: { label: 'Pterygoid point', hint: 'Upper rear edge of the pterygomaxillary fissure' },
	Co: { label: 'Condylion', hint: 'Most posterior-superior point of the condyle' },
	DC: { label: 'Condyle centre', hint: 'Centre of the condylar neck on the Ba–N line' },
	Xi: { label: 'Xi point', hint: 'Centre of the mandibular ramus' },
	Pm: { label: 'Protuberance menti', hint: 'Where the symphysis contour turns from concave to convex, above pogonion' },
	D: { label: 'D point', hint: 'Centre of the mandibular symphysis' },
	cGn: { label: 'Constructed gnathion', hint: 'Calculated: facial line (N–Pog) × mandibular plane (T2–Me)' },
	Sp: { label: 'Spinal plane point (Sp)', hint: 'Calculated: intersection of the lines SpA–SpP and N–Me' },
	A: { label: 'A point', hint: 'Most posterior point on the anterior contour of the upper alveolar process' },
	B: { label: 'B point', hint: 'Most posterior point on the anterior contour of the lower alveolar process' },
	Ba: { label: 'Basion', hint: 'Lowest and most posterior point of the anterior rim of the foramen magnum (clivus)' },
	Ar: { label: 'Articulare', hint: 'Intersection of the lower border of the clivus and the posterior contour of the ascending ramus' },
	T1: { label: 'Posterior tangent point (TgP)', hint: 'TgP — most posterior point of the mandibular angle: tangent from articulare to the posterior border of the ramus' },
	T2: { label: 'Anterior tangent point (TgA)', hint: 'TgA — lowest point of the mandibular angle: tangent from menton to the lower border of the mandible' },
	Me: { label: 'Menton', hint: 'Lowest point of the mandibular symphysis and bony chin' },
	Pog: { label: 'Pogonion', hint: 'Most anterior point of the mandibular symphysis, tip of the bony chin' },
	Gn: { label: 'Gnathion', hint: 'Most anterior-inferior point of the mandibular symphysis' },
	Go: { label: 'Gonion', hint: 'Calculated: jaw-angle point, intersection of the tangents Ar–TgP (T1) and Me–TgA (T2)' },
	Spa: { label: 'Anterior nasal spine', hint: 'Most anterior point of the bony nasal floor (SpA)' },
	Spp: { label: 'Posterior nasal spine', hint: 'Most posterior point of the bony nasal floor (SpP)' },
	'OK IS1': { label: 'U1 incisal edge', hint: 'Incisal edge of the upper central incisor' },
	'OK Ap1': { label: 'U1 root apex', hint: 'Root apex of the upper central incisor' },
	'UK IS1': { label: 'L1 incisal edge', hint: 'Incisal edge of the lower central incisor' },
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
	'H-Winkel': { label: "H angle (N'–Pog')", hint: "H line (Ls–Pog') to the soft-tissue facial line (N'–Pog')", group: 'soft_tissue' },
	Nasolabialwinkel: { label: 'Nasolabial angle', hint: 'Prn–Sn–Ls', group: 'soft_tissue' },
	"G'-Sn-Pog'": { label: 'Facial convexity', hint: "G'–Sn–Pog' (Legan-Burstone); positive = convex", group: 'soft_tissue' },
	'Mentolabial Angle': { label: 'Mentolabial angle', hint: "Li–Infralabiale–Pog' (Legan-Burstone)", group: 'soft_tissue' },
	"H-NB": { label: "H angle (N–B)", hint: "H line (Ls–Pog') to the bony N-B line (Hasund)", group: 'soft_tissue' },
	"Ar-Go-Me": { label: "Gonial angle (Ar-Go-Me)", hint: "Angle of the mandible, measured at the mandibular plane (Hasund: Gn-tgo-Ar)", group: 'skeletal' },
	"N-Sp:Sp-Me (%)": { label: "Anterior face height ratio", hint: "N–Sp' to Sp'–Me; low = open, high = deep", group: 'skeletal' },
	"S-Go:N-Me (%)": { label: "Posterior / anterior face height", hint: "S–Go to N–Me (Jarabak ratio); low = vertical, high = horizontal growth", group: 'skeletal' },
	"U1-NL": { label: "U1–NL", hint: "Upper incisor axis to the palatal plane", group: 'dental' },
	"L1-ML": { label: "L1–ML (IMPA)", hint: "Lower incisor axis to the mandibular plane", group: 'dental' },
	"Holdaway (mm)": { label: "Holdaway difference", hint: "L1–NB minus Pog–NB (mm)", group: 'dental' },
	"Overjet (mm)": { label: "Overjet", hint: "Between the incisal edges, along the occlusal plane", group: 'dental' },
	"Overbite (mm)": { label: "Overbite", hint: "Between the incisal edges, across the occlusal plane", group: 'dental' },
	"SND": { label: "SND", hint: "Sagittal position of the mandible at the centre of the symphysis", group: 'skeletal' },
	"OcP-SN": { label: "Occlusal plane–SN", hint: "Inclination of the occlusal plane to the cranial base", group: 'dental' },
	"GoGn-SN": { label: "GoGn–SN", hint: "Mandibular plane (Go–Gn) to the cranial base", group: 'skeletal' },
	"FH-NPog": { label: "Facial angle", hint: "N–Pog to the Frankfort horizontal (Downs; Ricketts: facial depth)", group: 'skeletal' },
	"N-A-Pog": { label: "Angle of convexity", hint: "N–A to A–Pog; positive = convex", group: 'skeletal' },
	"AB-NPog": { label: "A-B plane angle", hint: "A–B to the facial line N–Pog; negative = B behind A", group: 'skeletal' },
	"FMA": { label: "FMA", hint: "Mandibular plane to the Frankfort horizontal", group: 'skeletal' },
	"FMIA": { label: "FMIA", hint: "Lower incisor axis to the Frankfort horizontal", group: 'dental' },
	"Y-Axis": { label: "Y axis", hint: "S–Gn to the Frankfort horizontal", group: 'skeletal' },
	"OcP-FH": { label: "Cant of occlusal plane", hint: "Occlusal plane to the Frankfort horizontal", group: 'dental' },
	"L1-OcP": { label: "L1–occlusal plane", hint: "Deviation of the lower incisor axis from a right angle to the occlusal plane", group: 'dental' },
	"U1-APog (mm)": { label: "U1–A-Pog (mm)", hint: "Upper incisor edge to the A-Pog line", group: 'dental' },
	"A-NPerp (mm)": { label: "A–nasion perpendicular", hint: "A point in front of (+) or behind (−) the perpendicular to Frankfort through N", group: 'skeletal' },
	"Pog-NPerp (mm)": { label: "Pog–nasion perpendicular", hint: "Pogonion in front of (+) or behind (−) the perpendicular to Frankfort through N", group: 'skeletal' },
	"Co-A (mm)": { label: "Midfacial length (Co–A)", hint: "Effective length of the midface", group: 'skeletal' },
	"Co-Gn (mm)": { label: "Mandibular length (Co–Gn)", hint: "Effective length of the mandible", group: 'skeletal' },
	"CoGn-CoA (mm)": { label: "Maxillomandibular difference", hint: "Mandibular minus midfacial length", group: 'skeletal' },
	"Spa-Me (mm)": { label: "Lower anterior face height", hint: "ANS–Me", group: 'skeletal' },
	"U1-AVert (mm)": { label: "U1–A vertical", hint: "Upper incisor edge to the perpendicular to Frankfort through A", group: 'dental' },
	"Facial axis": { label: "Facial axis", hint: "Pt–Gn to Ba–N; below 90° = vertical growth", group: 'skeletal' },
	"Convexity (mm)": { label: "Convexity of A", hint: "A point to the facial line N–Pog", group: 'skeletal' },
	"Spa-Xi-Pm": { label: "Lower facial height", hint: "ANS–Xi–Pm", group: 'skeletal' },
	"DC-Xi-Pm": { label: "Mandibular arc", hint: "Condyle axis (DC–Xi) to the corpus axis (Xi–Pm)", group: 'skeletal' },
	"L1-APog (mm)": { label: "L1–A-Pog (mm)", hint: "Lower incisor edge to the A-Pog line", group: 'dental' },
	"L1-APog": { label: "L1–A-Pog", hint: "Lower incisor inclination to the A-Pog line", group: 'dental' },
	"U1-FH": { label: "U1–FH", hint: "Upper incisor axis to the Frankfort horizontal", group: 'dental' },
	"Li-ELine (mm)": { label: "Lower lip–E line", hint: "Lower lip in front of (+) or behind (−) the line Prn–Pog'", group: 'soft_tissue' },
	"N-S-Ar": { label: "Saddle angle", hint: "N–S–Ar", group: 'skeletal' },
	"S-Ar-Go": { label: "Articular angle", hint: "S–Ar–Go", group: 'skeletal' },
	"Björk sum": { label: "Sum of angles", hint: "Saddle + articular + gonial angle (Björk)", group: 'skeletal' },
	"Ar-Go-N": { label: "Upper gonial angle", hint: "Ar–Go–N", group: 'skeletal' },
	"N-Go-Me": { label: "Lower gonial angle", hint: "N–Go–Me", group: 'skeletal' },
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
	return codeText(name, LANDMARK_CODES[name] ?? name);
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
	if (known) return landmarkText(p.name, known);
	const desc = p.description ?? '';
	const dash = desc.indexOf(' - ');
	return { label: p.name, hint: dash >= 0 ? desc.slice(dash + 3) : desc };
}
