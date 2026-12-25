/** App preferences, per computer. The first three keys are Cephalyzer 1.x's, so its settings carry over. */
const KEYS = { defaultFolder: 'defaultUploadPath', normalTemplate: 'normalExportTemplate', comparisonTemplate: 'comparisonExportTemplate' } as const;
export const DEFAULT_TEMPLATES = { normalTemplate: 'cephalometric-analysis', comparisonTemplate: 'cephalometric-comparison' };

// The start screen's former list of recent patients — nothing of it stays behind
localStorage.removeItem('cephalyzer:recent');

function createPrefs() {
	let defaultFolder = $state(localStorage.getItem(KEYS.defaultFolder) ?? '');
	let normalTemplate = $state(localStorage.getItem(KEYS.normalTemplate) || DEFAULT_TEMPLATES.normalTemplate);
	let comparisonTemplate = $state(localStorage.getItem(KEYS.comparisonTemplate) || DEFAULT_TEMPLATES.comparisonTemplate);
	let folder = $state(localStorage.getItem('cephalyzer:folder') ?? '');
	let theme = $state<'dark' | 'light'>(localStorage.getItem('cephalyzer:theme') === 'light' ? 'light' : 'dark');

	function applyTheme() {
		const root = document.documentElement;
		root.classList.toggle('dark', theme === 'dark');
		root.dataset.theme = theme;
		root.style.colorScheme = theme;
	}
	applyTheme();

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
	};
}

export const prefs = createPrefs();
