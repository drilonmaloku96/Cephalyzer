/** Cephalyzer desktop shell: window, menu, native dialogs and the file access the app needs. */
const { app, BrowserWindow, Menu, dialog, ipcMain, shell } = require('electron')
const fs = require('node:fs/promises')
const path = require('node:path')

const isMac = process.platform === 'darwin'
const IMAGE_EXT = ['png', 'jpg', 'jpeg', 'gif', 'tif', 'tiff']
const OPENABLE = new RegExp(`\\.(ceph|${IMAGE_EXT.join('|')})$`, 'i')

let win = null
let rendererReady = false
/** File from a double-click / "Open with" that arrived before the window could take it. */
let pendingFile = null
let closing = false

function openInApp(file) {
	if (!file) return
	if (win && rendererReady) {
		if (win.isMinimized()) win.restore()
		win.focus()
		win.webContents.send('open-file', file)
	} else {
		pendingFile = file
		if (!win && app.isReady()) createWindow()
	}
}
const fileFromArgs = (argv) => argv.slice(1).find((a) => !a.startsWith('-') && OPENABLE.test(a)) ?? null

app.on('open-file', (e, file) => {
	e.preventDefault()
	openInApp(file)
})

if (!app.requestSingleInstanceLock()) app.quit()
app.on('second-instance', (_e, argv) => {
	const file = fileFromArgs(argv)
	if (file) openInApp(file)
	else if (win) win.focus()
})

function createWindow() {
	rendererReady = false
	closing = false
	win = new BrowserWindow({
		width: 1400,
		height: 940,
		minWidth: 900,
		minHeight: 600,
		title: 'Cephalyzer',
		backgroundColor: '#1a1f23',
		webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true },
	})
	win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'))
	// The app is one local page: nothing navigates it away, web links open in the browser
	win.webContents.on('will-navigate', (e) => e.preventDefault())
	win.webContents.setWindowOpenHandler(({ url }) => {
		if (/^https:\/\//.test(url)) void shell.openExternal(url)
		return { action: 'deny' }
	})
	// Unsaved changes are written before the window goes (autosave waits a second after a change)
	win.on('close', (e) => {
		if (closing || !rendererReady) return
		e.preventDefault()
		closing = true
		win.webContents.send('flush')
		setTimeout(() => win?.destroy(), 8000)
	})
	win.on('closed', () => {
		win = null
		rendererReady = false
	})
}

ipcMain.on('flushed', (_e, ok) => {
	if (!closing || !win) return
	if (!ok) {
		const answer = dialog.showMessageBoxSync(win, {
			type: 'warning',
			message: L('The analysis could not be saved', 'Die Analyse konnte nicht gespeichert werden'),
			detail: L('Its last changes would be lost. Go back and save it somewhere else with File → Save As…', 'Die letzten Änderungen gingen verloren. Gehen Sie zurück und sichern Sie sie mit Ablage → Sichern unter… an einem anderen Ort.'),
			buttons: [L('Go Back', 'Zurück'), L('Close Without Saving', 'Ohne Sichern schließen')],
			defaultId: 0,
			cancelId: 0,
		})
		if (answer === 0) {
			closing = false
			quitting = false
			return
		}
	}
	win.destroy()
	if (quitting) app.quit()
})
let quitting = false
app.on('before-quit', () => (quitting = true))

ipcMain.handle('ready', () => {
	rendererReady = true
	const file = pendingFile
	pendingFile = null
	return file
})

// ── Files ────────────────────────────────────────────────────────────────
ipcMain.handle('open-dialog', async (_e, o) => {
	const r = await dialog.showOpenDialog(win, o)
	return r.canceled ? [] : r.filePaths
})
ipcMain.handle('save-dialog', async (_e, o) => {
	const r = await dialog.showSaveDialog(win, o)
	return r.canceled ? null : r.filePath
})
ipcMain.handle('read-text', (_e, p) => fs.readFile(p, 'utf8'))
ipcMain.handle('read-base64', (_e, p) => fs.readFile(p, 'base64'))
/** Written beside the target first, then swapped in — an interrupted save never leaves half a file. */
async function writeSafely(p, content) {
	const tmp = path.join(path.dirname(p), `.${path.basename(p)}.${process.pid}.tmp`)
	try {
		await fs.writeFile(tmp, content)
		await fs.rename(tmp, p)
	} catch (e) {
		await fs.rm(tmp, { force: true }).catch(() => {})
		throw e
	}
}
ipcMain.handle('write-text', (_e, p, text) => writeSafely(p, text))
ipcMain.handle('write-base64', (_e, p, b64) => writeSafely(p, Buffer.from(b64, 'base64')))
ipcMain.handle('stat', async (_e, p) => {
	try {
		const s = await fs.stat(p)
		return { size: s.size, mtime: s.mtimeMs, isDir: s.isDirectory() }
	} catch {
		return null
	}
})
/** Subfolders, X-rays and analyses of one folder. */
ipcMain.handle('list-dir', async (_e, dir) => {
	const entries = await fs.readdir(dir, { withFileTypes: true })
	const out = await Promise.all(
		entries
			.filter((d) => !d.name.startsWith('.') && (d.isDirectory() || OPENABLE.test(d.name)))
			.map(async (d) => {
				const full = path.join(dir, d.name)
				const s = await fs.stat(full).catch(() => null)
				return s ? { name: d.name, path: full, isDir: s.isDirectory(), mtime: s.mtimeMs } : null
			}),
	)
	return out.filter(Boolean)
})
ipcMain.handle('reveal', (_e, p) => shell.showItemInFolder(p))
ipcMain.handle('open-path', async (_e, p) => {
	// Only the reports this app writes — never an arbitrary (executable) file
	if (!/\.pdf$/i.test(p)) throw new Error('Only PDF files are opened')
	const error = await shell.openPath(p)
	if (error) throw new Error(error)
})

// ── Language ─────────────────────────────────────────────────────────────
/** The page knows the language (Settings) and reports it when it loads and when it changes. */
let german = false
const L = (en, de) => (german ? de : en)
ipcMain.on('language', (_e, language) => {
	if (german === (language === 'de')) return
	german = language === 'de'
	buildMenu()
	setAboutPanel()
})
ipcMain.on('confirm', (e, message, yes, no) => {
	e.returnValue = dialog.showMessageBoxSync(win, { type: 'question', message, buttons: [yes, no], defaultId: 0, cancelId: 1 }) === 0
})
function setAboutPanel() {
	app.setAboutPanelOptions({
		applicationName: 'Cephalyzer',
		copyright: L('For education and research — not a certified medical device.', 'Für Ausbildung und Forschung – kein zugelassenes Medizinprodukt.'),
	})
}

// ── Menu ─────────────────────────────────────────────────────────────────
function buildMenu() {
	const send = (command) => () => {
		if (win) win.webContents.send('menu', command)
		else createWindow()
	}
	// Electron's standard items only come with English names
	const role = (name, de) => (german ? { role: name, label: de } : { role: name })
	const line = { type: 'separator' }
	const settings = { label: L('Settings…', 'Einstellungen…'), accelerator: 'CmdOrCtrl+,', click: send('settings') }
	const quit = role('quit', isMac ? 'Cephalyzer beenden' : 'Beenden')
	const edit = german
		? {
				label: 'Bearbeiten',
				submenu: [
					role('undo', 'Widerrufen'), role('redo', 'Wiederholen'), line,
					role('cut', 'Ausschneiden'), role('copy', 'Kopieren'), role('paste', 'Einsetzen'),
					...(isMac ? [role('pasteAndMatchStyle', 'Einsetzen und Stil anpassen')] : []),
					role('delete', 'Löschen'), ...(isMac ? [] : [line]), role('selectAll', 'Alles auswählen'),
				],
			}
		: { role: 'editMenu' }
	const windowMenu = german
		? {
				label: 'Fenster',
				submenu: [role('minimize', 'Im Dock ablegen'), ...(isMac ? [role('zoom', 'Zoomen'), line, role('front', 'Alle nach vorne bringen')] : [role('close', 'Schließen')])],
			}
		: { role: 'windowMenu' }
	const template = [
		...(isMac
			? [{
					label: 'Cephalyzer',
					submenu: [
						role('about', 'Über Cephalyzer'), line, settings, line, role('services', 'Dienste'), line,
						role('hide', 'Cephalyzer ausblenden'), role('hideOthers', 'Andere ausblenden'), role('unhide', 'Alle einblenden'), line, quit,
					],
				}]
			: []),
		{
			label: L('File', 'Ablage'),
			submenu: [
				{ label: L('Open X-ray…', 'Röntgenbild öffnen…'), accelerator: 'CmdOrCtrl+O', click: send('open-image') },
				{ label: L('Open Analysis…', 'Analyse öffnen…'), accelerator: 'CmdOrCtrl+L', click: send('open-ceph') },
				{ label: L('Choose Folder…', 'Ordner wählen…'), accelerator: 'CmdOrCtrl+Shift+O', click: send('open-folder') },
				line,
				{ label: L('Save', 'Sichern'), accelerator: 'CmdOrCtrl+S', click: send('save') },
				{ label: L('Save As…', 'Sichern unter…'), accelerator: 'CmdOrCtrl+Shift+S', click: send('save-as') },
				{ label: L('Export…', 'Exportieren…'), accelerator: 'CmdOrCtrl+E', click: send('export') },
				line,
				{ label: L('Compare Analyses…', 'Analysen vergleichen…'), accelerator: 'CmdOrCtrl+K', click: send('compare') },
				line,
				...(isMac ? [role('close', 'Fenster schließen')] : [settings, line, quit]),
			],
		},
		edit,
		{
			label: L('View', 'Darstellung'),
			submenu: [
				role('resetZoom', 'Originalgröße'), role('zoomIn', 'Vergrößern'), role('zoomOut', 'Verkleinern'), line,
				role('togglefullscreen', 'Vollbild ein/aus'), role('toggleDevTools', 'Entwicklerwerkzeuge'),
			],
		},
		windowMenu,
		{
			role: 'help',
			...(german ? { label: 'Hilfe' } : {}),
			submenu: [
				{ label: L('Keyboard Shortcuts', 'Tastenkürzel'), click: send('shortcuts') },
				{ label: L('Cephalyzer on GitHub', 'Cephalyzer auf GitHub'), click: () => void shell.openExternal('https://github.com/drilonmaloku96/Cephalyzer') },
			],
		},
	]
	Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

app.whenReady().then(() => {
	setAboutPanel()
	pendingFile ??= fileFromArgs(process.argv)
	buildMenu()
	createWindow()
	app.on('activate', () => {
		if (!win) createWindow()
	})
})
app.on('window-all-closed', () => {
	if (!isMac) app.quit()
})
