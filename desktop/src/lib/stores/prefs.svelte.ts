import { language } from '$lib/i18n/language.svelte';

/** App preferences, per computer. The first three keys are Cephalyzer 1.x's, so its settings carry over. */
const KEYS = { defaultFolder: 'defaultUploadPath', normalTemplate: 'normalExportTemplate', comparisonTemplate: 'comparisonExportTemplate' } as const;
const FILE_NAMES = {
	en: { normalTemplate: 'cephalometric-analysis', comparisonTemplate: 'cephalometric-comparison' },
	de: { normalTemplate: 'kephalometrische-analyse', comparisonTemplate: 'kephalometrischer-vergleich' },
};
type FileNameKey = keyof (typeof FILE_NAMES)['en'];
/** Default export file names in the app's language. */
export const defaultFileNames = () => FILE_NAMES[language.current];
/** The user's own file name; null = the default, which follows the language. */
const ownName = (key: FileNameKey, v: string | null) => (v === null || v === FILE_NAMES.en[key] || v === FILE_NAMES.de[key] ? null : v);

// The start screen's former list of recent patients — nothing of it stays behind
localStorage.removeItem('cephalyzer:recent');

function createPrefs() {
	let defaultFolder = $state(localStorage.getItem(KEYS.defaultFolder) ?? '');
	let normalTemplate = $state(ownName('normalTemplate', localStorage.getItem(KEYS.normalTemplate) || null));
	let comparisonTemplate = $state(ownName('comparisonTemplate', localStorage.getItem(KEYS.comparisonTemplate) || null));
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
			return normalTemplate ?? defaultFileNames().normalTemplate;
		},
		set normalTemplate(v: string) {
			normalTemplate = ownName('normalTemplate', v);
			if (normalTemplate === null) localStorage.removeItem(KEYS.normalTemplate);
			else localStorage.setItem(KEYS.normalTemplate, v);
		},
		get comparisonTemplate() {
			return comparisonTemplate ?? defaultFileNames().comparisonTemplate;
		},
		set comparisonTemplate(v: string) {
			comparisonTemplate = ownName('comparisonTemplate', v);
			if (comparisonTemplate === null) localStorage.removeItem(KEYS.comparisonTemplate);
			else localStorage.setItem(KEYS.comparisonTemplate, v);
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
