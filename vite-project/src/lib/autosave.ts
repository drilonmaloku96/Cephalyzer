/**
 * Auto-save functionality for cephalometric analysis
 * Prevents data loss by automatically saving work to localStorage
 */

import { AUTOSAVE_CONSTANTS } from './constants'
import { toast } from 'sonner'

export interface AutoSaveData {
  version: string
  timestamp: number
  patientName?: string
  currentImagePath?: string
  points: unknown[]
  lines: unknown[]
  angles: unknown[]
  distances: unknown[]
  clinicalNotes?: string
  referenceScale?: unknown
  imageData?: {
    url: string
    width: number
    height: number
    name?: string
  }
}

/**
 * Save current analysis state to localStorage
 */
export function saveToAutoSave(data: AutoSaveData): boolean {
  try {
    const autoSaveData = {
      ...data,
      timestamp: Date.now(),
      version: '1.0'
    }

    localStorage.setItem(
      AUTOSAVE_CONSTANTS.LOCALSTORAGE_KEY,
      JSON.stringify(autoSaveData)
    )

    console.log('💾 Auto-save successful:', {
      timestamp: new Date(autoSaveData.timestamp).toLocaleTimeString(),
      points: data.points.length,
      lines: data.lines.length
    })

    return true
  } catch (error) {
    console.error('❌ Auto-save failed:', error)

    // Check if it's a quota exceeded error
    if (error instanceof Error && error.name === 'QuotaExceededError') {
      toast.error('Auto-save failed: Storage quota exceeded', {
        description: 'Please export your work and clear browser cache.'
      })
    }

    return false
  }
}

/**
 * Load auto-saved data from localStorage
 */
export function loadFromAutoSave(): AutoSaveData | null {
  try {
    const savedData = localStorage.getItem(AUTOSAVE_CONSTANTS.LOCALSTORAGE_KEY)

    if (!savedData) {
      console.log('ℹ️ No auto-save data found')
      return null
    }

    const data = JSON.parse(savedData) as AutoSaveData

    // Check if data is too old
    const age = Date.now() - data.timestamp
    if (age > AUTOSAVE_CONSTANTS.MAX_AGE_MS) {
      console.warn('⚠️ Auto-save data is too old, ignoring:', {
        age: Math.round(age / (1000 * 60 * 60)) + ' hours',
        maxAge: Math.round(AUTOSAVE_CONSTANTS.MAX_AGE_MS / (1000 * 60 * 60)) + ' hours'
      })
      clearAutoSave()
      return null
    }

    console.log('✅ Auto-save data loaded:', {
      timestamp: new Date(data.timestamp).toLocaleString(),
      age: Math.round(age / 1000) + ' seconds ago',
      points: data.points.length,
      lines: data.lines.length
    })

    return data
  } catch (error) {
    console.error('❌ Failed to load auto-save data:', error)
    return null
  }
}

/**
 * Clear auto-save data from localStorage
 */
export function clearAutoSave(): void {
  try {
    localStorage.removeItem(AUTOSAVE_CONSTANTS.LOCALSTORAGE_KEY)
    console.log('🗑️ Auto-save data cleared')
  } catch (error) {
    console.error('❌ Failed to clear auto-save data:', error)
  }
}

/**
 * Check if auto-save data exists
 */
export function hasAutoSaveData(): boolean {
  const data = localStorage.getItem(AUTOSAVE_CONSTANTS.LOCALSTORAGE_KEY)
  return !!data
}

/**
 * Get auto-save timestamp if data exists
 */
export function getAutoSaveTimestamp(): Date | null {
  try {
    const savedData = localStorage.getItem(AUTOSAVE_CONSTANTS.LOCALSTORAGE_KEY)
    if (!savedData) return null

    const data = JSON.parse(savedData) as AutoSaveData
    return new Date(data.timestamp)
  } catch (error) {
    return null
  }
}

/**
 * Get auto-save age in seconds
 */
export function getAutoSaveAge(): number | null {
  const timestamp = getAutoSaveTimestamp()
  if (!timestamp) return null

  return Math.floor((Date.now() - timestamp.getTime()) / 1000)
}

/**
 * Format time ago for display
 */
export function formatTimeAgo(seconds: number): string {
  if (seconds < 60) return `${seconds} seconds ago`
  if (seconds < 3600) return `${Math.floor(seconds / 60)} minutes ago`
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} hours ago`
  return `${Math.floor(seconds / 86400)} days ago`
}
