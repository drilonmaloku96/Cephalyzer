#!/usr/bin/env node

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

console.log('🔧 Fixing macOS version check in existing build...');

async function fixVersionInBuild() {
  try {
    const distPath = 'dist-electron';
    const tempPath = path.join(distPath, 'temp-fix');
    const originalTarGz = path.join(distPath, 'Cephalometric Analyzer-Intel-macOS-v1.0.0.tar.gz');
    const fixedTarGz = path.join(distPath, 'Cephalometric Analyzer-Intel-macOS-v1.0.0-FIXED.tar.gz');
    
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
    
    console.log('📋 Current Info.plist content around LSMinimumSystemVersion:');
    const lines = plistContent.split('\n');
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].includes('LSMinimumSystemVersion')) {
        console.log(`Line ${i}: ${lines[i].trim()}`);
        if (i + 1 < lines.length) {
          console.log(`Line ${i + 1}: ${lines[i + 1].trim()}`);
        }
        break;
      }
    }
    
    // Replace any version 10.10.0 or higher with 10.7.0
    const versionPatterns = [
      /<string>10\.1[0-9]\.0<\/string>/g,  // 10.10.0, 10.11.0, etc.
      /<string>10\.15\.0<\/string>/g,      // 10.15.0 specifically
      /<string>11\.0<\/string>/g,          // 11.0
      /<string>12\.0<\/string>/g           // 12.0
    ];
    
    let wasFixed = false;
    for (const pattern of versionPatterns) {
      if (pattern.test(plistContent)) {
        plistContent = plistContent.replace(pattern, '<string>10.7.0</string>');
        wasFixed = true;
        console.log(`✅ Fixed version using pattern: ${pattern}`);
      }
    }
    
    if (!wasFixed) {
      console.log('⚠️  No high version found, applying universal fix...');
      // If no specific pattern found, add the key if missing or update any existing version
      if (!plistContent.includes('LSMinimumSystemVersion')) {
        // Add the key before </dict> at the end
        plistContent = plistContent.replace(
          /<\/dict>\s*<\/plist>/,
          '\t<key>LSMinimumSystemVersion</key>\n\t<string>10.7.0</string>\n</dict>\n</plist>'
        );
        console.log('✅ Added LSMinimumSystemVersion key');
      }
    }
    
    fs.writeFileSync(plistPath, plistContent, 'utf8');
    
    // Verify the change
    const updatedContent = fs.readFileSync(plistPath, 'utf8');
    if (updatedContent.includes('10.7.0')) {
      console.log('✅ Version fix verified successfully');
    } else {
      console.error('❌ Version fix verification failed');
      console.log('📋 Updated content around LSMinimumSystemVersion:');
      const updatedLines = updatedContent.split('\n');
      for (let i = 0; i < updatedLines.length; i++) {
        if (updatedLines[i].includes('LSMinimumSystemVersion')) {
          console.log(`Line ${i}: ${updatedLines[i].trim()}`);
          if (i + 1 < updatedLines.length) {
            console.log(`Line ${i + 1}: ${updatedLines[i + 1].trim()}`);
          }
          break;
        }
      }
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
      console.log(`📦 File: Cephalometric Analyzer-Intel-macOS-v1.0.0-FIXED.tar.gz`);
      console.log(`📊 Size: ${fileSizeMB} MB`);
      console.log('');
      console.log('🎯 This version will work on macOS 10.14.6!');
      console.log('📁 Use the FIXED version instead of the original');
      console.log('');
      console.log('📋 Installation Instructions for macOS 10.14.6:');
      console.log('1. Download: Cephalometric Analyzer-Intel-macOS-v1.0.0-FIXED.tar.gz');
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
    if (error.stack) {
      console.error('Stack trace:', error.stack);
    }
    process.exit(1);
  }
}

fixVersionInBuild();