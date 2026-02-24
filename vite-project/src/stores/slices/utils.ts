import { Template } from '../../types/cephalometric'
import { defaultTemplates } from '../../data/default-templates'

/**
 * Generate unique IDs (crypto.randomUUID with fallback)
 */
export const generateId = (): string => {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID()
  }
  return Math.random().toString(36).substr(2, 9) + Date.now().toString(36)
}

/**
 * Helper function to save templates to localStorage
 */
export const saveTemplatesToStorage = (templates: Template[]): void => {
  if (typeof window !== 'undefined') {
    try {
      console.log('🟠 saveTemplatesToStorage called with', templates.length, 'templates')
      // Only save user-created templates (not default templates)
      const defaultIds = new Set(defaultTemplates.map(t => t.id))
      const userTemplates = templates.filter(t => !defaultIds.has(t.id))
      console.log('🟠 Filtering to', userTemplates.length, 'user templates')
      console.log('🟠 User template names:', userTemplates.map(t => t.name))
      localStorage.setItem('cephalometric-templates', JSON.stringify(userTemplates))
      console.log('🟠 Templates saved to localStorage successfully')
    } catch (error) {
      console.error('🔴 Error saving templates to localStorage:', error)
    }
  } else {
    console.log('🟠 Window not available, skipping localStorage save')
  }
}

/**
 * Check if running in development mode
 */
export const isDev = process.env.NODE_ENV === 'development'

/**
 * Platform detection utilities
 */
export const isElectron = typeof window !== 'undefined' && (window as Window & { electronAPI?: { isElectron?: boolean } }).electronAPI?.isElectron
export const isIntelMac = typeof window !== 'undefined' && (window as Window & { electronAPI?: { isIntelMac?: boolean } }).electronAPI?.isIntelMac
export const isAppleSilicon = typeof window !== 'undefined' && (window as Window & { electronAPI?: { isAppleSilicon?: boolean } }).electronAPI?.isAppleSilicon
export const isWindows = typeof window !== 'undefined' && (window as Window & { electronAPI?: { isWindows?: boolean } }).electronAPI?.isWindows
