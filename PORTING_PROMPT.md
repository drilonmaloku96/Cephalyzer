# Task: Port Cephalyzer features into the embedded copy of this app

You are porting features (plus small build fixes) from the reference Cephalyzer repo at
`/Users/drilon/Coding/Cephalyzer` (app code under `vite-project/`) into another app that
contains its own version of this cephalometric analyzer. The reference implementation is
complete, working, and browser-verified — read it from the repo; do not redesign it.

> **First check**: if the target app embeds Cephalyzer as an **iframe of this same codebase**
> (DentVault does — see `vite-project/CLAUDE.md`, "Embedded in DentVault"), do NOT port
> anything. Just run `npm run sync-ceph` from the DentVault repo, which builds this app with
> `--mode electron` and copies `dist/` into the host. Only port manually if the target app has
> a genuinely separate/forked implementation of the analyzer.

## Feature 1 — Comparison-mode superimposition rework

Reference: `vite-project/src/lib/comparison-render.ts` (core), plus `ComparisonPage.tsx`,
`ComparisonAnatomicalCanvas.tsx`, `SimpleComparisonExport.tsx` in
`vite-project/src/components/cephalometric/`.

Previously the two loaded tracings were only translated so each file's S point sat at the
canvas center. Now superimposition has four parts, all in the shared renderer:

1. **Translation** — unchanged: each tracing anchored at its own S point (`getAnchorPoint`).
2. **Rotation** (`ComparisonAlignment` type, `computeRotations`): each tracing rotates about
   its S anchor so a reference line is parallel across files. Modes: `'NL'` (default —
   palatal plane Spa–Spp, falling back to S–N), `'SN'` (S–N lines), `'S'` (none, legacy).
   Invariants: the SAME landmark pair must be placed in ALL files (never compare an Spa–Spp
   line to an S–N line); rotations are normalized to (−π, π]; |rotation| > 45°
   (`MAX_ALIGNMENT_ROTATION`) is discarded as landmark/facing error. Layer 0 (file 1) is the
   rotation reference and stays unrotated.
3. **Scale** (`computeContentScales`): mm-normalised when ≥2 files carry a
   `referenceScale.scaleFactor` (px/mm), using the minimum canvas-px-per-mm so nothing
   overflows — unchanged. NEW fallback: when fewer than 2 files are calibrated, normalise on
   S–N pixel length with the identical min-target structure (uncalibrated image dimensions
   are arbitrary; matching an anatomical distance beats not normalising).
4. **Auto fit + center** (`computeLayerTransforms`): the default view fits and centers the
   union bounding box of all placed points (transformed by each layer's rotation+scale about
   its anchor). One shared offset + one shared fit factor for all layers, so superimposition
   is mathematically unaffected. 0.85 fill margin (overlay curves bulge past the landmark
   bbox); guard degenerate bboxes (≤1px). This fixes the tracings loading off-center —
   centering on S itself leaves the anatomy (which extends antero-inferiorly from S) hanging
   toward a corner.

Per-layer transform order (see `applyLayerTransform`):
`canvas = center + viewportTranslate + viewportScale · (offset + contentScale · R(p − anchor))`
Stroke widths divide by `viewportScale · contentScale` so they stay constant on screen.

UI: a "Superimposition" radio card (3 modes, NL default) next to the visibility controls in
`ComparisonPage`; the mode is passed BOTH to the screen canvas AND to the PDF export
(`renderComparisonToDataUrl(layers, w, h, alignment)`) so screen = PDF always. The canvas
legend text reflects the active mode (`ALIGNMENT_LEGEND` in `ComparisonAnatomicalCanvas`).

## Feature 2 — Analysis click-to-highlight

Reference: `MEASUREMENT_GEOMETRY` in `vite-project/src/lib/measurement-calculations.ts`;
`highlightedMeasurement` state in `vite-project/src/stores/slices/ui-slice.ts` (+ `types.ts`);
row handling in `Analysis.tsx`; `resolveMeasurementHighlight` + the highlight render pass +
chip in `ImageCanvas.tsx`.

Clicking a measurement row in the Analysis tab draws that measurement's defining geometry on
the X-ray canvas and accents the row, so users can see exactly how each value is constructed
(e.g. SNA → N–S and N–A segments with an arc at N).

- **Geometry map**: `MEASUREMENT_GEOMETRY: Record<string, MeasurementGeometry>` lives in the
  measurement engine file, next to the calculations, and mirrors them 1:1 — segments as
  landmark-NAME pairs, optional `vertex` (arc anchor; vertex is the first name of each
  segment pair), optional `perpendicular: { from, to: [a, b] }` for point-to-line distances.
  Wits additionally draws the A→OA and B→OB projection legs. Copy the map verbatim; if the
  target app's landmark names differ, translate the names, not the structure. **Rule: any
  future calculation change must update this map in the same commit.**
- **State**: `highlightedMeasurement: string | null` + `setHighlightedMeasurement` in the UI
  store slice. Row click toggles (same row → null). Cells with their own click actions
  (standard-edit, actions column) get `stopPropagation` so they don't toggle the highlight.
- **Resolution** (`resolveMeasurementHighlight`): standard names resolve via the geometry map
  against PLACED points only (x ≥ 0 && y ≥ 0); missing points silently drop out so partial
  constructions still highlight. Custom angles resolve via their stored `lineIds`
  (line_line) or `pointIds` (three_point); custom distances via `pointIds` (point_point) or
  `pointId`+`lineId` (point_line, rendered as line + perpendicular). Perpendicular foot =
  scalar projection onto the infinite line (`perpendicularFoot`).
- **Rendering** (drawn LAST, on top of everything): accent `#22d3ee` (cyan-400). Segments:
  7px glow underlay at 0.25 alpha + 2.2px crisp line, round caps. Perpendicular: 1.5px
  dashed [5,4] from the point to the foot, 5×5 filled square at the foot. Vertex arc: radius
  30, 1.5px, between the two rays from the vertex — canvas `arc()` sweeps clockwise with
  y-down, so if the clockwise sweep from a1 to a2 exceeds π, swap them to always trace the
  inner angle. Ring every involved landmark (radius 8, deduped by point id). The highlight
  renders even when the points/lines/soft-tissue layers are toggled off (explicit intent —
  adjust the early-return gate).
- **Feedback**: highlighted row gets a cyan background + left accent border + cyan name; the
  canvas shows a chip (top-left) with the measurement name and an ✕ button. Clearing:
  re-click the row, the ✕, or Escape (added to the existing keydown handler).

## Feature 3 — One-click .ceph load

Reference: `vite-project/src/components/cephalometric/LoadDialog.tsx` (`LoadCephButton`).

The toolbar "Load .ceph" button opens the OS file picker **directly** via a hidden
`input[type=file] accept=".ceph"` — no intermediate dialog with a second "choose file" and
"Load" step. Flow: pick file → parse JSON → zod-validate (`safeValidateCephFile`) →
`loadCephFile`. All feedback is toasts (sonner): success `Loaded "<name>"`, corrupt-JSON
error, or the validation error with the first 3 detail lines as the toast description.
Reset `event.target.value` after reading so the same file can be re-picked.

## Feature 4 — Templates restore their saved angles & distances

Reference: `loadTemplate` in `vite-project/src/stores/slices/templates-slice.ts`.

Templates always SAVED custom angles/distances (with `lineNames`/`pointNames` for id-free
storage) but the loader used to discard them and reset to the app defaults. Now:

- **Standard clinical measurements** (not `isCustom`, name matches a default): keep the
  default's engine wiring (name-based lookups) and apply the template's
  `visible`/`standardValue`/`standardDeviation` on top.
- **Custom angles**: resolve `lineNames` → the freshly created template lines (line_line)
  or `pointNames` → template points (three_point); new ids, `value: 0` (recalculated).
- **Custom distances**: `pointNames` → `pointIds` (point_point) or `pointName`+`lineName`
  → `pointId`+`lineId` (point_line).
- Unresolvable entries: warn and skip — EXCEPT legacy non-custom entries with no stored
  names (vestigial template rows), which are skipped silently.
- Templates with no saved angles/distances at all (legacy v1) fall back to the full defaults.
- `standards` and `measurementDescriptions` are **always replaced** from the template
  (`template.analysisStandards || {}`) — never left over from the previous template.
- Related: `removeTemplate` clears `defaultTemplateId`/`lastUsedTemplateId` (+ the
  localStorage key) when the active template is deleted; `startFromScratch` also clears
  `referenceScale` (IP1/IP2 were just unplaced — a stale scale silently mis-scales).

## Feature 5 — .ceph load is an exact instance view

Reference: `loadCephFile` in `vite-project/src/stores/slices/templates-slice.ts`.

Opening a .ceph shows the analysis exactly as it was made, with zero permanent side effects:

- Angles/distances load **verbatim** — NO merging with the app's current defaults (the old
  merge resurrected deleted measurements and injected ones that didn't exist at save time).
  Defaults only when the field is absent entirely (legacy files).
- The file's `analysisStandards` go into live state ONLY — the old
  `updateTemplate(defaultTemplateId, { analysisStandards })` call, which permanently
  mutated the user's saved template, is removed.
- `isConfigurationModified: true` is set so no saved template claims "Active" while the
  file's configuration is on screen (and the instance can be saved as a template).
- The return path already exists: `setCurrentImage` auto-loads the user's default template
  on the next image upload (guarded by `isLoadingCephFile` during .ceph loads).

## Feature 6 — Distances are mm-only, engine-delegated

Reference: `calculateDistanceMeasurement` in `vite-project/src/stores/slices/distances-slice.ts`;
labels in `ImageCanvas.tsx` (freehand pass), `pdf-export-canvas.ts`, `DistanceManager.tsx`.

- The slice delegates ALL math to the measurement engine (`calculateSpecificDistance`,
  `calculatePointPointDistanceMm`, `calculatePointLineDistanceMm` in
  `measurement-calculations.ts`). This removed a drifted local Wits copy (raw Δx, unsigned)
  and a bug where custom point_line distances stored `px * 0.1` pseudo-mm even when
  calibrated (`calculateRealWorldDistance(point.id, point.id)` is always 0/falsy).
- Values are `undefined` when unplaced or uncalibrated — never a fake `0`, never pseudo-mm.
- **Display rule: mm only, everywhere.** No pixel figures anywhere: canvas/PDF freehand
  labels show the name alone when uncalibrated; DistanceManager shows
  `— (place IP1/IP2 for mm)`. Everything measures against the IP1/IP2 reference scale.

## Feature 7 — Unique names + synchronous distance creation

Reference: `AddDistanceDialog.tsx`, `AddAngleDialog.tsx`, `LineManager.tsx`,
`PointManager.tsx`, `NameDistanceDialog.tsx`, `distances-slice.ts`, `types.ts`.

Names are the app's foreign keys (standards, descriptions, `MEASUREMENT_GEOMETRY`, template
wiring all resolve by name), so:

- Every creation/rename path rejects duplicates with a toast: points (per image), lines,
  and measurements — angle and distance names share ONE namespace (check both lists).
- `addDistance` returns the new id; `AddDistanceDialog` calculates the value and writes
  template standards synchronously on that id (Zustand `set()` is sync — the old 200 ms
  find-by-name `setTimeout` hack is gone). It also stores `standardDeviation` on the
  distance itself.
- Freehand auto-names (`Distance N`) skip numbers already in use (count-based numbering
  reused a name after a deletion).
- Cosmetic but useful: `AngleManager`'s description handles `three_point` angles
  (landmark names joined with –) and falls back to the raw stored string when id lookup
  fails (default angles store landmark/line NAMES in their id fields by design).

## Small serialization fix

`ceph-export.ts` now writes `extendedMode` on exported lines — the zod schema always
declared it, but the exporter omitted it, so per-line extended/point-to-point rendering
modes were silently lost on every .ceph round-trip.

## Build fixes worth carrying over (if the target shares this code lineage)

- Duplicate narrow `declare global { Window.electronAPI }` blocks in `SettingsDialog.tsx`
  and `ImageUpload.tsx` shadowed the full declaration in `types/electron.d.ts` and broke
  `tsc -b`. Keep exactly one global declaration.
- `toRenderFile` in `ComparisonPage.tsx`: read `imageInfo?.width ?? 0` into locals before
  comparing, so strict TS narrows properly.

## How to verify the port

Follow the recipe in `.claude/skills/verify/SKILL.md` (repo root `.claude/`). Summary of
what was used to verify the reference implementation (headless Playwright, synthetic .ceph
fixtures — see `/private/…/scratchpad` scripts are gone, but the approach is simple):

1. **Superimposition**: generate fixture pair — same landmark set, file 2 rigidly rotated 8°
   about S, scaled 1.4× about S, translated, on a larger image (with `scaleFactor` scaled
   1.4× for the calibrated case; omitted for the S–N-fallback case). Load both, isolate each
   tracing via the visibility checkboxes, and compare canvas pixel bounding boxes: centers
   within ~5px and sizes within ~10px under NL and SN modes; clearly divergent under
   S-only. Also assert the both-visible content bbox is centered (±25px) and fills >55% of
   the canvas.
2. **Highlight**: load a .ceph with S/N/A/B/Pog + SNA/SNB angles + a specific distance;
   count cyan pixels (r<110, g>150, b>190) on the overlay canvas: 0 before click, >200
   after clicking SNA, 0 after re-click and after Escape; perpendicular measurement also
   lights up; switching rows keeps exactly one active highlight.
3. **Load/template/mm-only/instance (features 3–7)**: one-click picker fires `filechooser`
   with no intermediate dialog; corrupt file → error toast. Create two lines + a custom
   angle + a custom point_point distance (assert 25.0 mm from a 250 px pair at
   scaleFactor 10), duplicate names rejected; save as template → activate the standard
   template (customs gone) → reactivate (customs back, wired to their lines/points).
   Uncalibrated file: distance list shows `— (place IP1/IP2 for mm)` and NO `px` figure
   anywhere. Instance .ceph containing ONLY one custom angle: after load no default
   angles/distances appear, no template shows "Active", localStorage templates unchanged;
   Clear → upload a fresh image → the default template returns and the instance angle
   is gone. (Reference run: 27/27 checks.)

Keep the target app's conventions (store shape, styling system, naming) — port the design
and invariants, not necessarily the literal code.
