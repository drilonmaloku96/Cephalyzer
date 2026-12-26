/// <reference types="vite/client" />
/** What electron/preload.cjs offers the page. */
interface DesktopFile {
	name: string;
	path: string;
	isDir: boolean;
	mtime: number;
}
interface DesktopDialogOptions {
	title?: string;
	defaultPath?: string;
	filters?: { name: string; extensions: string[] }[];
	properties?: ('openFile' | 'openDirectory' | 'multiSelections' | 'createDirectory')[];
}
interface Window {
	desktop: {
		platform: string;
		/** The window can take files now; answers with one that was double-clicked to start the app. */
		ready(): Promise<string | null>;
		openDialog(o: DesktopDialogOptions): Promise<string[]>;
		saveDialog(o: DesktopDialogOptions): Promise<string | null>;
		readText(path: string): Promise<string>;
		readBase64(path: string): Promise<string>;
		writeText(path: string, text: string): Promise<void>;
		writeBase64(path: string, base64: string): Promise<void>;
		stat(path: string): Promise<{ size: number; mtime: number; isDir: boolean } | null>;
		listDir(path: string): Promise<DesktopFile[]>;
		reveal(path: string): Promise<void>;
		openPath(path: string): Promise<void>;
		pathOfDrop(file: File): string;
		flushed(ok: boolean): void;
		/** Language of the menu bar and of native questions. */
		setLanguage(language: 'en' | 'de'): void;
		/** A native yes / no question; waits for the answer. */
		confirm(message: string, yes: string, no: string): boolean;
		onOpenFile(fn: (path: string) => void): () => void;
		onMenu(fn: (command: string) => void): () => void;
		onFlush(fn: () => void): () => void;
	};
}
