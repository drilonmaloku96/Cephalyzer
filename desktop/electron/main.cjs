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
			message: 'The analysis could not be saved',
			detail: 'Its last changes would be lost. Go back and save it somewhere else with File → Save As…',
			buttons: ['Go Back', 'Close Without Saving'],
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

// ── Menu ─────────────────────────────────────────────────────────────────
function buildMenu() {
	const send = (command) => () => {
		if (win) win.webContents.send('menu', command)
		else createWindow()
	}
	const settings = { label: 'Settings…', accelerator: 'CmdOrCtrl+,', click: send('settings') }
	const template = [
		...(isMac
			? [{ label: 'Cephalyzer', submenu: [{ role: 'about' }, { type: 'separator' }, settings, { type: 'separator' }, { role: 'services' }, { type: 'separator' }, { role: 'hide' }, { role: 'hideOthers' }, { role: 'unhide' }, { type: 'separator' }, { role: 'quit' }] }]
			: []),
		{
			label: 'File',
			submenu: [
				{ label: 'Open X-ray…', accelerator: 'CmdOrCtrl+O', click: send('open-image') },
				{ label: 'Open Analysis…', accelerator: 'CmdOrCtrl+L', click: send('open-ceph') },
				{ label: 'Choose Folder…', accelerator: 'CmdOrCtrl+Shift+O', click: send('open-folder') },
				{ type: 'separator' },
				{ label: 'Save', accelerator: 'CmdOrCtrl+S', click: send('save') },
				{ label: 'Save As…', accelerator: 'CmdOrCtrl+Shift+S', click: send('save-as') },
				{ label: 'Export…', accelerator: 'CmdOrCtrl+E', click: send('export') },
				{ type: 'separator' },
				{ label: 'Compare Analyses…', accelerator: 'CmdOrCtrl+K', click: send('compare') },
				{ type: 'separator' },
				...(isMac ? [{ role: 'close' }] : [settings, { type: 'separator' }, { role: 'quit' }]),
			],
		},
		{ role: 'editMenu' },
		{ label: 'View', submenu: [{ role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { type: 'separator' }, { role: 'togglefullscreen' }, { role: 'toggleDevTools' }] },
		{ role: 'windowMenu' },
		{ role: 'help', submenu: [{ label: 'Keyboard Shortcuts', click: send('shortcuts') }, { label: 'Cephalyzer on GitHub', click: () => void shell.openExternal('https://github.com/drilonmaloku96/Cephalyzer') }] },
	]
	Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

app.whenReady().then(() => {
	app.setAboutPanelOptions({ applicationName: 'Cephalyzer', copyright: 'For education and research — not a certified medical device.' })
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
