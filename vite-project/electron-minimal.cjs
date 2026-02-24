const { app, BrowserWindow } = require('electron')

console.log('=== MINIMAL ELECTRON TEST ===')
console.log('Electron version:', process.versions.electron)
console.log('Platform:', process.platform)

let mainWindow

function createWindow() {
  console.log('Creating minimal test window...')
  
  mainWindow = new BrowserWindow({
    width: 800,
    height: 600,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false,
      webSecurity: false
    }
  })

  // Load the most basic HTML possible
  mainWindow.loadURL('data:text/html;charset=utf-8,<html><head><title>Minimal Test</title></head><body><h1 style="color:green;font-family:Arial;">✅ ELECTRON WORKS!</h1><p>If you see this green text, Electron can load content.</p><p>Platform: ' + process.platform + '</p><p>Electron: ' + process.versions.electron + '</p></body></html>')
    .then(() => {
      console.log('✅ Basic HTML loaded')
      mainWindow.show()
    })
    .catch(error => {
      console.error('❌ Failed to load basic HTML:', error)
    })

  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

app.whenReady().then(() => {
  console.log('App ready, creating window...')
  createWindow()
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow()
  }
})