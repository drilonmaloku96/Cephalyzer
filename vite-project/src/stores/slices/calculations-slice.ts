import { StateCreator, CalculationsState, CalculationsActions } from './types'
import { Point } from '../../types/cephalometric'
import { populateDefaultDescriptions } from '../../data/default-descriptions'
import {
  findLineIntersection,
  findPerpendicularIntersection
} from '../../lib/cephalometric-utils'
import { defaultTemplates } from '../../data/default-templates'

/**
 * Calculations slice for managing measurements and utilities
 */
export const createCalculationsSlice: StateCreator<
  CalculationsState & CalculationsActions
> = (set, get) => ({
  // State
  referenceScale: null,
  measurementVisibility: {
    Wits: true // Default enabled for permanent preset
  },
  measurementDescriptions: (() => {
    // Load measurement descriptions from localStorage
    if (typeof window !== 'undefined') {
      try {
        const storedDescriptions = localStorage.getItem('measurement-descriptions')
        if (storedDescriptions) {
          return JSON.parse(storedDescriptions)
        }
      } catch (error) {
        console.warn('Failed to load measurement descriptions from localStorage:', error)
      }
    }
    return {}
  })(),
  standards: (() => {
    // Get initial standards from the last used template
    const lastUsedId =
      typeof window !== 'undefined'
        ? localStorage.getItem('lastUsedTemplateId') || 'standard-cephalometric'
        : 'standard-cephalometric'
    // First check default templates
    let lastUsedTemplate = defaultTemplates.find((t) => t.id === lastUsedId)
    // If not found in defaults, check user-saved templates from localStorage
    if (!lastUsedTemplate && typeof window !== 'undefined') {
      try {
        const storedTemplates = localStorage.getItem('cephalometric-templates')
        if (storedTemplates) {
          const parsedTemplates = JSON.parse(storedTemplates)
          lastUsedTemplate = parsedTemplates.find(
            (t: { id: string }) => t.id === lastUsedId
          )
        }
      } catch (error) {
        console.error('Error loading standards from user template:', error)
      }
    }
    return lastUsedTemplate?.analysisStandards || {}
  })(),

  // Actions
  setReferenceScale: (scale) => set({ referenceScale: scale }),

  clearReferenceScale: () => set({ referenceScale: null }),

  setMeasurementVisibility: (measurementName, visible) =>
    set((state) => ({
      measurementVisibility: {
        ...state.measurementVisibility,
        [measurementName]: visible
      }
    })),

  resetMeasurementVisibility: () =>
    set({
      measurementVisibility: { Wits: true }
    }),

  setMeasurementDescription: (measurementName, descriptions) => {
    set((state) => ({
      measurementDescriptions: {
        ...state.measurementDescriptions,
        [measurementName]: descriptions
      },
      isConfigurationModified: true
    }))

    // Persist measurement descriptions to localStorage
    const state = get()
    if (typeof window !== 'undefined') {
      localStorage.setItem(
        'measurement-descriptions',
        JSON.stringify(state.measurementDescriptions)
      )
    }
  },

  getMeasurementDescription: (measurementName, standardDeviationDifference) => {
    const state = get()
    const descriptions = state.measurementDescriptions[measurementName]
    if (!descriptions) return ''

    // Determine which description to use based on standard deviation difference
    const absDeviation = Math.abs(standardDeviationDifference)

    if (absDeviation >= 2) {
      // 2 SD or more
      return standardDeviationDifference >= 0
        ? descriptions.positive2SD || ''
        : descriptions.negative2SD || ''
    } else if (absDeviation >= 1) {
      // 1-2 SD
      return standardDeviationDifference >= 0
        ? descriptions.positive1SD || ''
        : descriptions.negative1SD || ''
    }

    return '' // Within 1 SD, no description needed
  },

  initializeDefaultDescriptions: () => {
    const state = get()
    populateDefaultDescriptions(state.setMeasurementDescription)
  },

  setStandards: (standards) => set({ standards, isConfigurationModified: true }),

  resetToTemplateStandards: () => {
    const state = get()
    const currentTemplate = state.defaultTemplateId
      ? state.templates.find((t) => t.id === state.defaultTemplateId)
      : null
    const templateStandards = currentTemplate?.analysisStandards || {}

    // Reset standards to template standards
    set({ standards: templateStandards })

    // Also update all matching angles and distances to template standards
    const { angles, distances } = state

    // Update angles
    angles.forEach((angle) => {
      const templateStandard = templateStandards[angle.name]
      if (templateStandard) {
        state.updateAngle(angle.id, {
          standardValue: templateStandard.value,
          standardDeviation: templateStandard.deviation
        })
      }
    })

    // Update distances
    distances.forEach((distance) => {
      const templateStandard = templateStandards[distance.name]
      if (templateStandard) {
        state.updateDistance(distance.id, {
          standardValue: templateStandard.value,
          standardDeviation: templateStandard.deviation
        })
      }
    })
  },

  getPointById: (id) => get().points.find((p) => p.id === id),

  getLineById: (id) => get().lines.find((l) => l.id === id),

  getAngleById: (id) => get().angles.find((a) => a.id === id),

  getDistanceById: (id) => get().distances.find((d) => d.id === id),

  getPointsForCurrentImage: () => {
    const state = get()
    if (!state.currentImage) {
      console.log('getPointsForCurrentImage: No current image')
      return []
    }

    const filteredPoints = state.points.filter(
      (p) => p.imageId === state.currentImage?.id
    )
    console.log('getPointsForCurrentImage: Current image ID:', state.currentImage?.id)
    console.log('getPointsForCurrentImage: Total points:', state.points.length)
    console.log('getPointsForCurrentImage: Filtered points:', filteredPoints.length)

    if (state.points.length > 0 && filteredPoints.length === 0) {
      console.log('getPointsForCurrentImage: Point imageIds vs current image ID:')
      state.points.slice(0, 3).forEach((p, i) => {
        console.log(
          `  Point ${i}: imageId=${p.imageId}, currentImageId=${state.currentImage?.id}`
        )
      })
    }

    return filteredPoints
  },

  calculatePixelDistance: (pointId1, pointId2) => {
    const state = get()
    const p1 = state.getPointById(pointId1)
    const p2 = state.getPointById(pointId2)
    if (!p1 || !p2) return null

    return Math.sqrt(Math.pow(p2.x - p1.x, 2) + Math.pow(p2.y - p1.y, 2))
  },

  calculateRealWorldDistance: (pointId1, pointId2) => {
    const state = get()
    const pixelDistance = state.calculatePixelDistance(pointId1, pointId2)
    if (!pixelDistance || !state.referenceScale) return null

    return pixelDistance / state.referenceScale.scaleFactor
  },

  createLineIntersectionPoint: (line1Id, line2Id, name, imageId) => {
    const point: Omit<Point, 'id'> = {
      name,
      x: -1, // Will be calculated later
      y: -1,
      type: 'intersection',
      visible: true,
      imageId,
      intersectionData: {
        type: 'line-line',
        lineIds: [line1Id, line2Id]
      }
    }

    get().addPoint(point)
    get().recalculateIntersectionPoints()
  },

  createPerpendicularIntersectionPoint: (pointId, lineId, name, imageId) => {
    const point: Omit<Point, 'id'> = {
      name,
      x: -1, // Will be calculated later
      y: -1,
      type: 'intersection',
      visible: true,
      imageId,
      intersectionData: {
        type: 'point-line',
        pointId,
        lineId
      }
    }

    get().addPoint(point)
    get().recalculateIntersectionPoints()
  },

  recalculateIntersectionPoints: () => {
    try {
      console.log('Recalculating intersection points...')
      const state = get()

      const intersectionPoints = state.points.filter((p) => p.type === 'intersection')
      console.log('Found', intersectionPoints.length, 'intersection points to recalculate')

      set({
        points: state.points.map((point) => {
          if (point.type !== 'intersection' || !point.intersectionData) {
            return point
          }

          let newX = -1
          let newY = -1

          if (
            point.intersectionData.type === 'line-line' &&
            point.intersectionData.lineIds
          ) {
            const [line1Id, line2Id] = point.intersectionData.lineIds
            const line1 = state.getLineById(line1Id)
            const line2 = state.getLineById(line2Id)

            if (line1 && line2) {
              const intersection = findLineIntersection(line1, line2, state.points)
              if (intersection) {
                newX = intersection.x
                newY = intersection.y
              }
            }
          } else if (
            point.intersectionData.type === 'point-line' &&
            point.intersectionData.pointId &&
            point.intersectionData.lineId
          ) {
            const sourcePoint = state.getPointById(point.intersectionData.pointId)
            const line = state.getLineById(point.intersectionData.lineId)

            if (sourcePoint && line && sourcePoint.x >= 0 && sourcePoint.y >= 0) {
              const intersection = findPerpendicularIntersection(
                sourcePoint,
                line,
                state.points
              )
              if (intersection) {
                newX = intersection.x
                newY = intersection.y
              }
            }
          }

          return {
            ...point,
            x: newX,
            y: newY
          }
        })
      })

      console.log('Finished recalculating intersection points')
    } catch (error) {
      console.error('Error recalculating intersection points:', error)
    }
  },

  getCurrentMatchingTemplateId: () => {
    const state = get()

    // If configuration has been modified since loading a template, no template matches
    if (state.isConfigurationModified) {
      return null
    }

    // Otherwise, return the last used template (if any)
    return state.lastUsedTemplateId
  }
})
