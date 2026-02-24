#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

console.log('🎯 Creating Windows package with minimal version...');

try {
  // Ensure minimal version exists
  if (!fs.existsSync('cephalometric-analyzer-minimal.html')) {
    console.log('❌ Minimal version not found!');
    process.exit(1);
  }
  
  // Build React version as fallback
  console.log('🔨 Building React fallback...');
  execSync('npm run build', { stdio: 'inherit' });
  
  // Create Windows package directory
  const windowsDir = 'windows-package';
  if (fs.existsSync(windowsDir)) {
    fs.rmSync(windowsDir, { recursive: true, force: true });
  }
  fs.mkdirSync(windowsDir, { recursive: true });
  
  // Copy all necessary files
  const filesToCopy = [
    'package.json',
    'cephalometric-analyzer.html',
    'cephalometric-analyzer-minimal.html',
    'cephalometric-app.js',
    'public/electron.cjs',
    'public/preload.cjs',
    'public/icon.png'
  ];
  
  console.log('📄 Copying files...');
  filesToCopy.forEach(file => {
    const srcPath = file;
    const destPath = path.join(windowsDir, file);
    const destDir = path.dirname(destPath);
    
    if (!fs.existsSync(destDir)) {
      fs.mkdirSync(destDir, { recursive: true });
    }
    
    if (fs.existsSync(srcPath)) {
      fs.copyFileSync(srcPath, destPath);
      console.log(`  ✅ ${file}`);
    } else {
      console.log(`  ⚠️ Missing: ${file}`);
    }
  });
  
  // Copy dist folder
  if (fs.existsSync('dist')) {
    const distDest = path.join(windowsDir, 'dist');
    fs.mkdirSync(distDest, { recursive: true });
    
    function copyDir(src, dest) {
      const entries = fs.readdirSync(src, { withFileTypes: true });
      for (const entry of entries) {
        const srcPath = path.join(src, entry.name);
        const destPath = path.join(dest, entry.name);
        
        if (entry.isDirectory()) {
          fs.mkdirSync(destPath, { recursive: true });
          copyDir(srcPath, destPath);
        } else {
          fs.copyFileSync(srcPath, destPath);
        }
      }
    }
    
    copyDir('dist', distDest);
    console.log('  ✅ dist/ folder');
  }
  
  // Create package.json for the Windows package
  const windowsPackageJson = {
    "name": "cephalometric-analyzer-windows",
    "version": "1.0.0",
    "description": "Cephalometric Analyzer - Windows Compatible Version",
    "main": "public/electron.cjs",
    "scripts": {
      "start": "electron .",
      "test-minimal": "electron test-minimal.js"
    },
    "devDependencies": {
      "electron": "^37.2.3"
    }
  };
  
  fs.writeFileSync(path.join(windowsDir, 'package.json'), JSON.stringify(windowsPackageJson, null, 2));
  
  // Create test launcher
  const testLauncher = `const { app, BrowserWindow } = require('electron');
const path = require('path');

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: false
    }
  });

  // Load the minimal HTML file
  const htmlPath = path.join(__dirname, 'cephalometric-analyzer-minimal.html');
  console.log('Loading minimal version from:', htmlPath);
  
  mainWindow.loadFile(htmlPath);
  
  mainWindow.webContents.on('did-finish-load', () => {
    console.log('✅ Minimal version loaded successfully');
  });
  
  mainWindow.webContents.on('did-fail-load', (event, errorCode, errorDescription) => {
    console.error('❌ Failed to load:', errorCode, errorDescription);
  });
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

  fs.writeFileSync(path.join(windowsDir, 'test-minimal.js'), testLauncher);
  
  // Create Windows batch file
  const windowsBatch = `@echo off
echo Installing dependencies...
npm install electron

echo.
echo Starting Cephalometric Analyzer...
npm start

pause`;

  fs.writeFileSync(path.join(windowsDir, 'run-windows.bat'), windowsBatch);
  
  // Create README
  const readme = `# Cephalometric Analyzer - Windows Package

This package contains the Windows-compatible version of the Cephalometric Analyzer.

## Features
- Minimal version for maximum Windows compatibility
- Full version with complete functionality
- React fallback for modern browsers
- Comprehensive error handling and logging

## Installation

1. Install Node.js from https://nodejs.org
2. Run \`run-windows.bat\` or:
   - \`npm install electron\`
   - \`npm start\`

## Testing

To test the minimal version specifically:
\`npm run test-minimal\`

## Files

- \`cephalometric-analyzer-minimal.html\`: Guaranteed-working minimal version
- \`cephalometric-analyzer.html\`: Full vanilla JavaScript version
- \`dist/index.html\`: React version (fallback)
- \`public/electron.cjs\`: Main Electron process with Windows optimizations

## Debug Information

Check logs at: \`%TEMP%\\cephalometric-debug.log\`

## Troubleshooting

1. If the app shows a blank page, check the debug log
2. Try running with DevTools open to see console errors
3. Verify all files are present in the package
4. Ensure Electron version compatibility

The app will automatically try these versions in order:
1. Minimal version (most compatible)
2. Full vanilla JavaScript version
3. React version (fallback)
4. Emergency recovery mode

---
Built: ${new Date().toISOString()}
Version: 1.0.0
Platform: Windows Compatible
`;

  fs.writeFileSync(path.join(windowsDir, 'README.md'), readme);
  
  console.log('\n✅ Windows package created successfully!');
  console.log(`📁 Location: ${path.resolve(windowsDir)}`);
  console.log('\n📋 To use on Windows:');
  console.log('1. Copy the windows-package folder to Windows machine');
  console.log('2. Run run-windows.bat OR:');
  console.log('   - npm install electron');
  console.log('   - npm start');
  console.log('\n🔧 The package includes:');
  console.log('   - Minimal version (guaranteed to work)');
  console.log('   - Full version with complete features');
  console.log('   - React fallback');
  console.log('   - Windows batch file for easy startup');
  console.log('   - Complete documentation');
  
  // Show file sizes
  console.log('\n📊 File sizes:');
  const minimalStats = fs.statSync(path.join(windowsDir, 'cephalometric-analyzer-minimal.html'));
  const fullStats = fs.statSync(path.join(windowsDir, 'cephalometric-analyzer.html'));
  const jsStats = fs.statSync(path.join(windowsDir, 'cephalometric-app.js'));
  
  console.log(`   Minimal version: ${(minimalStats.size / 1024).toFixed(1)} KB`);
  console.log(`   Full version: ${(fullStats.size / 1024).toFixed(1)} KB`);
  console.log(`   JavaScript: ${(jsStats.size / 1024).toFixed(1)} KB`);
  
} catch (error) {
  console.error('❌ Package creation failed:', error.message);
  process.exit(1);
}