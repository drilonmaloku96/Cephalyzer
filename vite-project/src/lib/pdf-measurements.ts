import { useCephalometricStore } from '@/stores/cephalometric'
import {
  calculateCephalometricAngle,
  calculateSpecificDistance,
  calculatePointPointDistanceMm,
  calculatePointLineDistanceMm,
  measurementPointsExist,
  defaultStandards,
} from './measurement-calculations'

// All math lives in the shared engine (measurement-calculations.ts) so the PDF
// always agrees with the on-screen Analysis panel. Re-exported for pdf-export.ts.
export { calculateCephalometricAngle }

export function getMeasurementsData() {
  const state = useCephalometricStore.getState()
  const {
    getPointsForCurrentImage,
    angles,
    distances,
    lines,
    referenceScale,
    calculateRealWorldDistance,
    measurementVisibility
  } = state

  const currentImagePoints = getPointsForCurrentImage()
  const angularMeasurements: any[] = []
  const linearMeasurements: any[] = []

  // Angular measurements — same engine + same standards fallback as Analysis
  const visibleAngles = angles.filter(angle => angle.visible && !angle.isCustom)
  visibleAngles.forEach(angle => {
    // Only show if required points exist
    if (!measurementPointsExist(angle.name, currentImagePoints)) {
      return
    }

    // Always compute fresh — stored values can be stale
    let currentValue = calculateCephalometricAngle(angle.name, currentImagePoints)
    if (currentValue === null) currentValue = angle.value ?? null

    const standard = {
      value: angle.standardValue ?? defaultStandards[angle.name]?.value ?? 0,
      deviation: angle.standardDeviation ?? defaultStandards[angle.name]?.deviation ?? 0
    }

    angularMeasurements.push({
      name: angle.name,
      current: currentValue,
      standard: standard,
      type: 'angular',
      isCustom: false
    })
  })

  // Linear measurements — engine functions, facing-normalised, mm only
  const visibleDistances = distances.filter(distance => distance.visible && !distance.isCustom)
  visibleDistances.forEach(distance => {
    // Check measurement visibility for permanent presets
    if (measurementVisibility && Object.prototype.hasOwnProperty.call(measurementVisibility, distance.name) && !measurementVisibility[distance.name]) {
      return // Skip hidden measurements
    }

    let currentValue: number | null = null

    if (currentImagePoints.length > 0 && referenceScale) {
      if (distance.type === 'specific') {
        currentValue = calculateSpecificDistance(distance.name, currentImagePoints, calculateRealWorldDistance, referenceScale)
      } else if (distance.type === 'point_point' && distance.pointIds && distance.pointIds.length >= 2) {
        const point1 = currentImagePoints.find(p => p.id === distance.pointIds![0])
        const point2 = currentImagePoints.find(p => p.id === distance.pointIds![1])
        if (point1 && point2) {
          currentValue = calculatePointPointDistanceMm(point1, point2, referenceScale)
        }
      } else if (distance.type === 'point_line' && distance.pointId && distance.lineId) {
        const point = currentImagePoints.find(p => p.id === distance.pointId)
        const line = lines.find(l => l.id === distance.lineId)
        if (point && line) {
          const linePoint1 = currentImagePoints.find(p => p.id === line.pointIds[0])
          const linePoint2 = currentImagePoints.find(p => p.id === line.pointIds[1])
          if (linePoint1 && linePoint2) {
            currentValue = calculatePointLineDistanceMm(point, linePoint1, linePoint2, referenceScale)
          }
        }
      }
    }

    const standard = {
      value: distance.standardValue ?? defaultStandards[distance.name]?.value ?? 0,
      deviation: distance.standardDeviation ?? defaultStandards[distance.name]?.deviation ?? 0
    }

    linearMeasurements.push({
      name: distance.name,
      current: currentValue,
      standard: standard,
      type: 'linear',
      isCustom: false
    })
  })

  return {
    angularMeasurements,
    linearMeasurements,
    hasRefScale: !!referenceScale
  }
}
