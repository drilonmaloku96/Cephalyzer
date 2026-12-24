import { getSetting, setSetting } from '$lib/services/db';
import type { CephMeasurementDescription, CephTemplate } from '$lib/types';
import { STANDARD_TEMPLATE, STANDARD_TEMPLATE_ID } from '$lib/services/ceph/standard-template';
import { cloneTemplate, newTemplateId, sanitizeTemplate as sanitize } from '$lib/services/ceph/templates';

/**
 * Cephalometric templates: the built-in Standard template (in code) plus user
 * templates in the `ceph_templates` setting (JSON array, Cephalyzer's Template shape)
 * and the default in `ceph_default_template`. Loaded on demand by the ceph route.
 *
 * First load migrates what classic Cephalyzer kept in the webview's localStorage —
 * it ran on DentVault's own origin, so the keys are readable here:
 * `cephalometric-templates` (user templates), `lastUsedTemplateId`, and
 * `measurement-descriptions` (edited interpretation texts, applied on top of the
 * Standard template via `ceph_description_overrides`). The presence of the
 * `ceph_templates` key marks the migration as done.
 *
 * Norms and interpretation texts can be edited from the ceph tool's measurements
 * sidebar (as in classic); everything else in the template editor (ceph tool and
 * Settings → Clinical → Cephalometric templates). The built-in Standard template's
 * structure is fixed — it is customised by duplicating it; its norm and text edits are
 * kept as overrides ("Settings modified" → Reset to default).
 */

const TEMPLATES_KEY = 'ceph_templates';
const DEFAULT_KEY = 'ceph_default_template';
const OVERRIDES_KEY = 'ceph_description_overrides';
/** Norm edits made on the built-in Standard template (classic: click a norm to edit). */
const NORM_OVERRIDES_KEY = 'ceph_norm_overrides';

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);

function parseArray(json: string | null): unknown[] {
	if (!json) return [];
	try {
		const v = JSON.parse(json);
		return Array.isArray(v) ? v : [];
	} catch {
		return [];
	}
}

function readLocal(key: string): string | null {
	try {
		return localStorage.getItem(key);
	} catch {
		return null;
	}
}

function createCephTemplatesStore() {
	let _user = $state<CephTemplate[]>([]);
	let _defaultId = $state<string>(STANDARD_TEMPLATE_ID);
	let _overrides = $state<Record<string, CephMeasurementDescription>>({});
	let _normOverrides = $state<Record<string, { value: number; deviation: number }>>({});
	let _loaded = $state(false);

	/** The built-in template with the user's norm and interpretation-text edits applied. */
	const standard = $derived<CephTemplate>(
		Object.keys(_overrides).length || Object.keys(_normOverrides).length
			? {
					...STANDARD_TEMPLATE,
					analysisStandards: { ...STANDARD_TEMPLATE.analysisStandards, ..._normOverrides },
					measurementDescriptions: { ...STANDARD_TEMPLATE.measurementDescriptions, ..._overrides },
				}
			: STANDARD_TEMPLATE,
	);

	async function saveUser() {
		await setSetting(TEMPLATES_KEY, JSON.stringify(_user));
	}

	async function migrateFromClassic(): Promise<void> {
		const user = parseArray(readLocal('cephalometric-templates'))
			.map(sanitize)
			.filter((t): t is CephTemplate => !!t && t.id !== STANDARD_TEMPLATE_ID);
		const lastUsed = readLocal('lastUsedTemplateId');
		let overrides: Record<string, CephMeasurementDescription> = {};
		try {
			const v = JSON.parse(readLocal('measurement-descriptions') ?? 'null');
			if (isObj(v)) overrides = v as Record<string, CephMeasurementDescription>;
		} catch {
			/* nothing to migrate */
		}
		await setSetting(TEMPLATES_KEY, JSON.stringify(user));
		if (lastUsed && user.some((t) => t.id === lastUsed)) await setSetting(DEFAULT_KEY, lastUsed);
		if (Object.keys(overrides).length) await setSetting(OVERRIDES_KEY, JSON.stringify(overrides));
	}

	return {
		/** Built-in Standard first, then user templates. */
		get list(): CephTemplate[] {
			return [standard, ..._user];
		},
		get defaultId() {
			return _defaultId;
		},
		byId(id: string): CephTemplate | null {
			return this.list.find((t) => t.id === id) ?? null;
		},
		get default(): CephTemplate {
			return this.byId(_defaultId) ?? standard;
		},

		async load() {
			if (_loaded) return;
			try {
				if ((await getSetting(TEMPLATES_KEY)) === null) await migrateFromClassic();
				_user = parseArray(await getSetting(TEMPLATES_KEY))
					.map(sanitize)
					.filter((t): t is CephTemplate => !!t);
				const d = await getSetting(DEFAULT_KEY);
				_defaultId = d && (d === STANDARD_TEMPLATE_ID || _user.some((t) => t.id === d)) ? d : STANDARD_TEMPLATE_ID;
				try {
					const o = JSON.parse((await getSetting(OVERRIDES_KEY)) ?? '{}');
					_overrides = isObj(o) ? (o as Record<string, CephMeasurementDescription>) : {};
				} catch {
					_overrides = {};
				}
				try {
					const n = JSON.parse((await getSetting(NORM_OVERRIDES_KEY)) ?? '{}');
					_normOverrides = isObj(n) ? (n as Record<string, { value: number; deviation: number }>) : {};
				} catch {
					_normOverrides = {};
				}
			} catch (e) {
				console.error('Ceph templates load failed:', e);
			}
			_loaded = true;
		},

		/**
		 * Norm edited from the measurements sidebar (classic: click a norm to edit). Saved
		 * into the template so later analyses use it — the Standard template keeps edits
		 * as overrides. Analyses that already exist keep their own frozen copy.
		 */
		async setNorm(templateId: string, name: string, norm: { value: number; deviation: number }) {
			if (templateId === STANDARD_TEMPLATE_ID) {
				_normOverrides[name] = norm;
				await setSetting(NORM_OVERRIDES_KEY, JSON.stringify(_normOverrides));
				return;
			}
			const t = _user.find((x) => x.id === templateId);
			if (!t) return;
			t.analysisStandards = { ...(t.analysisStandards ?? {}), [name]: norm };
			await saveUser();
		},

		/** Interpretation texts edited from the measurements sidebar (classic: Edit Description). */
		async setDescription(templateId: string, name: string, desc: CephMeasurementDescription) {
			if (templateId === STANDARD_TEMPLATE_ID) {
				_overrides[name] = desc;
				await setSetting(OVERRIDES_KEY, JSON.stringify(_overrides));
				return;
			}
			const t = _user.find((x) => x.id === templateId);
			if (!t) return;
			t.measurementDescriptions = { ...(t.measurementDescriptions ?? {}), [name]: desc };
			await saveUser();
		},

		isBuiltIn(id: string): boolean {
			return id === STANDARD_TEMPLATE_ID;
		},

		/** The Standard template's norms or texts were edited (classic's "Settings modified"). */
		get standardModified(): boolean {
			return Object.keys(_overrides).length > 0 || Object.keys(_normOverrides).length > 0;
		},

		/** Saves a new user template (a copy of `t` with a fresh id unless it has an unused one). */
		async create(t: CephTemplate): Promise<CephTemplate> {
			const copy = cloneTemplate(t);
			if (!copy.id || this.byId(copy.id)) copy.id = newTemplateId();
			copy.createdAt = copy.createdAt ?? new Date().toISOString();
			_user.push(copy);
			await saveUser();
			return _user[_user.length - 1];
		},

		/** Replaces a user template's content (the Standard template is not stored). */
		async update(t: CephTemplate) {
			const i = _user.findIndex((x) => x.id === t.id);
			if (i < 0) return;
			_user[i] = cloneTemplate(t);
			await saveUser();
		},

		async duplicate(id: string, name: string): Promise<CephTemplate | null> {
			const src = this.byId(id);
			if (!src) return null;
			return this.create({ ...cloneTemplate(src), id: newTemplateId(), name, createdAt: new Date().toISOString() });
		},

		async remove(id: string) {
			if (id === STANDARD_TEMPLATE_ID) return;
			_user = _user.filter((t) => t.id !== id);
			await saveUser();
			if (_defaultId === id) {
				_defaultId = STANDARD_TEMPLATE_ID;
				await setSetting(DEFAULT_KEY, STANDARD_TEMPLATE_ID);
			}
		},

		/**
		 * Saves norm / text edits made to (a copy of) the Standard template in the editor:
		 * whatever differs from the built-in values is kept as an override.
		 */
		async saveStandardEdits(t: CephTemplate) {
			const norms: Record<string, { value: number; deviation: number }> = {};
			for (const [k, v] of Object.entries(t.analysisStandards ?? {})) {
				const base = STANDARD_TEMPLATE.analysisStandards?.[k];
				if (!base || base.value !== v.value || base.deviation !== v.deviation) norms[k] = { value: v.value, deviation: v.deviation };
			}
			const descs: Record<string, CephMeasurementDescription> = {};
			for (const [k, v] of Object.entries(t.measurementDescriptions ?? {})) {
				if (JSON.stringify(v) !== JSON.stringify(STANDARD_TEMPLATE.measurementDescriptions?.[k] ?? {})) descs[k] = { ...v };
			}
			_normOverrides = norms;
			_overrides = descs;
			await setSetting(NORM_OVERRIDES_KEY, JSON.stringify(norms));
			await setSetting(OVERRIDES_KEY, JSON.stringify(descs));
		},

		/** Classic's "Reset to default": drops the norm and text edits made on the Standard template. */
		async resetStandard() {
			_overrides = {};
			_normOverrides = {};
			await setSetting(OVERRIDES_KEY, '{}');
			await setSetting(NORM_OVERRIDES_KEY, '{}');
		},

		/** Remembers the template picked last as the default for new analyses. */
		async setDefault(id: string) {
			if (!this.byId(id)) return;
			_defaultId = id;
			await setSetting(DEFAULT_KEY, id);
		},
	};
}

export const cephTemplates = createCephTemplatesStore();
