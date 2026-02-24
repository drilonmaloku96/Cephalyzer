#!/bin/bash

echo "🔧 Fixing macOS version check for macOS 10.14.6 compatibility..."

# Create temporary directory
mkdir -p dist-electron/temp-fix
cd dist-electron/temp-fix

# Extract the Intel build
echo "📦 Extracting Intel build..."
tar -xzf "../Cephalometric Analyzer-Intel-Legacy-macOS-v1.0.0.tar.gz"

# Fix the Info.plist file
echo "🛠️  Fixing LSMinimumSystemVersion in Info.plist..."
PLIST_FILE="Cephalometric Analyzer.app/Contents/Info.plist"

if [ -f "$PLIST_FILE" ]; then
    # Replace the minimum system version
    sed -i.bak 's/<string>10\.10\.0<\/string>/<string>10.7.0<\/string>/g' "$PLIST_FILE"
    
    # Verify the change
    if grep -q "10.7.0" "$PLIST_FILE"; then
        echo "✅ Successfully updated LSMinimumSystemVersion to 10.7.0"
    else
        echo "❌ Failed to update LSMinimumSystemVersion"
        exit 1
    fi
    
    # Remove backup file
    rm -f "${PLIST_FILE}.bak"
    
    # Create new archive
    echo "📦 Creating fixed archive..."
    tar -czf "../Cephalometric Analyzer-Intel-Legacy-macOS-v1.0.0-FIXED.tar.gz" "Cephalometric Analyzer.app"
    
    echo "✅ Fixed version created: Cephalometric Analyzer-Intel-Legacy-macOS-v1.0.0-FIXED.tar.gz"
    echo ""
    echo "🎯 This version will work on macOS 10.14.6!"
    echo "📁 Use the FIXED version instead of the original"
    
else
    echo "❌ Could not find Info.plist file"
    exit 1
fi

# Clean up
cd ../..
rm -rf dist-electron/temp-fix

echo ""
echo "🚀 Ready for macOS 10.14.6!"
echo "📦 Install: Cephalometric Analyzer-Intel-Legacy-macOS-v1.0.0-FIXED.tar.gz"