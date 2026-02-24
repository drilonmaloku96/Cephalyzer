// Re-export the main PDF export function and harmony box creation
// This maintains backward compatibility with existing imports

export { exportToPDF } from './pdf-export-main'
export { createHarmonyBoxCanvas } from './pdf-harmony-box'
export { createExportCanvas } from './pdf-export-canvas'
export { getMeasurementsData, calculateCephalometricAngle } from './pdf-measurements'
export { drawAnatomicalOverlaysOnCanvas } from './pdf-anatomical-overlays'