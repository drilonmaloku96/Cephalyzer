import { StateCreator, SettingsState, SettingsActions } from './types'

/**
 * Settings slice for managing application settings
 */
export const createSettingsSlice: StateCreator<SettingsState & SettingsActions> = (
  set,
  get
) => ({
  // State
  settings: {
    defaultUploadPath:
      typeof window !== 'undefined' ? localStorage.getItem('defaultUploadPath') : null,
    normalExportTemplate:
      typeof window !== 'undefined'
        ? localStorage.getItem('normalExportTemplate') || 'cephalometric-analysis'
        : 'cephalometric-analysis',
    comparisonExportTemplate:
      typeof window !== 'undefined'
        ? localStorage.getItem('comparisonExportTemplate') || 'cephalometric-comparison'
        : 'cephalometric-comparison'
  },

  // Actions
  setDefaultUploadPath: (path) => {
    set((state) => ({
      settings: {
        ...state.settings,
        defaultUploadPath: path
      }
    }))

    // Save to localStorage for persistence
    if (typeof window !== 'undefined') {
      if (path) {
        localStorage.setItem('defaultUploadPath', path)
      } else {
        localStorage.removeItem('defaultUploadPath')
      }
    }
  },

  getDefaultUploadPath: () => {
    const state = get()
    return state.settings.defaultUploadPath
  },

  setNormalExportTemplate: (template) => {
    set((state) => ({
      settings: {
        ...state.settings,
        normalExportTemplate: template
      }
    }))

    // Save to localStorage for persistence
    if (typeof window !== 'undefined') {
      localStorage.setItem('normalExportTemplate', template)
    }
  },

  getNormalExportTemplate: () => {
    const state = get()
    return state.settings.normalExportTemplate
  },

  setComparisonExportTemplate: (template) => {
    set((state) => ({
      settings: {
        ...state.settings,
        comparisonExportTemplate: template
      }
    }))

    // Save to localStorage for persistence
    if (typeof window !== 'undefined') {
      localStorage.setItem('comparisonExportTemplate', template)
    }
  },

  getComparisonExportTemplate: () => {
    const state = get()
    return state.settings.comparisonExportTemplate
  }
})
