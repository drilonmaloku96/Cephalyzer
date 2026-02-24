#!/usr/bin/env node

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

console.log('🚀 Building Cephalometric Analyzer for production...');

// Set environment variables for production
process.env.NODE_ENV = 'production';
process.env.ELECTRON_BUILDER_CACHE_DIR = '.cache';
process.env.CSC_IDENTITY_AUTO_DISCOVERY = 'false';

try {
  // Clean previous builds
  console.log('🧹 Cleaning previous builds...');
  if (fs.existsSync('dist-electron')) {
    fs.rmSync('dist-electron', { recursive: true, force: true });
  }
  
  // Verify all required files
  console.log('🔍 Verifying production files...');
  const requiredFiles = [
    { file: 'cephalometric-analyzer.html', desc: 'Windows-compatible UI', critical: true },
    { file: 'cephalometric-app.js', desc: 'Windows-compatible logic', critical: true },
    { file: 'public/electron.cjs', desc: 'Electron main process', critical: true },
    { file: 'public/preload.cjs', desc: 'Electron preload script', critical: true },
    { file: 'public/icon.png', desc: 'Application icon', critical: false },
    { file: 'package.json', desc: 'Package configuration', critical: true }
  ];
  
  let critical_missing = false;
  
  requiredFiles.forEach(({ file, desc, critical }) => {
    if (!fs.existsSync(file)) {
      console.log(`${critical ? '❌' : '⚠️'} Missing: ${file} (${desc}) ${critical ? '- CRITICAL' : '- Optional'}`);
      if (critical) critical_missing = true;
    } else {
      const stats = fs.statSync(file);
      console.log(`✅ Found: ${file} - ${(stats.size / 1024).toFixed(1)} KB (${desc})`);
    }
  });
  
  if (critical_missing) {
    console.log('❌ Critical files missing - cannot proceed with build');
    process.exit(1);
  }
  
  // Build React/Vite version (fallback)
  console.log('🔨 Building React/Vite fallback...');
  execSync('npm run build', { stdio: 'inherit' });
  
  // Verify dist folder was created
  if (!fs.existsSync('dist')) {
    console.log('❌ Vite build failed - dist folder not created');
    process.exit(1);
  }
  
  console.log('✅ React build completed successfully');
  
  // Create production package info
  const packageJson = JSON.parse(fs.readFileSync('package.json', 'utf8'));
  console.log(`📦 Building ${packageJson.productName} v${packageJson.version}`);
  
  // Platform-specific builds
  const platforms = [
    { name: 'Windows', flag: '--win --x64', ext: '.exe' },
    { name: 'macOS Intel', flag: '--mac --x64', ext: '.tar.gz' },
    { name: 'macOS Apple Silicon', flag: '--mac --arm64', ext: '.tar.gz' }
  ];
  
  console.log('🏗️ Available build platforms:');
  platforms.forEach((platform, index) => {
    console.log(`  ${index + 1}. ${platform.name} (${platform.flag})`);
  });
  
  // Try to build all platforms that are possible
  const buildResults = [];
  
  for (const platform of platforms) {
    try {
      console.log(`\n🔨 Building ${platform.name}...`);
      execSync(`electron-builder ${platform.flag} --publish=never`, { stdio: 'inherit' });
      
      // Look for generated files
      const distFiles = fs.readdirSync('dist-electron', { withFileTypes: true })
        .filter(dirent => dirent.isFile())
        .map(dirent => dirent.name)
        .filter(name => name.includes(platform.name.replace(' ', '')) || name.endsWith(platform.ext));
      
      if (distFiles.length > 0) {
        buildResults.push({
          platform: platform.name,
          files: distFiles,
          success: true
        });
        console.log(`✅ ${platform.name} build completed`);
      } else {
        buildResults.push({
          platform: platform.name,
          files: [],
          success: false,
          error: 'No output files found'
        });
        console.log(`⚠️ ${platform.name} build completed but no files found`);
      }
      
    } catch (error) {
      buildResults.push({
        platform: platform.name,
        files: [],
        success: false,
        error: error.message
      });
      console.log(`❌ ${platform.name} build failed: ${error.message}`);
      
      // For Windows on Linux without Wine, this is expected
      if (platform.name === 'Windows' && error.message.includes('wine')) {
        console.log('ℹ️ Windows build requires Wine on Linux - this is expected');
      }
    }
  }
  
  // Summary
  console.log('\n📊 Build Summary:');
  console.log('='.repeat(50));
  
  const successful = buildResults.filter(r => r.success);
  const failed = buildResults.filter(r => !r.success);
  
  if (successful.length > 0) {
    console.log('✅ Successful builds:');
    successful.forEach(result => {
      console.log(`   ${result.platform}:`);
      result.files.forEach(file => {
        const filePath = path.join('dist-electron', file);
        const stats = fs.existsSync(filePath) ? fs.statSync(filePath) : { size: 0 };
        console.log(`     - ${file} (${(stats.size / (1024 * 1024)).toFixed(1)} MB)`);
      });
    });
  }
  
  if (failed.length > 0) {
    console.log('\n❌ Failed builds:');
    failed.forEach(result => {
      console.log(`   ${result.platform}: ${result.error}`);
    });
  }
  
  // Special instructions for Windows build
  if (failed.some(r => r.platform === 'Windows')) {
    console.log('\n📋 Windows Build Instructions:');
    console.log('Since Wine is not available, you can:');
    console.log('1. Copy this project to a Windows machine');
    console.log('2. Run: npm install');
    console.log('3. Run: npm run electron:build:win');
    console.log('4. Or use GitHub Actions for automated builds');
  }
  
  // Create portable package for manual distribution
  console.log('\n📦 Creating portable package...');
  const portableDir = 'dist-portable';
  
  if (fs.existsSync(portableDir)) {
    fs.rmSync(portableDir, { recursive: true, force: true });
  }
  fs.mkdirSync(portableDir, { recursive: true });
  
  // Copy essential files for manual distribution/testing
  const portableFiles = [
    'package.json',
    'cephalometric-analyzer.html',
    'cephalometric-app.js',
    'public/electron.cjs',
    'public/preload.cjs',
    'public/icon.png'
  ];
  
  portableFiles.forEach(file => {
    const srcPath = file;
    const destPath = path.join(portableDir, file);
    const destDir = path.dirname(destPath);
    
    if (!fs.existsSync(destDir)) {
      fs.mkdirSync(destDir, { recursive: true });
    }
    
    if (fs.existsSync(srcPath)) {
      fs.copyFileSync(srcPath, destPath);
    }
  });
  
  // Copy dist folder if it exists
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
  }
  
  // Create README for portable package
  const portableReadme = `# Cephalometric Analyzer - Portable Package

This is a portable package for the Cephalometric Analyzer application.

## Contents
- cephalometric-analyzer.html: Windows-compatible UI (vanilla JavaScript)
- cephalometric-app.js: Application logic
- dist/: React build (fallback)
- public/electron.cjs: Electron main process
- public/preload.cjs: Electron preload script

## To run:
1. Install Node.js and npm
2. Install Electron: npm install -g electron
3. Run: electron public/electron.cjs

## For Windows:
The vanilla JavaScript version (cephalometric-analyzer.html) is specifically optimized for Windows compatibility and will be loaded automatically.

## Debug information:
Check debug log at:
- Windows: %TEMP%\\cephalometric-debug.log
- macOS/Linux: /tmp/cephalometric-debug.log
`;
  
  fs.writeFileSync(path.join(portableDir, 'README.md'), portableReadme);
  
  console.log(`✅ Portable package created in: ${path.resolve(portableDir)}`);
  
  console.log('\n🎉 Production build process completed!');
  console.log(`📁 Build outputs in: ${path.resolve('dist-electron')}`);
  console.log(`📦 Portable package in: ${path.resolve(portableDir)}`);
  
} catch (error) {
  console.error('❌ Production build failed:', error.message);
  console.error('Stack trace:', error.stack);
  process.exit(1);
}