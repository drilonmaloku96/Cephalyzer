# Cephalyzer Calculation Engine Review

> **STATUS: FIXED (July 2026).** All A-findings and QoL items E1/E2/E5/E6/E8/E9, A5–A11, plus
> the stale-scale issue in section B were implemented: single engine in
> `src/lib/measurement-calculations.ts`, facing normalisation, along-plane Wits, true Holdaway
> H angle, Gn-Go-Ar unified at 130±7, dead constants table removed, N'-Prn-Pog' dropped
> (no established norm), G'-Sn-Pog' + Mentolabial implemented with Legan-Burstone norms,
> rename guard, custom-angle fold removed, shared harmony ladder data, hot-path logs stripped.
> Verified by standalone numeric tests (mirror invariance, constructed 82°/80° geometry,
> 45°-plane Wits). Still open: D (harmony ladder verification against the printed original —
> needs human eyes), E3/E4 (calibration UX + magnification factor), E7, E10, B occlusal-plane
> note. Original findings below for reference; line numbers refer to the pre-fix code.

> Full audit of the measurement mechanics, point system, and German norm values in
> `vite-project/src`. Findings ordered by clinical severity. File:line references are exact.
> Companion to `SYMBIOSIS_PORT_PLAN.md` — none of these issues are touched by that port.

## Architecture snapshot (what computes what)

| Consumer | Math source | Standards source |
|---|---|---|
| On-screen Analysis panel | private copy in `Analysis.tsx:22–210` | `standards` (template `analysisStandards`) → `angle.standardValue` fallback |
| PDF export | `lib/pdf-measurements.ts` | `angle.standardValue ?? 0` only |
| .ceph export / DentVault save | `lib/measurement-calculations.ts` (delegates angles to pdf-measurements) | `angle.standardValue` → `defaultStandards` fallback |
| Harmony Box (screen) | private copy in `HarmonyBox.tsx:12–107` | static ladder data |
| Harmony Box (PDF) | private copy in `lib/pdf-harmony-box.ts` | duplicate static ladder data |
| Store live values | `lib/cephalometric-utils.ts` via `angles-slice` | — |

**That is 4–5 independent copies of the trigonometry and 4 independent standards tables.**
They have already diverged (findings 3, 4, 10). Everything below gets structurally fixed by
extracting ONE measurement engine + ONE standards table and pointing every consumer at it.

---

## A. Clinical correctness bugs (ranked)

### A1 — Wits appraisal is measured as horizontal Δx, not along the occlusal plane 🔴
`Analysis.tsx:732`, `pdf-measurements.ts:350`, `measurement-calculations.ts:156`
```ts
const horizontalDistance = oa.x - ob.x   // ← pure screen-x difference
```
OA/OB are constructed correctly (perpendicular projections of A and B onto the occlusal
plane, `templates-slice.ts:159–176`), but the distance between them is taken as the
**x-coordinate difference**. The Wits value is defined ALONG the occlusal plane. Since OA and
OB both lie on that plane, the correct value is the signed Euclidean distance
`±hypot(OA−OB)`. The Δx shortcut:
- shrinks by cos(inclination) — ~6% at a 20° canted plane, worse if the image is rotated;
- **flips sign entirely when the patient faces left** (see A2).

Fix: `sign · hypot(oa.x−ob.x, oa.y−ob.y)` where sign = whether OA is anterior of OB along the
plane direction, with "anterior" resolved by facing direction (A2).

### A2 — Every signed linear measurement silently assumes the patient faces right 🔴
`calculatePerpendicularDistance` (`measurement-calculations.ts:94`, duplicated in
`pdf-measurements.ts:325`, `Analysis.tsx`) returns a signed value whose sign flips with image
orientation. Affects **Wits, 1er-NA (mm), 1er-NB (mm), Kinngrübchen-NB (mm)**. A facing-left
radiograph reports a normal +4 mm incisor position as −4 mm (alert), and Class II Wits as
Class III. There is **zero** orientation handling in the codebase (no flip, no mirror, no
detection).

Fix (cheap & deterministic): derive facing from placed landmarks — if `S.x > N.x` the patient
faces left; multiply all signed distances by −1 in that case. Optionally surface a small
"facing: left/right" badge so the operator can override.

### A3 — "H-Winkel" computes the nasolabial angle, not the Holdaway H angle 🔴
`pdf-measurements.ts:147` calculates H-Winkel as **Prn–Sn–Ls** — that is the *nasolabial*
angle (and indeed `Nasolabialwinkel` at line 164 is the identical code). But the default
template norms H-Winkel at **7°±4** (`default-templates.ts:15`) — the true Holdaway norm.
Consequence: in the PDF, H-Winkel prints ~100° against 7±4 → “+23 SD” nonsense. Meanwhile the
on-screen `Analysis.tsx` copy has **no case at all** for H-Winkel or Nasolabialwinkel, so both
show blank on screen while printing wrong in the PDF.

Fix: implement the real H angle = angle between the H line (**Ls→Pog′**) and the soft-tissue
facial line (**N′→Pog′**); keep Nasolabialwinkel (Prn-Sn-Ls, norm 102±8 ✓) as its own case;
add both to the single shared engine so screen and PDF agree.

### A4 — Gonial angle (Gn-Go-Ar) has four conflicting norms in the codebase 🔴
| Source | Value | Actually used by |
|---|---|---|
| `default-templates.ts:11` | **121 ± 7** | on-screen Analysis (via template standards) |
| `stores/slices/defaults.ts:71` | **130 ± 7** | PDF + .ceph export (`angle.standardValue`) |
| `measurement-calculations.ts:19` | 130 ± 7 | export fallback |
| `lib/constants.ts:154` | 125 ± 5 | nobody (dead) |

Screen and PDF disagree by 9° on the norm for the same patient. Published German-school norm
(Björk / Segner–Hasund, Ar-Go-Me): **≈128–130 ± 7**. The template's 121 looks like a typo and
it's the one clinicians see on screen. Pick one value (recommend 130±7 unless you
intentionally norm a different gonial definition) and set it in the single standards table.

### A5 — `value || null` erases legitimate zero values 🟠
`Analysis.tsx:597,669,853`, `measurement-calculations.ts:295,318,341`,
`pdf-measurements.ts:302`. A stored measurement of exactly **0** — which for Wits is the NORM
— is coerced to `null` and rendered as missing wherever the stored/custom-value path is used.
Fix: `?? null` everywhere a measurement value can legitimately be 0 or negative.

### A6 — Dead, contradictory standards table in `constants.ts` 🟠
`MEASUREMENT_STANDARDS` (`lib/constants.ts:148`) has zero callers and contradicts the live
tables — including **Kinngrübchen-NB: −2±2 (sign-flipped!)** vs +4±2 live, Wits −1 vs 0,
H-Winkel 10 vs 7, Interinzisal 130±10 vs 131±6. Anyone "fixing" standards by editing this
file changes nothing; anyone importing it later imports wrong values. Delete it, or make it
the single source of truth (preferred) with the corrected values.

### A7 — Soft-tissue angles in the default template can never compute 🟠
`G'-Sn-Pog'`, `N'-Prn-Pog'`, `Mentolabial Angle` ship in the default template
(`default-templates.ts:140–142`, visible: true) but no calculation case exists anywhere →
permanent blank rows in the analysis. Either implement them (all needed points exist except a
defined mentolabial point set: Li–Sm/Infralabiale–Pog′) or drop them from the template.

### A8 — Renaming a landmark silently kills every measurement that uses it 🟠
All standard calculations look points up **by display name** (`getPoint('S', …)`), and
`PointManager.tsx:177` lets the user rename any point. Rename "S" to "Sella" and SNA, SNB,
SNPg, NSBa, ML-NSL, NL-NSL and the Harmony Box all quietly disappear with no error.
Fix: block renaming of the ~25 landmark names the engine depends on (or add an immutable
`key` separate from the editable display label).

### A9 — Custom line-line angles are force-folded to ≤ 90° 🟡
`angles-slice.ts:116–118` folds every custom line-line angle to the acute value. A user
defining an obtuse custom angle (e.g. their own interincisal variant, norm ~131°) can never
see the obtuse value. Make folding a per-angle option (default on for the standard clinical
line angles, off for custom).

### A10 — Rounding differs between screen (2 dp) and exports (1 dp) 🟡
`Analysis.tsx` rounds linear values to 2 dp (`*100/100`), `measurement-calculations.ts` to
1 dp (`*10/10`). Same patient, different decimals in the report vs the screen. Standardize
(1 dp is the clinical convention).

### A11 — Angle-fold heuristics are convention-dependent (document them) 🟡
`Gn-Go-Ar` uses exterior-angle + `if (<90) 180−x`; ML-NSL/NL-NSL/ML-NL/1er-NA/1er-NB fold
`>90 → 180−x`. All are safe for anatomically plausible ranges but silently wrong outside them
and they discard pro-/retroclination directionality for the incisor angles. At minimum add a
comment block documenting the assumed ranges; ideally compute signed angles against a facing-
normalized coordinate frame.

---

## B. Point system — assessment

The 40-point set is coherent and the constructions are correct:
- **Go** as intersection of the tangents T1–Ar (ramus) and T2–Me (mandibular line) — the
  standard German tangent-gonion construction ✓; auto-recalculated on any point move ✓.
- **OA/OB** as perpendicular projections of A/B onto the occlusal plane ✓.
- **ML = T2–Me** (tangent mandibular line) and **NL = Spa–Spp** ✓ German (Hasund) definitions.
- Unplaced convention `x<0 && y<0` handled consistently; intersections recompute cleanly.

Caveats:
- Occlusal plane is **LM Cusp – UK IS1** (lower incisor edge). Classic Wits uses the
  functional occlusal plane; anchoring the anterior end on the lower incisor edge biases the
  plane with deep overbite. Acceptable simplification — document it in the point description.
- `clearAllPoints` resets coordinates but leaves the stale `referenceScale` in place until
  IP1/IP2 are re-placed; measurements taken between clear and re-placement use the old scale.
- IP1/IP2 delete-protection exists ✓, but rename-protection doesn't (A8).

## C. German norm values — verdict

The live table (Steiner + Bergen/Hasund school) is **correct** where it isn't contradicted
elsewhere: SNA 82±2 · SNB 80±2 · ANB 2±2 · SNPg 81±2 · NSBa 130±5 (Hasund: ±6, fine) ·
ML-NSL 32±5 · NL-NSL 8±3 (Hasund 8.5) · ML-NL 24±4 · Interinzisal 131±6 · 1/NA 22±4 & 4 mm ·
1/NB 25±4 & 4 mm · Pog-NB 4±2 · Wits 0±2 (♂ ≈ +1, ♀ ≈ 0 — fine as unisex).
Outstanding: gonial angle discrepancy (A4), H-Winkel norm attached to the wrong formula (A3),
and the dead contradictory table (A6). Longer-term: Segner–Hasund *individualized* (floating)
norms — SNA-dependent target chains — would suit the Harmony Box well; today only fixed adult
means are used, and no sex/age variants.

## D. Harmony Box notes

- Ladder data + alignment logic are **duplicated** (`HarmonyBox.tsx` vs `pdf-harmony-box.ts`)
  — they will drift; extract shared data/module.
- The harmony (orange) line auto-aligns keyed on SNA only, with a hardcoded **“−1.5 units”
  fudge offset** (`pdf-harmony-box.ts:269–272`), plus manual nudge buttons. That offset
  suggests the column ladders are not aligned by construction. Verify against the published
  Segner–Hasund harmony scheme: one horizontal line must simultaneously hit SNA 82 / NL-NSL
  ~8.5 / NSBa ~130 / ML-NSL ~32 / SNB ~80. If a column is off by half a row, harmony readings
  are systematically skewed — this needs a check against the printed original, not just code.
- Both copies and `calculations-slice.getPointsForCurrentImage` log to console on every call
  (that getter runs in render paths) — noisy and measurable overhead; strip the logs.

## E. QoL improvements (beyond bug fixes)

1. **One measurement engine, one standards table** — collapses A3/A4/A5/A10 and prevents recurrence.
2. **Facing-direction detection** (S vs N x-order) with a visible badge + manual override; normalize all signed values through it.
3. **Reference-scale visibility**: linear measurements silently vanish when no scale is set; show a "no calibration — linear measurements hidden (IP1–IP2 = 25 mm default)" hint instead, and prompt for the real ruler distance on first IP placement.
4. **Magnification factor setting** (German cephalostats: ~7–12% enlargement); norms assume corrected values — a single percentage field applied to the scale factor.
5. Guard landmark renames (A8) and offer "reset name".
6. Implement or remove the three dead soft-tissue angles (A7).
7. Per-measurement provenance in the PDF: print which norm table/template was used.
8. Strip `console.log` from hot paths (`getPointsForCurrentImage`, HarmonyBox, recalculateIntersectionPoints).
9. `measurementPointsExist` lists are duplicated 3× — derive them from a single measurement-definition map (same move as #1).
10. Wits: after the A1 fix, display the projection points OA/OB on the canvas when Wits is highlighted, so the operator can sanity-check the projections.

---

**Suggested fix order**: E1 (engine consolidation) → A1+A2 (Wits + orientation, in the new
engine) → A3 (H angle) → A4+A6 (norms cleanup) → A5/A9/A10 (small correctness) → A7/A8 +
QoL. Doing E1 first makes every subsequent fix a one-place change.
