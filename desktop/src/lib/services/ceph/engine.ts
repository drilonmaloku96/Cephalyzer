// ─────────────────────────────────────────────────────────────────────────────
// Cephalometric measurement engine — DentVault's single source of ceph math and
// norm values. Ported from Cephalyzer (vite-project/src/lib/
// measurement-calculations.ts @ a49168d; formulas and norms unchanged, the
// store-specific aggregation dropped) when the embedded iframe was replaced by
// the native tool; DentVault owns it from here on. Every consumer (measurements
// panel, PDF, .ceph writer, Harmony Box, export) must go through this file —
// never copy a formula or a norm into a component.
//
// Landmarks are looked up by NAME ('S', 'N', 'OK IS1', …). Renaming one silently
// breaks every measurement that uses it: IP1 IP2 S N A B Ba Ar T1 T2 Me Pog Gn
// Go Spa Spp, OK IS1 OK Ap1 UK IS1 UK AP1 LM Cusp OA OB, G' N' Prn Sn Ls Li
// Infralabiale Pog'.
// Keep MEASUREMENT_GEOMETRY in sync with any calculation change.
// ─────────────────────────────────────────────────────────────────────────────

interface Point {
  id?: string
  name: string
  x: number
  y: number
}

// Standard cephalometric norms (adult averages, Steiner + Bergen/Hasund school)
export const defaultStandards: Record<string, { value: number; deviation: number; unit: string }> = {
  // Angular measurements (degrees)
  'SNA': { value: 82, deviation: 2, unit: '°' },
  'SNB': { value: 80, deviation: 2, unit: '°' },
  'ANB': { value: 2, deviation: 2, unit: '°' }, // SNA - SNB, can be negative (Class III)
  'SNPg': { value: 81, deviation: 2, unit: '°' },
  'NSBa': { value: 130, deviation: 5, unit: '°' },
  'Gn-Go-Ar': { value: 130, deviation: 7, unit: '°' }, // gonial angle (Björk / Hasund)
  'ML-NSL': { value: 32, deviation: 5, unit: '°' },
  'NL-NSL': { value: 8, deviation: 3, unit: '°' },
  'ML-NL': { value: 24, deviation: 4, unit: '°' },
  'H-Winkel': { value: 7, deviation: 4, unit: '°' }, // Holdaway H angle: H line (Ls-Pog') vs N'-Pog'
  'Nasolabialwinkel': { value: 102, deviation: 8, unit: '°' }, // Prn-Sn-Ls
  'Interinzisalwinkel': { value: 131, deviation: 6, unit: '°' },
  '1er-NA': { value: 22, deviation: 4, unit: '°' },
  '1er-NB': { value: 25, deviation: 4, unit: '°' },
  "G'-Sn-Pog'": { value: 12, deviation: 4, unit: '°' }, // Legan-Burstone angle of facial convexity
  'Mentolabial Angle': { value: 122, deviation: 11, unit: '°' }, // Legan-Burstone mentolabial sulcus

  // Linear measurements (mm)
  'Wits': { value: 0, deviation: 2, unit: 'mm' },
  '1er-NA (mm)': { value: 4, deviation: 2, unit: 'mm' },
  '1er-NB (mm)': { value: 4, deviation: 2, unit: 'mm' },
  'Kinngrübchen-NB (mm)': { value: 4, deviation: 2, unit: 'mm' }
}

// ── Shared low-level helpers ─────────────────────────────────────────────────

// Clinical rounding convention: one decimal everywhere (screen, PDF, .ceph).
export const round1 = (v: number): number => Math.round(v * 10) / 10

// A point counts as placed only with non-negative coordinates.
const getPoint = (name: string, points: Point[]) =>
  points.find(p => p.name === name && p.x >= 0 && p.y >= 0)

/**
 * Facing direction of the patient in the image, derived from landmark order:
 * the Nasion is always anterior to the Sella. Returns +1 when the patient faces
 * right (anterior = +x, the convention all signed measurements are normed for)
 * and -1 when facing left, so signed values can be normalised by multiplying.
 * Falls back to +1 (facing right) when S or N is not placed.
 */
export const getFacingSign = (points: Point[]): 1 | -1 => {
  const s = getPoint('S', points)
  const n = getPoint('N', points)
  if (!s || !n) return 1
  return n.x >= s.x ? 1 : -1
}

// Inner angle at `center` between the rays to p1 and p3, in [0, 180].
const innerAngle = (p1: Point, center: Point, p3: Point): number => {
  const v1 = { x: p1.x - center.x, y: p1.y - center.y }
  const v2 = { x: p3.x - center.x, y: p3.y - center.y }
  const m1 = Math.hypot(v1.x, v1.y)
  const m2 = Math.hypot(v2.x, v2.y)
  if (m1 === 0 || m2 === 0) return 0
  const cos = Math.max(-1, Math.min(1, (v1.x * v2.x + v1.y * v2.y) / (m1 * m2)))
  return Math.acos(cos) * (180 / Math.PI)
}

// Angle between two direction vectors in [0, 180].
const vectorAngle = (
  v1: { x: number; y: number },
  v2: { x: number; y: number }
): number | null => {
  const m1 = Math.hypot(v1.x, v1.y)
  const m2 = Math.hypot(v2.x, v2.y)
  if (m1 === 0 || m2 === 0) return null
  const cos = Math.max(-1, Math.min(1, (v1.x * v2.x + v1.y * v2.y) / (m1 * m2)))
  return Math.acos(cos) * (180 / Math.PI)
}

// Acute angle between two undirected lines in [0, 90].
const acuteLineAngle = (
  v1: { x: number; y: number },
  v2: { x: number; y: number }
): number | null => {
  const a = vectorAngle(v1, v2)
  if (a === null) return null
  return a > 90 ? 180 - a : a
}

/**
 * Signed perpendicular distance from a point to the line through linePoint1 →
 * linePoint2, in pixels, BEFORE facing normalisation. Callers that report a
 * clinical value must multiply by getFacingSign().
 */
const rawPerpendicularDistance = (point: Point, linePoint1: Point, linePoint2: Point): number => {
  const A = linePoint2.y - linePoint1.y
  const B = linePoint1.x - linePoint2.x
  const C = linePoint2.x * linePoint1.y - linePoint1.x * linePoint2.y
  return (A * point.x + B * point.y + C) / Math.sqrt(A * A + B * B)
}

// Generic inner three-point angle for CUSTOM angles (0–180, undirected).
export const calculateThreePointAngle = (point1: Point, point2: Point, point3: Point): number =>
  innerAngle(point1, point2, point3)

// Helper function to calculate angle between two lines (custom line-line angles)
export const calculateLineLineAngle = (line1: any, line2: any, points: Point[]): number => {
  const line1Point1 = points.find(p => p.id === line1.pointIds[0])
  const line1Point2 = points.find(p => p.id === line1.pointIds[1])
  const line2Point1 = points.find(p => p.id === line2.pointIds[0])
  const line2Point2 = points.find(p => p.id === line2.pointIds[1])

  if (!line1Point1 || !line1Point2 || !line2Point1 || !line2Point2) {
    return 0
  }

  const a = vectorAngle(
    { x: line1Point2.x - line1Point1.x, y: line1Point2.y - line1Point1.y },
    { x: line2Point2.x - line2Point1.x, y: line2Point2.y - line2Point1.y }
  )
  if (a === null) return 0
  return a > 90 ? 180 - a : a
}

// ── Standard cephalometric angle calculations ────────────────────────────────

/**
 * All named clinical angles. Angle-fold conventions (documented per case):
 * - Vertex angles (SNA, SNB, SNPg, NSBa, Interinzisal, Nasolabial, H, Mentolabial)
 *   report the inner angle at the vertex, 0–180°.
 * - Line-vs-line angles (ML-NSL, NL-NSL, ML-NL, 1er-NA, 1er-NB) report the acute
 *   angle (0–90°) — valid because the anatomic range never exceeds 90°.
 * - Gn-Go-Ar is the inner gonial angle (anatomic range ~110–150°).
 * - ANB = SNA − SNB (signed; negative = Class III).
 * - G'-Sn-Pog' is the signed Legan-Burstone convexity: 180° minus the inner
 *   angle at Sn, positive for a convex profile (facing-normalised).
 */
export const calculateCephalometricAngle = (angleName: string, points: Point[]): number | null => {
  try {
    switch (angleName) {
      case 'SNA': {
        const s = getPoint('S', points), n = getPoint('N', points), a = getPoint('A', points)
        if (s && n && a) return round1(innerAngle(s, n, a))
        break
      }
      case 'SNB': {
        const s = getPoint('S', points), n = getPoint('N', points), b = getPoint('B', points)
        if (s && n && b) return round1(innerAngle(s, n, b))
        break
      }
      case 'ANB': {
        // ANB = SNA - SNB (signed: negative = Class III)
        const sna = calculateCephalometricAngle('SNA', points)
        const snb = calculateCephalometricAngle('SNB', points)
        if (sna !== null && snb !== null) return round1(sna - snb)
        break
      }
      case 'SNPg': {
        const s = getPoint('S', points), n = getPoint('N', points), pog = getPoint('Pog', points)
        if (s && n && pog) return round1(innerAngle(s, n, pog))
        break
      }
      case 'NS-Ba':
      case 'NSBa': {
        const n = getPoint('N', points), s = getPoint('S', points), ba = getPoint('Ba', points)
        if (n && s && ba) return round1(innerAngle(n, s, ba))
        break
      }
      case 'Gn-Go-Ar': {
        // Inner gonial angle at Go between Gn and Ar (anatomic range ~110–150°)
        const gn = getPoint('Gn', points), go = getPoint('Go', points), ar = getPoint('Ar', points)
        if (gn && go && ar) return round1(innerAngle(gn, go, ar))
        break
      }
      case 'ML-NSL': {
        const me = getPoint('Me', points), t2 = getPoint('T2', points), n = getPoint('N', points), s = getPoint('S', points)
        if (me && t2 && n && s) {
          const a = acuteLineAngle(
            { x: me.x - t2.x, y: me.y - t2.y },
            { x: s.x - n.x, y: s.y - n.y }
          )
          if (a !== null) return round1(a)
        }
        break
      }
      case 'NL-NSL': {
        const spa = getPoint('Spa', points), spp = getPoint('Spp', points), n = getPoint('N', points), s = getPoint('S', points)
        if (spa && spp && n && s) {
          const a = acuteLineAngle(
            { x: spp.x - spa.x, y: spp.y - spa.y },
            { x: s.x - n.x, y: s.y - n.y }
          )
          if (a !== null) return round1(a)
        }
        break
      }
      case 'ML-NL': {
        const me = getPoint('Me', points), t2 = getPoint('T2', points), spa = getPoint('Spa', points), spp = getPoint('Spp', points)
        if (me && t2 && spa && spp) {
          const a = acuteLineAngle(
            { x: me.x - t2.x, y: me.y - t2.y },
            { x: spp.x - spa.x, y: spp.y - spa.y }
          )
          if (a !== null) return round1(a)
        }
        break
      }
      case 'H-Winkel': {
        // Holdaway H angle: H line (Ls → Pog') vs soft-tissue facial line (N' → Pog'),
        // i.e. the inner angle at Pog' between Ls and N'. Norm 7° ± 4°.
        const ls = getPoint('Ls', points), pogS = getPoint("Pog'", points), nS = getPoint("N'", points)
        if (ls && pogS && nS) return round1(innerAngle(ls, pogS, nS))
        break
      }
      case 'Nasolabialwinkel': {
        // Nasolabial angle: inner angle at Sn between Prn and Ls. Norm 102° ± 8°.
        const prn = getPoint('Prn', points), sn = getPoint('Sn', points), ls = getPoint('Ls', points)
        if (prn && sn && ls) return round1(innerAngle(prn, sn, ls))
        break
      }
      case 'Interinzisalwinkel': {
        // Angle between the apex→tip long axes of the central incisors.
        // Vertical opposing incisors → 180°; proclination reduces it (norm 131°).
        const okIs1 = getPoint('OK IS1', points), okAp1 = getPoint('OK Ap1', points)
        const ukIs1 = getPoint('UK IS1', points), ukAp1 = getPoint('UK AP1', points)
        if (okIs1 && okAp1 && ukIs1 && ukAp1) {
          const a = vectorAngle(
            { x: okIs1.x - okAp1.x, y: okIs1.y - okAp1.y },
            { x: ukIs1.x - ukAp1.x, y: ukIs1.y - ukAp1.y }
          )
          if (a !== null) return round1(a)
        }
        break
      }
      case '1er-NA': {
        const okIs1 = getPoint('OK IS1', points), okAp1 = getPoint('OK Ap1', points), n = getPoint('N', points), a = getPoint('A', points)
        if (okIs1 && okAp1 && n && a) {
          const v = acuteLineAngle(
            { x: okIs1.x - okAp1.x, y: okIs1.y - okAp1.y },
            { x: a.x - n.x, y: a.y - n.y }
          )
          if (v !== null) return round1(v)
        }
        break
      }
      case '1er-NB': {
        const ukIs1 = getPoint('UK IS1', points), ukAp1 = getPoint('UK AP1', points), n = getPoint('N', points), b = getPoint('B', points)
        if (ukIs1 && ukAp1 && n && b) {
          const v = acuteLineAngle(
            { x: ukIs1.x - ukAp1.x, y: ukIs1.y - ukAp1.y },
            { x: b.x - n.x, y: b.y - n.y }
          )
          if (v !== null) return round1(v)
        }
        break
      }
      case "G'-Sn-Pog'": {
        // Legan-Burstone angle of facial convexity: 180° − inner angle at Sn,
        // signed positive for convex / negative for concave profiles.
        const gS = getPoint("G'", points), sn = getPoint('Sn', points), pogS = getPoint("Pog'", points)
        if (gS && sn && pogS) {
          const inner = innerAngle(gS, sn, pogS)
          const cross =
            (gS.x - sn.x) * (pogS.y - sn.y) - (gS.y - sn.y) * (pogS.x - sn.x)
          const convexSign = -Math.sign(cross || 1) * getFacingSign(points)
          return round1(convexSign * (180 - inner))
        }
        break
      }
      case 'Mentolabial Angle': {
        // Mentolabial sulcus angle: inner angle at Infralabiale (sulcus) between
        // Li and Pog'. Norm 122° ± 11° (Legan-Burstone).
        const li = getPoint('Li', points), sulcus = getPoint('Infralabiale', points), pogS = getPoint("Pog'", points)
        if (li && sulcus && pogS) return round1(innerAngle(li, sulcus, pogS))
        break
      }
    }
  } catch (error) {
    console.error(`Error calculating ${angleName}:`, error)
  }
  return null
}

// ── Measurement geometry (for on-canvas highlighting) ────────────────────────

export interface MeasurementGeometry {
  /** Landmark-name pairs drawn as the measurement's defining segments */
  segments: Array<[string, string]>
  /** Landmark carrying the angle arc — first name of each segment pair — for vertex angles */
  vertex?: string
  /** Perpendicular drop rendered from a landmark onto the line through two others */
  perpendicular?: { from: string; to: [string, string] }
  /** A reference line drawn solid between two landmarks, dash-extended to reach
   *  any `reach` point (a projection/foot lying on the line) that falls outside it */
  referenceLine?: { line: [string, string]; reach: string[] }
}

/**
 * Visual composition of every named measurement, matching the calculations in
 * calculateCephalometricAngle / calculateSpecificDistance 1:1 — used to
 * highlight on the canvas how a clicked measurement is constructed. Keep in
 * sync when adding or changing a measurement.
 */
export const MEASUREMENT_GEOMETRY: Record<string, MeasurementGeometry> = {
  'SNA': { segments: [['N', 'S'], ['N', 'A']], vertex: 'N' },
  'SNB': { segments: [['N', 'S'], ['N', 'B']], vertex: 'N' },
  'ANB': { segments: [['N', 'A'], ['N', 'B']], vertex: 'N' },
  'SNPg': { segments: [['N', 'S'], ['N', 'Pog']], vertex: 'N' },
  'NS-Ba': { segments: [['S', 'N'], ['S', 'Ba']], vertex: 'S' },
  'NSBa': { segments: [['S', 'N'], ['S', 'Ba']], vertex: 'S' },
  'Gn-Go-Ar': { segments: [['Go', 'Gn'], ['Go', 'Ar']], vertex: 'Go' },
  'ML-NSL': { segments: [['T2', 'Me'], ['N', 'S']] },
  'NL-NSL': { segments: [['Spa', 'Spp'], ['N', 'S']] },
  'ML-NL': { segments: [['T2', 'Me'], ['Spa', 'Spp']] },
  'H-Winkel': { segments: [["Pog'", 'Ls'], ["Pog'", "N'"]], vertex: "Pog'" },
  'Nasolabialwinkel': { segments: [['Sn', 'Prn'], ['Sn', 'Ls']], vertex: 'Sn' },
  'Interinzisalwinkel': { segments: [['OK Ap1', 'OK IS1'], ['UK AP1', 'UK IS1']] },
  '1er-NA': { segments: [['OK Ap1', 'OK IS1'], ['N', 'A']] },
  '1er-NB': { segments: [['UK AP1', 'UK IS1'], ['N', 'B']] },
  "G'-Sn-Pog'": { segments: [['Sn', "G'"], ['Sn', "Pog'"]], vertex: 'Sn' },
  'Mentolabial Angle': { segments: [['Infralabiale', 'Li'], ['Infralabiale', "Pog'"]], vertex: 'Infralabiale' },
  // OA/OB are the projections of A/B onto the occlusal plane; the A→OA and
  // B→OB legs visualise that construction alongside the measured OA–OB span
  'Wits': {
    segments: [['OA', 'OB'], ['A', 'OA'], ['B', 'OB']],
    referenceLine: { line: ['LM Cusp', 'UK IS1'], reach: ['OA', 'OB'] }
  },
  '1er-NA (mm)': { segments: [['N', 'A']], perpendicular: { from: 'OK IS1', to: ['N', 'A'] } },
  '1er-NB (mm)': { segments: [['N', 'B']], perpendicular: { from: 'UK IS1', to: ['N', 'B'] } },
  'Kinngrübchen-NB (mm)': { segments: [['N', 'B']], perpendicular: { from: 'Pog', to: ['N', 'B'] } }
}

// ── Linear measurements ──────────────────────────────────────────────────────

/**
 * All named clinical distances, in millimetres. Returns null without a
 * reference scale — never falls back to raw pixels. All signed values are
 * facing-normalised via getFacingSign (positive = anterior), so facing-left
 * radiographs report the same clinical sign as facing-right ones.
 */
export const calculateSpecificDistance = (
  measurementName: string,
  points: Point[],
  _calculateRealWorldDistance: (id1: string, id2: string) => number | null,
  referenceScale?: any
): number | null => {
  try {
    if (!referenceScale || !referenceScale.scaleFactor) return null
    const toMm = (px: number) => px / referenceScale.scaleFactor
    const facing = getFacingSign(points)

    switch (measurementName) {
      case 'Wits': {
        const oa = getPoint('OA', points), ob = getPoint('OB', points)
        if (oa && ob) {
          // OA and OB are the perpendicular projections of A and B onto the
          // occlusal plane, so both lie ON the plane: the Wits value is the
          // full distance between them measured along the plane, signed
          // positive when OA (=AO) is anterior to OB (=BO).
          const dist = Math.hypot(oa.x - ob.x, oa.y - ob.y)
          const anteriorSign = facing * Math.sign(oa.x - ob.x || 1)
          return round1(toMm(anteriorSign * dist))
        }
        break
      }
      case '1er-NA (mm)': {
        const n = getPoint('N', points), a = getPoint('A', points), okIs1 = getPoint('OK IS1', points)
        if (n && a && okIs1) {
          return round1(toMm(facing * rawPerpendicularDistance(okIs1, n, a)))
        }
        break
      }
      case '1er-NB (mm)': {
        const n = getPoint('N', points), b = getPoint('B', points), ukIs1 = getPoint('UK IS1', points)
        if (n && b && ukIs1) {
          return round1(toMm(facing * rawPerpendicularDistance(ukIs1, n, b)))
        }
        break
      }
      case 'Kinngrübchen-NB (mm)': {
        const n = getPoint('N', points), b = getPoint('B', points), pog = getPoint('Pog', points)
        if (n && b && pog) {
          return round1(toMm(facing * rawPerpendicularDistance(pog, n, b)))
        }
        break
      }
    }
  } catch (error) {
    console.error(`Error calculating ${measurementName}:`, error)
  }
  return null
}

/** Unsigned point-to-line distance in mm (custom point_line distances). */
export const calculatePointLineDistanceMm = (
  point: Point,
  linePoint1: Point,
  linePoint2: Point,
  referenceScale?: any
): number | null => {
  if (!referenceScale || !referenceScale.scaleFactor) return null
  return round1(Math.abs(rawPerpendicularDistance(point, linePoint1, linePoint2)) / referenceScale.scaleFactor)
}

/** Point-to-point distance in mm (custom point_point distances). */
export const calculatePointPointDistanceMm = (
  point1: Point,
  point2: Point,
  referenceScale?: any
): number | null => {
  if (!referenceScale || !referenceScale.scaleFactor) return null
  return round1(Math.hypot(point2.x - point1.x, point2.y - point1.y) / referenceScale.scaleFactor)
}
