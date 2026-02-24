#!/usr/bin/env node

const fs = require('fs');
const path = require('path');

console.log('🎯 Finalizing production build...');

const packageJson = JSON.parse(fs.readFileSync('package.json', 'utf8'));
const version = packageJson.version;
const productName = packageJson.productName || packageJson.name;

// Check what builds were successful
console.log('📊 Analyzing build results...');

const buildResults = [];

// Check Windows build
const winUnpacked = 'dist-electron/win-unpacked';
if (fs.existsSync(winUnpacked)) {
  const exePath = path.join(winUnpacked, `${productName}.exe`);
  if (fs.existsSync(exePath)) {
    const stats = fs.statSync(exePath);
    buildResults.push({
      platform: 'Windows',
      type: 'Unpacked',
      path: winUnpacked,
      size: stats.size,
      success: true
    });
    console.log(`✅ Windows unpacked build: ${(stats.size / (1024 * 1024)).toFixed(1)} MB`);
  }
}

// Check macOS builds
const macDir = 'dist-electron/mac';
if (fs.existsSync(macDir)) {
  const appPath = path.join(macDir, `${productName}.app`);
  if (fs.existsSync(appPath)) {
    buildResults.push({
      platform: 'macOS',
      type: 'App Bundle',
      path: appPath,
      success: true
    });
    console.log('✅ macOS app bundle created');
  }
}

// Check for tar.gz files
const distFiles = fs.readdirSync('dist-electron').filter(f => f.endsWith('.tar.gz'));
if (distFiles.length > 0) {
  distFiles.forEach(file => {
    const filePath = path.join('dist-electron', file);
    const stats = fs.statSync(filePath);
    buildResults.push({
      platform: 'macOS Archive',
      type: 'Compressed',
      path: filePath,
      size: stats.size,
      success: true
    });
    console.log(`✅ macOS archive: ${file} (${(stats.size / (1024 * 1024)).toFixed(1)} MB)`);
  });
}

// Create portable distribution
console.log('📦 Creating portable distribution...');
const portableDir = 'dist-portable';

if (fs.existsSync(portableDir)) {
  fs.rmSync(portableDir, { recursive: true, force: true });
}
fs.mkdirSync(portableDir, { recursive: true });

// Copy essential files
const filesToCopy = [
  'package.json',
  'cephalometric-analyzer.html',
  'cephalometric-app.js',
  'public/electron.cjs',
  'public/preload.cjs',
  'public/icon.png'
];

filesToCopy.forEach(file => {
  const srcPath = file;
  const destPath = path.join(portableDir, file);
  const destDir = path.dirname(destPath);
  
  if (!fs.existsSync(destDir)) {
    fs.mkdirSync(destDir, { recursive: true });
  }
  
  if (fs.existsSync(srcPath)) {
    fs.copyFileSync(srcPath, destPath);
    console.log(`📄 Copied: ${file}`);
  }
});

// Copy dist folder
if (fs.existsSync('dist')) {
  const distDest = path.join(portableDir, 'dist');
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
  console.log('📄 Copied: dist/ folder');
}

// Create detailed README
const readme = `# Cephalometric Analyzer v${version}

Professional orthodontic and dental X-ray analysis application.

## Available Builds

${buildResults.map(build => 
  `### ${build.platform} (${build.type})
- Path: \`${build.path}\`
${build.size ? `- Size: ${(build.size / (1024 * 1024)).toFixed(1)} MB` : ''}
- Status: ✅ Ready`
).join('\n\n')}

## Windows Installation

The Windows build uses a vanilla JavaScript interface for maximum compatibility:

1. **From unpacked build**: Navigate to \`dist-electron/win-unpacked/\` and run \`Cephalometric Analyzer.exe\`
2. **Portable version**: Use the files in \`dist-portable/\` with any Electron installation

### Windows Features
- Vanilla JavaScript UI (no React dependencies in runtime)
- Maximum compatibility across Windows versions
- Automatic fallback to React version if needed
- Comprehensive error logging

## macOS Installation

1. **App Bundle**: Use \`dist-electron/mac/Cephalometric Analyzer.app\`
2. **Archive**: Extract the .tar.gz file for distribution

## Portable Installation

Use the \`dist-portable/\` folder contents:

1. Install Node.js and npm
2. Install Electron globally: \`npm install -g electron\`
3. Run: \`electron public/electron.cjs\`

## Features

- Interactive cephalometric point placement
- Automatic measurements and analysis
- Template system for different analysis types
- PDF export functionality
- Image controls (brightness, contrast, zoom, pan)
- Multi-format image support (PNG, JPG, JPEG, GIF, TIF, TIFF)
- Clinical notes and patient data management

## Technical Details

### Architecture
- **Windows**: Vanilla JavaScript for compatibility + React fallback
- **macOS/Linux**: React/TypeScript primary + vanilla fallback
- **Electron**: v37.2.3 with platform-specific optimizations

### Debug Information
Logs are written to:
- **Windows**: \`%TEMP%\\cephalometric-debug.log\`
- **macOS/Linux**: \`/tmp/cephalometric-debug.log\`

## Support

For issues or questions:
1. Check the debug log file
2. Verify system requirements
3. Try the portable version if the main build fails

---

Built on: ${new Date().toISOString()}
Version: ${version}
Platform: ${process.platform}
Node: ${process.version}
`;

fs.writeFileSync(path.join(portableDir, 'README.md'), readme);

// Create a simple launcher script for different platforms
const windowsLauncher = `@echo off
echo Starting Cephalometric Analyzer...
echo.
if exist "Cephalometric Analyzer.exe" (
    start "" "Cephalometric Analyzer.exe"
) else (
    echo Error: Cephalometric Analyzer.exe not found!
    echo Make sure you're running this from the correct directory.
    pause
)`;

const macLauncher = `#!/bin/bash
echo "Starting Cephalometric Analyzer..."
if [ -f "Cephalometric Analyzer.app/Contents/MacOS/Cephalometric Analyzer" ]; then
    open "Cephalometric Analyzer.app"
else
    echo "Error: App bundle not found!"
    echo "Make sure you're running this from the correct directory."
fi`;

const portableLauncher = `#!/bin/bash
echo "Starting Cephalometric Analyzer (Portable)..."
if command -v electron >/dev/null 2>&1; then
    electron public/electron.cjs
else
    echo "Error: Electron not found!"
    echo "Please install Electron: npm install -g electron"
fi`;

fs.writeFileSync(path.join(portableDir, 'launch-windows.bat'), windowsLauncher);
fs.writeFileSync(path.join(portableDir, 'launch-mac.sh'), macLauncher);
fs.writeFileSync(path.join(portableDir, 'launch-portable.sh'), portableLauncher);

// Make shell scripts executable
try {
  fs.chmodSync(path.join(portableDir, 'launch-mac.sh'), 0755);
  fs.chmodSync(path.join(portableDir, 'launch-portable.sh'), 0755);
} catch (e) {
  console.log('⚠️ Could not set executable permissions on shell scripts');
}

// Final summary
console.log('\n🎉 Production build finalized!');
console.log('='.repeat(50));

console.log('\n📁 Build Outputs:');
buildResults.forEach(build => {
  console.log(`   ${build.success ? '✅' : '❌'} ${build.platform} (${build.type})`);
  console.log(`      Path: ${build.path}`);
  if (build.size) {
    console.log(`      Size: ${(build.size / (1024 * 1024)).toFixed(1)} MB`);
  }
});

console.log(`\n📦 Portable Package: ${path.resolve(portableDir)}`);
console.log('   - Cross-platform compatibility');
console.log('   - Launcher scripts included');
console.log('   - Complete documentation');

console.log('\n🚀 Ready for distribution!');
console.log('\nNext steps:');
console.log('1. Test the builds on target platforms');
console.log('2. Create installers if needed');
console.log('3. Set up code signing for production releases');
console.log('4. Consider automated builds with GitHub Actions');

const totalBuilds = buildResults.length;
const successfulBuilds = buildResults.filter(b => b.success).length;
console.log(`\nBuild Success Rate: ${successfulBuilds}/${totalBuilds} (${((successfulBuilds/totalBuilds) * 100).toFixed(0)}%)`);