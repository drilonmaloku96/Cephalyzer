import { StateCreator, UIState, UIActions } from './types'

/**
 * UI slice for managing user interface state
 */
export const createUISlice: StateCreator<UIState & UIActions> = (set, get) => ({
  // State
  activeTab: 'points',
  isPlacingPoint: false,
  isPlacingSequence: false,
  currentPlacementIndex: 0,
  isLoadingCephFile: false,
  autoSaveStatus: 'idle',
  lastAutoSaveTime: null,
  showHarmonyBox: false,
  harmonyBoxOrangeLineOffset: 0,
  anatomicalOverlayVisible: false,
  scrollWheelZoom: localStorage.getItem('cephalyzer_scroll_wheel_zoom') !== 'false',
  individualOverlayVisibility: {
    nasalFloor: true,
    cranialBase: true,
    mandible: true,
    upperIncisor: true,
    lowerIncisor: true
  },

  // Actions
  setActiveTab: (tab) => set({ activeTab: tab }),

  setIsPlacingPoint: (placing) => set({ isPlacingPoint: placing }),

  startPlacementSequence: () => {
    const state = get()
    const unplacedPoints = state
      .getPointsForCurrentImage()
      .filter((p) => (p.x < 0 || p.y < 0) && p.type !== 'intersection')
    if (unplacedPoints.length > 0) {
      set({
        isPlacingSequence: true,
        isPlacingPoint: true,
        currentPlacementIndex: 0,
        selectedPointId: unplacedPoints[0].id
      })
    }
  },

  stopPlacementSequence: () => {
    set({
      isPlacingSequence: false,
      isPlacingPoint: false,
      currentPlacementIndex: 0,
      selectedPointId: null
    })
  },

  nextPointInSequence: () => {
    const state = get()
    const unplacedPoints = state
      .getPointsForCurrentImage()
      .filter((p) => (p.x < 0 || p.y < 0) && p.type !== 'intersection')

    if (unplacedPoints.length > 0) {
      // Always select the first unplaced point (since list shrinks as we place points)
      set({
        currentPlacementIndex: 0,
        selectedPointId: unplacedPoints[0].id,
        isPlacingPoint: true
      })
    } else {
      // All points placed (trigger recalculation of intersections)
      state.stopPlacementSequence()
      state.recalculateIntersectionPoints()
    }
  },

  setAutoSaveStatus: (status) => set({ autoSaveStatus: status }),

  setLastAutoSaveTime: (time) => set({ lastAutoSaveTime: time }),

  setShowHarmonyBox: (show) => set({ showHarmonyBox: show }),

  setHarmonyBoxOrangeLineOffset: (offset) =>
    set({ harmonyBoxOrangeLineOffset: offset }),

  toggleAnatomicalOverlay: () =>
    set((state) => ({
      anatomicalOverlayVisible: !state.anatomicalOverlayVisible
    })),

  toggleScrollWheelZoom: () =>
    set((state) => {
      const next = !state.scrollWheelZoom
      localStorage.setItem('cephalyzer_scroll_wheel_zoom', String(next))
      return { scrollWheelZoom: next }
    }),

  setIndividualOverlayVisibility: (overlay, visible) =>
    set((state) => ({
      individualOverlayVisibility: {
        ...state.individualOverlayVisibility,
        [overlay]: visible
      }
    }))
})
