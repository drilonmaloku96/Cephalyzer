#!/bin/bash

echo "🚀 Cephalyzer Deployment Script"
echo "================================"
echo ""
echo "Step 1: Login to Vercel"
echo "------------------------"
echo "Please follow the login prompt..."
echo ""

vercel login

echo ""
echo "Step 2: Deploy to Vercel"
echo "------------------------"
echo "When prompted:"
echo "  - Set up and deploy? → y"
echo "  - Which scope? → Select your account"
echo "  - Link to existing project? → n"
echo "  - Project name? → cephalyzer"
echo "  - Directory? → ./ (just press Enter)"
echo "  - Override settings? → n"
echo ""

vercel

echo ""
echo "Step 3: Add Custom Domains"
echo "------------------------"
echo "Adding cephalyzer.com and www.cephalyzer.com..."
echo ""

vercel domains add cephalyzer.com
vercel domains add www.cephalyzer.com

echo ""
echo "✅ Deployment complete!"
echo ""
echo "Step 4: Configure Namecheap DNS"
echo "--------------------------------"
echo "Now go to Namecheap and add these DNS records:"
echo ""
echo "Type    Host    Value"
echo "A       @       76.76.21.21"
echo "CNAME   www     csl.vercel-dns.com"
echo ""
echo "Your site will be live at https://cephalyzer.com in 5-30 minutes!"