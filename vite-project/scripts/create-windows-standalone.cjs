#!/usr/bin/env node

const fs = require('fs');
const path = require('path');

console.log('🚀 Creating Windows standalone test...');

// Create standalone HTML file with everything embedded
const standaloneHTML = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Cephalometric Analyzer - Windows Standalone</title>
    <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { 
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            background: #0a0a0a; color: #ffffff; overflow: hidden; height: 100vh;
        }
        .app-container { display: flex; height: 100vh; }
        .sidebar { 
            width: 300px; background: #1a1a1a; border-right: 1px solid #333;
            padding: 20px; overflow-y: auto;
        }
        .main-content { flex: 1; display: flex; flex-direction: column; }
        .toolbar { 
            height: 60px; background: #1a1a1a; border-bottom: 1px solid #333;
            display: flex; align-items: center; padding: 0 20px; gap: 12px;
        }
        .canvas-container { 
            flex: 1; position: relative; background: #111; overflow: hidden;
            display: flex; align-items: center; justify-content: center;
        }
        .btn { 
            background: #3b82f6; color: white; border: none; padding: 8px 16px;
            border-radius: 6px; cursor: pointer; font-size: 14px; transition: background 0.2s;
        }
        .btn:hover { background: #2563eb; }
        .btn-success { background: #22c55e; }
        .btn-success:hover { background: #16a34a; }
        .status-card { 
            background: #222; border: 1px solid #333; border-radius: 8px;
            padding: 16px; margin-bottom: 16px;
        }
        .status-success { 
            background: rgba(34, 197, 94, 0.1); border-color: #22c55e; color: #22c55e;
        }
        .status-error { 
            background: rgba(239, 68, 68, 0.1); border-color: #ef4444; color: #ef4444;
        }
        .upload-area { 
            border: 2px dashed #555; border-radius: 8px; padding: 40px;
            text-align: center; min-width: 400px; cursor: pointer;
        }
        .upload-area:hover { border-color: #3b82f6; }
        .image-display { max-width: 100%; max-height: 100%; border: 1px solid #333; }
        .test-list { max-height: 300px; overflow-y: auto; }
        .test-item { 
            padding: 8px; margin-bottom: 4px; background: #333; border-radius: 4px;
            font-size: 14px; font-family: monospace;
        }
        #status-text { color: #22c55e; font-weight: 500; }
        h1 { color: #3b82f6; margin-bottom: 16px; }
        h2 { color: #e5e7eb; margin-bottom: 12px; font-size: 16px; }
    </style>
</head>
<body>
    <div class="app-container">
        <div class="sidebar">
            <h1>🏥 Cephalometric Analyzer</h1>
            
            <div class="status-card">
                <h2>Windows Compatibility Test</h2>
                <div id="test-results" class="test-list"></div>
                <button class="btn" onclick="runTests()" style="margin-top: 12px;">🔄 Run Tests</button>
            </div>
            
            <div class="status-card">
                <h2>Image Upload Test</h2>
                <button class="btn" onclick="uploadImage()">📁 Upload Image</button>
                <input type="file" id="file-input" accept="image/*" style="display: none;" onchange="handleFileSelect(event)">
                <div id="upload-status" style="margin-top: 8px; font-size: 12px;"></div>
            </div>
            
            <div class="status-card">
                <h2>System Information</h2>
                <div id="system-info" style="font-size: 12px; font-family: monospace;"></div>
            </div>
        </div>

        <div class="main-content">
            <div class="toolbar">
                <span style="font-weight: 600;">Windows Electron Test - v1.0.0</span>
                <div style="flex: 1;"></div>
                <span id="status-text">Initializing...</span>
            </div>

            <div class="canvas-container">
                <div id="image-container">
                    <div class="upload-area" id="upload-area" onclick="uploadImage()">
                        <h2>🖼️ Windows Electron Test</h2>
                        <p>This test verifies that the Cephalometric Analyzer works properly on Windows</p>
                        <br>
                        <p><strong>Click to upload an image to test functionality</strong></p>
                        <br>
                        <div style="font-size: 12px; color: #888;">
                            Supports: PNG, JPG, JPEG, GIF, TIF, TIFF
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </div>

    <script>
        console.log('=== CEPHALOMETRIC ANALYZER WINDOWS TEST ===');
        console.log('Version: 1.0.0');
        console.log('Platform:', navigator.platform);
        console.log('User Agent:', navigator.userAgent);
        
        let testResults = [];
        
        function addTestResult(test, status, details = '') {
            const result = {
                test: test,
                status: status,
                details: details,
                timestamp: new Date().toLocaleTimeString()
            };
            testResults.push(result);
            updateTestDisplay();
            console.log(\`Test: \${test} - \${status}\`, details);
        }
        
        function updateTestDisplay() {
            const container = document.getElementById('test-results');
            container.innerHTML = testResults.map(result => {
                const icon = result.status === 'PASS' ? '✅' : 
                           result.status === 'FAIL' ? '❌' : '⚠️';
                return \`<div class="test-item">\${icon} \${result.test}\${result.details ? ' - ' + result.details : ''}</div>\`;
            }).join('');
            
            // Update status
            const passed = testResults.filter(r => r.status === 'PASS').length;
            const total = testResults.length;
            document.getElementById('status-text').textContent = \`Tests: \${passed}/\${total} passed\`;
        }
        
        function runTests() {
            testResults = [];
            addTestResult('DOM Ready', 'PASS', 'Document loaded successfully');
            
            // Test 1: Basic DOM manipulation
            try {
                const testElement = document.createElement('div');
                testElement.textContent = 'test';
                addTestResult('DOM Manipulation', 'PASS');
            } catch (e) {
                addTestResult('DOM Manipulation', 'FAIL', e.message);
            }
            
            // Test 2: Event listeners
            try {
                const testBtn = document.createElement('button');
                testBtn.addEventListener('click', () => {});
                addTestResult('Event Listeners', 'PASS');
            } catch (e) {
                addTestResult('Event Listeners', 'FAIL', e.message);
            }
            
            // Test 3: File API
            try {
                const fileInput = document.getElementById('file-input');
                if (fileInput && 'files' in fileInput) {
                    addTestResult('File API', 'PASS');
                } else {
                    addTestResult('File API', 'WARN', 'Limited support');
                }
            } catch (e) {
                addTestResult('File API', 'FAIL', e.message);
            }
            
            // Test 4: Canvas API
            try {
                const canvas = document.createElement('canvas');
                const ctx = canvas.getContext('2d');
                if (ctx) {
                    addTestResult('Canvas API', 'PASS');
                } else {
                    addTestResult('Canvas API', 'FAIL', 'No 2D context');
                }
            } catch (e) {
                addTestResult('Canvas API', 'FAIL', e.message);
            }
            
            // Test 5: Local Storage
            try {
                localStorage.setItem('test', 'value');
                localStorage.removeItem('test');
                addTestResult('Local Storage', 'PASS');
            } catch (e) {
                addTestResult('Local Storage', 'FAIL', e.message);
            }
            
            // Test 6: Image loading
            try {
                const img = new Image();
                img.onload = () => addTestResult('Image Constructor', 'PASS');
                img.onerror = () => addTestResult('Image Constructor', 'FAIL');
                // Use a small data URL to test
                img.src = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
            } catch (e) {
                addTestResult('Image Constructor', 'FAIL', e.message);
            }
            
            // Update system info
            updateSystemInfo();
        }
        
        function updateSystemInfo() {
            const info = [
                \`Platform: \${navigator.platform}\`,
                \`Language: \${navigator.language}\`,
                \`Cookies: \${navigator.cookieEnabled ? 'Yes' : 'No'}\`,
                \`Online: \${navigator.onLine ? 'Yes' : 'No'}\`,
                \`Screen: \${screen.width}x\${screen.height}\`,
                \`Window: \${window.innerWidth}x\${window.innerHeight}\`,
                \`User Agent: \${navigator.userAgent.substring(0, 50)}...\`
            ];
            document.getElementById('system-info').innerHTML = info.join('<br>');
        }
        
        function uploadImage() {
            console.log('Upload image clicked');
            document.getElementById('file-input').click();
        }
        
        function handleFileSelect(event) {
            const file = event.target.files[0];
            if (!file) return;
            
            console.log('File selected:', file.name, file.type, file.size);
            document.getElementById('upload-status').textContent = \`Selected: \${file.name} (\${(file.size/1024).toFixed(1)} KB)\`;
            
            addTestResult('File Selection', 'PASS', \`\${file.name} (\${file.type})\`);
            
            const reader = new FileReader();
            reader.onload = function(e) {
                console.log('File loaded successfully');
                addTestResult('File Reading', 'PASS', 'FileReader API working');
                
                const img = document.createElement('img');
                img.src = e.target.result;
                img.className = 'image-display';
                img.onload = function() {
                    console.log('Image rendered:', img.width, 'x', img.height);
                    addTestResult('Image Display', 'PASS', \`\${img.width}x\${img.height}px\`);
                    
                    const container = document.getElementById('image-container');
                    container.innerHTML = '';
                    container.appendChild(img);
                    
                    document.getElementById('status-text').textContent = \`Image loaded: \${file.name}\`;
                };
                img.onerror = function() {
                    addTestResult('Image Display', 'FAIL', 'Could not render image');
                };
            };
            reader.onerror = function() {
                addTestResult('File Reading', 'FAIL', 'FileReader error');
            };
            reader.readAsDataURL(file);
        }
        
        // Auto-run tests when page loads
        document.addEventListener('DOMContentLoaded', function() {
            console.log('DOM Content Loaded');
            setTimeout(() => {
                runTests();
                document.getElementById('status-text').textContent = 'Ready for testing';
            }, 500);
        });
        
        // Error handling
        window.addEventListener('error', function(e) {
            console.error('Global error:', e.message, 'at', e.filename + ':' + e.lineno);
            addTestResult('JavaScript Error', 'FAIL', e.message);
        });
        
        window.addEventListener('unhandledrejection', function(e) {
            console.error('Unhandled promise rejection:', e.reason);
            addTestResult('Promise Rejection', 'FAIL', e.reason.toString());
        });
        
        // Drag and drop support
        document.addEventListener('dragover', function(e) {
            e.preventDefault();
            document.getElementById('upload-area').style.borderColor = '#3b82f6';
        });
        
        document.addEventListener('dragleave', function(e) {
            document.getElementById('upload-area').style.borderColor = '#555';
        });
        
        document.addEventListener('drop', function(e) {
            e.preventDefault();
            document.getElementById('upload-area').style.borderColor = '#555';
            const files = e.dataTransfer.files;
            if (files.length > 0) {
                document.getElementById('file-input').files = files;
                handleFileSelect({ target: { files: files } });
            }
        });
        
        console.log('Windows Test Script Loaded Successfully');
    </script>
</body>
</html>`;

// Write standalone file
fs.writeFileSync('windows-standalone.html', standaloneHTML);

console.log('✅ Created windows-standalone.html');
console.log('📋 This file can be opened directly in any browser for testing');
console.log('📋 Or used with Electron for Windows compatibility testing');

// Also create a minimal Electron test
const minimalElectron = `const { app, BrowserWindow } = require('electron');
const path = require('path');

function createWindow() {
  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: false
    }
  });

  // Load the standalone HTML file
  const htmlPath = path.join(__dirname, 'windows-standalone.html');
  win.loadFile(htmlPath);
  
  // Open DevTools for debugging
  win.webContents.openDevTools();
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});`;

fs.writeFileSync('electron-standalone.js', minimalElectron);
console.log('✅ Created electron-standalone.js');
console.log('📋 Run with: npx electron electron-standalone.js');

console.log('\n🎯 Windows Testing Instructions:');
console.log('1. Copy windows-standalone.html to Windows machine');
console.log('2. Option A: Open directly in Chrome/Edge browser');
console.log('3. Option B: Install Electron and run: npx electron electron-standalone.js');
console.log('4. The page will auto-test Windows compatibility');
console.log('5. Try uploading an image to verify full functionality');