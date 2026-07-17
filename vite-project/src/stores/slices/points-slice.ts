import { StateCreator, PointsState, PointsActions } from './types'
import { Point } from '../../types/cephalometric'
import { generateId } from './utils'

/**
 * Points slice for managing anatomical landmark points
 */
export const createPointsSlice: StateCreator<PointsState & PointsActions> = (
  set,
  get
) => ({
  // State
  points: [],
  selectedPointId: null,
  pointsVisible: true,
  softTissueVisible: true,
  lastPlacedPointId: null,
  undoHistory: [],

  // Actions
  addPoint: (point) => {
    set((state) => ({
      points: [...state.points, { ...point, id: generateId() }],
      isConfigurationModified: true
    }))
  },

  updatePoint: (id, updates) => {
    const currentState = get()
    const originalPoint = currentState.points.find((p) => p.id === id)

    // Track if this is a new point placement (moving from unplaced to placed)
    const isNewPlacement =
      originalPoint &&
      originalPoint.x < 0 &&
      originalPoint.y < 0 &&
      updates.x !== undefined &&
      updates.y !== undefined &&
      updates.x >= 0 &&
      updates.y >= 0

    // If it's a new placement, save to undo history
    if (isNewPlacement && originalPoint) {
      set((state) => {
        const updatedPoints = state.points.map((point) =>
          point.id === id ? { ...point, ...updates } : point
        )
        // Sync pointsVisible when individual point visibility changes
        const pointsVisible =
          'visible' in updates
            ? updatedPoints.some(
                (p) => p.visible && p.type !== 'soft_tissue' && p.type !== 'freehand'
              )
            : state.pointsVisible
        return {
          points: updatedPoints,
          pointsVisible,
          lastPlacedPointId: id,
          undoHistory: [
            ...state.undoHistory,
            {
              type: 'point' as const,
              id,
              data: { ...originalPoint, ...updates } as Point
            }
          ].slice(-10) // Keep only last 10 actions
        }
      })
    } else {
      set((state) => {
        const updatedPoints = state.points.map((point) =>
          point.id === id ? { ...point, ...updates } : point
        )
        // Sync pointsVisible when individual point visibility changes
        const pointsVisible =
          'visible' in updates
            ? updatedPoints.some(
                (p) => p.visible && p.type !== 'soft_tissue' && p.type !== 'freehand'
              )
            : state.pointsVisible
        return {
          points: updatedPoints,
          pointsVisible
        }
      })
    }

    // Recalculate intersections when any point is updated
    get().recalculateIntersectionPoints()

    // Auto-set/update reference scale when IP1 or IP2 are moved
    const state = get()
    const updatedPoint = state.getPointById(id)
    if (
      updatedPoint &&
      (updatedPoint.name === 'IP1' || updatedPoint.name === 'IP2') &&
      updates.x !== undefined &&
      updates.y !== undefined &&
      updates.x >= 0 &&
      updates.y >= 0
    ) {
      // Check if both IP1 and IP2 are placed
      const ip1 = state.points.find(
        (p) => p.name === 'IP1' && p.imageId === state.currentImage?.id
      )
      const ip2 = state.points.find(
        (p) => p.name === 'IP2' && p.imageId === state.currentImage?.id
      )

      if (ip1 && ip2 && ip1.x >= 0 && ip1.y >= 0 && ip2.x >= 0 && ip2.y >= 0) {
        const existingScale = state.referenceScale
        const defaultRealDistance = existingScale?.realWorldDistance || 25 // Use existing distance or default 25mm

        console.log(
          `🔄 Auto-updating reference scale: IP1/IP2 moved (distance: ${defaultRealDistance}mm)`
        )

        const pixelDistance = state.calculatePixelDistance(ip1.id, ip2.id)

        if (pixelDistance) {
          const scaleFactor = pixelDistance / defaultRealDistance

          const scale = {
            pointIds: [ip1.id, ip2.id] as [string, string],
            realWorldDistance: defaultRealDistance,
            pixelDistance,
            scaleFactor
          }

          state.setReferenceScale(scale)
          console.log(
            `✅ Updated reference scale: ${defaultRealDistance}mm = ${pixelDistance.toFixed(
              1
            )}px (scale: ${scaleFactor.toFixed(3)})`
          )
        }
      }
    }
  },

  removePoint: (id) =>
    set((state) => {
      // Prevent removal of IP1 and IP2 - they are permanent reference points
      const pointToRemove = state.points.find((p) => p.id === id)
      if (
        pointToRemove &&
        (pointToRemove.name === 'IP1' || pointToRemove.name === 'IP2')
      ) {
        console.warn(
          `⚠️ Cannot remove ${pointToRemove.name}: This is a permanent reference point`
        )
        return state // Return unchanged state
      }

      return {
        ...state,
        points: state.points.filter((point) => point.id !== id),
        selectedPointId: state.selectedPointId === id ? null : state.selectedPointId,
        isConfigurationModified: true
      }
    }),

  clearAllPoints: () =>
    set((state) => ({
      // Template landmarks reset to unplaced; freehand points are deleted outright —
      // at (-1,-1) they would be picked up by the auto placement sequence
      points: state.currentImage
        ? state.points
            .filter(
              (point) =>
                !(point.imageId === state.currentImage?.id && point.type === 'freehand')
            )
            .map((point) =>
              point.imageId === state.currentImage?.id
                ? { ...point, x: -1, y: -1 }
                : point
            )
        : state.points,
      distances: state.currentImage
        ? state.distances.filter((d) => !d.isFreehand)
        : state.distances,
      selectedPointId: null,
      isPlacingPoint: false,
      isPlacingSequence: false,
      currentPlacementIndex: 0,
      // IP1/IP2 were just unplaced — a scale derived from them is stale and
      // would silently mis-scale any measurement taken before re-placement.
      referenceScale: null
    })),

  setSelectedPoint: (id) => set({ selectedPointId: id }),

  togglePointsVisibility: () =>
    set((state) => {
      const newVisible = !state.pointsVisible
      return {
        pointsVisible: newVisible,
        // Freehand endpoints follow their distance's visibility, not the landmark toggle
        points: state.points.map((p) =>
          p.type === 'soft_tissue' || p.type === 'freehand' ? p : { ...p, visible: newVisible }
        )
      }
    }),

  toggleSoftTissueVisibility: () =>
    set((state) => ({
      softTissueVisible: !state.softTissueVisible
    })),

  undoLastPoint: () => {
    const currentState = get()
    if (currentState.undoHistory.length > 0) {
      // Find the last placement in history (most recent)
      const lastAction = currentState.undoHistory[currentState.undoHistory.length - 1]
      if (lastAction.type === 'point') {
        // Reset the point to unplaced position (-1, -1)
        set((state) => {
          // Update the last placed point ID to the previous one in history (if any)
          const newHistory = state.undoHistory.slice(0, -1)
          const newLastPlacedPointId =
            newHistory.length > 0 ? newHistory[newHistory.length - 1].id : null

          return {
            points: state.points.map((point) =>
              point.id === lastAction.id ? { ...point, x: -1, y: -1 } : point
            ),
            lastPlacedPointId: newLastPlacedPointId,
            undoHistory: newHistory,
            selectedPointId: lastAction.id // Auto-select the undone point for immediate re-placement
          }
        })

        // Recalculate intersections after undo
        get().recalculateIntersectionPoints()
      }
    }
  },

  reorderPoints: (imageId: string, fromIndex: number, toIndex: number) => {
    set((state) => {
      // Find the positions of all points belonging to this image in the full array
      const imagePointIndices = state.points
        .map((p, i) => ({ p, i }))
        .filter(({ p }) => p.imageId === imageId)
        .map(({ i }) => i)

      // Get the ordered subset and perform the move
      const imagePoints = imagePointIndices.map((i) => state.points[i])
      const reordered = [...imagePoints]
      const [moved] = reordered.splice(fromIndex, 1)
      reordered.splice(toIndex, 0, moved)

      // Write reordered points back into the same slots in the full array
      const newPoints = [...state.points]
      imagePointIndices.forEach((originalIndex, slot) => {
        newPoints[originalIndex] = reordered[slot]
      })

      return { points: newPoints }
    })
  }
})
