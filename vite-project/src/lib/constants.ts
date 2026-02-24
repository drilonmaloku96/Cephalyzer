/**
 * Application-wide constants
 * Centralized configuration values for consistency and maintainability
 */

// PDF Export Constants
export const PDF_CONSTANTS = {
  // Page dimensions (A4 landscape in mm)
  PAGE_WIDTH_MM: 297,
  PAGE_HEIGHT_MM: 210,

  // Margins (in mm)
  MARGIN_TOP: 20,
  MARGIN_RIGHT: 20,
  MARGIN_BOTTOM: 20,
  MARGIN_LEFT: 20,

  // Content dimensions
  CONTENT_WIDTH: 257, // 297 - 40 (margins)
  CONTENT_HEIGHT: 170, // 210 - 40 (margins)

  // Image dimensions (in mm)
  IMAGE_WIDTH: 120,
  IMAGE_HEIGHT: 120,
  IMAGE_X: 20,
  IMAGE_Y: 30,

  // Table dimensions
  TABLE_START_X: 150,
  TABLE_START_Y: 30,
  TABLE_WIDTH: 127, // 297 - 150 - 20

  // Font sizes (in pt)
  FONT_SIZE_TITLE: 18,
  FONT_SIZE_SUBTITLE: 14,
  FONT_SIZE_HEADING: 12,
  FONT_SIZE_TABLE_HEADER: 10,
  FONT_SIZE_TABLE_BODY: 9,
  FONT_SIZE_FOOTER: 8,

  // Line heights
  LINE_HEIGHT_NORMAL: 1.5,
  LINE_HEIGHT_TABLE: 1.2,

  // Colors
  COLOR_PRIMARY: '#1f2937', // gray-800
  COLOR_SECONDARY: '#6b7280', // gray-500
  COLOR_BORDER: '#d1d5db', // gray-300
  COLOR_TABLE_HEADER_BG: '#f3f4f6', // gray-100
  COLOR_TABLE_ROW_ALT: '#f9fafb', // gray-50

  // Status colors
  COLOR_NORMAL: '#10b981', // green-500
  COLOR_WARNING: '#f59e0b', // amber-500
  COLOR_ALERT: '#ef4444', // red-500
} as const

// Comparison PDF Constants (Portrait A4)
export const PDF_COMPARISON_CONSTANTS = {
  PAGE_WIDTH_MM: 210,
  PAGE_HEIGHT_MM: 297,
  MARGIN: 15,
  CONTENT_WIDTH: 180, // 210 - 30

  // Image dimensions (side by side)
  IMAGE_WIDTH: 85,
  IMAGE_HEIGHT: 85,
  IMAGE_GAP: 10,

  // Table dimensions
  TABLE_START_Y: 110,
  TABLE_ROW_HEIGHT: 6,

  FONT_SIZE_TITLE: 16,
  FONT_SIZE_TABLE_HEADER: 8,
  FONT_SIZE_TABLE_BODY: 7,
} as const

// Image Compression Constants
export const COMPRESSION_CONSTANTS = {
  // File size thresholds (in bytes)
  SIZE_THRESHOLD_MIN: 500 * 1024, // 500KB
  SIZE_THRESHOLD_LARGE: 2 * 1024 * 1024, // 2MB
  SIZE_THRESHOLD_VERY_LARGE: 5 * 1024 * 1024, // 5MB

  // Max dimensions (in pixels)
  MAX_WIDTH_AGGRESSIVE: 1536,
  MAX_HEIGHT_AGGRESSIVE: 1536,
  MAX_WIDTH_MODERATE: 2048,
  MAX_HEIGHT_MODERATE: 2048,
  MAX_WIDTH_LIGHT: 2048,
  MAX_HEIGHT_LIGHT: 2048,
  MAX_WIDTH_NO_COMPRESSION: 4096,
  MAX_HEIGHT_NO_COMPRESSION: 4096,

  // JPEG quality settings (0.0 - 1.0)
  QUALITY_AGGRESSIVE: 0.6,
  QUALITY_MODERATE: 0.7,
  QUALITY_LIGHT: 0.8,
  QUALITY_MINIMAL: 0.9,
} as const

// File Size Limits
export const FILE_SIZE_LIMITS = {
  MAX_IMAGE_SIZE_MB: 50, // 50MB max for image uploads
  MAX_CEPH_FILE_SIZE_MB: 100, // 100MB max for .ceph files
  MAX_TEMPLATE_SIZE_KB: 500, // 500KB max for template JSON
  MAX_PDF_SIZE_MB: 20, // 20MB max for PDF exports
} as const

// Auto-save Constants
export const AUTOSAVE_CONSTANTS = {
  INTERVAL_MS: 30000, // 30 seconds
  LOCALSTORAGE_KEY: 'cephalometric-autosave',
  MAX_AGE_MS: 24 * 60 * 60 * 1000, // 24 hours
  MAX_HISTORY_ENTRIES: 10,
} as const

// Canvas Constants
export const CANVAS_CONSTANTS = {
  DEFAULT_WIDTH: 800,
  DEFAULT_HEIGHT: 800,
  MIN_ZOOM: 0.1,
  MAX_ZOOM: 5.0,
  ZOOM_STEP: 0.1,
  PAN_SPEED: 1.0,

  // Point rendering
  POINT_RADIUS: 4,
  POINT_HOVER_RADIUS: 6,
  POINT_COLOR: '#ef4444', // red-500
  POINT_HOVER_COLOR: '#dc2626', // red-600
  LINE_WIDTH: 2,
  LINE_HOVER_WIDTH: 3,

  // Interaction
  CLICK_THRESHOLD_PX: 10,
  DRAG_THRESHOLD_PX: 5,
} as const

// Reference Scale Constants
export const REFERENCE_SCALE_CONSTANTS = {
  REAL_WORLD_DISTANCE_MM: 25, // Standard reference distance
  MOLAR_HEIGHT_MM: 16, // Molar overlay standard height
} as const

// Measurement Standards (Adult Caucasian Norms)
export const MEASUREMENT_STANDARDS = {
  // Angular measurements (in degrees)
  SNA: { value: 82, deviation: 2 },
  SNB: { value: 80, deviation: 2 },
  ANB: { value: 2, deviation: 2 },
  SNPg: { value: 81, deviation: 2 },
  'NS-Ba': { value: 130, deviation: 5 },
  'Gn-Go-Ar': { value: 125, deviation: 5 },
  'ML-NSL': { value: 32, deviation: 5 },
  'NL-NSL': { value: 8, deviation: 3 },
  'ML-NL': { value: 24, deviation: 4 },
  'H-Winkel': { value: 10, deviation: 4 },
  'Nasolabialwinkel': { value: 110, deviation: 10 },
  'Interinzisalwinkel': { value: 130, deviation: 10 },
  '1er-NA': { value: 22, deviation: 5 },
  '1er-NB': { value: 25, deviation: 5 },

  // Linear measurements (in mm)
  Wits: { value: -1, deviation: 2 },
  '1er-NA (mm)': { value: 4, deviation: 2 },
  '1er-NB (mm)': { value: 4, deviation: 2 },
  'Kinngrübchen-NB (mm)': { value: -2, deviation: 2 },
} as const

// OAuth/Supabase Constants
export const AUTH_CONSTANTS = {
  RETRY_ATTEMPTS: 3,
  RETRY_DELAY_MS: 1000,
  TIMEOUT_MS: 30000, // 30 seconds
  SESSION_CHECK_INTERVAL_MS: 60000, // 1 minute
} as const

// Error Messages
export const ERROR_MESSAGES = {
  CANVAS_CONTEXT_FAILED: 'Unable to initialize canvas rendering. Please try refreshing the page.',
  IMAGE_LOAD_FAILED: 'Failed to load image. Please ensure the file is a valid image format.',
  TIFF_CONVERSION_FAILED: 'Failed to convert TIFF image. The file may be corrupted or in an unsupported format.',
  FILE_TOO_LARGE: 'File size exceeds the maximum allowed limit.',
  EXPORT_FAILED: 'Failed to export file. Please try again.',
  IMPORT_FAILED: 'Failed to import file. The file may be corrupted or in an invalid format.',
  NETWORK_ERROR: 'Network connection error. Please check your internet connection.',
  AUTH_FAILED: 'Authentication failed. Please try signing in again.',
  TIMEOUT_ERROR: 'Operation timed out. Please try again.',
  COMPRESSION_FAILED: 'Image compression failed. The image may be corrupted.',
  INVALID_FILE_TYPE: 'Invalid file type. Please select a supported file format.',
  TEMPLATE_LOAD_FAILED: 'Failed to load template. The template may be corrupted.',
  MEASUREMENT_CALCULATION_FAILED: 'Failed to calculate measurements. Please ensure all required points are placed.',
} as const

// Success Messages
export const SUCCESS_MESSAGES = {
  EXPORT_COMPLETE: 'File exported successfully',
  IMPORT_COMPLETE: 'File imported successfully',
  TEMPLATE_SAVED: 'Template saved successfully',
  TEMPLATE_LOADED: 'Template loaded successfully',
  AUTOSAVE_COMPLETE: 'Work auto-saved',
  IMAGE_UPLOADED: 'Image uploaded successfully',
} as const

// File Type Constants
export const FILE_TYPES = {
  IMAGES: {
    MIME_TYPES: ['image/png', 'image/jpeg', 'image/jpg', 'image/gif', 'image/tiff', 'image/tif'],
    EXTENSIONS: ['.png', '.jpg', '.jpeg', '.gif', '.tif', '.tiff'],
  },
  CEPH: {
    EXTENSION: '.ceph',
    MIME_TYPE: 'application/json',
  },
  TEMPLATE: {
    EXTENSION: '.json',
    MIME_TYPE: 'application/json',
  },
  PDF: {
    EXTENSION: '.pdf',
    MIME_TYPE: 'application/pdf',
  },
} as const

// Magic Bytes for File Type Validation
export const FILE_SIGNATURES = {
  PNG: [0x89, 0x50, 0x4e, 0x47],
  JPEG: [0xff, 0xd8, 0xff],
  GIF_87a: [0x47, 0x49, 0x46, 0x38, 0x37, 0x61],
  GIF_89a: [0x47, 0x49, 0x46, 0x38, 0x39, 0x61],
  TIFF_LE: [0x49, 0x49, 0x2a, 0x00], // Little endian
  TIFF_BE: [0x4d, 0x4d, 0x00, 0x2a], // Big endian
} as const
