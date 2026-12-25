/** Native file pickers and path helpers — the standalone counterpart of DentVault's files.ts. */
type Filter = { name: string; extensions: string[] };

export async function pickTextFile(filter: Filter): Promise<{ path: string; text: string } | null> {
	const [path] = await window.desktop.openDialog({ filters: [filter], properties: ['openFile'] });
	return path ? { path, text: await window.desktop.readText(path) } : null;
}

export async function saveTextFileAs(defaultName: string, content: string, filter: Filter): Promise<boolean> {
	const path = await window.desktop.saveDialog({ defaultPath: defaultName, filters: [filter] });
	if (!path) return false;
	await window.desktop.writeText(path, content);
	return true;
}

const MIME: Record<string, string> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', tif: 'image/tiff', tiff: 'image/tiff' };

export function getMimeType(filename: string): string {
	return MIME[filename.split('.').pop()?.toLowerCase() ?? ''] ?? 'application/octet-stream';
}

const SEP = window.desktop?.platform === 'win32' ? '\\' : '/';
export const fileName = (path: string) => path.split(/[\\/]/).pop() ?? path;
export const baseName = (path: string) => fileName(path).replace(/\.[^.]+$/, '');
export const dirOf = (path: string) => path.slice(0, Math.max(0, path.length - fileName(path).length - 1)) || SEP;
export const joinPath = (dir: string, name: string) => (dir.endsWith(SEP) ? dir + name : dir + SEP + name);
export const exists = async (path: string) => (await window.desktop.stat(path)) !== null;

/** Letters of any script stay; what file systems don't allow goes. */
export const safeFileName = (name: string) => name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '').replace(/\s+/g, '_').replace(/^\.+/, '').trim();

/** Shows a PDF that was just written in the system viewer. It is saved either way, so a viewer that won't start is only logged. */
export async function showPdf(path: string): Promise<void> {
	try {
		await window.desktop.openPath(path);
	} catch (e) {
		console.error('PDF could not be opened:', e);
	}
}
