# CLAUDE.md

This file provides guidance to Claude Code when working with this React/TypeScript + Electron cephalometric analysis application.

## 🌐 Live Production Deployment

**Status**: ✅ DEPLOYED & OPERATIONAL

- **Landing Page**: https://cephalyzer.com
- **Main App**: https://cephalyzer.com/app
- **Platform**: Vercel
- **Analytics**: Google Analytics G-49RMEYQCTH (active)
- **Authentication**: none — no sign-in, open up and go (OAuth/Supabase removed July 2026)
- **Last Updated**: February 2026

---

## Quick Start

### Commands
- **Development**: `npm run dev` (hot reload), `npm run build`, `npm run lint`
- **Electron**: `npm run electron:build:win` | `electron:build:mac:intel` | `electron:build:mac:silicon` | `electron:build:all`
- **Current Version**: v2.4 - Production-ready (Score 8.5/10)

### Key Paths
- `@/*` → `./src/*` (path alias)
- `/src/stores/` - Modular Zustand store (14 slice files + main export in `cephalometric.ts`)
- `/src/types/cephalometric.ts` - Core TypeScript types
- `/src/components/cephalometric/` - Main UI components
- `/src/lib/` - Utilities, calculations, export functions
- `/src/lib/constants.ts` - All configuration constants (300+ lines)
- `/public/cephalyzer-logo.jpg` - Official Cephalyzer logo (580x484px)
- `../landing-page/` - Next.js 16 marketing site

## Embedded in DentVault (single codebase, three targets)

This one codebase serves **public web** (cephalyzer.com), **Electron desktop**, and an
**iframe embed inside DentVault** (`/Users/drilon/Coding/DentVault`). There is no fork —
runtime detection in `src/lib/embed.ts` gates behavior:

- `isEmbedded()` — iframe inside DentVault: Tutorial/Analytics skipped; toolbar
  shows a vault **Save** flow (`saveCephToParent` in `ceph-export.ts`, PDF via `SAVE_PDF`
  in `pdf-export-main.ts`) instead of Load/Export/Compare/Clear; `ImageUpload.tsx` listens
  for `LOAD_IMAGE`/`LOAD_CEPH` postMessages from the parent.
- `isPublicWeb()` — only context where the Tutorial and analytics apply.

**Bridge protocol** (must stay in sync with DentVault's ceph page — do not rename fields):
`LOAD_IMAGE`, `LOAD_CEPH` (parent→iframe); `CEPH_READY` (posted when the message listener
mounts — the parent waits for it before any `LOAD_*`), `SAVE_CEPH`→`SAVE_CEPH_RESULT`
(15 s timeout), `SAVE_PDF`→`SAVE_PDF_RESULT` (30 s), `NAVIGATE_BACK` (iframe→parent). Details in
`../SYMBIOSIS_PORT_PLAN.md` and `DentVault/ROADMAP_CEPH_INTEGRATION.md`.

**Updating the embed**: run `npm run sync-ceph` from `DentVault/` — it builds this app with
`--mode electron` (relative base; **never** plain `npm run build`, whose `/app/` base breaks
the embed) and copies `dist/` to `DentVault/static/cephalyzer/`. Code features once, here;
sync to ship them in DentVault.

**Bundle filenames are content-hashed** (`assets/index-[hash].js`) — do not revert to fixed
names: DentVault's WKWebView cached the stable `assets/index.js` URL and kept executing
stale bundles after sync-ceph (old bugs appeared to "survive" fixes). DentVault's ceph page
additionally cache-busts `index.html` with a `?v=` query.

## Application Overview

**Professional orthodontic X-ray analysis application** with complete cephalometric measurement suite, template system, and clinical reporting.

**Tech Stack**: React + TypeScript + Electron + Zustand + Tailwind CSS + shadcn/ui + Vite

### Core Features
- **40-Point Cephalometric System**: Standard anatomical landmarks with automatic intersection calculations (Go point)
- **Measurements**: 14 angular + 4 linear measurements with status indicators (±1 SD, ±2 SD)
- **Template System**: Reusable configurations with custom standards, descriptions, line visibility/colors
- **Auto-Save**: 30-second intervals to localStorage with recovery modal
- **Undo**: Ctrl+Z to revert last point placement (10-point history)
- **Comparison Mode**: Side-by-side pre/post analysis with color-coded overlays
- **Export**: PDF (A4) and .ceph format with intelligent compression (50-70% size reduction)
- **Anatomical Overlays**: 6 SVG-based overlays (nasal floor, cranial base, mandible, molars, incisors)
- **Multi-Format Support**: PNG, JPG, JPEG, GIF, TIF, TIFF with magic byte validation
- **Canvas Controls**: Keyboard shortcuts for brightness (B), contrast (C), zoom (Z) drag adjustments
- **No sign-in**: the app opens directly in every context (web, Electron, DentVault embed)

## Architecture

### State Management (Zustand - Modular Slices)
Store refactored from 2352-line monolith to 14 focused slices (100% type-safe):

```
/src/stores/slices/
├── settings-slice.ts       - App settings (87 lines)
├── patient-slice.ts        - Patient data (22 lines)
├── image-slice.ts          - Image & viewport (64 lines)
├── points-slice.ts         - Landmarks (201 lines)
├── lines-slice.ts          - Connections (93 lines)
├── angles-slice.ts         - Angular measurements (127 lines)
├── distances-slice.ts      - Linear measurements (168 lines)
├── templates-slice.ts      - Template CRUD (1011 lines)
├── ui-slice.ts             - UI state (103 lines)
├── calculations-slice.ts   - Math (289 lines)
├── types.ts                - Interfaces (321 lines)
├── utils.ts                - Helpers (30 lines)
├── defaults.ts             - Default values (174 lines)
└── index.ts                - Store composition (122 lines)
```

Main store (`/src/stores/cephalometric.ts`) exports composed store for backward compatibility.

### Component Structure
```
CephalometricAnalyzer (main)
├── Canvas System
│   ├── ImageCanvas (drawing, keyboard shortcuts)
│   ├── CanvasOverlay (interaction layer)
│   └── FloatingPointIndicator (placement guide)
├── Sidebars
│   ├── LeftSidebar (image controls, clinical notes)
│   └── ConfigurationTabs (point/line/angle management)
├── Management Components
│   ├── PointManager, LineManager, AngleManager
│   ├── TemplateManager, Analysis
│   └── AnatomicalOverlaysManager
└── Auto-Save Components
    ├── AutoSaveIndicator (status display)
    └── AutoSaveRecoveryModal (restore on load)
```

## Key Systems

### Automatic Behaviors
- **Reference Scaling**: Auto-calibrates to 25mm when IP1/IP2 placed/moved
- **Intersection Points**: Go point auto-calculated from T1-Ar and T2-Me line intersection
- **Template Persistence**: Auto-saves to localStorage, remembers last used
- **Patient Name Integration**: Dialog on upload, displayed in header, used in export filenames
- **Auto-Save**: 30-second intervals with 24-hour max age, recovery modal on app load
- **Point Placement**: Auto-starts when image loaded (even with right sidebar hidden)

### File Formats

#### .ceph Files (Complete Analysis State)
- Patient name, embedded Base64 image (auto-compressed >500KB)
- All points, lines (colors, rendering modes), angles, distances
- Reference scale, clinical notes, measurement visibility
- **Excludes**: Measurement descriptions (template-only)
- **Compression Tiers**: >5MB (1536px, 0.6q) | >2MB (2048px, 0.7q) | >500KB (2048px, 0.8q)
- **Performance**: 50-60% faster export/load, ~640MB saved per 100 files

#### Template Files (JSON)
- Points, lines (with pointNames v2 format), angles, distances configuration
- Analysis standards, measurement descriptions, visibility/color settings
- Version field for migration support
- **v2 Format**: Stores `pointNames: [string, string]` to preserve custom line connections

### Export System

#### PDF Export
- **Layout**: Landscape A4 (normal), Portrait A4 (comparison)
- **Tables**:
  - Normal: Measurement | Standard | Current | Difference | Description
  - Comparison: Measurement | Standard | Ceph 1 | Ceph 1 vs Std | Ceph 2 | Ceph 2 vs Std | Ceph 1&2 Diff.
- **Styling**: Alternating rows, vertical separators, professional spacing
- **Clinical Notes**: Dynamic bordered box below X-ray image (only when notes exist, auto-sized to content)
- **Features**: Harmony box, measurement visibility respect, template-based filenames

#### Export Dialog
- **Formats**: PDF and/or .ceph with toggles
- **Template-Based Naming**: `{patient_name}-{export_template}` (configurable in settings)
- **Smart Directory Detection**: Auto-detects source paths in comparison mode
- **Validation**: Pre-export checks, path conflict resolution, size limits (50MB images, 100MB .ceph, 20MB PDFs)

## Production Readiness (v2.4)

### Error Handling & Security
- **Error Boundary**: React error boundary prevents blank screens (`/src/components/ErrorBoundary.tsx`)
- **Toast Notifications**: Sonner library for all operations (success, error, warning, loading)
- **Magic Byte Validation**: Security check for PNG, JPEG, GIF, TIFF file signatures
- **File Size Limits**: 50MB images, 100MB .ceph, 20MB PDFs, 500KB templates

### Data Safety
- **Auto-Save**: 30s intervals with stale data protection (24h max), quota handling
- **Undo System**: Last 10 point placements tracked, Ctrl+Z to revert
- **Compression Validation**: Test image loading, checksum verification
- **Export Validation**: Size checks, integrity validation, specific error messages

### Configuration Management
- **Centralized Constants**: `/src/lib/constants.ts` (300+ lines)
- **Categories**: PDF dimensions, compression settings, file size limits, auto-save config, canvas parameters, measurement standards, error messages, file signatures
- **Benefits**: Single source of truth, easier maintenance, no magic numbers

## Critical Implementation Notes

### Measurement Engine — single source of truth (MANDATORY)

**All cephalometric math and all norm values live in `/src/lib/measurement-calculations.ts`.**
Every consumer delegates to it: Analysis panel, `pdf-measurements.ts` (PDF), `ceph-export.ts`
(.ceph), HarmonyBox screen + PDF (via `calculateCephalometricAngle` / `calculateSpecificAngle`).
**Never copy a calculation or a norm value into a component** — five drifted copies previously
produced a wrong H-Winkel formula, a 121-vs-130 gonial-angle norm conflict, and screen/PDF
rounding mismatches.

Engine rules:
- **Facing normalisation**: `getFacingSign(points)` (+1 facing right, −1 facing left, from
  N vs S x-order). Every signed value (Wits, 1er-NA/NB mm, Kinngrübchen-NB) is multiplied by
  it so facing-left radiographs report the same clinical sign.
- **Wits** = signed Euclidean distance between OA and OB (both lie ON the occlusal plane) —
  never the raw Δx (that shrank with plane cant and flipped sign with facing).
- **H-Winkel** = true Holdaway H angle: inner angle at Pog' between Ls and N' (norm 7±4).
  The nasolabial angle (Prn-Sn-Ls, norm 102±8) is the separate `Nasolabialwinkel`.
- **G'-Sn-Pog'** = signed Legan-Burstone convexity (180° − inner angle, + convex, − concave).
- **Rounding**: 1 decimal everywhere (screen = PDF = .ceph).
- Distances return **null without a reference scale** — never raw pixels.
- `?? null`, never `|| null`, for measurement values (0 is a legitimate value, e.g. Wits).
- Fold conventions are documented on `calculateCephalometricAngle`; custom line-line angles
  are NOT folded to acute (only standard clinical ones are — see `angles-slice.ts`).
- Standard-angle values are always computed **fresh** from the engine; the stored
  `angle.value` is only a fallback (it can be stale).
- `PROTECTED_LANDMARK_NAMES`: PointManager refuses to rename these — calculations look
  landmarks up by name, so renaming 'S' would silently kill SNA/SNB/etc.
- Harmony Box ladder data is shared via `/src/lib/harmony-data.ts` (screen + PDF).
- `clearAllPoints` also clears `referenceScale` (IP1/IP2 are unplaced, the scale is stale).
- Numeric regression tests: compile the engine standalone (`npx tsc src/lib/measurement-calculations.ts --outDir <tmp> --module commonjs`) and assert mirror-invariance + constructed-geometry values; the engine file must stay dependency-free so this works.

### Key Functions by Category

**State Management**:
- `updatePoint()` - Auto-scaling detection, undo tracking
- `undoLastPoint()` - Revert last placement with history management
- `loadTemplate()` - Standards/visibility restoration
- `recalculateIntersectionPoints()` - Auto-calculate Go and other intersection points

**Export/Import**:
- `exportToCeph()` - .ceph export with validation, compression, toasts
- `loadCephFile()` - Complete state restoration
- `exportToPDF()` - PDF generation with constants, validation, cleanup
- `setNormalExportTemplate()` / `setComparisonExportTemplate()` - Filename template management

**Compression**:
- `compressImage(file, options)` - Canvas-based smart compression
- `compressDataUrl(dataUrl, width, height, options)` - TIFF conversion compression
- `shouldCompress(file)` - 500KB threshold check
- `getRecommendedSettings(fileSize)` - Progressive compression tiers
- `validateCompressedImage(dataUrl, originalSize)` - Integrity verification

**Auto-Save**:
- `saveToAutoSave(data)` - localStorage save with quota handling
- `loadFromAutoSave()` - Load/validate with stale data check
- `startAutoSave()` - 30s interval timer (returns cleanup)
- `restoreFromAutoSave()` - Apply to Zustand store
- `formatTimeAgo(seconds)` - Human-readable time

**Validation**:
- `validateFileSignature(file)` - Magic byte security check
- `validateFileSize(jsonString, limit)` - Pre-export size validation
- `estimateJsonSize(jsonString)` - UTF-8 aware calculation

### Data Separation Philosophy
- **Patient Data** (.ceph): Measurements, points, clinical findings (shareable)
- **Doctor Data** (templates): Standards, descriptions, interpretations (personalized)
- **Workflow**: Shareable patient files + doctor-specific clinical vocabulary

### Performance Optimizations
- Platform-specific rendering and GC (Windows D3D11, macOS hardware acceleration)
- Batch updates and deferred recalculations
- Template auto-persistence to localStorage
- Intelligent image compression (50-70% reduction, <1s processing)
- Canvas-based JPEG encoding with progressive quality (0.6-0.8)

## Recent Updates (Last 3 Months)

### ✅ Point Drag-and-Drop & Scroll Wheel Zoom (Feb 2026)
- **Point Reordering**: Drag-and-drop reordering in PointManager using HTML5 DnD — grip handle (GripVertical icon) on each row, visual feedback (opacity + border highlight), `reorderPoints(imageId, fromIndex, toIndex)` store action rewrites the points array in-place preserving other-image points
- **Scroll Wheel Zoom**: Default enabled; wheel event attached with `passive: false` on the canvas container, uses refs (`viewportRef`, `scrollWheelZoomRef`) to avoid stale closures, step = 0.12 per tick, clamped 0.1–5×
- **Scroll Wheel Toggle**: Toggle button in left sidebar (ImageViewer.tsx) under "Scroll Wheel" section — blue when on, gray when off; `scrollWheelZoom` / `toggleScrollWheelZoom` in ui-slice

### ✅ Store Refactoring & Auto-Save (Feb 2026)
- **Modular Architecture**: Refactored 2352-line store into 14 focused slices (100% type-safe)
- **Auto-Save System**: 30s intervals, recovery modal, floating status indicator
- **Data Loss Prevention**: Auto-recovery on browser crash, stale data protection (24h)
- **Files**: New slices in `/src/stores/slices/`, `/src/lib/autosave.ts`, `/src/components/AutoSave*.tsx`

### ✅ Production Readiness Enhancements (Feb 2026)
- **Error Boundary**: Full crash prevention with recovery UI
- **Centralized Constants**: 300+ line config file (`/src/lib/constants.ts`)
- **Enhanced Validation**: Magic byte security, file size limits, compression integrity
- **Toast System**: Professional feedback for all operations (Sonner library)
- **Progress Indicators**: Loading states, progress bars, TIFF conversion feedback

### ✅ Canvas Layout Fixes (Feb 2026)
- **Fluid Canvas Height**: Removed hardcoded `h-[800px]` from `ImageCanvas.tsx` — canvas now fills full available vertical space (`h-full` chain through Card, CardContent, container div)
- **Image Centering Fix**: Canvas area left padding accounts for the absolute-positioned `LeftSidebar` (`w-60` = 240px). Changed from `p-3` to `py-3 pr-3 pl-[252px]` when an image is loaded, so `object-contain` centers the X-ray in the visible area between both sidebars
- **Files changed**: `ImageCanvas.tsx` (h-full chain), `CephalometricAnalyzer.tsx` (conditional left padding)

### ✅ Canvas Drag Adjustments & UI Fixes (Feb 2026)
- **Keyboard Shortcuts**: B (brightness), C (contrast), Z (zoom) drag modes
- **Point Placement Fix**: Works with right sidebar hidden (moved logic to CephalometricAnalyzer)
- **Single-Use Modes**: Auto-deactivate after adjustment, resume point placement
- **Visual Feedback**: Floating pill indicator, cursor changes, value display
- **Click Animations**: Blue ripple pulse effect when placing points on canvas
- **Simplified Zoom**: Single "Reset View" button for brightness, contrast, and zoom

### ✅ PDF Export Enhancement (Feb 2026)
- **Dynamic Clinical Notes Box**: Bordered box appears below X-ray image when notes exist
- **Smart Layout**: Maintains current layout when no notes, adds box only when needed
- **Auto-Sizing**: Box height grows automatically to fit text content
- **Professional Styling**: Gray border, proper padding, title header, optimized typography
- **Page Overflow**: Intelligently moves to new page if box doesn't fit on current page

### Archived Features (v2.0-v2.3)
- ✅ Template Point/Line Connection Fix (v2 format with pointNames)
- ✅ Critical T2 Point & Go Intersection Calculation
- ✅ LM Cusp Restoration (occlusal plane, Wits calculations)
- ✅ Aesthetic Line Addition (Prn-Pog' orange line)
- ✅ Individual Line Rendering Modes (per-line extended/point-to-point)
- ✅ Export Template System (customizable filenames)
- ✅ Enhanced Comparison Mode (reordered columns, directory detection)
- ✅ Intelligent Image Compression (50-70% size reduction)
- ✅ Undo Functionality (Ctrl+Z, 10-point history)
- ✅ Google OAuth Authentication Gate (web only) — **removed entirely July 2026**
- ✅ Windows/macOS Cross-Platform Builds

## Branding & Logo

**Official Logo**: `/public/cephalyzer-logo.jpg` (402x396px JPEG, 26KB)
- **App Header**: Displayed in main app navigation bar (40px height)
- **Landing Page**: Used in navigation, hero section, launch section, footer, and favicon
- **Favicon**: Set in both `index.html` and Next.js metadata
- **Source**: Original logo at `/home/drilon/App-Vite/Cephalyzer Logo.JPEG`
- **Deployed**: Live on cephalyzer.com

## Marketing Landing Page ✅ LIVE

**Location**: `/home/drilon/App-Vite/landing-page/`
**Live URL**: https://cephalyzer.com

Next.js 16 marketing site matching app aesthetic:
- **Tech**: Next.js 16, Tailwind CSS, Lucide icons
- **Deployment**: Vercel (DEPLOYED)
- **Commands**: `npm run dev` (port 3000), `npm run build`, `npm start`
- **Sections**: Hero, Features Grid (6 cards), Benefits, Launch CTA, Disclaimer, Footer
- **Emphasis**: Customizability, web-based, no installation, manual placement
- **Files**:
  - `app/page.tsx` (main landing page)
  - `app/app/page.tsx` (redirect to /app/index.html)
  - `app/layout.tsx` (SEO + logo metadata + Google Analytics)
  - `app/globals.css`, `tailwind.config.ts`
- **Logo**: Official Cephalyzer logo in all sections (nav, hero, launch, footer)
- **All CTAs**: Link to `/app` for main application
- **Analytics**: Google Analytics G-49RMEYQCTH integrated
- **Status**: Production-ready and live

## Deployment Structure ✅ LIVE

**Production URLs**:
- `https://cephalyzer.com` → Landing page (Next.js)
- `https://cephalyzer.com/app` → Main application (Vite build integrated into Next.js)

**Deployment Status**: ✅ DEPLOYED & WORKING
- **Platform**: Vercel
- **Project**: landing-page
- **Domain**: cephalyzer.com (custom domain configured)
- **Last Deploy**: Feb 2026

**Deployment Process**:
1. Run `/home/drilon/App-Vite/deploy.sh` - automated build and deployment script
2. Or manually:
   ```bash
   cd /home/drilon/App-Vite/vite-project && npx vite build --mode production
   cp -r dist/* ../landing-page/public/app/
   cd ../landing-page && vercel --prod --yes
   ```

**Configuration**:
- Vite `base` path: `/app/` in production, `./` in development (auto-configured)
- Next.js serves Vite build from `public/app/` directory
- Next.js redirect page at `/app` → `/app/index.html`
- All landing page CTAs link to `/app`
- Google Analytics: `G-49RMEYQCTH` (active on both landing page and app)

**Documentation**: See `/home/drilon/App-Vite/DEPLOYMENT.md` for complete deployment guide

---

*Professional cephalometric analysis for orthodontic X-ray evaluation with comprehensive measurement tools, anatomical overlays, and clinical reporting.*
