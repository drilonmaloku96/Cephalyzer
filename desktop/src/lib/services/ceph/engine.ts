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
// Infralabiale Pog'; for the measurements in EXTRA_MEASUREMENTS also Po Or Co D Pt
// Xi Pm DC Sp cGn.
// Keep MEASUREMENT_GEOMETRY in sync with any calculation change.
// ─────────────────────────────────────────────────────────────────────────────

interface Point {
  id?: string
  name: string
  x: number
  y: number
}

// Fallback norms for a named measurement whose template states none, and the values of the
// "Former standard" template. The norms analyses are judged by live in the templates
// (builtin-templates.ts): the Standard template uses the German ones.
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
 * - Vertex angles (SNA, SNB, SNPg, NSBa, Nasolabial, Mentolabial) report the inner
 *   angle at the vertex, 0–180°.
 * - Line-vs-line angles (ML-NSL, 1er-NA, H …) are signed and live in
 *   EXTRA_MEASUREMENTS below, like every measurement added since.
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
      case 'Nasolabialwinkel': {
        // Nasolabial angle: inner angle at Sn between Prn and Ls. Norm 102° ± 8°.
        const prn = getPoint('Prn', points), sn = getPoint('Sn', points), ls = getPoint('Ls', points)
        if (prn && sn && ls) return round1(innerAngle(prn, sn, ls))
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
      default: {
        const extra = EXTRA_MEASUREMENTS[angleName]
        if (extra?.unit === 'deg') return computeExtra(extra, points, null)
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
  'Nasolabialwinkel': { segments: [['Sn', 'Prn'], ['Sn', 'Ls']], vertex: 'Sn' },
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

// ── Further named measurements (German ratios and incisor angles, international analyses) ──

interface Vec { x: number; y: number }
type At = (name: string) => Vec

interface ExtraMeasurement {
  unit: 'deg' | 'mm' | 'percent'
  geometry: MeasurementGeometry
  /** `at` gives points turned to face right (anterior = +x); lengths are in px. */
  compute: (at: At) => number
}

const sub = (a: Vec, b: Vec): Vec => ({ x: a.x - b.x, y: a.y - b.y })
const len = (a: Vec, b: Vec): number => Math.hypot(a.x - b.x, a.y - b.y)
const DEG = 180 / Math.PI

/** Angle between two directions, 0–180° — directed, so obtuse values stay obtuse (IMPA 95°). */
const between = (v1: Vec, v2: Vec): number => vectorAngle(v1, v2) ?? NaN
/** Clockwise turn from `ref` to `v` (−180…180°): positive = `v` points further down than a forward `ref`. */
const turn = (v: Vec, ref: Vec): number => {
  const d = (Math.atan2(v.y, v.x) - Math.atan2(ref.y, ref.x)) * DEG
  return d > 180 ? d - 360 : d <= -180 ? d + 360 : d
}
const inner = (a: Vec, v: Vec, b: Vec): number => between(sub(a, v), sub(b, v))
/** Distance of `p` in front of (+) or behind (−) the line from `top` down to `bottom`. */
const ahead = (p: Vec, top: Vec, bottom: Vec): number =>
  ((bottom.y - top.y) * (p.x - top.x) - (bottom.x - top.x) * (p.y - top.y)) / len(top, bottom)
/** Length of `v` along direction `dir`. */
const along = (v: Vec, dir: Vec): number => (v.x * dir.x + v.y * dir.y) / Math.hypot(dir.x, dir.y)

const FH: [string, string] = ['Po', 'Or'] // Frankfort horizontal, back → front
const ML: [string, string] = ['T2', 'Me'] // mandibular plane
const OCP: [string, string] = ['LM Cusp', 'UK IS1'] // occlusal plane, as for Wits
const U1: [string, string] = ['OK Ap1', 'OK IS1'] // long axes, apex → edge
const L1: [string, string] = ['UK AP1', 'UK IS1']
const dir = (at: At, [a, b]: [string, string]): Vec => sub(at(b), at(a))
const back = (at: At, [a, b]: [string, string]): Vec => sub(at(a), at(b))

const vertexAngle = (a: string, v: string, b: string): ExtraMeasurement => ({
  unit: 'deg',
  geometry: { segments: [[v, a], [v, b]], vertex: v },
  compute: at => inner(at(a), at(v), at(b)),
})
/** Inclination of one plane to another, both back → front; positive = the first falls away downwards in front. */
const planeAngle = (plane: [string, string], ref: [string, string]): ExtraMeasurement => ({
  unit: 'deg',
  geometry: { segments: [plane, ref] },
  compute: at => turn(dir(at, plane), dir(at, ref)),
})
/** Incisor axis to a plane, measured at the back; larger = more proclined. */
const incisorAngle = (axis: [string, string], plane: [string, string]): ExtraMeasurement => ({
  unit: 'deg',
  geometry: { segments: [axis, plane] },
  compute: at => between(dir(at, axis), back(at, plane)),
})
const lineDistance = (p: string, top: string, bottom: string): ExtraMeasurement => ({
  unit: 'mm',
  geometry: { segments: [[top, bottom]], perpendicular: { from: p, to: [top, bottom] } },
  compute: at => ahead(at(p), at(top), at(bottom)),
})
/** How far `p` lies in front of `from`, along the Frankfort horizontal. */
const frankfortDistance = (p: string, from: string): ExtraMeasurement => ({
  unit: 'mm',
  geometry: { segments: [FH, [from, p]] },
  compute: at => along(sub(at(p), at(from)), dir(at, FH)),
})
const pointDistance = (a: string, b: string): ExtraMeasurement => ({
  unit: 'mm',
  geometry: { segments: [[a, b]] },
  compute: at => len(at(a), at(b)),
})
const ratio = (a: [string, string], b: [string, string]): ExtraMeasurement => ({
  unit: 'percent',
  geometry: { segments: [a, b] },
  compute: at => (100 * len(at(a[0]), at(a[1]))) / len(at(b[0]), at(b[1])),
})

/** Incisor to the line N → A / N → B; positive = proclined, negative = edge behind the root (retroclined). */
const incisorTilt = (axis: [string, string], jaw: string, sign: 1 | -1): ExtraMeasurement => ({
  unit: 'deg',
  geometry: { segments: [axis, ['N', jaw]] },
  compute: at => sign * turn(dir(at, axis), sign > 0 ? back(at, ['N', jaw]) : dir(at, ['N', jaw])),
})

/**
 * Classic's line-to-line angles (signed here — classic folded them to 0–90°, so a
 * retroclined incisor read as a proclined one) and the measurements added to its set. Each entry holds its formula and its geometry
 * together. Never fold these angles to 0–90°: proclined incisors and prognathic chins
 * exceed 90°.
 */
export const EXTRA_MEASUREMENTS: Record<string, ExtraMeasurement> = {
  'ML-NSL': planeAngle(ML, ['S', 'N']),
  'NL-NSL': planeAngle(['Spp', 'Spa'], ['S', 'N']),
  'ML-NL': planeAngle(ML, ['Spp', 'Spa']),
  '1er-NA': incisorTilt(U1, 'A', -1),
  '1er-NB': incisorTilt(L1, 'B', 1),
  // Goes past 180° when both incisors are strongly retroclined
  'Interinzisalwinkel': {
    unit: 'deg',
    geometry: { segments: [U1, L1] },
    compute: at => (turn(back(at, U1), back(at, L1)) + 360) % 360,
  },
  // H line to the soft-tissue facial line N'-Pog'; negative = upper lip behind it
  'H-Winkel': {
    unit: 'deg',
    geometry: { segments: [["Pog'", 'Ls'], ["Pog'", "N'"]], vertex: "Pog'" },
    compute: at => turn(sub(at("Pog'"), at('Ls')), sub(at("Pog'"), at("N'"))),
  },
  // Bergen analysis (Segner/Hasund). H angle to the bony N-B line — not 'H-Winkel', which
  // uses the soft-tissue facial line. Positive = the lines converge downwards.
  'H-NB': {
    unit: 'deg',
    geometry: { segments: [["Pog'", 'Ls'], ['N', 'B']] },
    compute: at => turn(sub(at("Pog'"), at('Ls')), sub(at('B'), at('N'))),
  },
  // Hasund's Gn is the lowest point of the symphysis, i.e. Me here
  'Ar-Go-Me': vertexAngle('Ar', 'Go', 'Me'),
  'N-Sp:Sp-Me (%)': ratio(['N', 'Sp'], ['Sp', 'Me']),
  'S-Go:N-Me (%)': ratio(['S', 'Go'], ['N', 'Me']),
  'U1-NL': incisorAngle(U1, ['Spp', 'Spa']),
  'L1-ML': incisorAngle(L1, ML),
  'Holdaway (mm)': {
    unit: 'mm',
    geometry: { segments: [['N', 'B'], ['B', 'Pog']], perpendicular: { from: 'UK IS1', to: ['N', 'B'] } },
    compute: at => ahead(at('UK IS1'), at('N'), at('B')) - ahead(at('Pog'), at('N'), at('B')),
  },
  'Overjet (mm)': {
    unit: 'mm',
    geometry: { segments: [OCP, ['OK IS1', 'UK IS1']] },
    compute: at => along(sub(at('OK IS1'), at('UK IS1')), dir(at, OCP)),
  },
  'Overbite (mm)': {
    unit: 'mm',
    geometry: { segments: [OCP], perpendicular: { from: 'OK IS1', to: OCP } },
    compute: at => {
      const o = dir(at, OCP)
      return along(sub(at('OK IS1'), at('UK IS1')), { x: -o.y, y: o.x })
    },
  },
  // Steiner
  'SND': vertexAngle('S', 'N', 'D'),
  'OcP-SN': planeAngle(OCP, ['S', 'N']),
  'GoGn-SN': planeAngle(['Go', 'Gn'], ['S', 'N']),
  // Downs, Tweed
  'FH-NPog': {
    unit: 'deg',
    geometry: { segments: [FH, ['N', 'Pog']] },
    compute: at => between(sub(at('Pog'), at('N')), back(at, FH)),
  },
  'N-A-Pog': {
    unit: 'deg',
    geometry: { segments: [['A', 'N'], ['A', 'Pog']], vertex: 'A' },
    compute: at => turn(sub(at('Pog'), at('A')), sub(at('A'), at('N'))),
  },
  'AB-NPog': {
    unit: 'deg',
    geometry: { segments: [['A', 'B'], ['N', 'Pog']] },
    compute: at => -turn(sub(at('B'), at('A')), sub(at('Pog'), at('N'))),
  },
  'FMA': planeAngle(ML, FH),
  'FMIA': {
    unit: 'deg',
    geometry: { segments: [L1, FH] },
    compute: at => between(dir(at, L1), dir(at, FH)),
  },
  'Y-Axis': planeAngle(['S', 'Gn'], FH),
  'OcP-FH': planeAngle(OCP, FH),
  // Deviation from the right angle
  'L1-OcP': { ...incisorAngle(L1, OCP), compute: at => between(dir(at, L1), back(at, OCP)) - 90 },
  'U1-APog (mm)': lineDistance('OK IS1', 'A', 'Pog'),
  // McNamara
  'A-NPerp (mm)': frankfortDistance('A', 'N'),
  'Pog-NPerp (mm)': frankfortDistance('Pog', 'N'),
  'Co-A (mm)': pointDistance('Co', 'A'),
  'Co-Gn (mm)': pointDistance('Co', 'Gn'),
  'CoGn-CoA (mm)': {
    unit: 'mm',
    geometry: { segments: [['Co', 'Gn'], ['Co', 'A']] },
    compute: at => len(at('Co'), at('Gn')) - len(at('Co'), at('A')),
  },
  'Spa-Me (mm)': pointDistance('Spa', 'Me'),
  'U1-AVert (mm)': frankfortDistance('OK IS1', 'A'),
  // Ricketts
  'Facial axis': {
    unit: 'deg',
    geometry: { segments: [['Ba', 'N'], ['Pt', 'cGn']] },
    compute: at => between(sub(at('Ba'), at('N')), sub(at('cGn'), at('Pt'))),
  },
  'Convexity (mm)': lineDistance('A', 'N', 'Pog'),
  'Spa-Xi-Pm': vertexAngle('Spa', 'Xi', 'Pm'),
  'DC-Xi-Pm': {
    unit: 'deg',
    geometry: { segments: [['Xi', 'DC'], ['Xi', 'Pm']], vertex: 'Xi' },
    compute: at => 180 - inner(at('DC'), at('Xi'), at('Pm')),
  },
  'L1-APog (mm)': lineDistance('UK IS1', 'A', 'Pog'),
  'L1-APog': {
    unit: 'deg',
    geometry: { segments: [L1, ['A', 'Pog']] },
    compute: at => turn(dir(at, L1), sub(at('A'), at('Pog'))),
  },
  'U1-FH': incisorAngle(U1, FH),
  'Li-ELine (mm)': lineDistance('Li', 'Prn', "Pog'"),
  // Björk-Jarabak
  'N-S-Ar': vertexAngle('N', 'S', 'Ar'),
  'S-Ar-Go': vertexAngle('S', 'Ar', 'Go'),
  'Björk sum': {
    unit: 'deg',
    geometry: { segments: [['N', 'S'], ['S', 'Ar'], ['Ar', 'Go'], ['Go', 'Me']] },
    compute: at => inner(at('N'), at('S'), at('Ar')) + inner(at('S'), at('Ar'), at('Go')) + inner(at('Ar'), at('Go'), at('Me')),
  },
  'Ar-Go-N': vertexAngle('Ar', 'Go', 'N'),
  'N-Go-Me': vertexAngle('N', 'Go', 'Me'),
}

/** Every landmark name a measurement's formula reads. */
const geometryPoints = (g: MeasurementGeometry): string[] => [
  ...g.segments.flat(),
  ...(g.perpendicular ? [g.perpendicular.from, ...g.perpendicular.to] : []),
]

function computeExtra(m: ExtraMeasurement, points: Point[], pxPerMm: number | null): number | null {
  if (geometryPoints(m.geometry).some(n => !getPoint(n, points))) return null
  const facing = getFacingSign(points)
  const v = m.compute(name => {
    const p = getPoint(name, points)!
    return { x: facing * p.x, y: p.y }
  })
  if (!Number.isFinite(v)) return null
  return round1(pxPerMm ? v / pxPerMm : v)
}

/** Unit of a named measurement kept among a template's distances (ratios are %). */
export const distanceUnit = (name: string): 'mm' | 'percent' =>
  EXTRA_MEASUREMENTS[name]?.unit === 'percent' ? 'percent' : 'mm'

for (const [name, m] of Object.entries(EXTRA_MEASUREMENTS)) MEASUREMENT_GEOMETRY[name] = m.geometry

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
    const extra = EXTRA_MEASUREMENTS[measurementName]
    // Ratios need no calibration
    if (extra?.unit === 'percent') return computeExtra(extra, points, null)
    if (!referenceScale || !referenceScale.scaleFactor) return null
    if (extra?.unit === 'mm') return computeExtra(extra, points, referenceScale.scaleFactor)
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
