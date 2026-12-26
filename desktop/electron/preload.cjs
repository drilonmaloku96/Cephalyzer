const { contextBridge, ipcRenderer, webUtils } = require('electron')

const call = (channel) => (...args) => ipcRenderer.invoke(channel, ...args)
const listen = (channel) => (fn) => {
	const handler = (_e, arg) => fn(arg)
	ipcRenderer.on(channel, handler)
	return () => ipcRenderer.removeListener(channel, handler)
}

contextBridge.exposeInMainWorld('desktop', {
	platform: process.platform,
	ready: call('ready'),
	openDialog: call('open-dialog'),
	saveDialog: call('save-dialog'),
	readText: call('read-text'),
	readBase64: call('read-base64'),
	writeText: call('write-text'),
	writeBase64: call('write-base64'),
	stat: call('stat'),
	listDir: call('list-dir'),
	reveal: call('reveal'),
	openPath: call('open-path'),
	pathOfDrop: (file) => webUtils.getPathForFile(file),
	flushed: (ok) => ipcRenderer.send('flushed', ok),
	setLanguage: (language) => ipcRenderer.send('language', language),
	confirm: (message, yes, no) => ipcRenderer.sendSync('confirm', message, yes, no),
	onOpenFile: listen('open-file'),
	onMenu: listen('menu'),
	onFlush: listen('flush'),
})
