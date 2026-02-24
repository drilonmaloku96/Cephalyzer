/**
 * Auto-save integration for Zustand store
 * Connects the auto-save system to the cephalometric store
 */

import { useCephalometricStore } from '@/stores/cephalometric'
import { saveToAutoSave, loadFromAutoSave, clearAutoSave, type AutoSaveData } from './autosave'
import { AUTOSAVE_CONSTANTS } from './constants'
import { toast } from 'sonner'

export type AutoSaveStatus = 'idle' | 'saving' | 'saved' | 'error'

/**
 * Start auto-save timer
 * Saves store state to localStorage every 30 seconds
 *
 * @returns Function to stop auto-save
 */
export function startAutoSave(): () => void {
  console.log('🚀 Starting auto-save system...')

  const performAutoSave = () => {
    const state = useCephalometricStore.getState()

    // Update auto-save status to 'saving'
    state.setAutoSaveStatus('saving')

    // Only auto-save if there's an active image
    if (!state.currentImage) {
      state.setAutoSaveStatus('idle')
      return
    }

    // Prepare data for auto-save
    const autoSaveData: AutoSaveData = {
      version: '1.0',
      timestamp: Date.now(),
      patientName: state.patientName ?? undefined,
      currentImagePath: state.currentImagePath ?? undefined,
      points: state.points,
      lines: state.lines,
      angles: state.angles,
      distances: state.distances,
      clinicalNotes: state.clinicalNotes,
      referenceScale: state.referenceScale,
      imageData: state.currentImage ? {
        url: state.currentImage.url,
        width: state.currentImage.width,
        height: state.currentImage.height,
        name: state.currentImage.file?.name
      } : undefined
    }

    // Perform save
    const success = saveToAutoSave(autoSaveData)

    if (success) {
      state.setAutoSaveStatus('saved')
      state.setLastAutoSaveTime(new Date())
    } else {
      state.setAutoSaveStatus('error')
    }
  }

  // Perform initial save immediately if there's data
  performAutoSave()

  // Set up interval for periodic saves
  const intervalId = setInterval(performAutoSave, AUTOSAVE_CONSTANTS.INTERVAL_MS)

  console.log(`✅ Auto-save started (interval: ${AUTOSAVE_CONSTANTS.INTERVAL_MS / 1000}s)`)

  // Return cleanup function
  return () => {
    clearInterval(intervalId)
    console.log('🛑 Auto-save stopped')
  }
}

/**
 * Restore state from auto-save
 * Loads saved data and applies it to the store
 *
 * @returns True if restore was successful
 */
export function restoreFromAutoSave(): boolean {
  try {
    const savedData = loadFromAutoSave()

    if (!savedData) {
      console.log('ℹ️ No auto-save data to restore')
      return false
    }

    console.log('🔄 Restoring from auto-save...')

    const state = useCephalometricStore.getState()

    // Restore patient name
    if (savedData.patientName) {
      state.setPatientName(savedData.patientName)
    }

    // Restore clinical notes
    if (savedData.clinicalNotes) {
      state.setClinicalNotes(savedData.clinicalNotes)
    }

    // Restore reference scale
    if (savedData.referenceScale) {
      state.setReferenceScale(savedData.referenceScale as any)
    }

    // Restore image data (create a pseudo-image object)
    if (savedData.imageData) {
      // Note: We can't fully restore the File object, but we can restore the image URL
      const pseudoImage = {
        id: 'restored-image',
        url: savedData.imageData.url,
        width: savedData.imageData.width,
        height: savedData.imageData.height,
        file: null, // We don't have the original file
        brightness: 100,
        contrast: 100,
        zoom: 1,
        panX: 0,
        panY: 0
      }

      // Directly set the image state using Zustand's set method
      useCephalometricStore.setState({
        currentImage: pseudoImage as any,
        currentImagePath: savedData.currentImagePath ?? undefined
      })

      console.log('📷 Image restored:', {
        width: savedData.imageData.width,
        height: savedData.imageData.height,
        name: savedData.imageData.name
      })
    }

    // Restore points, lines, angles, distances using direct state update
    useCephalometricStore.setState({
      points: savedData.points as any,
      lines: savedData.lines as any,
      angles: savedData.angles as any,
      distances: savedData.distances as any
    })

    // Recalculate intersection points after restoration
    state.recalculateIntersectionPoints()

    console.log('📊 Data restored:', {
      points: savedData.points.length,
      lines: savedData.lines.length,
      angles: savedData.angles.length,
      distances: savedData.distances.length
    })

    toast.success('Previous work restored', {
      description: `Restored ${savedData.points.length} points from ${new Date(savedData.timestamp).toLocaleString()}`
    })

    console.log('✅ Auto-save restoration complete')

    return true
  } catch (error) {
    console.error('❌ Failed to restore from auto-save:', error)
    toast.error('Failed to restore previous work', {
      description: 'The saved data may be corrupted. Starting fresh.'
    })
    clearAutoSave()
    return false
  }
}

/**
 * Clear auto-save data
 * Removes saved data from localStorage
 */
export function discardAutoSave(): void {
  clearAutoSave()
  toast.info('Previous work discarded', {
    description: 'Starting with a fresh analysis'
  })
  console.log('🗑️ Auto-save data discarded')
}

/**
 * Manually trigger an auto-save
 * Useful for saving before critical operations
 */
export function manualSave(): void {
  const state = useCephalometricStore.getState()

  if (!state.currentImage) {
    toast.warning('Nothing to save', {
      description: 'Please load an image first'
    })
    return
  }

  state.setAutoSaveStatus('saving')

  const autoSaveData: AutoSaveData = {
    version: '1.0',
    timestamp: Date.now(),
    patientName: state.patientName ?? undefined,
    currentImagePath: state.currentImagePath ?? undefined,
    points: state.points,
    lines: state.lines,
    angles: state.angles,
    distances: state.distances,
    clinicalNotes: state.clinicalNotes,
    referenceScale: state.referenceScale,
    imageData: state.currentImage ? {
      url: state.currentImage.url,
      width: state.currentImage.width,
      height: state.currentImage.height,
      name: state.currentImage.file?.name
    } : undefined
  }

  const success = saveToAutoSave(autoSaveData)

  if (success) {
    state.setAutoSaveStatus('saved')
    state.setLastAutoSaveTime(new Date())
    toast.success('Work saved', {
      description: 'Your progress has been saved locally'
    })
  } else {
    state.setAutoSaveStatus('error')
  }
}
