import { z } from 'zod'

// Point schema
const pointSchema = z.object({
  id: z.string(),
  name: z.string().min(1).max(100),
  description: z.string().optional(),
  type: z.enum(['standard', 'intersection', 'reference', 'soft_tissue', 'freehand']),
  x: z.number(),
  y: z.number(),
  visible: z.boolean(),
  imageId: z.string(),
  intersectionData: z.object({
    type: z.enum(['line-line', 'point-line']),
    lineIds: z.tuple([z.string(), z.string()]).optional(),
    pointId: z.string().optional(),
    lineId: z.string().optional()
  }).optional()
})

// Line schema
const lineSchema = z.object({
  id: z.string(),
  name: z.string().min(1).max(100),
  pointIds: z.tuple([z.string(), z.string()]),
  visible: z.boolean(),
  color: z.string().optional(),
  extendedMode: z.boolean().optional()
})

// Angle schema
const angleSchema = z.object({
  id: z.string(),
  name: z.string().min(1).max(100),
  description: z.string().optional(),
  type: z.enum(['three_point', 'line_line']),
  pointIds: z.tuple([z.string(), z.string(), z.string()]).optional(),
  lineIds: z.tuple([z.string(), z.string()]).optional(),
  value: z.number().optional(),
  visible: z.boolean(),
  isCustom: z.boolean().optional(),
  standardValue: z.number().optional(),
  standardDeviation: z.number().optional()
})

// Distance schema
const distanceSchema = z.object({
  id: z.string(),
  name: z.string().min(1).max(100),
  description: z.string().optional(),
  type: z.enum(['point_point', 'point_line', 'specific']),
  pointIds: z.tuple([z.string(), z.string()]).optional(),
  pointId: z.string().optional(),
  lineId: z.string().optional(),
  value: z.number().optional(),
  visible: z.boolean(),
  isCustom: z.boolean().optional(),
  // zod strips unknown keys on parse — isFreehand must be declared or it is silently dropped
  isFreehand: z.boolean().optional(),
  standardValue: z.number().optional(),
  standardDeviation: z.number().optional()
})

// Reference scale schema
const referenceScaleSchema = z.object({
  pointIds: z.tuple([z.string(), z.string()]),
  realWorldDistance: z.number().positive(),
  pixelDistance: z.number().positive(),
  scaleFactor: z.number().positive()
})

// Analysis standards schema
const analysisStandardSchema = z.object({
  value: z.number(),
  deviation: z.number().nonnegative()
})

// Measurement description schema
const measurementDescriptionSchema = z.object({
  negative2SD: z.string().optional(),
  negative1SD: z.string().optional(),
  positive1SD: z.string().optional(),
  positive2SD: z.string().optional()
})

// Image info schema
const imageInfoSchema = z.object({
  name: z.string(),
  width: z.number().int().positive().max(10000), // Reasonable max width
  height: z.number().int().positive().max(10000), // Reasonable max height
  url: z.string(),
  mimeType: z.string(),
  data: z.string().startsWith('data:') // Must be data URL
})

// Anatomical overlays schema
const anatomicalOverlaysSchema = z.object({
  svgContent: z.string(),
  sPoint: z.object({
    x: z.number(),
    y: z.number()
  }).nullable()
})

// Metadata schema
const metadataSchema = z.object({
  fileName: z.string().optional(),
  exportDate: z.string().optional(),
  application: z.string().optional(),
  imageInfo: imageInfoSchema.optional()
})

// Measurement schema
const measurementSchema = z.object({
  name: z.string(),
  value: z.number(),
  standard: z.string(),
  unit: z.string(),
  isCustom: z.boolean().optional()
})

// Main .ceph file schema
export const cephFileSchema = z.object({
  version: z.string(),
  metadata: metadataSchema,
  patientName: z.string().max(200).optional(),
  clinicalNotes: z.string().max(5000).optional(),
  referenceScale: referenceScaleSchema.optional(),
  anatomicalOverlays: anatomicalOverlaysSchema.optional(),
  analysisStandards: z.record(z.string(), analysisStandardSchema).optional(),
  measurementDescriptions: z.record(z.string(), measurementDescriptionSchema).optional(),
  templateName: z.string().optional(),
  points: z.array(pointSchema).min(2), // At least IP1 and IP2
  lines: z.array(lineSchema),
  angles: z.array(angleSchema),
  distances: z.array(distanceSchema).optional(),
  measurements: z.object({
    angular: z.array(measurementSchema),
    linear: z.array(measurementSchema)
  }).optional()
})

// Type inference
export type CephFileData = z.infer<typeof cephFileSchema>

/**
 * Validates .ceph file data
 * @param data - Unknown data from JSON.parse
 * @returns Validated CephFileData or throws ZodError
 */
export function validateCephFile(data: unknown): CephFileData {
  return cephFileSchema.parse(data)
}

/**
 * Safely validates .ceph file data with detailed error messages
 * @param data - Unknown data from JSON.parse
 * @returns Success result with data or error result with user-friendly message
 */
export function safeValidateCephFile(data: unknown): {
  success: boolean
  data?: CephFileData
  error?: string
  details?: string[]
} {
  try {
    const validatedData = cephFileSchema.parse(data)
    return { success: true, data: validatedData }
  } catch (error) {
    if (error instanceof z.ZodError) {
      // Extract user-friendly error messages
      const details = error.errors.map(err => {
        const path = err.path.join('.')
        const message = err.message
        return `${path}: ${message}`
      })

      // Create a summary error message
      let summary = 'Invalid .ceph file format'

      if (error.errors.length > 0) {
        const firstError = error.errors[0]

        if (firstError.path.includes('points')) {
          summary = 'Invalid points data in .ceph file'
        } else if (firstError.path.includes('lines')) {
          summary = 'Invalid lines data in .ceph file'
        } else if (firstError.path.includes('imageInfo')) {
          summary = 'Invalid image data in .ceph file'
        } else if (firstError.path.includes('metadata')) {
          summary = 'Missing or invalid metadata in .ceph file'
        }
      }

      return {
        success: false,
        error: summary,
        details: details.slice(0, 5) // Limit to first 5 errors
      }
    }

    return {
      success: false,
      error: 'Unknown error while validating .ceph file',
      details: [String(error)]
    }
  }
}

/**
 * Validates if data is a valid template JSON export
 * @param data - Unknown data
 * @returns True if valid template structure
 */
export function isTemplateExport(data: unknown): boolean {
  if (!data || typeof data !== 'object') return false
  return 'template' in data && typeof (data as any).template === 'object'
}

/**
 * Validates if data is a valid .ceph file
 * @param data - Unknown data
 * @returns True if has .ceph file structure
 */
export function isCephFile(data: unknown): boolean {
  if (!data || typeof data !== 'object') return false
  const obj = data as Record<string, unknown>
  return 'metadata' in obj && 'points' in obj && 'version' in obj
}
