import { getSetting, setSetting } from '$lib/services/db';
import type { CephMeasurementDescription, CephTemplate } from '$lib/types';
import { BUILTIN_TEMPLATES, STANDARD_TEMPLATE_ID, builtinTemplate } from '$lib/services/ceph/builtin-templates';
import { cloneTemplate, newTemplateId, sanitizeTemplate as sanitize } from '$lib/services/ceph/templates';

/**
 * Cephalometric templates: the built-in ones (builtin-templates.ts) plus user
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
 * Settings → Clinical → Cephalometric templates). A built-in template's
 * structure is fixed — it is customised by duplicating it; its norm and text edits are
 * kept as overrides ("Settings modified" → Reset to default): the Standard's in the two
 * keys it always had, the others' in `ceph_builtin_overrides`, by template id.
 */

const TEMPLATES_KEY = 'ceph_templates';
const DEFAULT_KEY = 'ceph_default_template';
const OVERRIDES_KEY = 'ceph_description_overrides';
/** Norm edits made on the Standard template (classic: click a norm to edit). */
const NORM_OVERRIDES_KEY = 'ceph_norm_overrides';
const BUILTIN_OVERRIDES_KEY = 'ceph_builtin_overrides';

interface Overrides {
	norms: Record<string, { value: number; deviation: number }>;
	texts: Record<string, CephMeasurementDescription>;
}
const isEmpty = (o: Overrides | undefined) => !o || (!Object.keys(o.norms).length && !Object.keys(o.texts).length);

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
	/** Norm and text edits on built-in templates, by template id. */
	let _overrides = $state<Record<string, Overrides>>({});
	let _loaded = $state(false);

	/** The built-in templates with the user's norm and interpretation-text edits applied. */
	const builtins = $derived<CephTemplate[]>(
		BUILTIN_TEMPLATES.map((t) => {
			const o = _overrides[t.id];
			return isEmpty(o)
				? t
				: {
						...t,
						analysisStandards: { ...t.analysisStandards, ...o.norms },
						measurementDescriptions: { ...t.measurementDescriptions, ...o.texts },
					};
		}),
	);

	function overridesOf(id: string): Overrides {
		_overrides[id] ??= { norms: {}, texts: {} };
		return _overrides[id];
	}

	async function saveOverrides(id: string) {
		if (id === STANDARD_TEMPLATE_ID) {
			const o = overridesOf(id);
			await setSetting(NORM_OVERRIDES_KEY, JSON.stringify(o.norms));
			await setSetting(OVERRIDES_KEY, JSON.stringify(o.texts));
			return;
		}
		const others = Object.entries(_overrides).filter(([k, o]) => k !== STANDARD_TEMPLATE_ID && !isEmpty(o));
		await setSetting(BUILTIN_OVERRIDES_KEY, JSON.stringify(Object.fromEntries(others)));
	}

	async function readObject(key: string): Promise<Obj> {
		try {
			const v = JSON.parse((await getSetting(key)) ?? '{}');
			return isObj(v) ? v : {};
		} catch {
			return {};
		}
	}

	async function saveUser() {
		await setSetting(TEMPLATES_KEY, JSON.stringify(_user));
	}

	async function migrateFromClassic(): Promise<void> {
		const user = parseArray(readLocal('cephalometric-templates'))
			.map(sanitize)
			.filter((t): t is CephTemplate => !!t && !builtinTemplate(t.id));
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
		/** Built-in templates (Standard first), then user templates. */
		get list(): CephTemplate[] {
			return [...builtins, ..._user];
		},
		get defaultId() {
			return _defaultId;
		},
		byId(id: string): CephTemplate | null {
			return this.list.find((t) => t.id === id) ?? null;
		},
		get default(): CephTemplate {
			return this.byId(_defaultId) ?? builtins[0];
		},

		async load() {
			if (_loaded) return;
			try {
				if ((await getSetting(TEMPLATES_KEY)) === null) await migrateFromClassic();
				_user = parseArray(await getSetting(TEMPLATES_KEY))
					.map(sanitize)
					.filter((t): t is CephTemplate => !!t);
				const d = await getSetting(DEFAULT_KEY);
				_defaultId = d && (builtinTemplate(d) || _user.some((t) => t.id === d)) ? d : STANDARD_TEMPLATE_ID;
				const overrides: Record<string, Overrides> = {
					[STANDARD_TEMPLATE_ID]: {
						norms: (await readObject(NORM_OVERRIDES_KEY)) as Overrides['norms'],
						texts: (await readObject(OVERRIDES_KEY)) as Overrides['texts'],
					},
				};
				for (const [id, o] of Object.entries(await readObject(BUILTIN_OVERRIDES_KEY))) {
					if (id === STANDARD_TEMPLATE_ID || !isObj(o)) continue;
					overrides[id] = {
						norms: (isObj(o.norms) ? o.norms : {}) as Overrides['norms'],
						texts: (isObj(o.texts) ? o.texts : {}) as Overrides['texts'],
					};
				}
				_overrides = overrides;
			} catch (e) {
				console.error('Ceph templates load failed:', e);
			}
			_loaded = true;
		},

		/**
		 * Norm edited from the measurements sidebar (classic: click a norm to edit). Saved
		 * into the template so later analyses use it — built-in templates keep edits
		 * as overrides. Analyses that already exist keep their own frozen copy.
		 */
		async setNorm(templateId: string, name: string, norm: { value: number; deviation: number }) {
			if (this.isBuiltIn(templateId)) {
				overridesOf(templateId).norms[name] = norm;
				await saveOverrides(templateId);
				return;
			}
			const t = _user.find((x) => x.id === templateId);
			if (!t) return;
			t.analysisStandards = { ...(t.analysisStandards ?? {}), [name]: norm };
			await saveUser();
		},

		/** Interpretation texts edited from the measurements sidebar (classic: Edit Description). */
		async setDescription(templateId: string, name: string, desc: CephMeasurementDescription) {
			if (this.isBuiltIn(templateId)) {
				overridesOf(templateId).texts[name] = desc;
				await saveOverrides(templateId);
				return;
			}
			const t = _user.find((x) => x.id === templateId);
			if (!t) return;
			t.measurementDescriptions = { ...(t.measurementDescriptions ?? {}), [name]: desc };
			await saveUser();
		},

		isBuiltIn(id: string): boolean {
			return !!builtinTemplate(id);
		},

		/** A built-in template's norms or texts were edited (classic's "Settings modified"). */
		isModified(id: string): boolean {
			return this.isBuiltIn(id) && !isEmpty(_overrides[id]);
		},

		/** Saves a new user template (a copy of `t` with a fresh id unless it has an unused one). */
		async create(t: CephTemplate): Promise<CephTemplate> {
			const copy = cloneTemplate(t);
			copy.basedOn = builtinTemplate(copy.basedOn)?.id ?? builtinTemplate(t.id)?.id;
			if (!copy.id || this.byId(copy.id)) copy.id = newTemplateId();
			copy.createdAt = copy.createdAt ?? new Date().toISOString();
			_user.push(copy);
			await saveUser();
			return _user[_user.length - 1];
		},

		/** Replaces a user template's content (built-in templates are not stored). */
		async update(t: CephTemplate) {
			const i = _user.findIndex((x) => x.id === t.id);
			if (i < 0) return;
			_user[i] = cloneTemplate(t);
			await saveUser();
		},

		async duplicate(id: string, name: string): Promise<CephTemplate | null> {
			const src = this.byId(id);
			if (!src) return null;
			return this.create({ ...cloneTemplate(src), basedOn: src.basedOn ?? src.id, id: newTemplateId(), name, createdAt: new Date().toISOString() });
		},

		async remove(id: string) {
			if (this.isBuiltIn(id)) return;
			_user = _user.filter((t) => t.id !== id);
			await saveUser();
			if (_defaultId === id) {
				_defaultId = STANDARD_TEMPLATE_ID;
				await setSetting(DEFAULT_KEY, STANDARD_TEMPLATE_ID);
			}
		},

		/**
		 * Saves norm / text edits made to (a copy of) a built-in template in the editor:
		 * whatever differs from the built-in values is kept as an override.
		 */
		async saveBuiltInEdits(t: CephTemplate) {
			const base = builtinTemplate(t.id);
			if (!base) return;
			const o: Overrides = { norms: {}, texts: {} };
			for (const [k, v] of Object.entries(t.analysisStandards ?? {})) {
				const b = base.analysisStandards?.[k];
				if (!b || b.value !== v.value || b.deviation !== v.deviation) o.norms[k] = { value: v.value, deviation: v.deviation };
			}
			for (const [k, v] of Object.entries(t.measurementDescriptions ?? {})) {
				if (JSON.stringify(v) !== JSON.stringify(base.measurementDescriptions?.[k] ?? {})) o.texts[k] = { ...v };
			}
			_overrides[t.id] = o;
			await saveOverrides(t.id);
		},

		/** Classic's "Reset to default": drops the norm and text edits made on a built-in template. */
		async resetBuiltIn(id: string) {
			_overrides[id] = { norms: {}, texts: {} };
			await saveOverrides(id);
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
