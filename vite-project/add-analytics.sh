#!/bin/bash

echo "📊 Adding Google Analytics to Cephalyzer"
echo "========================================"
echo ""
echo "Enter your Google Analytics Measurement ID"
echo "(Format: G-XXXXXXXXXX)"
echo ""
read -p "GA Measurement ID: " GA_ID

if [ -z "$GA_ID" ]; then
    echo "❌ No ID provided. Exiting."
    exit 1
fi

# Update local .env file
echo "# Google Analytics Configuration" > .env
echo "VITE_GA_MEASUREMENT_ID=$GA_ID" >> .env
echo ""
echo "✅ Local .env file updated"

# Add to Vercel
echo ""
echo "Adding to Vercel environment variables..."
vercel env add VITE_GA_MEASUREMENT_ID production < <(echo "$GA_ID")

# Rebuild and deploy
echo ""
echo "Rebuilding and deploying..."
npm run build
vercel --prod --yes

echo ""
echo "✅ Complete! Analytics will start tracking visitors at:"
echo "   https://cephalyzer.com"
echo ""
echo "View your analytics at:"
echo "   https://analytics.google.com"