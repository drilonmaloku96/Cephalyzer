import { StateCreator, DistancesState, DistancesActions } from './types'
import { generateId } from './utils'
import { createDefaultDistances } from './defaults'

/**
 * Distances slice for managing linear distance measurements
 */
export const createDistancesSlice: StateCreator<DistancesState & DistancesActions> = (
  set,
  get
) => ({
  // State
  distances: createDefaultDistances(),
  selectedDistanceId: null,

  // Actions
  addDistance: (distance) =>
    set((state) => ({
      distances: [...state.distances, { ...distance, id: generateId() }],
      isConfigurationModified: true
    })),

  updateDistance: (id, updates) => {
    // Check if this update modifies the template configuration
    // (standards, visibility, structure) vs just calculated values
    const isStructuralChange =
      'standardValue' in updates ||
      'standardDeviation' in updates ||
      'visible' in updates ||
      'description' in updates

    set((state) => ({
      distances: state.distances.map((distance) =>
        distance.id === id ? { ...distance, ...updates } : distance
      ),
      // Only mark as modified if structural properties changed
      isConfigurationModified: isStructuralChange ? true : state.isConfigurationModified
    }))
  },

  removeDistance: (id) =>
    set((state) => ({
      distances: state.distances.filter((distance) => distance.id !== id),
      selectedDistanceId: state.selectedDistanceId === id ? null : state.selectedDistanceId,
      isConfigurationModified: true
    })),

  setSelectedDistance: (id) => set({ selectedDistanceId: id }),

  calculateDistanceMeasurement: (id) => {
    const state = get()
    const distance = state.distances.find((d) => d.id === id)
    if (!distance) return

    let calculatedValue = 0
    const currentImagePoints = state.getPointsForCurrentImage()

    if (distance.type === 'specific' && state.referenceScale) {
      // Handle specific clinical measurements
      if (distance.name === 'Wits') {
        const oaPoint = currentImagePoints.find(
          (p) => p.name === 'OA' && p.x >= 0 && p.y >= 0
        )
        const obPoint = currentImagePoints.find(
          (p) => p.name === 'OB' && p.x >= 0 && p.y >= 0
        )
        if (oaPoint && obPoint) {
          const horizontalDistance = oaPoint.x - obPoint.x
          calculatedValue =
            Math.round((horizontalDistance / state.referenceScale.scaleFactor) * 100) /
            100
        }
      } else if (distance.name === '1er-NA (mm)') {
        const nPoint = currentImagePoints.find(
          (p) => p.name === 'N' && p.x >= 0 && p.y >= 0
        )
        const aPoint = currentImagePoints.find(
          (p) => p.name === 'A' && p.x >= 0 && p.y >= 0
        )
        const incPoint = currentImagePoints.find(
          (p) => p.name === 'OK IS1' && p.x >= 0 && p.y >= 0
        )
        if (nPoint && aPoint && incPoint) {
          // Calculate perpendicular distance from OK IS1 to N-A line
          const A = aPoint.y - nPoint.y
          const B = nPoint.x - aPoint.x
          const C = aPoint.x * nPoint.y - nPoint.x * aPoint.y
          const pixelDistance =
            Math.abs(A * incPoint.x + B * incPoint.y + C) / Math.sqrt(A * A + B * B)
          calculatedValue =
            Math.round((pixelDistance / state.referenceScale.scaleFactor) * 100) / 100
        }
      } else if (distance.name === '1er-NB (mm)') {
        const nPoint = currentImagePoints.find(
          (p) => p.name === 'N' && p.x >= 0 && p.y >= 0
        )
        const bPoint = currentImagePoints.find(
          (p) => p.name === 'B' && p.x >= 0 && p.y >= 0
        )
        const incPoint = currentImagePoints.find(
          (p) => p.name === 'UK IS1' && p.x >= 0 && p.y >= 0
        )
        if (nPoint && bPoint && incPoint) {
          // Calculate perpendicular distance from UK IS1 to N-B line
          const A = bPoint.y - nPoint.y
          const B = nPoint.x - bPoint.x
          const C = bPoint.x * nPoint.y - nPoint.x * bPoint.y
          const pixelDistance =
            Math.abs(A * incPoint.x + B * incPoint.y + C) / Math.sqrt(A * A + B * B)
          calculatedValue =
            Math.round((pixelDistance / state.referenceScale.scaleFactor) * 100) / 100
        }
      } else if (distance.name === 'Kinngrübchen-NB (mm)') {
        const nPoint = currentImagePoints.find(
          (p) => p.name === 'N' && p.x >= 0 && p.y >= 0
        )
        const bPoint = currentImagePoints.find(
          (p) => p.name === 'B' && p.x >= 0 && p.y >= 0
        )
        const pogPoint = currentImagePoints.find(
          (p) => p.name === 'Pog' && p.x >= 0 && p.y >= 0
        )
        if (nPoint && bPoint && pogPoint) {
          // Calculate perpendicular distance from Pog to N-B line
          const A = bPoint.y - nPoint.y
          const B = nPoint.x - bPoint.x
          const C = bPoint.x * nPoint.y - nPoint.x * bPoint.y
          const pixelDistance =
            Math.abs(A * pogPoint.x + B * pogPoint.y + C) / Math.sqrt(A * A + B * B)
          calculatedValue =
            Math.round((pixelDistance / state.referenceScale.scaleFactor) * 100) / 100
        }
      }
    } else if (distance.type === 'point_point' && distance.pointIds) {
      const [p1Id, p2Id] = distance.pointIds
      const p1 = state.getPointById(p1Id)
      const p2 = state.getPointById(p2Id)

      if (p1 && p2 && p1.x >= 0 && p2.x >= 0) {
        const pixelDistance = Math.sqrt(
          Math.pow(p2.x - p1.x, 2) + Math.pow(p2.y - p1.y, 2)
        )
        calculatedValue =
          state.calculateRealWorldDistance(p1Id, p2Id) || pixelDistance * 0.1
      }
    } else if (distance.type === 'point_line' && distance.pointId && distance.lineId) {
      const point = state.getPointById(distance.pointId)
      const line = state.getLineById(distance.lineId)

      if (point && line && point.x >= 0 && point.y >= 0) {
        const lineP1 = state.getPointById(line.pointIds[0])
        const lineP2 = state.getPointById(line.pointIds[1])

        if (lineP1 && lineP2 && lineP1.x >= 0 && lineP2.x >= 0) {
          // Calculate perpendicular distance from point to line
          const lineLength = Math.sqrt(
            Math.pow(lineP2.x - lineP1.x, 2) + Math.pow(lineP2.y - lineP1.y, 2)
          )
          if (lineLength > 0) {
            const t =
              ((point.x - lineP1.x) * (lineP2.x - lineP1.x) +
                (point.y - lineP1.y) * (lineP2.y - lineP1.y)) /
              (lineLength * lineLength)
            const projX = lineP1.x + t * (lineP2.x - lineP1.x)
            const projY = lineP1.y + t * (lineP2.y - lineP1.y)
            const pixelDistance = Math.sqrt(
              Math.pow(point.x - projX, 2) + Math.pow(point.y - projY, 2)
            )
            calculatedValue = state.calculateRealWorldDistance(point.id, point.id)
              ? pixelDistance / (state.referenceScale?.scaleFactor || 1)
              : pixelDistance * 0.1
          }
        }
      }
    }

    state.updateDistance(id, { value: calculatedValue })
  }
})
