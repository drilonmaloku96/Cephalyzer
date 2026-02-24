const { app, BrowserWindow, dialog } = require('electron')
const path = require('path')
const fs = require('fs')
const os = require('os')

console.log('=== DIAGNOSTIC ELECTRON STARTUP ===')
console.log('Process argv:', process.argv)
console.log('Working directory:', process.cwd())
console.log('App path:', app.getAppPath())
console.log('Platform:', process.platform)
console.log('Architecture:', process.arch)
console.log('Node version:', process.version)
console.log('Electron version:', process.versions.electron)

let mainWindow
let diagnosticInfo = []

function log(message) {
  console.log(message)
  diagnosticInfo.push(`[${new Date().toISOString()}] ${message}`)
}

function createWindow() {
  log('=== CREATING DIAGNOSTIC WINDOW ===')
  
  mainWindow = new BrowserWindow({
    width: 1000,
    height: 700,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false,
      webSecurity: false,
      allowRunningInsecureContent: true,
      experimentalFeatures: true,
      additionalArguments: [
        '--disable-web-security',
        '--allow-file-access-from-files',
        '--no-sandbox',
        '--disable-features=VizDisplayCompositor'
      ]
    },
    show: false
  })

  // Create diagnostic HTML content with maximum debug info
  const diagnosticHTML = `
<!DOCTYPE html>
<html>
<head>
    <title>Diagnostic Mode - Cephalometric Analyzer</title>
    <style>
        body { 
            font-family: 'Courier New', monospace; 
            background: #000; 
            color: #0f0; 
            padding: 20px; 
            margin: 0;
        }
        .header { 
            background: #111; 
            padding: 20px; 
            border: 2px solid #0f0; 
            margin-bottom: 20px;
        }
        .info-box { 
            background: #111; 
            border: 1px solid #333; 
            padding: 15px; 
            margin: 10px 0;
        }
        .success { color: #0f0; }
        .error { color: #f00; }
        .warning { color: #ff0; }
        .test-result { 
            padding: 5px 10px; 
            margin: 5px 0; 
            border-left: 3px solid #333;
        }
        .test-result.pass { border-left-color: #0f0; }
        .test-result.fail { border-left-color: #f00; }
        button {
            background: #0f0;
            color: #000;
            border: none;
            padding: 10px 20px;
            margin: 5px;
            cursor: pointer;
            font-weight: bold;
        }
        #log {
            background: #000;
            border: 1px solid #333;
            height: 200px;
            overflow-y: scroll;
            padding: 10px;
            font-size: 12px;
        }
    </style>
</head>
<body>
    <div class="header">
        <h1>🔧 DIAGNOSTIC MODE - Cephalometric Analyzer</h1>
        <p>This version will identify exactly why the app shows blank pages.</p>
    </div>
    
    <div class="info-box">
        <h2>System Information</h2>
        <div id="system-info">Loading system information...</div>
    </div>
    
    <div class="info-box">
        <h2>Environment Tests</h2>
        <div id="environment-tests">Running tests...</div>
    </div>
    
    <div class="info-box">
        <h2>Functionality Tests</h2>
        <div id="functionality-tests">
            <button onclick="testCanvas()">Test Canvas</button>
            <button onclick="testFileSystem()">Test File System</button>
            <button onclick="testLocalStorage()">Test Local Storage</button>
            <button onclick="showReport()">Generate Report</button>
        </div>
        <div id="test-results"></div>
    </div>
    
    <div class="info-box">
        <h2>Live Log</h2>
        <div id="log"></div>
    </div>

    <script>
        console.log('=== DIAGNOSTIC PAGE LOADED ===');
        
        let testResults = {};
        
        function logMessage(message, type = 'info') {
            const timestamp = new Date().toISOString();
            const logDiv = document.getElementById('log');
            const className = type === 'error' ? 'error' : type === 'success' ? 'success' : '';
            logDiv.innerHTML += \`<div class="\${className}">[\${timestamp}] \${message}</div>\`;
            logDiv.scrollTop = logDiv.scrollHeight;
            console.log(\`[\${type.toUpperCase()}] \${message}\`);
        }
        
        function updateSystemInfo() {
            logMessage('Gathering system information...');
            const info = \`
                <div class="test-result">Platform: \${navigator.platform}</div>
                <div class="test-result">User Agent: \${navigator.userAgent.substring(0, 100)}...</div>
                <div class="test-result">Language: \${navigator.language}</div>
                <div class="test-result">Online: \${navigator.onLine}</div>
                <div class="test-result">Cookies Enabled: \${navigator.cookieEnabled}</div>
                <div class="test-result">Screen: \${screen.width}x\${screen.height}</div>
                <div class="test-result">Window: \${window.innerWidth}x\${window.innerHeight}</div>
                <div class="test-result">Location Protocol: \${window.location.protocol}</div>
                <div class="test-result">Location Host: \${window.location.host}</div>
            \`;
            document.getElementById('system-info').innerHTML = info;
            testResults.systemInfo = 'PASS';
            logMessage('System information gathered', 'success');
        }
        
        function runEnvironmentTests() {
            logMessage('Running environment tests...');
            let results = '';
            
            // Test 1: JavaScript basics
            try {
                const testVar = 'test';
                results += \`<div class="test-result pass">✅ JavaScript Variables: PASS</div>\`;
                testResults.jsBasics = 'PASS';
            } catch (e) {
                results += \`<div class="test-result fail">❌ JavaScript Variables: FAIL - \${e.message}</div>\`;
                testResults.jsBasics = 'FAIL';
            }
            
            // Test 2: DOM manipulation
            try {
                const div = document.createElement('div');
                div.innerHTML = 'test';
                results += \`<div class="test-result pass">✅ DOM Manipulation: PASS</div>\`;
                testResults.domManipulation = 'PASS';
            } catch (e) {
                results += \`<div class="test-result fail">❌ DOM Manipulation: FAIL - \${e.message}</div>\`;
                testResults.domManipulation = 'FAIL';
            }
            
            // Test 3: Canvas API
            try {
                const canvas = document.createElement('canvas');
                const ctx = canvas.getContext('2d');
                ctx.fillRect(0, 0, 10, 10);
                results += \`<div class="test-result pass">✅ Canvas API: PASS</div>\`;
                testResults.canvasAPI = 'PASS';
            } catch (e) {
                results += \`<div class="test-result fail">❌ Canvas API: FAIL - \${e.message}</div>\`;
                testResults.canvasAPI = 'FAIL';
            }
            
            // Test 4: File API
            try {
                const input = document.createElement('input');
                input.type = 'file';
                results += \`<div class="test-result pass">✅ File API: PASS</div>\`;
                testResults.fileAPI = 'PASS';
            } catch (e) {
                results += \`<div class="test-result fail">❌ File API: FAIL - \${e.message}</div>\`;
                testResults.fileAPI = 'FAIL';
            }
            
            // Test 5: ES6 Features
            try {
                const arr = [1, 2, 3];
                const mapped = arr.map(x => x * 2);
                const { length } = mapped;
                results += \`<div class="test-result pass">✅ ES6 Features: PASS</div>\`;
                testResults.es6Features = 'PASS';
            } catch (e) {
                results += \`<div class="test-result fail">❌ ES6 Features: FAIL - \${e.message}</div>\`;
                testResults.es6Features = 'FAIL';
            }
            
            document.getElementById('environment-tests').innerHTML = results;
            logMessage('Environment tests completed', 'success');
        }
        
        function testCanvas() {
            logMessage('Testing canvas functionality...');
            try {
                const canvas = document.createElement('canvas');
                canvas.width = 200;
                canvas.height = 100;
                const ctx = canvas.getContext('2d');
                
                // Draw test pattern
                ctx.fillStyle = '#0f0';
                ctx.fillRect(10, 10, 50, 30);
                ctx.fillStyle = '#f00';
                ctx.fillRect(70, 10, 50, 30);
                
                // Add to page
                canvas.style.border = '1px solid #0f0';
                const resultsDiv = document.getElementById('test-results');
                resultsDiv.appendChild(canvas);
                
                logMessage('Canvas test: PASS - Test pattern drawn', 'success');
                testResults.canvasTest = 'PASS';
            } catch (e) {
                logMessage(\`Canvas test: FAIL - \${e.message}\`, 'error');
                testResults.canvasTest = 'FAIL';
            }
        }
        
        function testFileSystem() {
            logMessage('Testing file system access...');
            try {
                // Test localStorage
                localStorage.setItem('diagnostic-test', 'test-value');
                const retrieved = localStorage.getItem('diagnostic-test');
                
                if (retrieved === 'test-value') {
                    logMessage('File System (localStorage): PASS', 'success');
                    testResults.fileSystem = 'PASS';
                } else {
                    logMessage('File System (localStorage): FAIL - Value mismatch', 'error');
                    testResults.fileSystem = 'FAIL';
                }
                
                localStorage.removeItem('diagnostic-test');
            } catch (e) {
                logMessage(\`File System test: FAIL - \${e.message}\`, 'error');
                testResults.fileSystem = 'FAIL';
            }
        }
        
        function testLocalStorage() {
            logMessage('Testing local storage...');
            try {
                const testData = { points: {}, measurements: {} };
                localStorage.setItem('ceph-test', JSON.stringify(testData));
                const retrieved = JSON.parse(localStorage.getItem('ceph-test'));
                
                if (retrieved && retrieved.points) {
                    logMessage('Local Storage: PASS - Complex data stored/retrieved', 'success');
                    testResults.localStorage = 'PASS';
                } else {
                    logMessage('Local Storage: FAIL - Data corruption', 'error');
                    testResults.localStorage = 'FAIL';
                }
                
                localStorage.removeItem('ceph-test');
            } catch (e) {
                logMessage(\`Local Storage test: FAIL - \${e.message}\`, 'error');
                testResults.localStorage = 'FAIL';
            }
        }
        
        function showReport() {
            logMessage('Generating diagnostic report...');
            
            const report = {
                timestamp: new Date().toISOString(),
                userAgent: navigator.userAgent,
                platform: navigator.platform,
                windowLocation: window.location.href,
                testResults: testResults,
                errors: window.diagnosticErrors || []
            };
            
            const reportText = JSON.stringify(report, null, 2);
            
            // Create a text area with the report
            const reportDiv = document.createElement('div');
            reportDiv.innerHTML = \`
                <h3>Diagnostic Report</h3>
                <textarea style="width: 100%; height: 200px; background: #111; color: #0f0; font-family: monospace;">\${reportText}</textarea>
                <p>Copy this report and provide it for troubleshooting.</p>
            \`;
            
            document.getElementById('test-results').appendChild(reportDiv);
            logMessage('Diagnostic report generated', 'success');
        }
        
        // Global error handler
        window.addEventListener('error', (e) => {
            if (!window.diagnosticErrors) window.diagnosticErrors = [];
            window.diagnosticErrors.push({
                message: e.message,
                filename: e.filename,
                lineno: e.lineno,
                colno: e.colno
            });
            logMessage(\`Global Error: \${e.message} at \${e.filename}:\${e.lineno}\`, 'error');
        });
        
        // Initialize on load
        window.addEventListener('load', () => {
            logMessage('Window loaded, initializing diagnostic tests...', 'success');
            updateSystemInfo();
            runEnvironmentTests();
            logMessage('Diagnostic page ready. Run individual tests above.', 'success');
        });
        
        logMessage('Diagnostic script loaded', 'success');
    </script>
</body>
</html>
  `

  log('Loading diagnostic HTML content...')
  const dataURL = 'data:text/html;charset=utf-8,' + encodeURIComponent(diagnosticHTML)
  
  mainWindow.loadURL(dataURL)
    .then(() => {
      log('✅ Diagnostic content loaded successfully')
      mainWindow.show()
      // Always open DevTools in diagnostic mode
      mainWindow.webContents.openDevTools()
      
      // Show dialog with instructions
      setTimeout(() => {
        dialog.showMessageBox(mainWindow, {
          type: 'info',
          title: 'Diagnostic Mode Started',
          message: 'Diagnostic mode is running. This will help identify why the app shows blank pages.',
          detail: 'Look at the diagnostic window and run the tests. The Developer Console (F12) is open for additional debugging.'
        })
      }, 2000)
      
    })
    .catch(error => {
      log(\`❌ Failed to load diagnostic content: \${error.message}\`)
      
      // Show error dialog
      dialog.showErrorBox('Diagnostic Failed', \`Failed to load diagnostic content: \${error.message}\`)
    })

  // Enhanced error tracking
  mainWindow.webContents.on('did-fail-load', (event, errorCode, errorDescription, validatedURL, isMainFrame) => {
    log(\`❌ Page failed to load: \${errorCode} - \${errorDescription} - \${validatedURL}\`)
  })

  mainWindow.webContents.on('did-finish-load', () => {
    log('✅ Diagnostic page finished loading')
  })

  mainWindow.webContents.on('console-message', (event, level, message, line, sourceId) => {
    log(\`[Renderer \${level}]: \${message} at \${sourceId}:\${line}\`)
  })

  mainWindow.webContents.on('crashed', (event, killed) => {
    log(\`❌ Renderer process crashed. Killed: \${killed}\`)
  })

  mainWindow.on('closed', () => {
    // Write diagnostic log to file before closing
    const logPath = path.join(os.tmpdir(), 'cephalometric-diagnostic.log')
    try {
      fs.writeFileSync(logPath, diagnosticInfo.join('\\n'))
      console.log(\`Diagnostic log written to: \${logPath}\`)
    } catch (e) {
      console.error('Failed to write diagnostic log:', e.message)
    }
    
    mainWindow = null
  })
}

app.whenReady().then(() => {
  log('Electron app ready, creating diagnostic window...')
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