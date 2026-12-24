/** Texts: the ones shared with DentVault's ceph tool plus the standalone app's own. English only. */
import { shared } from './shared';

const isMac = window.desktop?.platform === 'darwin';

const app = {
	actions: { add: 'Add', back: 'Back', cancel: 'Cancel', close: 'Close', delete: 'Delete', edit: 'Edit', new: 'New', save: 'Save' },
	common: { loading: 'Loading…' },
	app: {
		name: 'Cephalyzer',
		tagline: 'Cephalometric tracing & analysis',
		disclaimer: 'For education and research. Not a certified medical device.',
		openImage: 'Open X-ray…',
		openCeph: 'Open .ceph analysis…',
		chooseFolder: 'Choose folder…',
		compare: 'Compare analyses…',
		settings: 'Settings',
		dropHint: 'or drop an X-ray or a .ceph file anywhere in this window',
		formats: 'PNG, JPG, GIF, TIFF (up to {mb} MB) · .ceph',
		dropHere: 'Drop to open',
		folder: 'Folder',
		noFolder: 'Choose a folder to see its X-rays and analyses here.',
		folderEmpty: 'No X-rays or analyses in this folder.',
		folderGone: 'This folder can’t be opened.',
		folderUp: 'Up one folder',
		refresh: 'Refresh',
		search: 'Search this folder',
		analysed: 'Analysed',
		analysisOnly: 'Analysis',
		recent: 'Recent',
		noRecent: 'Analyses you open appear here.',
		removeRecent: 'Remove from the list (the file stays)',
		clearRecent: 'Clear list',
		theme: 'Appearance',
		themeLight: 'Light',
		themeDark: 'Dark',
		imageFilter: 'X-ray images',
		cephFilter: 'Cephalometric analysis',
		allFiles: 'All files',
		unsupported: 'Cephalyzer opens X-ray images (PNG, JPG, GIF, TIFF) and .ceph files.',
		tooLarge: 'This image is too large ({size} MB). The limit is {mb} MB.',
		openFailed: '{file} could not be opened.',
		unreadableImage: '{file} is not a readable image.',
		unreadableCeph: '{file} is not a readable .ceph analysis.',
	},
	patient: {
		title: 'Patient',
		newHint: 'Both are optional and can be changed later. They are printed in the report and used in file names.',
		name: 'Patient name',
		namePlaceholder: 'Name or code',
		date: 'Date of the X-ray',
		continue: 'Continue',
		none: 'Add patient',
		edit: 'Edit patient name and date',
	},
	tool: {
		saveAs: 'Save as…',
		saveFailedHint: 'Choose another place with “Save as…”.',
		notSavedYet: 'Saved automatically as {file} next to the X-ray once you start',
		unreadableNotice: '{old} could not be read and is left untouched — this analysis is saved as {file}',
		export: 'Export…',
		reveal: isMac ? 'Show in Finder' : 'Show in Explorer',
	},
	export: {
		title: 'Export analysis',
		fileName: 'File name',
		folder: 'Folder',
		change: 'Change…',
		formats: 'Formats',
		pdf: 'PDF report',
		pdfHint: 'Tracing, measurements and notes',
		harmony: 'Include Harmony box page',
		harmonyHint: 'Set the harmony line in the Harmony box first.',
		ceph: 'Copy of the .ceph analysis',
		cephHint: 'The analysis itself is already saved as {file}.',
		cephHintUnsaved: 'The analysis with its X-ray, to pass on or open elsewhere.',
		button: 'Export',
		working: 'Exporting…',
		done: 'Exported {files}',
		failed: 'The export failed. Check that the folder can be written to.',
		overwrite: '{files} already exists in this folder. Replace it?',
		sameFile: 'That is the name of the open analysis itself. Choose another file name.',
		openPdf: 'Open PDF',
		pickFormat: 'Choose at least one format.',
	},
	settings: {
		title: 'Settings',
		general: 'General',
		defaultFolder: 'Default folder',
		defaultFolderHint: 'File dialogs and the folder list start here. Empty = the last folder used.',
		fileNames: 'Export file names',
		normalTemplate: 'Analysis export',
		comparisonTemplate: 'Comparison export',
		fileNamesHint: 'The patient’s name (or the X-ray’s file name) is put in front, e.g. “John_Doe_cephalometric-analysis.pdf”.',
		reset: 'Reset to default',
	},
	compare: {
		addFiles: 'Add .ceph files…',
		hint: 'Compare with another analysis',
		remove: 'Remove from the comparison',
		empty: 'Add two or more .ceph files to compare them. They can come from any folder.',
		notRead: 'Could not be read: {files}',
		differentPatients: 'These analyses belong to different patients: {names}',
	},
};

const ceph = {
	...shared.ceph,
	showInFinder: app.tool.reveal,
};
const cephCompare = {
	...shared.cephCompare,
	onlyOne: 'Add another .ceph file to compare with.',
	trendHint: 'Every analysis in this comparison, oldest X-ray first. Change = latest − first measured value.',
};

/** Shortcut symbols are the Mac's; elsewhere they read Ctrl / Shift. */
function localKeys<T>(v: T): T {
	if (isMac) return v;
	if (typeof v === 'string') return v.replace(/⇧⌘/g, 'Ctrl+Shift+').replace(/⌘/g, 'Ctrl+').replace(/⇧/g, 'Shift+') as T;
	if (Array.isArray(v)) return v.map(localKeys) as T;
	if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, localKeys(x)])) as T;
	return v;
}

export const i18n = { t: localKeys({ ...app, ...shared, ceph, cephCompare }) };
