/**
 * Shared measurement computation for comparison mode.
 *
 * Both the on-screen ComparisonMeasurementsTable and the PDF export consume
 * this single computation so screen and PDF can never disagree. All values are
 * derived exclusively from the loaded .ceph files (points, angle/distance
 * definitions, standards, reference scale) — never from the main app store.
 */
import { getAllMeasurements } from '@/lib/measurement-calculations'

export interface CephPoint {
  id?: string
  name: string
  type?: string
  x: number
  y: number
}

/** Parsed contents of a .ceph file (only the fields comparison mode reads). */
export interface CephAnalysisData {
  metadata?: { imageInfo?: { width?: number; height?: number } }
  referenceScale?: { scaleFactor: number } | null
  anatomicalOverlays?: { svgContent: string; sPoint: { x: number; y: number } | null }
  points?: CephPoint[]
  lines?: unknown[]
  angles?: unknown[]
  distances?: unknown[]
}

export interface ComparisonCephFile {
  file: File
  data: CephAnalysisData
  points: CephPoint[]
  anatomicalOverlays?: {
    svgContent: string
    sPoint: { x: number; y: number } | null
  }
}

export type ComparisonStatus = 'normal' | 'warning' | 'alert' | 'none'

export interface ComparisonMeasurement {
  name: string
  ceph1Value: number | null
  ceph2Value: number | null
  difference: number | null
  standardMean: number | null
  standardDeviation: number | null
  unit: '°' | 'mm'
  ceph1Status: ComparisonStatus
  ceph2Status: ComparisonStatus
}

/** One measurement as returned by the engine's getAllMeasurements. */
interface EngineMeasurement {
  name: string
  current: number | null
  standard?: { value: number; deviation: number; unit: string } | null
}

interface FileMeasurements {
  angular: EngineMeasurement[]
  linear: EngineMeasurement[]
}

const EMPTY_MEASUREMENTS: FileMeasurements = { angular: [], linear: [] }

const calculateFileMeasurements = (cephFile: ComparisonCephFile): FileMeasurements => {
  const { data, points } = cephFile
  if (!points || points.length === 0) return EMPTY_MEASUREMENTS

  const lines = data.lines || []
  const angles = data.angles || []
  const distances = data.distances || []
  const referenceScale = data.referenceScale
  const hasRefScale = !!referenceScale?.scaleFactor

  const calculateRealWorldDistance = (id1: string, id2: string): number | null => {
    if (!hasRefScale) return null
    const point1 = points.find(p => p.id === id1 || p.name === id1)
    const point2 = points.find(p => p.id === id2 || p.name === id2)
    if (!point1 || !point2) return null

    const pixelDistance = Math.hypot(point2.x - point1.x, point2.y - point1.y)
    return pixelDistance / referenceScale!.scaleFactor
  }

  try {
    const result = getAllMeasurements(
      points,
      calculateRealWorldDistance,
      hasRefScale,
      angles,
      distances,
      lines,
      referenceScale
    )
    return {
      angular: result?.angularMeasurements || [],
      linear: result?.linearMeasurements || []
    }
  } catch (error) {
    console.error('Error calculating comparison measurements for', cephFile.file.name, error)
    return EMPTY_MEASUREMENTS
  }
}

const getStatus = (
  value: number | null,
  standard: { value: number; deviation: number } | null
): ComparisonStatus => {
  if (value === null || !standard || !(standard.deviation > 0)) return 'none'

  const deviation = Math.abs(value - standard.value)
  if (deviation <= standard.deviation) return 'normal'
  if (deviation <= 2 * standard.deviation) return 'warning'
  return 'alert'
}

// Display order: angular first, then linear, unknown names alphabetically last
const ANGULAR_ORDER = [
  'SNA', 'SNB', 'ANB', 'SNPg', 'NS-Ba', 'Gn-Go-Ar', 'ML-NSL', 'NL-NSL',
  'ML-NL', 'H-Winkel', 'Nasolabialwinkel', 'Interinzisalwinkel', '1er-NA', '1er-NB'
]
const LINEAR_ORDER = ['Wits', '1er-NA (mm)', '1er-NB (mm)', 'Kinngrübchen-NB (mm)']

export function computeComparisonData(
  ceph1File: ComparisonCephFile | null,
  ceph2File: ComparisonCephFile | null
): ComparisonMeasurement[] {
  if (!ceph1File && !ceph2File) return []

  const ceph1 = ceph1File ? calculateFileMeasurements(ceph1File) : EMPTY_MEASUREMENTS
  const ceph2 = ceph2File ? calculateFileMeasurements(ceph2File) : EMPTY_MEASUREMENTS

  const allNames = new Set<string>([
    ...ceph1.angular.map(m => m.name),
    ...ceph1.linear.map(m => m.name),
    ...ceph2.angular.map(m => m.name),
    ...ceph2.linear.map(m => m.name)
  ])

  const measurements: ComparisonMeasurement[] = []

  allNames.forEach(name => {
    const ceph1Angular = ceph1.angular.find(m => m?.name === name)
    const ceph2Angular = ceph2.angular.find(m => m?.name === name)
    const ceph1Linear = ceph1.linear.find(m => m?.name === name)
    const ceph2Linear = ceph2.linear.find(m => m?.name === name)

    const isAngular = !!(ceph1Angular || ceph2Angular)
    const unit = isAngular ? '°' : 'mm'

    // ?? null (never ||): 0 is a legitimate value, e.g. Wits or ANB
    const ceph1Value = isAngular
      ? (ceph1Angular?.current ?? null)
      : (ceph1Linear?.current ?? null)
    const ceph2Value = isAngular
      ? (ceph2Angular?.current ?? null)
      : (ceph2Linear?.current ?? null)

    const difference = (ceph1Value !== null && ceph2Value !== null)
      ? ceph2Value - ceph1Value
      : null

    // Standards come from whichever file defines the measurement (file 1 first)
    const source = (isAngular ? ceph1Angular : ceph1Linear) ||
                   (isAngular ? ceph2Angular : ceph2Linear)
    const standard = source?.standard != null ? {
      value: source.standard.value,
      deviation: source.standard.deviation ?? 0
    } : null

    measurements.push({
      name,
      ceph1Value,
      ceph2Value,
      difference,
      standardMean: standard?.value ?? null,
      standardDeviation: standard?.deviation ?? null,
      unit,
      ceph1Status: getStatus(ceph1Value, standard),
      ceph2Status: getStatus(ceph2Value, standard)
    })
  })

  return measurements.sort((a, b) => {
    const aAngular = ANGULAR_ORDER.indexOf(a.name)
    const bAngular = ANGULAR_ORDER.indexOf(b.name)
    const aLinear = LINEAR_ORDER.indexOf(a.name)
    const bLinear = LINEAR_ORDER.indexOf(b.name)

    if (aAngular !== -1 && bAngular !== -1) return aAngular - bAngular
    if (aAngular !== -1) return -1
    if (bAngular !== -1) return 1

    if (aLinear !== -1 && bLinear !== -1) return aLinear - bLinear
    if (aLinear !== -1) return -1
    if (bLinear !== -1) return 1

    return a.name.localeCompare(b.name)
  })
}

export const formatMeasurementValue = (value: number | null, unit: string): string => {
  if (value === null) return '-'
  return `${value.toFixed(1)}${unit}`
}

export const formatMeasurementDifference = (difference: number | null, unit: string): string => {
  if (difference === null) return '-'
  const sign = difference >= 0 ? '+' : ''
  return `${sign}${difference.toFixed(1)}${unit}`
}
