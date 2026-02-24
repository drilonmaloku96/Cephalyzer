/**
 * Cephalometric Store - Modular Architecture
 *
 * This is the new modular store implementation with:
 * - Separated concerns into logical slices
 * - Full TypeScript type safety (no `any` types)
 * - Better maintainability and testability
 * - Same API as the original store for backward compatibility
 *
 * Export the store from the slices directory
 */
export { useCephalometricStore } from './slices'

// Export types for external use
export type { CephalometricState } from './slices/types'
