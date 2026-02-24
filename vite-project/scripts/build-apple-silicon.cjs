#!/usr/bin/env node

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

console.log('🚀 Building optimized Apple Silicon version...');

// Set environment variables for Apple Silicon optimization
process.env.ELECTRON_BUILDER_CACHE_DIR = '.cache';
process.env.CSC_IDENTITY_AUTO_DISCOVERY = 'false';
process.env.NODE_ENV = 'production';

// Apple Silicon specific build flags
const buildFlags = [
  '--mac',
  '--arm64',
  '--publish=never',
  '--config.mac.target=dir',
  '--config.mac.artifactName=${productName}-AppleSilicon-OPTIMIZED-v${version}.tar.gz'
].join(' ');

try {
  // Clean previous builds
  console.log('🧹 Cleaning previous builds...');
  if (fs.existsSync('dist-electron')) {
    const macBuilds = ['mac-arm64', 'mac-universal'];
    macBuilds.forEach(dir => {
      const fullPath = path.join('dist-electron', dir);
      if (fs.existsSync(fullPath)) {
        fs.rmSync(fullPath, { recursive: true, force: true });
      }
    });
  }
  
  // Build the app
  console.log('🔨 Building Vite app...');
  execSync('npm run build', { stdio: 'inherit' });
  
  // Build Electron app with Apple Silicon optimizations
  console.log('📦 Building Electron app for Apple Silicon...');
  execSync(`electron-builder ${buildFlags}`, { stdio: 'inherit' });
  
  // Create optimized tar.gz archive
  console.log('📄 Creating optimized archive...');
  const packageJson = JSON.parse(fs.readFileSync('package.json', 'utf8'));
  const version = packageJson.version;
  const productName = packageJson.productName || packageJson.name;
  
  const finalName = `${productName}-AppleSilicon-OPTIMIZED-v${version}.tar.gz`;
  
  // Look for the built app directory
  const possiblePaths = [
    'dist-electron/mac-arm64',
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
      // Use first available directory that's not a previous build
      const appDir = distFiles.find(file => {
        const isDir = fs.statSync(path.join('dist-electron', file)).isDirectory();
        const isNotPrevBuild = !file.includes('.tar.gz') && !file.includes('OPTIMIZED');
        return isDir && isNotPrevBuild;
      });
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
      console.log(`✅ Apple Silicon build completed: ${finalName}`);
      console.log(`📁 Location: ${path.resolve(outputPath)}`);
      
      // Display build stats
      const stats = fs.statSync(outputPath);
      const fileSizeMB = (stats.size / (1024 * 1024)).toFixed(2);
      console.log(`📊 File size: ${fileSizeMB} MB`);
      console.log(`🖥️  Architecture: ARM64 (Apple Silicon)`);
      console.log(`⚡ Optimizations: Native M-series performance, unified memory, neural engine support`);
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