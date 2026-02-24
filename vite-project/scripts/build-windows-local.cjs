#!/usr/bin/env node

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

console.log('🚀 Building Windows-compatible files locally...');

// Set environment variables
process.env.NODE_ENV = 'production';

try {
  // Ensure vanilla JavaScript files exist for Windows compatibility
  console.log('🔍 Checking vanilla JavaScript files...');
  const vanillaFiles = ['cephalometric-analyzer.html', 'cephalometric-app.js', 'windows-test.html'];
  let missingFiles = [];
  
  vanillaFiles.forEach(file => {
    if (!fs.existsSync(file)) {
      missingFiles.push(file);
    } else {
      const stats = fs.statSync(file);
      console.log(`✅ Found: ${file} (${(stats.size / 1024).toFixed(1)} KB)`);
    }
  });
  
  if (missingFiles.length > 0) {
    console.log(`❌ Missing files: ${missingFiles.join(', ')}`);
    process.exit(1);
  }
  
  // Build the React/Vite version as fallback
  console.log('🔨 Building Vite app...');
  execSync('npm run build', { stdio: 'inherit' });
  
  // Create a simple package structure for testing
  console.log('📦 Creating Windows test package...');
  
  const testDir = 'windows-test-build';
  
  // Clean and create test directory
  if (fs.existsSync(testDir)) {
    fs.rmSync(testDir, { recursive: true, force: true });
  }
  fs.mkdirSync(testDir, { recursive: true });
  
  // Copy essential files
  const filesToCopy = [
    'cephalometric-analyzer.html',
    'cephalometric-app.js', 
    'windows-test.html',
    'package.json',
    'public/electron.cjs',
    'public/preload.cjs',
    'public/icon.png'
  ];
  
  filesToCopy.forEach(file => {
    const srcPath = file;
    const destPath = path.join(testDir, file);
    
    // Create directory if needed
    const destDir = path.dirname(destPath);
    if (!fs.existsSync(destDir)) {
      fs.mkdirSync(destDir, { recursive: true });
    }
    
    if (fs.existsSync(srcPath)) {
      fs.copyFileSync(srcPath, destPath);
      console.log(`📄 Copied: ${file}`);
    } else {
      console.log(`⚠️  Missing: ${file}`);
    }
  });
  
  // Copy dist folder
  if (fs.existsSync('dist')) {
    const distDest = path.join(testDir, 'dist');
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
  
  // Create simple README for testing
  const readme = `# Windows Test Build

This is a test build for Windows Electron compatibility.

## Files included:
- windows-test.html: Simple test interface
- cephalometric-analyzer.html: Vanilla JavaScript version  
- dist/: React build (fallback)
- electron.cjs: Electron main process with Windows fixes

## To test:
1. Install Electron: npm install electron
2. Run: npx electron public/electron.cjs

## Debug log location:
Check ${require('os').tmpdir()}/cephalometric-debug.log for detailed logging.
`;
  
  fs.writeFileSync(path.join(testDir, 'README.md'), readme);
  
  // Create a simple test script
  const testScript = {
    "name": "cephalometric-analyzer-test",
    "version": "1.0.0",
    "main": "public/electron.cjs",
    "scripts": {
      "test": "electron ."
    },
    "devDependencies": {
      "electron": "^37.2.3"
    }
  };
  
  fs.writeFileSync(path.join(testDir, 'package-test.json'), JSON.stringify(testScript, null, 2));
  
  console.log(`✅ Windows test build created in: ${path.resolve(testDir)}`);
  console.log('📋 To test on Windows:');
  console.log('   1. Copy the folder to Windows machine');
  console.log('   2. Run: npm install electron');
  console.log('   3. Run: npx electron public/electron.cjs');
  console.log('   4. Check debug log for issues');
  
  // Display file sizes
  console.log('\n📊 File sizes:');
  vanillaFiles.forEach(file => {
    if (fs.existsSync(file)) {
      const stats = fs.statSync(file);
      console.log(`   ${file}: ${(stats.size / 1024).toFixed(1)} KB`);
    }
  });
  
} catch (error) {
  console.error('❌ Build failed:', error.message);
  process.exit(1);
}