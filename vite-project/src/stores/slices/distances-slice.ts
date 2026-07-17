import { StateCreator, DistancesState, DistancesActions } from './types'
import { generateId } from './utils'
import { createDefaultDistances } from './defaults'
import {
  calculateSpecificDistance,
  calculatePointPointDistanceMm,
  calculatePointLineDistanceMm
} from '../../lib/measurement-calculations'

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
  addDistance: (distance) => {
    // Returns the new id so callers can act on the distance synchronously
    // (Zustand set() is sync) instead of re-finding it by name on a timer.
    const id = generateId()
    set((state) => ({
      distances: [...state.distances, { ...distance, id }],
      isConfigurationModified: true
    }))
    return id
  },

  addFreehandMeasurement: (p1, p2) => {
    const state = get()
    const currentImage = state.currentImage
    if (!currentImage) return null

    const point1Id = generateId()
    const point2Id = generateId()
    const distanceId = generateId()
    // Names are unique app-wide; counting alone would reuse a name after a
    // deletion (delete "Distance 1" while "Distance 2" exists → collision).
    const usedNames = new Set(state.distances.map((d) => d.name))
    let freehandNumber = state.distances.filter((d) => d.isFreehand).length + 1
    while (usedNames.has(`Distance ${freehandNumber}`)) freehandNumber++

    const pixelDistance = Math.sqrt(
      Math.pow(p2.x - p1.x, 2) + Math.pow(p2.y - p1.y, 2)
    )
    // mm only when calibrated — never pixels disguised as mm
    const value = state.referenceScale
      ? Math.round((pixelDistance / state.referenceScale.scaleFactor) * 100) / 100
      : undefined

    // Patient data: does not touch isConfigurationModified (not a template change)
    set((s) => ({
      points: [
        ...s.points,
        {
          id: point1Id,
          name: `Freehand ${freehandNumber}A`,
          x: p1.x,
          y: p1.y,
          type: 'freehand' as const,
          visible: true,
          imageId: currentImage.id
        },
        {
          id: point2Id,
          name: `Freehand ${freehandNumber}B`,
          x: p2.x,
          y: p2.y,
          type: 'freehand' as const,
          visible: true,
          imageId: currentImage.id
        }
      ],
      distances: [
        ...s.distances,
        {
          id: distanceId,
          name: `Distance ${freehandNumber}`,
          type: 'point_point' as const,
          pointIds: [point1Id, point2Id] as [string, string],
          value,
          visible: true,
          isCustom: true,
          isFreehand: true
        }
      ]
    }))

    return distanceId
  },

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
    set((state) => {
      const removed = state.distances.find((distance) => distance.id === id)
      const base = {
        distances: state.distances.filter((distance) => distance.id !== id),
        selectedDistanceId: state.selectedDistanceId === id ? null : state.selectedDistanceId
      }
      if (removed?.isFreehand) {
        // Cascade: freehand endpoints exist only for this measurement; patient data, not a template change
        return {
          ...base,
          points: state.points.filter((p) => !removed.pointIds?.includes(p.id))
        }
      }
      return { ...base, isConfigurationModified: true }
    }),

  setSelectedDistance: (id) => set({ selectedDistanceId: id }),

  calculateDistanceMeasurement: (id) => {
    const state = get()
    const distance = state.distances.find((d) => d.id === id)
    if (!distance) return

    // All math delegates to the measurement engine — it returns null when the
    // points are unplaced or there is no reference scale (never raw pixels,
    // never a fake 0). An unset value renders as "—"/px, not as "0.00 mm".
    let calculatedValue: number | null = null
    const currentImagePoints = state.getPointsForCurrentImage()

    if (distance.type === 'specific') {
      calculatedValue = calculateSpecificDistance(
        distance.name,
        currentImagePoints,
        state.calculateRealWorldDistance,
        state.referenceScale
      )
    } else if (distance.type === 'point_point' && distance.pointIds) {
      const p1 = state.getPointById(distance.pointIds[0])
      const p2 = state.getPointById(distance.pointIds[1])

      if (p1 && p2 && p1.x >= 0 && p2.x >= 0) {
        calculatedValue = calculatePointPointDistanceMm(p1, p2, state.referenceScale)
      }
    } else if (distance.type === 'point_line' && distance.pointId && distance.lineId) {
      const point = state.getPointById(distance.pointId)
      const line = state.getLineById(distance.lineId)
      const lineP1 = line && state.getPointById(line.pointIds[0])
      const lineP2 = line && state.getPointById(line.pointIds[1])

      if (
        point && lineP1 && lineP2 &&
        point.x >= 0 && lineP1.x >= 0 && lineP2.x >= 0
      ) {
        calculatedValue = calculatePointLineDistanceMm(
          point,
          lineP1,
          lineP2,
          state.referenceScale
        )
      }
    }

    state.updateDistance(id, { value: calculatedValue ?? undefined })
  }
})
