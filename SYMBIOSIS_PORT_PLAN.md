# Port Plan: Symbiosis Cephalyzer changes → standalone Cephalyzer

> **STATUS: EXECUTED (July 2026).** All 8 steps implemented in this repo (the Symbiosis
> workspace was deleted before the port, so the bridge code was re-implemented from this
> plan's descriptions rather than copied). Both save-path bug fixes applied. Verified with
> an automated iframe-harness test (15 checks: embedded boot without AuthGate, toolbar
> gating, LOAD_IMAGE, save dialog, SAVE_CEPH/SAVE_PDF round-trips, NAVIGATE_BACK, and
> top-level web AuthGate regression). `npm run sync-ceph` in DentVault builds + copies the
> embed. Kept for reference — do not re-execute.
>
> **Superseded detail:** step 8's AuthGate gating is moot — AuthGate, `supabase.ts`, and the
> `@supabase/supabase-js` dependency were removed entirely later the same day (no sign-in in
> any context). Tutorial/Analytics remain gated to `isPublicWeb()`.

> **For the implementing agent.** This plan carries the changes made to the Cephalyzer copy
> inside `/Users/drilon/Coding/CEPH-VAULT SYMBIOSIS/Cephalyzer/vite-project/` back into this
> standalone repo (`/Users/drilon/Coding/Cephalyzer/vite-project/`). Both trees sit on the same
> git commit (`b6a0383`, v2.4) with uncommitted work on each side; everything below was derived
> from a full `diff -rq` of the two `src/` trees. Work in THIS repo only. Do not commit.

## Headline finding — read first

> **Update (July 2026):** since this plan was written, THIS repo received the calculation
> fixes from `CALCULATION_REVIEW.md` (consolidated engine in `measurement-calculations.ts`,
> rewritten `pdf-measurements.ts`, edits in Analysis/HarmonyBox/pdf-harmony-box/stores/
> constants/default-templates, new `harmony-data.ts`). The Symbiosis copy does NOT have these
> fixes — so those files now differ deliberately. **Never copy calculation files FROM
> Symbiosis over the fixed ones here.** The port steps below are unaffected:
> `getAllMeasurements` kept its signature, and steps 1–8 touch only the save/load/UI layer.

**The calculation engine WAS byte-identical between the two copies when audited.** `calculations-slice.ts`,
`angles-slice.ts`, `points-slice.ts`, `types.ts`, `measurement-calculations`, geometry helpers,
templates, and `default-descriptions.ts` have **zero differences**. There is nothing to port in
the math. All Symbiosis changes are in **save/export/load mechanics and UI behavior**:

Exactly **9 files** differ. Inventory:

| # | File | What changed in Symbiosis | Action |
|---|------|---------------------------|--------|
| 1 | `src/lib/ceph-export.ts` | New `saveCephToParent()` (~150 lines appended) | Port verbatim |
| 2 | `src/lib/pdf-export-main.ts` | Iframe branch: PDF routed via `SAVE_PDF` postMessage | Port verbatim |
| 3 | `src/components/cephalometric/ImageUpload.tsx` | `LOAD_IMAGE` / `LOAD_CEPH` postMessage handlers | Port verbatim |
| 4 | `src/stores/slices/ui-slice.ts` | `scrollWheelZoom` persisted to localStorage | Port verbatim |
| 5 | `src/hooks/useScrollIndicator.ts` | New file (scroll-arrow hook) | Copy file |
| 6 | `src/components/cephalometric/LeftSidebar.tsx` | Scroll indicator arrow on sidebar content | Port |
| 7 | `src/components/cephalometric/CephalometricAnalyzer.tsx` | Save dialog + vault save flow + right-panel scroll arrow; **removed** Export/Load/Compare/Clear/AutoSave | Port **selectively** (see step 7) |
| 8 | `src/components/AuthGate.tsx` | `__TAURI_INTERNALS__` counts as desktop | Port (one line) |
| 9 | `src/App.tsx` | **Stripped** AuthGate/Tutorial/Analytics entirely | **Do NOT port** — gate at runtime instead (step 8) |

`vite.config.ts` and `package.json` are identical — no build/dependency changes needed.
All helpers the ported code relies on already exist here: `imageToBase64`, `canvasToBase64`,
`getAllMeasurements`, `validateFileSize`, `CephExportData` (in `ceph-export.ts`),
`safeValidateCephFile` (`src/lib/ceph-validation.ts`), `loadCephFile` (store), and
`src/components/ui/checkbox.tsx`.

## Goal

One codebase serves both targets:
- **Public web / Electron** (cephalyzer.com, desktop): unchanged behavior — AuthGate, Tutorial,
  Analytics, ExportDialog, LoadDialog, Compare, AutoSave all stay.
- **Embedded in DentVault** (iframe inside the Tauri app): the vault save/load flow activates.

After this port, the Symbiosis Cephalyzer fork can be retired: DentVault embeds a build of THIS
repo (`npx vite build --mode electron`, dist copied to `DentVault/static/cephalyzer/`).

## Environment detection (new, do this first)

Create `src/lib/embed.ts`:

```ts
/** True when running as an iframe inside DentVault (not Electron, not top-level web). */
export function isEmbedded(): boolean {
  return window.parent !== window && !(window as any).electronAPI?.isElectron
}

/** True when served from the public website — the only context where auth/analytics apply. */
export function isPublicWeb(): boolean {
  return !isEmbedded()
    && !(window as any).electronAPI?.isElectron
    && !(window as any).__TAURI_INTERNALS__
}
```

Use these helpers everywhere below instead of re-deriving `window.parent !== window` inline.

---

## Steps

### 1. `src/lib/ceph-export.ts` — add `saveCephToParent`

Append the entire `saveCephToParent(fileName: string): Promise<void>` function from the
Symbiosis file (lines ~601–747; it is purely additive — the first ~600 lines are identical).
It builds the same `CephExportData` payload as `exportCephFile` (TIFF→PNG base64 fallback via
`canvasToBase64`, anatomical overlay SVG via dynamic `import('./overlay-export')`, template
standards/descriptions, points/lines/angles/distances, measurement snapshot), validates size,
then posts `{ type: 'SAVE_CEPH', content, filename }` to `window.parent` and waits for
`SAVE_CEPH_RESULT` with a **15 s timeout**, driving loading/success/error toasts.

### 2. `src/lib/pdf-export-main.ts` — iframe PDF routing

In "SECTION 11: Export to File", **before** the existing Electron branch, insert the Symbiosis
block: if `isEmbedded()`, emit the PDF as base64 (`pdf.output('datauristring')`), post
`{ type: 'SAVE_PDF', base64, filename }` to the parent, and wait for `SAVE_PDF_RESULT` with a
**30 s timeout** + toasts (copy the block verbatim from Symbiosis lines ~478–514, but replace the
inline `window.parent !== window && !window.electronAPI?.isElectron` check with `isEmbedded()`).
Electron and browser download paths below it stay untouched.

### 3. `src/components/cephalometric/ImageUpload.tsx` — parent → iframe loading

Port the `useEffect` message listener plus the three stable refs
(`processFileRef`, `setPatientNameRef`, `loadCephFileRef`) exactly as in Symbiosis:

- `LOAD_IMAGE { url, name, patientName }` → `fetch(url)` → `File` → `processFileRef.current(file)`
- `LOAD_CEPH { content, patientName }` → `JSON.parse` → `safeValidateCephFile` →
  `loadCephFileRef.current(validation.data)`; toast on validation/parse failure.
- Destructure `loadCephFile` from the store; assign `processFileRef.current = processFile`
  right after `processFile` is defined (Symbiosis does this at the bottom of the component).

The refs pattern is deliberate — the effect runs once (`[]`) and must always call the latest
`processFile` without re-subscribing. Keep it.

### 4. `src/stores/slices/ui-slice.ts` — persist scroll-wheel zoom

Two changes, copy from Symbiosis:
- Initial value: `scrollWheelZoom: localStorage.getItem('cephalyzer_scroll_wheel_zoom') !== 'false'`
- `toggleScrollWheelZoom`: compute `next`, write it to the same localStorage key, then set state.

### 5. `src/hooks/useScrollIndicator.ts` — copy the new file verbatim

Copies exactly (30 lines): `useScrollIndicator(el: HTMLElement | null)` returning
`{ showArrow, scrollDown }`; scroll + ResizeObserver + MutationObserver driven; 24 px threshold;
`scrollBy 150 smooth`.

**Critical usage rule** (this is why it takes `HTMLElement | null` and not a ref):
consumers attach it with a `useState` callback ref — `const [el, setEl] = useState<HTMLDivElement | null>(null)`
+ `ref={setEl}` — NOT `useRef`. Components with conditional early returns (LeftSidebar) don't
have the node at mount; the state update on attach re-triggers the effect. Do not "simplify" to `useRef`.

### 6. `src/components/cephalometric/LeftSidebar.tsx` — sidebar scroll arrow

Port the Symbiosis structure: wrap the scrollable content in
`<div className="flex-1 relative overflow-hidden">` → inner `div` with `ref={setContentEl}`
(`useState` callback ref) + `h-full overflow-auto p-3 space-y-5`, and render the floating
`ChevronDown` button (`absolute bottom-2 left-1/2 -translate-x-1/2 z-50 …`) when `showArrow`.
Copy the exact JSX from Symbiosis — it is a pure wrapper change; the child sections
(Image Controls, Clinical Notes, …) are untouched.

### 7. `src/components/cephalometric/CephalometricAnalyzer.tsx` — **selective** port

Symbiosis **deleted** the standalone toolbar features. Do NOT mirror those deletions. Instead:

**Keep (unconditionally):** `ComparisonPage`/Compare button, `AutoSaveIndicator` + `startAutoSave`,
`handleExportData`, existing Harmony Box button.

**Add from Symbiosis:**
- State: `isSaving`, `showSaveDialog`, `saveCeph`, `savePDF`, `includeHarmonyBox`, `saveFileName`.
- `handleSave()` — derives default filename from `patientName` (sanitized) or the image name.
- `handleConfirmSave()` — sanitizes filename, `await saveCephToParent(fileName)` when `saveCeph`,
  then `exportToPDF(fileName, includeHarmonyBox, patientName || '')` when `savePDF`
  (PDF failure non-fatal), then posts `NAVIGATE_BACK` to the parent.
- The Save options `<Dialog>` (filename input, `.ceph` / PDF / harmony-box checkboxes,
  Cancel/Save footer) — copy the JSX verbatim **except for the bug fixes below**.
- Right-panel scroll arrow: `rightPanelEl` state ref + `useScrollIndicator`, wrapping the
  ConfigurationTabs panel exactly as Symbiosis does (relative wrapper + inner scroll div + arrow button).
- Imports: `Checkbox`, `Dialog…` parts, `ChevronDown`, `Save`, `saveCephToParent`, `exportToPDF`,
  `useScrollIndicator`, `toast`.

**Gate by environment:**
- Render the vault **Save** button + dialog only when `isEmbedded()`.
- When `isEmbedded()`, hide `<LoadDialog />`, `<ExportDialog />`, the Clear button, and the
  Compare button (the vault owns file lifecycle there); when not embedded, render them exactly
  as today and do not render the Save button.
- `NAVIGATE_BACK` post in `handleConfirmSave` must be inside an `if (isEmbedded())` guard.

**Two Symbiosis bugs — fix during the port, do not copy:**
1. Save-dialog filename input keydown has an operator-precedence bug:
   `if (e.key === 'Enter' && saveCeph || savePDF) handleConfirmSave()`
   → parses as `(Enter && saveCeph) || savePDF`, so *any* keystroke saves while the PDF box is
   checked. Write: `if (e.key === 'Enter' && (saveCeph || savePDF)) handleConfirmSave()`.
2. `NAVIGATE_BACK` was posted unconditionally (fine in the always-embedded fork, wrong here) —
   covered by the `isEmbedded()` guard above.

### 8. Auth / Tutorial / Analytics — runtime gating instead of Symbiosis's stripped `App.tsx`

Symbiosis deleted AuthGate, Tutorial, and Vercel Analytics from `App.tsx` because the embedded
build never needs them. Keep this repo's `App.tsx` structure, but:
- `AuthGate.tsx`: change `isElectron` to
  `!!(window as any).electronAPI?.isElectron || !!(window as any).__TAURI_INTERNALS__` (Symbiosis
  one-liner), **and additionally** treat `isEmbedded()` like Electron (skip auth). The embedded
  build is served from DentVault's own static assets, not cephalyzer.com, so this does not open
  an auth bypass on the public site; still, keep the check based on `isEmbedded()`, not a URL param.
- `App.tsx`: render `<Tutorial />` and `<Analytics />` only when `isPublicWeb()` (currently gated
  on `!isElectron` — extend the condition). `initAnalytics()` likewise.

---

## Message protocol reference (must match DentVault's `ceph/+page.svelte`)

| Direction | Type | Payload |
|-----------|------|---------|
| parent → iframe | `LOAD_IMAGE` | `{ url, name, patientName? }` |
| parent → iframe | `LOAD_CEPH` | `{ content, patientName? }` |
| iframe → parent | `SAVE_CEPH` | `{ content, filename }` (filename ends `.ceph`) |
| parent → iframe | `SAVE_CEPH_RESULT` | `{ success, path? }` |
| iframe → parent | `SAVE_PDF` | `{ base64, filename }` (filename ends `.pdf`) |
| parent → iframe | `SAVE_PDF_RESULT` | `{ success, path? }` |
| iframe → parent | `NAVIGATE_BACK` | — |

Do not rename fields or types; DentVault's side is already shipped. (Known accepted limitation:
handlers don't check `event.origin` — the iframe only ever runs inside DentVault's own webview.)

## Out of scope — do not touch

- Anything under `src/stores/slices/` except `ui-slice.ts`, and any calculation/geometry/
  measurement code — verified identical, no changes intended.
- `vite.config.ts`, `package.json`, build scripts — identical already.
- Do not delete `ExportDialog`, `LoadDialog`, `ComparisonPage`, autosave, Tutorial, or analytics.
- Do not port Symbiosis's `App.tsx` wholesale (it would strip auth from cephalyzer.com).

## Verification

1. `npx tsc --noEmit` and `npm run build` — clean.
2. **Web mode regression** (`npm run dev`, open in browser): AuthGate appears, Tutorial loads,
   toolbar shows Load/Export/Compare/Clear (no vault Save button), export dialog still downloads
   `.ceph`, scroll-wheel-zoom toggle persists across reload (localStorage key
   `cephalyzer_scroll_wheel_zoom`), left sidebar + right panel show the chevron arrow when content
   overflows and it scrolls smoothly.
3. **Embedded simulation**: create a scratch HTML page that iframes the dev server and posts
   `LOAD_IMAGE` with a sample image URL, then listens for `SAVE_CEPH`/`SAVE_PDF` and replies with
   `*_RESULT { success: true }`. Verify: image loads with patient name; Save button (not
   Export/Load/Compare) is visible; Save dialog defaults filename from patient name; Enter in the
   filename field saves only when a box is checked; unchecking both disables Save; after save the
   iframe posts `NAVIGATE_BACK`.
4. **DentVault smoke** (optional, after the above): `npx vite build --mode electron`, copy `dist`
   over `DentVault/static/cephalyzer/`, open a patient X-ray via the Ceph button, save, confirm
   `.ceph` + PDF land next to the X-ray and DentVault navigates back to the timeline.
