---
name: verify
description: Build, launch, and drive Cephalyzer (vite-project) to verify changes at the browser surface.
---

# Verifying Cephalyzer changes

## Build / launch
- App lives in `vite-project/`. Dev server: `npm run dev -- --port <port>` (from `vite-project/`), serves at `http://localhost:<port>/`. Ready in ~3s.
- `npm run build` for a production sanity check (`--mode electron` for the DentVault embed — never plain build for embed sync).

## Driving the UI
- Playwright works headless. The repo does not depend on playwright — `npm init -y && npm install playwright` in a scratch dir, and run `npx playwright install chromium-headless-shell` if the cached browser build doesn't match.
- No sign-in. A tutorial popup may appear on load — press Escape or click Skip.
- Toasts are sonner: assert on `[data-sonner-toast]` inner texts.
- Main analyzer: "Compare" button (role=button, name "Compare") opens comparison mode.

## Comparison mode specifics
- Needs `.ceph` files. Synthesize them as JSON: `{ metadata: { imageInfo: { width, height } }, referenceScale: { scaleFactor /* px per mm */, ... }, points: [{ id, name, x, y, type, visible, imageId }], lines: [], angles: [...], distances: [] }`. Landmarks needed for overlays: S, Ba, Ar, Go, Me, Pog (+ 'OK Ap1'/'OK IS1', 'UK IS1'/'UK AP1' for incisors, Spp/Spa/A for nasal floor); ≥3 points with `type: 'soft_tissue'` for the profile curve. Angles need `{ name, type: 'specific', visible: true, isCustom: false, standardValue, standardDeviation }` for SNA/SNB/ANB etc.
- Upload inputs are hidden `input[type=file]`; after File 1 loads, its input unmounts, so `nth(0)` targets File 2's input next.
- Good superimposition test: same anatomy at 1.4× coordinates with 1.4× scaleFactor must overlap pixel-perfectly (compare canvas bounding boxes of red-only vs blue-only via visibility toggles + `getImageData`).
- PDF export fires a browser `download` event; check `%PDF-` header and size.

## Numeric checks without the browser
- `src/lib/measurement-calculations.ts` is dependency-free by design; `src/lib/comparison-data.ts` only depends on it. Compile standalone with a tsconfig mapping `@/*` → `src/*`, then hook `Module._resolveFilename` in node to resolve the alias, and assert on `computeComparisonData` output.
