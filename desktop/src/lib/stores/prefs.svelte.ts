/** App preferences, per computer. The first three keys are Cephalyzer 1.x's, so its settings carry over. */
const KEYS = { defaultFolder: 'defaultUploadPath', normalTemplate: 'normalExportTemplate', comparisonTemplate: 'comparisonExportTemplate' } as const;
export const DEFAULT_TEMPLATES = { normalTemplate: 'cephalometric-analysis', comparisonTemplate: 'cephalometric-comparison' };

export interface RecentFile {
	path: string;
	patient: string;
	date: string;
	openedAt: string;
}

function readRecent(): RecentFile[] {
	try {
		const v = JSON.parse(localStorage.getItem('cephalyzer:recent') ?? '[]');
		return Array.isArray(v) ? v.filter((x) => typeof x?.path === 'string') : [];
	} catch {
		return [];
	}
}

function createPrefs() {
	let defaultFolder = $state(localStorage.getItem(KEYS.defaultFolder) ?? '');
	let normalTemplate = $state(localStorage.getItem(KEYS.normalTemplate) || DEFAULT_TEMPLATES.normalTemplate);
	let comparisonTemplate = $state(localStorage.getItem(KEYS.comparisonTemplate) || DEFAULT_TEMPLATES.comparisonTemplate);
	let folder = $state(localStorage.getItem('cephalyzer:folder') ?? '');
	let theme = $state<'dark' | 'light'>(localStorage.getItem('cephalyzer:theme') === 'light' ? 'light' : 'dark');
	let recent = $state<RecentFile[]>(readRecent());

	function applyTheme() {
		const root = document.documentElement;
		root.classList.toggle('dark', theme === 'dark');
		root.dataset.theme = theme;
		root.style.colorScheme = theme;
	}
	applyTheme();
	const saveRecent = () => localStorage.setItem('cephalyzer:recent', JSON.stringify(recent));

	return {
		get defaultFolder() {
			return defaultFolder;
		},
		set defaultFolder(v: string) {
			defaultFolder = v;
			if (v) localStorage.setItem(KEYS.defaultFolder, v);
			else localStorage.removeItem(KEYS.defaultFolder);
		},
		get normalTemplate() {
			return normalTemplate;
		},
		set normalTemplate(v: string) {
			normalTemplate = v;
			localStorage.setItem(KEYS.normalTemplate, v);
		},
		get comparisonTemplate() {
			return comparisonTemplate;
		},
		set comparisonTemplate(v: string) {
			comparisonTemplate = v;
			localStorage.setItem(KEYS.comparisonTemplate, v);
		},
		/** Folder shown on the start screen. */
		get folder() {
			return folder || defaultFolder;
		},
		set folder(v: string) {
			folder = v;
			localStorage.setItem('cephalyzer:folder', v);
		},
		/** Where file dialogs start: the chosen default, else the last folder. */
		get dialogFolder(): string | undefined {
			return defaultFolder || folder || undefined;
		},
		get theme() {
			return theme;
		},
		set theme(v: 'dark' | 'light') {
			theme = v;
			localStorage.setItem('cephalyzer:theme', v);
			applyTheme();
		},
		get recent() {
			return recent;
		},
		addRecent(r: Omit<RecentFile, 'openedAt'>) {
			recent = [{ ...r, openedAt: new Date().toISOString() }, ...recent.filter((x) => x.path !== r.path)].slice(0, 20);
			saveRecent();
		},
		removeRecent(path: string) {
			recent = recent.filter((x) => x.path !== path);
			saveRecent();
		},
		clearRecent() {
			recent = [];
			saveRecent();
		},
	};
}

export const prefs = createPrefs();
