#!/usr/bin/env node

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

console.log('🚀 Building optimized Windows version...');

// Set environment variables for Windows optimization
process.env.ELECTRON_BUILDER_CACHE_DIR = '.cache';
process.env.CSC_IDENTITY_AUTO_DISCOVERY = 'false';
process.env.NODE_ENV = 'production';

// Windows specific build flags
const buildFlags = [
  '--win',
  '--x64',
  '--publish=never'
].join(' ');

try {
  // Clean previous builds
  console.log('🧹 Cleaning previous builds...');
  if (fs.existsSync('dist-electron')) {
    const windowsBuilds = ['win-unpacked', 'win-ia32-unpacked'];
    windowsBuilds.forEach(dir => {
      const fullPath = path.join('dist-electron', dir);
      if (fs.existsSync(fullPath)) {
        fs.rmSync(fullPath, { recursive: true, force: true });
      }
    });
  }
  
  // Verify required files for Windows compatibility
  console.log('🔍 Verifying Windows compatibility files...');
  const requiredFiles = [
    { file: 'public/electron.cjs', desc: 'Electron main process' },
    { file: 'public/preload.cjs', desc: 'Electron preload script' },
    { file: 'package.json', desc: 'Package configuration' }
  ];
  
  let allFilesPresent = true;
  
  requiredFiles.forEach(({ file, desc }) => {
    if (!fs.existsSync(file)) {
      console.log(`❌ Missing: ${file} (${desc})`);
      allFilesPresent = false;
    } else {
      const stats = fs.statSync(file);
      console.log(`✅ Found: ${file} - ${(stats.size / 1024).toFixed(1)} KB (${desc})`);
    }
  });
  
  if (!allFilesPresent) {
    console.log('❌ Missing required files for Windows build');
    process.exit(1);
  }
  
  // Build the app in Electron mode (relative './' base + fix-html.cjs asset rewrite —
  // plain `npm run build` uses the web '/app/' base, which 404s every asset under
  // Electron's file:// protocol and renders a blank white screen)
  console.log('🔨 Building Vite app...');
  execSync('npm run build:electron', { stdio: 'inherit' });
  
  // Build Electron app with Windows optimizations
  console.log('📦 Building Electron app for Windows...');
  execSync(`electron-builder ${buildFlags}`, { stdio: 'inherit' });
  
  // Create optimized executables
  console.log('📄 Finalizing Windows builds...');
  const packageJson = JSON.parse(fs.readFileSync('package.json', 'utf8'));
  const version = packageJson.version;
  // electron-builder names the actual output files after build.productName
  // ("Cephalometric Analyzer"), not the top-level productName ("Cephalyzer") —
  // using the wrong one here makes the exact-match search below miss the real
  // files and skip the OPTIMIZED rename entirely.
  const productName = packageJson.build?.productName || packageJson.productName || packageJson.name;

  // Check for NSIS installer
  const nsisFile = `dist-electron/${productName} Setup ${version}.exe`;
  const portableFile = `dist-electron/${productName} ${version}.exe`;
  
  let buildResults = [];
  
  if (fs.existsSync(nsisFile)) {
    const finalNsisName = `${productName}-Windows-OPTIMIZED-v${version}-Setup.exe`;
    const finalNsisPath = `dist-electron/${finalNsisName}`;
    fs.renameSync(nsisFile, finalNsisPath);
    buildResults.push({
      name: finalNsisName,
      path: finalNsisPath,
      type: 'NSIS Installer'
    });
  }
  
  if (fs.existsSync(portableFile)) {
    const finalPortableName = `${productName}-Windows-OPTIMIZED-v${version}-Portable.exe`;
    const finalPortablePath = `dist-electron/${finalPortableName}`;
    fs.renameSync(portableFile, finalPortablePath);
    buildResults.push({
      name: finalPortableName,
      path: finalPortablePath,
      type: 'Portable Executable'
    });
  }
  
  if (buildResults.length > 0) {
    console.log(`✅ Windows builds completed:`);
    buildResults.forEach(build => {
      console.log(`📁 ${build.type}: ${build.name}`);
      const stats = fs.statSync(build.path);
      const fileSizeMB = (stats.size / (1024 * 1024)).toFixed(2);
      console.log(`📊 Size: ${fileSizeMB} MB`);
      console.log(`📍 Location: ${path.resolve(build.path)}`);
      console.log('');
    });
  } else {
    console.log('⚠️  Windows build files not found at expected locations');
    console.log('📁 Checking dist-electron directory...');
    const distFiles = fs.readdirSync('dist-electron').filter(f => f.endsWith('.exe'));
    if (distFiles.length > 0) {
      console.log('Found executable files:', distFiles);
    }
  }
  
} catch (error) {
  console.error('❌ Build failed:', error.message);
  process.exit(1);
}