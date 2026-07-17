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
- **Comparison Mode**: Superimposed pre/post tracings (.ceph files only) registered at the S point with selectable rotational alignment (palatal plane parallel / S–N / none), mm-scale normalised (S–N length fallback), auto fit+centered, with color-coded overlays and a measurements table
- **Export**: PDF (A4) and .ceph format with intelligent compression (50-70% size reduction)
- **Anatomical Overlays**: 6 SVG-based overlays (nasal floor, cranial base, mandible, molars, incisors)
- **Multi-Format Support**: PNG, JPG, JPEG, GIF, TIF, TIFF with magic byte validation
- **Canvas Controls**: Keyboard shortcuts for brightness (B), contrast (C), zoom (Z) drag adjustments
- **Freehand Measure Tool**: Left-sidebar toggle → click any two spots on the X-ray to create a named distance measurement (e.g. airway width) with draggable endpoints and live recalc; rapid-fire until Esc
- **Template Editor**: Full-page editor (one button in the right sidebar) hosting all point/line/angle/distance/template builders — the sidebar itself shows only Analysis, Distances, Reference Scale
- **No sign-in**: the app opens directly in every context (web, Electron, DentVault embed)

## Architecture

### State Management (Zustand - Modular Slices)
Store refactored from 2352-line monolith to 14 focused slices (100% type-safe):

```
/src/stores/slices/
├── settings-slice.ts       - App settings
├── patient-slice.ts        - Patient data
├── image-slice.ts          - Image & viewport
├── points-slice.ts         - Landmarks (+ freehand carve-outs)
├── lines-slice.ts          - Connections
├── angles-slice.ts         - Angular measurements
├── distances-slice.ts      - Linear measurements (+ addFreehandMeasurement)
├── templates-slice.ts      - Template CRUD (largest slice, ~1100 lines)
├── ui-slice.ts             - UI state (placement sequence, measure tool, highlight)
├── calculations-slice.ts   - Math
├── types.ts                - Interfaces
├── utils.ts                - Helpers
├── defaults.ts             - Default values
└── index.ts                - Store composition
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
│   ├── LeftSidebar (image controls, measure tool, clinical notes)
│   └── ConfigurationTabs (Analysis, Distances list, Reference Scale, Template Editor button)
├── Full-Page Views (early-return in CephalometricAnalyzer)
│   ├── ComparisonPage (pre/post superimposition)
│   └── TemplateEditorPage (PointManager, LineManager, AngleManager, DistanceManager, TemplateManager)
├── Management Components
│   ├── PointManager, LineManager, AngleManager
│   ├── TemplateManager, Analysis, NameDistanceDialog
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
- **Loading is an exact instance view**: the file's configuration is shown verbatim (no
  default merging, no writes to saved templates); the user's normal template returns on
  the next image upload — see *One-Click .ceph Load & Template System Fixes* below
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
- `MEASUREMENT_GEOMETRY` (same file) maps every named measurement to its defining
  segments/vertex/perpendicular/referenceLine by landmark name — it powers the click-to-highlight
  in the Analysis tab (`highlightedMeasurement` in ui-slice, rendered by ImageCanvas in cyan,
  including the dashed angle/reference-line extensions — see *Angle & Reference-Line Highlight
  Extensions* below). **Update it together with any calculation change** or the highlight will
  show the wrong construction while the number stays right.
- Harmony Box ladder data is shared via `/src/lib/harmony-data.ts` (screen + PDF).
- `clearAllPoints` also clears `referenceScale` (IP1/IP2 are unplaced, the scale is stale).
- Numeric regression tests: compile the engine standalone (`npx tsc src/lib/measurement-calculations.ts --outDir <tmp> --module commonjs`) and assert mirror-invariance + constructed-geometry values; the engine file must stay dependency-free so this works.

### Comparison Mode — shared modules (same single-source rule)

Comparison mode (`ComparisonPage.tsx`) is **independent of the main app store** — everything
is derived from the two loaded .ceph files. Two shared modules enforce screen = PDF:

- `/src/lib/comparison-data.ts` — `computeComparisonData(ceph1, ceph2)` merges both files'
  measurements (via the engine's `getAllMeasurements`, standards from the files). Consumed by
  `ComparisonMeasurementsTable` (screen) and `SimpleComparisonExport` (PDF). Missing standard →
  `standardMean/standardDeviation: null`, status `'none'` (never fake `0 ± 0`).
- `/src/lib/comparison-render.ts` — `renderComparisonScene` draws both tracings (SVG overlays +
  soft-tissue bezier) with full superimposition constraints: **translation** at each file's S
  point; **rotation** about S per the `alignment` option (`'NL'` default: palatal planes Spa–Spp
  parallel, falling back to S–N; `'SN'`: S–N lines aligned; `'S'`: none — rotations >45° are
  ignored as landmark/facing errors, and the same landmark pair is required in ALL files so only
  like lines are compared); **scale** mm-normalised when both files have a `referenceScale`,
  else normalised on S–N length (uncalibrated pixel sizes are arbitrary). The default view is
  **auto fit+centered** on the union bbox of placed points (a shared shift/fit, so
  superimposition is unaffected) — never center on S itself, the tracing hangs off-canvas.
  The alignment mode is UI state in `ComparisonPage` passed to both the screen canvas and
  `SimpleComparisonExport` so screen = PDF. Screen canvas uses dashed dark-theme rendering;
  `renderComparisonToDataUrl` produces the PDF image (white bg, continuous lines) — never
  screenshot/pixel-munge the screen canvas for export.

Rules: **.ceph files only** (image uploads are rejected with a toast — images have no S point or
measurements); zoom is a single controlled value (wheel ⇄ slider synced, pan preserved across
zoom); overlays are generated on load from points via `overlay-generator.ts` when the file has
no pre-rendered `anatomicalOverlays`. Verification recipe (synthetic .ceph fixtures, Playwright
drive, superimposition check): `../.claude/skills/verify/SKILL.md`.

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
- **Freehand measurements are patient data** — see the freehand invariants below; they must never
  end up in a template

### Freehand Measurements — invariants (MANDATORY)

The measure tool (`measureToolActive` in ui-slice) creates two `type: 'freehand'` points plus a
`point_point` distance with `isFreehand: true` (`addFreehandMeasurement` in distances-slice).
Rules every consumer must preserve:

- **Never in templates**: excluded from `TemplateManager.handleSaveTemplate`, from
  `importTemplate`'s .ceph→template reconstruction, and never sets `isConfigurationModified`
  (creation, deletion, endpoint drags). `loadTemplate` explicitly carries current-image freehand
  points/distances across template switches.
- **Hidden from landmark UI**: filtered out of PointManager (whose drag-reorder indices are
  translated back to the unfiltered store array — keep that mapping if you touch reordering),
  AddDistanceDialog/LineManager selects, the auto placement sequence (`ui-slice`,
  `CephalometricAnalyzer`, `FloatingPointIndicator` all filter `type !== 'freehand'`), and the
  landmark visibility toggle — visibility is governed solely by the distance's `visible` flag.
- **Deletion cascades**: `removeDistance` on an `isFreehand` distance also deletes its two
  endpoint points; `clearAllPoints` deletes freehand points/distances outright instead of
  resetting them to the (-1,-1) unplaced sentinel (which would feed them into auto-placement).
- **Honest units — mm only**: value is mm only via the IP1/IP2 `referenceScale`; without a
  scale the stored `value` stays `undefined` and **no number is shown anywhere** (canvas/PDF
  labels show the name only, DistanceManager shows "— (place IP1/IP2 for mm)"). Pixels are
  never displayed and the legacy `pixelDistance * 0.1` pseudo-mm fallback is gone for ALL
  distance types (applies to custom point_point/point_line too, not just freehand).
- **Serialization**: `isFreehand` is mapped in `ceph-export.ts` AND declared in
  `ceph-validation.ts`'s zod `distanceSchema` (zod strips undeclared keys on parse), and
  `'freehand'` is in the zod point-type enum — dropping either silently breaks .ceph round-trip.
- **Canvas**: endpoints are drawn/hit-tested only by the freehand pass in `ImageCanvas.tsx`
  (emerald, draggable handles, live label); Escape priority is pending pair → tool off →
  dragAdjust/highlight, with `preventDefault` so the embedded NAVIGATE_BACK handler doesn't fire.
- No Ctrl+Z coverage by design (points are born placed; the Distances delete button is the undo).

### Performance Optimizations
- Platform-specific rendering and GC (Windows D3D11, macOS hardware acceleration)
- Batch updates and deferred recalculations
- Template auto-persistence to localStorage
- Intelligent image compression (50-70% reduction, <1s processing)
- Canvas-based JPEG encoding with progressive quality (0.6-0.8)

## Recent Updates (Last 3 Months)

### ✅ One-Click .ceph Load & Template System Fixes (July 2026)
- **Load .ceph is one click**: the toolbar button opens the OS file picker directly
  (`LoadCephButton` in `LoadDialog.tsx`); validation/load feedback moved to toasts —
  the old two-step dialog (choose file, then press Load) is gone.
- **.ceph load is an exact instance view**: the file's points/lines/angles/distances/
  standards are loaded verbatim — NO merging with the app's current defaults (which used
  to resurrect deleted measurements and add ones that didn't exist when the analysis was
  made) and NO writing the file's standards into the user's saved templates (the old
  `updateTemplate(defaultTemplateId, …)` call permanently mutated them). The file's
  configuration applies to that viewing session only: `isConfigurationModified` is set so
  no saved template claims "Active", and the next image upload auto-loads the user's
  normal default template again (`setCurrentImage` → `loadTemplate`). Defaults remain the
  fallback only for legacy files lacking the angles/distances fields entirely.
- **Templates now restore their saved angles/distances**: `loadTemplate` reconstructs
  custom angles (via stored `lineNames`/`pointNames`) and custom distances (via
  `pointNames`/`pointName`+`lineName`) against the freshly created points/lines, and
  applies per-template standards/visibility onto the default clinical measurements.
  Previously it always reset to `createDefaultAngles()`/`createDefaultDistances()`,
  silently dropping every custom measurement the template had saved. Templates without
  saved angles/distances (legacy v1) still fall back to the full defaults.
- **Template switch replaces standards/descriptions** instead of leaving the previous
  template's values behind when the new template defines none.
- **Distances slice delegates to the engine**: `calculateDistanceMeasurement` now calls
  `calculateSpecificDistance` / `calculatePointPointDistanceMm` / `calculatePointLineDistanceMm`
  — this removed a drifted local Wits copy (raw Δx, unsigned) and a bug where custom
  point-line distances always stored `px * 0.1` pseudo-mm even when calibrated. Values
  are `undefined` (rendered “—”) when unplaced/uncalibrated — never a fake 0 or pseudo-mm.
- **Distances are mm-only, everywhere**: uncalibrated distances show no number at all —
  no px display (canvas/PDF freehand labels show the name only; DistanceManager prompts
  “place IP1/IP2 for mm”). Everything is measured against the IP1/IP2 reference scale.
- **Unique names enforced at creation/rename** (points, lines, angles, distances — angle
  and distance names share one namespace): names are the lookup key for standards,
  descriptions, `MEASUREMENT_GEOMETRY` and template wiring, so duplicates corrupt those
  lookups. Guards live in the managers/dialogs (toast error); freehand auto-names skip
  already-used numbers. `addDistance` now **returns the new id** — AddDistanceDialog acts
  on it synchronously (the 200 ms find-by-name `setTimeout` hack is gone).
- **`.ceph` round-trip keeps `extendedMode`** (was exported never, so per-line
  extended/point-to-point modes were lost on save/load).
- **`startFromScratch` clears `referenceScale`** (same stale-scale reasoning as
  `clearAllPoints`); **`removeTemplate`** clears the active/last-used pointers when the
  active template is deleted; **AddDistanceDialog** stores `standardDeviation` on the
  distance; **AngleManager** describes three-point angles (was “Unknown”).
- **Verified**: headless Playwright, 27 checks — one-click picker (no intermediate dialog),
  valid/corrupt file toasts, custom line+angle+distance creation, real-mm value (25.0 at
  scaleFactor 10), duplicate name rejection (distance + line), template save → switch away
  (customs removed) → reactivate (customs restored and correctly wired), mm-only display
  when uncalibrated (no px anywhere), .ceph instance view (no default resurrection, no
  template mutation, no Active badge) and return to the normal template on next upload.

### ✅ Freehand Measure Tool & Template Editor Page (July 2026)
- **Freehand distance tool**: "Measure Distance" toggle in the left sidebar (Tools section) —
  click any two arbitrary spots on the X-ray to create a named measurement (e.g. airway width)
  outside the fixed 40-landmark set. Rapid-fire (tool stays active per pair; Esc cancels the
  pending click, then exits), naming dialog on completion (`NameDistanceDialog.tsx`; cancel
  deletes the pair), endpoints draggable afterward with live recalc (first canvas point-drag in
  the app: `hitTestFreehandEndpoint` + drag branch in `ImageCanvas.tsx` mouse handlers, guarded
  by `wasDraggingEndpointRef` like the drag-adjust modes). Rendered by a dedicated emerald pass
  (segment + handles + name·value pill) independent of the point/line layer toggles. Shows in
  the Distances list, Analysis results, PDF tracing (`pdf-export-canvas.ts`), and .ceph files.
  Store: `measureToolActive`/`pendingFreehandStart`/`namingFreehandDistanceId` (ui-slice),
  `addFreehandMeasurement` (distances-slice). Full invariants: *Freehand Measurements* above.
- **Right sidebar simplified**: `ConfigurationTabs` now has three sections — Cephalometric
  Analysis, Distances (`DistanceManager showAddDialog={false}`), Reference Scale — plus one
  **Template Editor** button. All builders (PointManager, LineManager, AngleManager, full
  DistanceManager, TemplateManager) moved to `TemplateEditorPage.tsx`, a full-page view using
  the ComparisonPage early-return pattern in `CephalometricAnalyzer` (Back button or Esc,
  dialog-open guard + `preventDefault` for embed compatibility).
- **Transform extraction**: the letterbox+pan+zoom math is shared via `getImageTransform()` in
  `ImageCanvas.tsx` (feeds `getCanvasCoordinates` and endpoint hit-testing).
- **Bug fixed en route**: `ceph-validation.ts` zod schema rejected unknown point types and
  silently stripped undeclared distance fields — `'freehand'` + `isFreehand` are now declared.
- **Verified**: headless Playwright, 38 checks — two-click create (mm exactly 25.0 with the
  25mm IP1/IP2 calibration, px when uncalibrated), rapid-fire, discard-on-cancel, endpoint drag
  updates list live, delete cascade leaves no orphan drawing, template save/load and .ceph
  export/import round-trips, editor page open/close, sidebar reduced to the 3 sections.

### ✅ Angle & Reference-Line Highlight Extensions (July 2026)
- **Non-vertex angle extensions**: clicking a non-vertex angle (e.g. `Interinzisalwinkel`,
  `1er-NA`, `1er-NB`, `ML-NSL`, `NL-NSL`, `ML-NL`, or a custom line-line angle) now dash-extends
  each ray from its near endpoint out to where the two lines actually cross, so the formed angle
  reads visually instead of showing two disconnected segments. Clipped to the image border if the
  crossing falls outside the picture or the lines are near-parallel. Vertex angles (SNA, ANB,
  H-Winkel, etc.) are unchanged — their shared landmark already shows the angle.
  `lineIntersection` / `computeAngleExtensions` / `clipToImageBounds` in `ImageCanvas.tsx`.
- **Reference-line extensions**: `Wits` now draws the real occlusal plane (`LM Cusp → UK IS1`)
  solid instead of just the inner `OA–OB` stub, dash-extending past its own endpoint when `OA`/`OB`
  (unclamped perpendicular projections, `findPerpendicularIntersection`) fall outside that segment.
  The mm perpendicular-distance measurements (`1er-NA (mm)`, `1er-NB (mm)`, `Kinngrübchen-NB (mm)`)
  dash-extend their reference line (`N–A`/`N–B`) past the nearer endpoint when the perpendicular
  foot lands beyond it — makes a misplaced landmark or off-segment construction easy to spot.
  New `referenceLine` field on `MEASUREMENT_GEOMETRY` (measurement-calculations.ts);
  `computeReachExtension` in `ImageCanvas.tsx`; same dashed cyan convention as the angle extensions.
- **Verified**: headless Playwright + synthetic `.ceph` fixtures — dashed extensions reach the true
  line-crossing point and clip at the image border on near-parallel lines; Wits renders the full
  `LM Cusp–UK IS1` span; `1er-NA (mm)` dash-extends past `A` to an out-of-segment perpendicular
  foot; SNA and other vertex angles show no regression (no extension drawn).

### ✅ Comparison Superimposition & Measurement Highlight (July 2026)
- **Comparison rotational alignment**: tracings now rotate about their S anchor so the palatal
  planes (Spa–Spp) are parallel across files — selectable "Superimposition" radio card in
  `ComparisonPage` (`Palatal planes parallel` default / `S–N lines aligned` / `S point only`).
  Same landmark pair required in ALL files; computed rotations >45° ignored (landmark/facing
  errors). Implemented in `comparison-render.ts` (`ComparisonAlignment`, `computeRotations`)
  so screen and PDF share it; `SimpleComparisonExport` receives the `alignment` prop
- **Comparison scale fallback**: when <2 files are mm-calibrated, scales normalise on S–N
  length instead of each file's arbitrary image dimensions (`computeContentScales`)
- **Comparison auto fit+center**: default view fits and centers the union bbox of placed
  points (shared shift+fit factor — superimposition unaffected); fixes tracings loading
  off-center (view used to center on S itself). `computeLayerTransforms` in the renderer
- **Analysis click-to-highlight**: clicking an Analysis row draws that measurement's defining
  geometry on the canvas in cyan — glowing segments, vertex arc, dashed perpendicular drop
  with foot marker, landmark rings — plus a row accent and an on-canvas chip with ✕.
  Re-click / Esc / ✕ clears; custom angles/distances resolve via their stored line/point ids.
  Geometry map: `MEASUREMENT_GEOMETRY` in the engine (see rule above); state:
  `highlightedMeasurement` in ui-slice; rendering: `resolveMeasurementHighlight` + highlight
  pass in `ImageCanvas.tsx` (drawn last, even when point/line layers are hidden)
- **Build fixes**: removed duplicate narrow `Window.electronAPI` declarations in
  `SettingsDialog.tsx`/`ImageUpload.tsx` that shadowed `electron.d.ts` (broke `tsc -b`);
  fixed `imageInfo` undefined-narrowing in `ComparisonPage.toRenderFile`
- **Verified**: headless Playwright + synthetic .ceph fixtures — a copy rotated 8°/scaled
  1.4×/translated superimposes within ~1px under NL and SN modes (and visibly drifts under
  S-only); uncalibrated pair aligns via S–N fallback; highlight pixel-count checks 8/8

### ✅ Comparison Mode Rework (July 2026)
- **Shared modules**: `/src/lib/comparison-data.ts` (measurement merge, screen = PDF) and `/src/lib/comparison-render.ts` (canvas scene, screen + PDF) — removed ~200 lines of duplicated measurement logic and the store-based PDF path that could disagree with the screen
- **Correct superimposition**: each file transformed by its own image dimensions; mm-scale normalisation via each file's `referenceScale` so different radiograph resolutions align (verified: identical anatomy at 1.4× resolution superimposes pixel-perfectly)
- **.ceph only**: removed fake image upload path (advertised PNG/JPG/TIFF but rendered nothing and discarded converted TIFFs); clear toasts for wrong type / corrupt JSON / point-less files
- **Zoom/pan fixed**: wheel ⇄ slider two-way sync, pan preserved across zoom changes, "Reset view" button, device-pixel-ratio rendering
- **Honest statuses**: measurements without a standard show `-` / neutral ○ instead of fabricated `0 ± 0` red alerts; `?? null` so Wits/ANB of exactly 0 survive
- **PDF export**: image rendered fresh offscreen (white bg, continuous lines, legend) instead of pixel-munging the dark screen canvas; page-break handling for long tables; compression enabled (4.5MB → 49KB)
- **Deleted**: unused `ComparisonExportDialog.tsx`, dead code after `return`, unused state/refs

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
