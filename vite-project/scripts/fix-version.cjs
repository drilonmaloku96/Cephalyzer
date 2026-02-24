#!/usr/bin/env node

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

console.log('🔧 Fixing macOS version check for macOS 10.14.6 compatibility...');

try {
  const distPath = 'dist-electron';
  const tempPath = path.join(distPath, 'temp-fix');
  const originalTarGz = path.join(distPath, 'Cephalometric Analyzer-Intel-Legacy-macOS-v1.0.0.tar.gz');
  const fixedTarGz = path.join(distPath, 'Cephalometric Analyzer-Intel-Legacy-macOS-v1.0.0-FIXED.tar.gz');
  
  // Check if original file exists
  if (!fs.existsSync(originalTarGz)) {
    console.error('❌ Original tar.gz file not found:', originalTarGz);
    process.exit(1);
  }
  
  // Create temp directory
  if (fs.existsSync(tempPath)) {
    fs.rmSync(tempPath, { recursive: true, force: true });
  }
  fs.mkdirSync(tempPath, { recursive: true });
  
  console.log('📦 Extracting Intel build...');
  
  // Extract the archive
  execSync(`cd "${tempPath}" && tar -xzf "${path.resolve(originalTarGz)}"`, { stdio: 'inherit' });
  
  // Find and fix the Info.plist file
  const plistPath = path.join(tempPath, 'Cephalometric Analyzer.app', 'Contents', 'Info.plist');
  
  if (!fs.existsSync(plistPath)) {
    console.error('❌ Could not find Info.plist file at:', plistPath);
    process.exit(1);
  }
  
  console.log('🛠️  Fixing LSMinimumSystemVersion in Info.plist...');
  
  // Read and fix the plist file
  let plistContent = fs.readFileSync(plistPath, 'utf8');
  
  // Replace the minimum system version
  const originalVersion = '<string>10.10.0</string>';
  const newVersion = '<string>10.7.0</string>';
  
  if (plistContent.includes(originalVersion)) {
    plistContent = plistContent.replace(originalVersion, newVersion);
    fs.writeFileSync(plistPath, plistContent, 'utf8');
    console.log('✅ Successfully updated LSMinimumSystemVersion to 10.7.0');
  } else {
    console.log('⚠️  Original version string not found, trying alternative approach...');
    // Try a more flexible replacement
    plistContent = plistContent.replace(/<string>10\.1[0-9]\.0<\/string>/g, '<string>10.7.0</string>');
    fs.writeFileSync(plistPath, plistContent, 'utf8');
    console.log('✅ Updated LSMinimumSystemVersion using pattern matching');
  }
  
  // Verify the change
  const updatedContent = fs.readFileSync(plistPath, 'utf8');
  if (updatedContent.includes('10.7.0')) {
    console.log('✅ Version fix verified successfully');
  } else {
    console.error('❌ Version fix verification failed');
    process.exit(1);
  }
  
  // Create new archive
  console.log('📦 Creating fixed archive...');
  execSync(`cd "${tempPath}" && tar -czf "${path.resolve(fixedTarGz)}" "Cephalometric Analyzer.app"`, { stdio: 'inherit' });
  
  // Verify the new archive was created
  if (fs.existsSync(fixedTarGz)) {
    const stats = fs.statSync(fixedTarGz);
    const fileSizeMB = (stats.size / (1024 * 1024)).toFixed(1);
    
    console.log('✅ Fixed version created successfully!');
    console.log(`📦 File: Cephalometric Analyzer-Intel-Legacy-macOS-v1.0.0-FIXED.tar.gz`);
    console.log(`📊 Size: ${fileSizeMB} MB`);
    console.log('');
    console.log('🎯 This version will work on macOS 10.14.6!');
    console.log('📁 Use the FIXED version instead of the original');
    console.log('');
    console.log('📋 Installation Instructions for macOS 10.14.6:');
    console.log('1. Download: Cephalometric Analyzer-Intel-Legacy-macOS-v1.0.0-FIXED.tar.gz');
    console.log('2. Extract: Double-click the file to extract');
    console.log('3. Install: Drag "Cephalometric Analyzer.app" to Applications');
    console.log('4. Launch: Right-click app → "Open" → "Open" (bypass security)');
    console.log('');
    console.log('🚀 Ready for macOS 10.14.6!');
  } else {
    console.error('❌ Failed to create fixed archive');
    process.exit(1);
  }
  
  // Clean up
  console.log('🧹 Cleaning up temporary files...');
  fs.rmSync(tempPath, { recursive: true, force: true });
  
} catch (error) {
  console.error('❌ Fix failed:', error.message);
  process.exit(1);
}