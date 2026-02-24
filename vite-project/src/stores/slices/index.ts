import { create } from 'zustand'
import { devtools } from 'zustand/middleware'
import { CephalometricState } from './types'
import { createSettingsSlice } from './settings-slice'
import { createPatientSlice } from './patient-slice'
import { createImageSlice } from './image-slice'
import { createPointsSlice } from './points-slice'
import { createLinesSlice } from './lines-slice'
import { createAnglesSlice } from './angles-slice'
import { createDistancesSlice } from './distances-slice'
import { createTemplatesSlice } from './templates-slice'
import { createUISlice } from './ui-slice'
import { createCalculationsSlice } from './calculations-slice'
import { isDev, isIntelMac, isAppleSilicon, isWindows } from './utils'

/**
 * Main Cephalometric Store
 *
 * Combines all slices into a single store with proper TypeScript typing
 * and no `any` types.
 */
export const useCephalometricStore = create<CephalometricState>()(
  devtools(
    (set, get) => ({
      // Platform-specific optimizations
      ...(isIntelMac && {
        _intelMacOptimizations: {
          batchUpdates: true,
          deferredRecalculations: true,
          memoryOptimization: true,
          platform: 'intel-mac'
        }
      }),
      ...(isAppleSilicon && {
        _appleSiliconOptimizations: {
          batchUpdates: true,
          deferredRecalculations: false, // Apple Silicon handles this differently
          memoryOptimization: true,
          nativePerformance: true,
          platform: 'apple-silicon'
        }
      }),
      ...(isWindows && {
        _windowsOptimizations: {
          batchUpdates: true,
          deferredRecalculations: true,
          memoryOptimization: true,
          d3dAcceleration: true,
          platform: 'windows'
        }
      }),

      // Combine all slices
      ...createSettingsSlice(set, get),
      ...createPatientSlice(set, get),
      ...createImageSlice(set, get),
      ...createPointsSlice(set, get),
      ...createLinesSlice(set, get),
      ...createAnglesSlice(set, get),
      ...createDistancesSlice(set, get),
      ...createTemplatesSlice(set, get),
      ...createUISlice(set, get),
      ...createCalculationsSlice(set, get)
    }),
    {
      name: 'cephalometric-store',
      enabled: isDev // Only enable devtools in development
    }
  )
)

// Initialize default descriptions when store is created
// This ensures descriptions are available for PDF export even if Analysis tab is never opened
useCephalometricStore.getState().initializeDefaultDescriptions()

// Auto-load last used template on app startup for template persistence across sessions
if (typeof window !== 'undefined') {
  // Wait for store to be fully initialized before loading template
  setTimeout(() => {
    const state = useCephalometricStore.getState()
    const lastUsedTemplateId = state.lastUsedTemplateId

    if (lastUsedTemplateId && lastUsedTemplateId !== 'standard-cephalometric') {
      // Check if the template still exists in saved templates
      const templateExists = state.templates.find((t) => t.id === lastUsedTemplateId)

      if (templateExists) {
        console.log('Auto-loading persisted template on startup:', templateExists.name)

        // Restore only template metadata on startup — actual points/lines are created
        // when an image is loaded via setCurrentImage → loadTemplate
        try {
          const template = templateExists

          useCephalometricStore.setState({
            standards: template.analysisStandards || {},
            measurementDescriptions: template.measurementDescriptions || {},
            defaultTemplateId: lastUsedTemplateId,
            lastUsedTemplateId: lastUsedTemplateId
          })

          console.log(
            '✅ Successfully restored template metadata on startup, defaultTemplateId:',
            lastUsedTemplateId
          )
        } catch (error) {
          console.error('Error auto-loading template on startup:', error)
        }
      } else {
        console.log('Last used template no longer exists, clearing from localStorage')
        localStorage.removeItem('lastUsedTemplateId')
        useCephalometricStore.setState({
          lastUsedTemplateId: null,
          defaultTemplateId: null
        })
      }
    }
  }, 0)
}
