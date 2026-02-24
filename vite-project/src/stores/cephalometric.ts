/**
 * Cephalometric Store - Modular Architecture
 *
 * This store has been refactored from a monolithic 2352-line file into
 * a modular architecture with the following improvements:
 *
 * ## Architecture:
 * - **Separated into logical slices** in `/src/stores/slices/`
 * - **Full TypeScript type safety** - all `any` types removed
 * - **Better maintainability** - each slice is self-contained
 * - **Same API** - backward compatible with existing components
 *
 * ## Slices:
 * 1. `settings-slice.ts` - Application settings management
 * 2. `patient-slice.ts` - Patient data management
 * 3. `image-slice.ts` - Image and viewport management
 * 4. `points-slice.ts` - Anatomical landmark points
 * 5. `lines-slice.ts` - Line connections between points
 * 6. `angles-slice.ts` - Angular measurements
 * 7. `distances-slice.ts` - Linear distance measurements
 * 8. `templates-slice.ts` - Template configurations
 * 9. `ui-slice.ts` - UI state management
 * 10. `calculations-slice.ts` - Calculations and utilities
 * 11. `types.ts` - TypeScript type definitions
 * 12. `utils.ts` - Shared utility functions
 * 13. `defaults.ts` - Default angles and distances
 *
 * @module stores/cephalometric
 */

export { useCephalometricStore } from './slices'
export type { CephalometricState } from './slices/types'
