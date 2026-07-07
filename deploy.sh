#!/bin/bash

# Cephalyzer Deployment Script
# Builds the Vite app and integrates it into the Next.js landing page

set -e  # Exit on error

echo "🚀 Cephalyzer Deployment Script"
echo "================================"
echo ""

# Navigate to Vite project
echo "📦 Step 1: Building main application..."
cd /Users/drilon/Coding/Cephalyzer/vite-project

# Build for production
npm run build

if [ ! -d "dist" ]; then
    echo "❌ Error: Build failed - dist directory not found"
    exit 1
fi

echo "✅ App built successfully"
echo ""

# Copy to landing page
echo "📋 Step 2: Copying app to landing page..."
cd /Users/drilon/Coding/Cephalyzer/landing-page

# Remove old app directory if it exists
rm -rf public/app

# Create app directory
mkdir -p public/app

# Copy build output
cp -r /Users/drilon/Coding/Cephalyzer/vite-project/dist/* public/app/

echo "✅ App copied to public/app/"
echo ""

# Ask if user wants to deploy now
echo "🌐 Step 3: Deploy to production?"
read -p "Deploy to Vercel now? (y/n): " -n 1 -r
echo ""

if [[ $REPLY =~ ^[Yy]$ ]]; then
    echo "🚀 Deploying to Vercel..."

    # Check if vercel CLI is installed
    if ! command -v vercel &> /dev/null; then
        echo "❌ Vercel CLI not found. Install with: npm i -g vercel"
        exit 1
    fi

    # Deploy to production
    npx vercel --prod --yes

    echo ""
    echo "✅ Deployment complete!"
else
    echo "⏸️  Deployment skipped"
    echo ""
    echo "To deploy later, run:"
    echo "  cd /Users/drilon/Coding/Cephalyzer/landing-page"
    echo "  vercel --prod"
fi

echo ""
echo "================================"
echo "✅ Build process complete!"
echo ""
echo "Structure:"
echo "  cephalyzer.com     → Landing page"
echo "  cephalyzer.com/app → Main application"
echo ""
echo "Local testing:"
echo "  cd /Users/drilon/Coding/Cephalyzer/landing-page"
echo "  npm run dev"
echo "  Open http://localhost:3000"
echo "================================"
