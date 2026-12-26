# Cephalyzer - Analysis

THIS IS AN EXPERIMENT, USE AT YOUR OWN RISK. THIS IS NOT A MEDICALLY LICENSED APP. THE REST OF THE DESCRIPTION IS WRITTEN BY AI. THIS WHOLE PROJECT WAS VIBE-CODED, with a lot of love- but still vibe coded. THIS IS FOR EDUCATIONAL PURPOSES ONLY

Professional orthodontic X-ray analysis application with complete measurement suite, template system, and clinical reporting.

## Project Structure

```
/home/drilon/App-Vite/
├── desktop/               # Desktop app 2.x (Svelte + Electron) — see below
├── vite-project/          # Web app and desktop app 1.x (React, Vite + TypeScript)
├── landing-page/          # Marketing website (Next.js 16)
├── deploy.sh              # Automated deployment script
├── DEPLOYMENT.md          # Detailed deployment guide
└── Cephalyzer Logo.JPEG   # Official logo (402x396px)
```

## Desktop app 2.x (`desktop/`)

Standalone macOS app: the cephalometric tool from DentVault, with its own handling of files and folders. Open an X-ray (PNG, JPG, GIF, TIFF), a `.ceph` analysis or a whole folder; the analysis is saved automatically as a `.ceph` file next to the X-ray. Analyses, templates and settings of version 1.x carry over.

```bash
cd desktop
npm install
npm start            # build and run
npm test             # drives the real app in a temporary profile
npm run dist:mac     # DMGs for Apple silicon and Intel in dist-electron/
```

The analysis tool itself is shared with DentVault and copied by `npm run sync` (see `desktop/scripts/sync-from-dentvault.mjs`); don't edit those files here. The app speaks English and German (*Settings → Language*; also menus and PDF reports); DentVault doesn't, so the sync adds the hooks for it to the copies (`desktop/scripts/language.mjs`). German texts: `desktop/src/lib/i18n/de.ts` and `clinical-de.ts`; `.ceph` files stay the same in both languages. The app's own parts are `src/views`, `src/lib/standalone` and `electron/`.

## Quick Start

### Development

**Main App** (React + Vite):
```bash
cd /home/drilon/App-Vite/vite-project
npm run dev
# Opens at http://localhost:5173
```

**Landing Page** (Next.js):
```bash
cd /home/drilon/App-Vite/landing-page
npm run dev
# Opens at http://localhost:3000
```

### Deployment

**One-Command Deploy**:
```bash
/home/drilon/App-Vite/deploy.sh
```

This script:
1. ✅ Builds the Vite app with `/app` base path
2. ✅ Copies build to `landing-page/public/app/`
3. ✅ Optionally deploys to Vercel

**Result**:
- `cephalyzer.com` → Landing page
- `cephalyzer.com/app` → Main application

## Architecture

### Main Application (`vite-project/`)
- **Framework**: React 18 + TypeScript + Vite
- **State**: Zustand (modular slice architecture)
- **UI**: Tailwind CSS + shadcn/ui
- **Platform**: Web + Electron (cross-platform builds)
- **Version**: v2.4 (Production-ready score: 8.5/10)

**Core Features**:
- 40-point cephalometric system with auto-intersections
- 14 angular + 4 linear measurements
- Template system with custom standards
- Auto-save (30s intervals) with recovery modal
- Comparison mode (pre/post analysis)
- PDF + .ceph export with intelligent compression
- Google OAuth authentication (web only)

### Landing Page (`landing-page/`)
- **Framework**: Next.js 16 with App Router
- **Styling**: Tailwind CSS v3
- **Icons**: Lucide React
- **Deployment**: Static export for Vercel

**Sections**:
- Hero with CTA to `/app`
- Features grid (6 cards)
- Benefits section
- Launch app section
- Disclaimer
- Footer

## Deployment URLs

**Production** ✅ LIVE:
- Landing: https://cephalyzer.com
- App: https://cephalyzer.com/app
- Status: Deployed on Vercel
- Analytics: Google Analytics G-49RMEYQCTH
- OAuth: Supabase Google Authentication

**Local Testing**:
```bash
# Build and test integrated setup
cd /home/drilon/App-Vite/vite-project
npm run build
cp -r dist/* ../landing-page/public/app/

cd ../landing-page
npm run build
npm start
# Visit http://localhost:3000 and http://localhost:3000/app
```

## Environment Setup

### Required Environment Variables

**Vite App** (`.env` in `vite-project/`):
```env
VITE_SUPABASE_URL=your_supabase_url
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
```

**Landing Page**:
No environment variables required.

## Key Files

- `vite-project/CLAUDE.md` - Complete development guide
- `DEPLOYMENT.md` - Deployment instructions
- `deploy.sh` - Automated deployment script
- `vite-project/vite.config.ts` - Auto-configured base path
- `landing-page/app/page.tsx` - Landing page with `/app` links

## Documentation

- **Main App Docs**: `vite-project/CLAUDE.md`
- **Store Architecture**: `vite-project/src/stores/ARCHITECTURE.md`
- **Deployment Guide**: `DEPLOYMENT.md`
- **Build Status**: See `vite-project/CLAUDE.md` for v2.4 features

## Commands Reference

### Development
```bash
npm run dev              # Start dev server (both projects)
npm run build            # Production build
npm run lint             # ESLint
```

### Electron Builds
```bash
npm run electron:build:win           # Windows x64
npm run electron:build:mac:intel     # macOS Intel
npm run electron:build:mac:silicon   # macOS Apple Silicon
npm run electron:build:all           # All platforms
```

### Deployment
```bash
./deploy.sh              # Automated deployment
vercel --prod            # Manual Vercel deployment (from landing-page/)
```

## Tech Stack

**Main App**:
- React 18.3 + TypeScript 5.6
- Vite 6 + Tailwind CSS 4.1
- Zustand (state management)
- shadcn/ui + Radix UI
- jsPDF, html2canvas, UTIF.js
- Supabase Auth

**Landing Page**:
- Next.js 16
- Tailwind CSS 3
- Lucide React icons

**Platform**:
- Electron 34 (Windows/macOS builds)
- Web deployment (Vercel)

## Version

**Current**: v2.4 (Feb 2026)
- Production-ready score: 8.5/10
- Complete auto-save system
- Modular store architecture (14 slices)
- Error boundary + toast notifications
- Magic byte validation + file size limits

---

*Professional cephalometric analysis for orthodontic X-ray evaluation with comprehensive measurement tools, anatomical overlays, and clinical reporting.*
