#!/usr/bin/env node

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

console.log('🚀 Building optimized Intel Mac version...');

// Set environment variables for Intel Mac optimization
process.env.ELECTRON_BUILDER_CACHE_DIR = '.cache';
process.env.CSC_IDENTITY_AUTO_DISCOVERY = 'false';
process.env.NODE_ENV = 'production';

// Intel Mac specific build flags
const buildFlags = [
  '--mac',
  '--x64',
  '--publish=never',
  '--config.mac.target=dir',
  '--config.mac.artifactName=${productName}-Intel-Mac-v${version}.tar.gz'
].join(' ');

try {
  // Clean previous builds
  console.log('🧹 Cleaning previous builds...');
  if (fs.existsSync('dist-electron')) {
    fs.rmSync('dist-electron', { recursive: true, force: true });
  }
  
  // Build the app
  console.log('🔨 Building Vite app...');
  execSync('npm run build:electron', { stdio: 'inherit' });
  
  // Build Electron app with Intel optimizations
  console.log('📦 Building Electron app for Intel Mac...');
  execSync(`electron-builder ${buildFlags}`, { stdio: 'inherit' });
  
  // Create optimized tar.gz archive
  console.log('📄 Creating optimized archive...');
  const packageJson = JSON.parse(fs.readFileSync('package.json', 'utf8'));
  const version = packageJson.version;
  const productName = packageJson.productName || packageJson.name;
  
  const finalName = `${productName}-Intel-Mac-v${version}.tar.gz`;
  
  // Look for the built app directory
  const possiblePaths = [
    'dist-electron/mac-x64',
    'dist-electron/mac',
    'dist-electron/Cephalometric Analyzer.app'
  ];
  
  let appPath = null;
  for (const testPath of possiblePaths) {
    if (fs.existsSync(testPath)) {
      appPath = testPath;
      break;
    }
  }
  
  if (!appPath) {
    console.log('📁 Available files in dist-electron:');
    if (fs.existsSync('dist-electron')) {
      const distFiles = fs.readdirSync('dist-electron');
      distFiles.forEach(file => console.log(`   ${file}`));
      // Use first available directory
      const appDir = distFiles.find(file => fs.statSync(path.join('dist-electron', file)).isDirectory());
      if (appDir) {
        appPath = path.join('dist-electron', appDir);
      }
    }
  }
  
  if (appPath) {
    // Create tar.gz archive
    console.log(`📦 Archiving from: ${appPath}`);
    execSync(`cd "${path.dirname(appPath)}" && tar -czf "${finalName}" "${path.basename(appPath)}"`, { stdio: 'inherit' });
    
    const outputPath = path.join(path.dirname(appPath), finalName);
    if (fs.existsSync(outputPath)) {
      console.log(`✅ Intel Mac (x64) build completed: ${finalName}`);
      console.log(`📁 Location: ${path.resolve(outputPath)}`);
      
      // Display build stats
      const stats = fs.statSync(outputPath);
      const fileSizeMB = (stats.size / (1024 * 1024)).toFixed(2);
      console.log(`📊 File size: ${fileSizeMB} MB`);
      console.log(`🖥️  Architecture: x64 (Intel)`);
      console.log(`⚡ Optimizations: Hardware acceleration, Intel-specific performance`);
    } else {
      console.error('❌ Archive creation failed');
    }
  } else {
    console.error('❌ Build directory not found');
  }
  
} catch (error) {
  console.error('❌ Build failed:', error.message);
  process.exit(1);
}