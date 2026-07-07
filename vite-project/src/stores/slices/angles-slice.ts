import { StateCreator, AnglesState, AnglesActions } from './types'
import { generateId } from './utils'
import {
  calculateAngleBetweenPoints,
  calculateAngleBetweenLines
} from '../../lib/cephalometric-utils'
import { createDefaultAngles } from './defaults'

/**
 * Angles slice for managing angular measurements
 */
export const createAnglesSlice: StateCreator<AnglesState & AnglesActions> = (
  set,
  get
) => ({
  // State
  angles: createDefaultAngles(),
  selectedAngleId: null,

  // Actions
  addAngle: (angle) => {
    // Validate angle data
    if (!angle || !angle.name) {
      throw new Error('Invalid angle data')
    }

    // Create new angle object
    const newAngle = {
      id: generateId(),
      name: String(angle.name),
      description: String(angle.description || ''),
      type: (angle.type || 'line_line') as 'line_line' | 'three_point',
      lineIds: angle.lineIds
        ? ([...angle.lineIds] as [string, string])
        : (['', ''] as [string, string]),
      pointIds: angle.pointIds
        ? ([...angle.pointIds] as [string, string, string])
        : undefined,
      visible: Boolean(angle.visible !== false),
      isCustom: Boolean(angle.isCustom),
      value: angle.value || 0,
      standardValue: angle.standardValue,
      standardDeviation: angle.standardDeviation
    }

    // Update state with new angle and mark configuration as modified
    set((state) => ({
      angles: [...state.angles, newAngle],
      isConfigurationModified: true
    }))
  },

  updateAngle: (id, updates) => {
    // Check if this update modifies the template configuration
    // (standards, visibility, structure) vs just calculated values
    const isStructuralChange =
      'standardValue' in updates ||
      'standardDeviation' in updates ||
      'visible' in updates ||
      'description' in updates

    set((state) => ({
      angles: state.angles.map((angle) =>
        angle.id === id ? { ...angle, ...updates } : angle
      ),
      // Only mark as modified if structural properties changed
      isConfigurationModified: isStructuralChange ? true : state.isConfigurationModified
    }))
  },

  removeAngle: (id) =>
    set((state) => ({
      angles: state.angles.filter((angle) => angle.id !== id),
      selectedAngleId: state.selectedAngleId === id ? null : state.selectedAngleId,
      isConfigurationModified: true
    })),

  setSelectedAngle: (id) => set({ selectedAngleId: id }),

  calculateAngle: (id) => {
    try {
      const state = get()
      const angle = state.angles.find((a) => a.id === id)
      if (!angle) {
        console.error('Angle not found:', id)
        return
      }

      let calculatedValue = 0

      if (angle.type === 'three_point' && angle.pointIds) {
        const [p1Id, p2Id, p3Id] = angle.pointIds
        const p1 = state.getPointById(p1Id)
        const p2 = state.getPointById(p2Id)
        const p3 = state.getPointById(p3Id)

        if (p1 && p2 && p3 && p1.x >= 0 && p2.x >= 0 && p3.x >= 0) {
          calculatedValue = calculateAngleBetweenPoints(p1, p2, p3)
        }
      } else if (angle.type === 'line_line' && angle.lineIds) {
        const [line1Id, line2Id] = angle.lineIds
        const line1 = state.getLineById(line1Id)
        const line2 = state.getLineById(line2Id)

        if (line1 && line2) {
          const allPoints = [
            state.getPointById(line1.pointIds[0]),
            state.getPointById(line1.pointIds[1]),
            state.getPointById(line2.pointIds[0]),
            state.getPointById(line2.pointIds[1])
          ]

          if (allPoints.every((p) => p && p.x >= 0)) {
            calculatedValue = calculateAngleBetweenLines(line1, line2, state.points)
            // Standard clinical line-line measurements use the acute angle (0-90°).
            // Custom angles keep the full 0-180° so obtuse angles (e.g. a custom
            // interincisal variant) remain measurable.
            if (!angle.isCustom && calculatedValue > 90) {
              calculatedValue = 180 - calculatedValue
            }
          }
        }
      }

      set((state) => ({
        angles: state.angles.map((angle) =>
          angle.id === id ? { ...angle, value: calculatedValue } : angle
        )
      }))
    } catch (error) {
      console.error('Error calculating angle:', error)
    }
  }
})
