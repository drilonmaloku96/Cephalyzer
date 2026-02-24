#!/bin/bash

# Cephalyzer Open Source Preparation Script
# Run this script to check if you're ready to open source

echo "🔍 Cephalyzer Open Source Preparation Check"
echo "=========================================="
echo ""

# Color codes
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

ISSUES=0

# 1. Check for hardcoded secrets
echo "1️⃣  Checking for hardcoded secrets..."
if grep -r "G-49RMEYQCTH" --exclude-dir={node_modules,dist,.vercel,.next,dist-electron} . > /dev/null 2>&1; then
    echo -e "${RED}   ❌ Found hardcoded Google Analytics ID${NC}"
    ISSUES=$((ISSUES + 1))
else
    echo -e "${GREEN}   ✅ No hardcoded GA ID found${NC}"
fi

if grep -r "drvfydscorgjixrhvfky" --exclude-dir={node_modules,dist,.vercel,.next,dist-electron} . > /dev/null 2>&1; then
    echo -e "${RED}   ❌ Found hardcoded Supabase credentials${NC}"
    ISSUES=$((ISSUES + 1))
else
    echo -e "${GREEN}   ✅ No hardcoded Supabase credentials${NC}"
fi

# 2. Check for .env in gitignore
echo ""
echo "2️⃣  Checking .gitignore..."
if grep -q "^\.env$" vite-project/.gitignore 2>/dev/null; then
    echo -e "${GREEN}   ✅ .env is gitignored${NC}"
else
    echo -e "${RED}   ❌ .env is NOT in .gitignore${NC}"
    ISSUES=$((ISSUES + 1))
fi

# 3. Check for LICENSE file
echo ""
echo "3️⃣  Checking for LICENSE file..."
if [ -f "LICENSE" ] || [ -f "LICENSE.md" ]; then
    echo -e "${GREEN}   ✅ LICENSE file exists${NC}"
else
    echo -e "${RED}   ❌ No LICENSE file found${NC}"
    ISSUES=$((ISSUES + 1))
fi

# 4. Check for README
echo ""
echo "4️⃣  Checking for README..."
if [ -f "README.md" ]; then
    echo -e "${GREEN}   ✅ README.md exists${NC}"

    # Check if README has key sections
    if grep -q "Installation" README.md && grep -q "Usage" README.md; then
        echo -e "${GREEN}   ✅ README has installation and usage sections${NC}"
    else
        echo -e "${YELLOW}   ⚠️  README might be missing key sections${NC}"
    fi
else
    echo -e "${RED}   ❌ No README.md found${NC}"
    ISSUES=$((ISSUES + 1))
fi

# 5. Check for CONTRIBUTING.md
echo ""
echo "5️⃣  Checking for CONTRIBUTING.md..."
if [ -f "CONTRIBUTING.md" ]; then
    echo -e "${GREEN}   ✅ CONTRIBUTING.md exists${NC}"
else
    echo -e "${YELLOW}   ⚠️  No CONTRIBUTING.md (recommended)${NC}"
fi

# 6. Check for DISCLAIMER.md
echo ""
echo "6️⃣  Checking for medical disclaimer..."
if [ -f "DISCLAIMER.md" ]; then
    echo -e "${GREEN}   ✅ DISCLAIMER.md exists${NC}"
else
    echo -e "${RED}   ❌ No DISCLAIMER.md (CRITICAL for medical software)${NC}"
    ISSUES=$((ISSUES + 1))
fi

# 7. Check for build artifacts
echo ""
echo "7️⃣  Checking for build artifacts..."
if [ -d "vite-project/dist" ] || [ -d "vite-project/dist-electron" ] || [ -d "landing-page/.next" ]; then
    echo -e "${YELLOW}   ⚠️  Build artifacts found (should be in .gitignore)${NC}"
else
    echo -e "${GREEN}   ✅ No build artifacts in repository${NC}"
fi

# 8. Check for .env files
echo ""
echo "8️⃣  Checking for .env files..."
if [ -f "vite-project/.env" ]; then
    echo -e "${YELLOW}   ⚠️  .env file exists (make sure it's gitignored)${NC}"
fi

if [ -f "vite-project/.env.example" ]; then
    echo -e "${GREEN}   ✅ .env.example exists${NC}"
else
    echo -e "${RED}   ❌ No .env.example found${NC}"
    ISSUES=$((ISSUES + 1))
fi

# 9. Check TypeScript build
echo ""
echo "9️⃣  Checking TypeScript compilation..."
cd vite-project
if npm run build > /dev/null 2>&1; then
    echo -e "${GREEN}   ✅ TypeScript builds without errors${NC}"
else
    echo -e "${RED}   ❌ TypeScript compilation has errors${NC}"
    ISSUES=$((ISSUES + 1))
fi
cd ..

# Summary
echo ""
echo "=========================================="
if [ $ISSUES -eq 0 ]; then
    echo -e "${GREEN}✅ All checks passed! You're ready to open source.${NC}"
    echo ""
    echo "Next steps:"
    echo "1. Review OPENSOURCE_CHECKLIST.md"
    echo "2. Create GitHub repository"
    echo "3. Push your code"
else
    echo -e "${RED}❌ Found $ISSUES issue(s) that need fixing.${NC}"
    echo ""
    echo "Please review OPENSOURCE_CHECKLIST.md and fix the issues above."
fi
echo "=========================================="
