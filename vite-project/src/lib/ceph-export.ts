import { useCephalometricStore } from '@/stores/cephalometric'
import { getAllMeasurements } from './measurement-calculations'
import { exportAnatomicalOverlaysAsSVG } from './overlay-export'
import { compressImage, compressDataUrl, shouldCompress, getRecommendedSettings } from './image-compression'
import { FILE_SIZE_LIMITS, ERROR_MESSAGES, SUCCESS_MESSAGES } from './constants'
import { toast } from 'sonner'
import type { ElectronAPI } from '@/types/electron'

/**
 * Convert image file to compressed base64 data URL
 * Uses smart compression to reduce file sizes by 50-70%
 */
async function imageToBase64(file: File): Promise<string> {
  console.log('🖼️ Converting image to base64:', {
    name: file.name,
    size: formatBytes(file.size),
    type: file.type
  })

  try {
    // Check if compression would be beneficial
    if (shouldCompress(file)) {
      console.log('📦 Compressing image before embedding...')
      const settings = getRecommendedSettings(file.size)

      const compressed = await compressImage(file, settings)

      // Validate compression result
      await validateCompressedImage(compressed, file.size)

      return compressed
    } else {
      console.log('✅ Image is small enough, no compression needed')
      // Small files - use original
      return new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(reader.result as string)
        reader.onerror = () => reject(new Error('Failed to read image file'))
        reader.readAsDataURL(file)
      })
    }
  } catch (error) {
    console.error('Error converting image to base64:', error)
    throw new Error(`${ERROR_MESSAGES.COMPRESSION_FAILED}: ${error instanceof Error ? error.message : 'Unknown error'}`)
  }
}

/**
 * Convert data URL to compressed base64 (for URL-based images like TIFF conversions)
 */
async function canvasToBase64(imageUrl: string, width: number, height: number): Promise<string> {
  console.log('🖼️ Converting URL-based image to base64:', {
    dimensions: `${width}×${height}`,
    url: imageUrl.substring(0, 50) + '...'
  })

  return new Promise((resolve, reject) => {
    const img = new Image()

    img.onload = async () => {
      try {
        const actualWidth = img.naturalWidth || img.width
        const actualHeight = img.naturalHeight || img.height

        // Create temporary canvas
        const canvas = document.createElement('canvas')
        canvas.width = actualWidth
        canvas.height = actualHeight

        const ctx = canvas.getContext('2d')
        if (!ctx) {
          reject(new Error(ERROR_MESSAGES.CANVAS_CONTEXT_FAILED))
          return
        }

        ctx.drawImage(img, 0, 0, actualWidth, actualHeight)

        // Convert to data URL first
        const uncompressedDataUrl = canvas.toDataURL('image/jpeg', 0.8)

        // Compress if large enough
        const estimatedSize = Math.ceil(uncompressedDataUrl.length * 0.75)
        if (estimatedSize > 500 * 1024) {
          console.log('📦 Compressing URL-based image...')
          const settings = getRecommendedSettings(estimatedSize)
          const compressed = await compressDataUrl(
            uncompressedDataUrl,
            actualWidth,
            actualHeight,
            settings
          )

          // Validate compression result
          await validateCompressedImage(compressed, estimatedSize)

          resolve(compressed)
        } else {
          console.log('✅ Image is small enough, no compression needed')
          resolve(uncompressedDataUrl)
        }
      } catch (error) {
        reject(new Error(`${ERROR_MESSAGES.COMPRESSION_FAILED}: ${error instanceof Error ? error.message : 'Unknown error'}`))
      }
    }

    img.onerror = () => reject(new Error(ERROR_MESSAGES.IMAGE_LOAD_FAILED))
    img.crossOrigin = 'anonymous'
    img.src = imageUrl
  })
}

/**
 * Format bytes to human-readable string
 */
function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 Bytes'
  const k = 1024
  const sizes = ['Bytes', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + ' ' + sizes[i]
}

/**
 * Validate compressed image data
 * Ensures the compressed image is valid and the compression ratio is reasonable
 */
async function validateCompressedImage(compressedDataUrl: string, originalSize: number): Promise<void> {
  console.log('🔍 Validating compressed image...')

  try {
    // Test if the compressed data can be loaded as an image
    await new Promise<void>((resolve, reject) => {
      const testImg = new Image()
      testImg.onload = () => {
        console.log('✅ Compressed image is valid')
        resolve()
      }
      testImg.onerror = () => {
        reject(new Error('Compressed image data is corrupted or invalid'))
      }
      testImg.src = compressedDataUrl
    })

    // Check compression ratio
    const compressedSize = Math.ceil(compressedDataUrl.length * 0.75)
    const compressionRatio = ((originalSize - compressedSize) / originalSize) * 100

    console.log('📊 Compression validation:', {
      originalSize: formatBytes(originalSize),
      compressedSize: formatBytes(compressedSize),
      compressionRatio: `${compressionRatio.toFixed(1)}%`,
      savings: formatBytes(originalSize - compressedSize)
    })

    // Warn if compression ratio is unexpectedly low (less than 10% savings)
    if (compressionRatio < 10 && originalSize > 500 * 1024) {
      console.warn('⚠️ Low compression ratio detected:', {
        ratio: `${compressionRatio.toFixed(1)}%`,
        originalSize: formatBytes(originalSize),
        compressedSize: formatBytes(compressedSize)
      })
      toast.warning('Image compression yielded minimal size reduction', {
        description: `Only ${compressionRatio.toFixed(1)}% reduction. The image may already be optimized.`
      })
    }

    // Warn if compressed file actually increased in size
    if (compressedSize > originalSize) {
      console.warn('⚠️ Compressed image is larger than original!')
      toast.warning('Compression increased file size', {
        description: 'Using original image instead. This may happen with already-optimized images.'
      })
    }
  } catch (error) {
    console.error('❌ Compressed image validation failed:', error)
    throw new Error(`Compressed image validation failed: ${error instanceof Error ? error.message : 'Unknown error'}`)
  }
}

/**
 * Calculate estimated size of JSON string in bytes
 */
function estimateJsonSize(jsonString: string): number {
  // UTF-8 encoding: most characters are 1 byte, some are 2-4 bytes
  // Conservative estimate: assume average 1.5 bytes per character
  return Math.ceil(jsonString.length * 1.5)
}

/**
 * Validate final .ceph file size
 */
function validateFileSize(jsonString: string, fileName: string): void {
  const estimatedSize = estimateJsonSize(jsonString)
  const maxSize = FILE_SIZE_LIMITS.MAX_CEPH_FILE_SIZE_MB * 1024 * 1024

  console.log('📏 File size check:', {
    fileName,
    estimatedSize: formatBytes(estimatedSize),
    maxSize: formatBytes(maxSize),
    withinLimit: estimatedSize <= maxSize
  })

  if (estimatedSize > maxSize) {
    const errorMsg = `File size (${formatBytes(estimatedSize)}) exceeds maximum allowed size of ${FILE_SIZE_LIMITS.MAX_CEPH_FILE_SIZE_MB}MB`
    console.error('❌', errorMsg)
    throw new Error(errorMsg)
  }
}

interface CephExportData {
  version: string
  metadata: {
    fileName: string
    exportDate: string
    application: string
    imageInfo?: {
      name: string
      width: number
      height: number
      url: string
      mimeType: string
      data: string // base64 encoded image data
    }
  }
  patientName?: string
  clinicalNotes?: string
  referenceScale?: {
    realWorldDistance: number
    pixelDistance: number
    scaleFactor: number
    pointIds: [string, string]
  }
  anatomicalOverlays?: {
    svgContent: string
    sPoint: { x: number; y: number } | null
  }
  analysisStandards?: Record<string, {
    value: number
    deviation: number
  }>
  measurementDescriptions?: Record<string, any>
  templateName?: string
  points: Array<{
    id: string
    name: string
    description: string
    type: string
    x: number
    y: number
    visible: boolean
    imageId: string
    intersectionData?: any
  }>
  lines: Array<{
    id: string
    name: string
    pointIds: [string, string]
    visible: boolean
    color?: string
  }>
  angles: Array<{
    id: string
    name: string
    description?: string
    type: string
    pointIds?: string[]
    lineIds?: string[]
    value?: number
    visible: boolean
    isCustom?: boolean
    standardValue?: number
    standardDeviation?: number
  }>
  distances: Array<{
    id: string
    name: string
    description?: string
    type: string
    pointIds?: string[]
    pointId?: string
    lineId?: string
    value?: number
    visible: boolean
    isCustom?: boolean
    isFreehand?: boolean
    standardValue?: number
    standardDeviation?: number
  }>
  measurements: {
    angular: Array<{
      name: string
      value: number
      standard: string
      unit: string
    }>
    linear: Array<{
      name: string
      value: number
      standard: string
      unit: string
    }>
  }
}

/**
 * Builds the complete .ceph JSON payload (steps 1–6 shared by every save target:
 * Electron file write, browser download, and DentVault vault save).
 */
async function buildCephJson(fileName: string): Promise<string> {
    // Step 1: Get state and validate
    console.log('📦 Step 1/6: Gathering state data...')
    const state = useCephalometricStore.getState()
    const {
      currentImage,
      points,
      lines,
      angles,
      distances,
      referenceScale,
      getPointsForCurrentImage,
      calculateRealWorldDistance,
      clinicalNotes,
      templates,
      defaultTemplateId,
      patientName
    } = state

    if (!currentImage) {
      const errorMsg = 'No current image to export'
      console.error('❌', errorMsg)
      toast.error(ERROR_MESSAGES.EXPORT_FAILED, {
        description: errorMsg
      })
      throw new Error(errorMsg)
    }

    console.log('✅ Current image found, proceeding with export...')

    const currentImagePoints = getPointsForCurrentImage()
    const hasRefScale = !!referenceScale

    console.log('Exporting data:', {
      pointsTotal: points.length,
      currentImagePoints: currentImagePoints.length,
      lines: lines.length,
      angles: angles.length,
      distances: distances.length
    })

    // Step 2: Calculate measurements
    console.log('📐 Step 2/6: Calculating measurements...')
    const { angularMeasurements, linearMeasurements } = getAllMeasurements(
      currentImagePoints,
      calculateRealWorldDistance,
      hasRefScale,
      angles,
      distances,
      lines,
      referenceScale
    )

    // Convert to export format
    const angularMeasurementsForExport = angularMeasurements.map(m => ({
      name: m.name,
      value: m.current || 0,
      standard: m.standard ? `${m.standard.value}° ± ${m.standard.deviation}°` : 'Custom',
      unit: m.standard ? m.standard.unit : '°',
      isCustom: m.isCustom || false
    }))

    const linearMeasurementsForExport = linearMeasurements.map(m => ({
      name: m.name,
      value: m.current || 0,
      standard: m.standard ? `${m.standard.value} mm ± ${m.standard.deviation} mm` : 'Custom',
      unit: m.standard ? m.standard.unit : 'mm',
      isCustom: m.isCustom || false
    }))

    // Step 3: Convert and compress image
    console.log('🖼️ Step 3/6: Processing image data...')
    let imageData: string
    let mimeType: string

    try {
      // Check if this is a TIF/TIFF file (which has been converted to data URL)
      const isTiffFile = currentImage.file?.name?.toLowerCase().endsWith('.tif') ||
                         currentImage.file?.name?.toLowerCase().endsWith('.tiff') ||
                         currentImage.url?.startsWith('data:image/png;base64,')

      if (isTiffFile || !currentImage.file) {
        // For TIF/TIFF files or URL-only images, use the current URL (converted data)
        imageData = currentImage.url.startsWith('data:')
          ? currentImage.url
          : await canvasToBase64(currentImage.url, currentImage.width, currentImage.height)
        mimeType = 'image/png' // TIF/TIFF files are converted to PNG
      } else {
        // For regular files, use the original file
        imageData = await imageToBase64(currentImage.file)
        mimeType = currentImage.file.type
      }
    } catch (error) {
      console.error('❌ Error converting image to base64:', error)
      toast.error(ERROR_MESSAGES.COMPRESSION_FAILED, {
        description: error instanceof Error ? error.message : 'Unknown error occurred'
      })
      // Fallback: still export without image data
      imageData = ''
      mimeType = 'image/jpeg'
    }

    // Step 4: Export anatomical overlays
    console.log('🔬 Step 4/6: Exporting anatomical overlays...')
    let anatomicalOverlaysData = undefined
    try {
      const overlayData = await exportAnatomicalOverlaysAsSVG()
      if (overlayData) {
        anatomicalOverlaysData = overlayData
        console.log('✅ Anatomical overlays exported successfully:', {
          svgContentLength: overlayData.svgContent.length,
          sPoint: overlayData.sPoint
        })
      } else {
        console.warn('⚠️ No anatomical overlay data returned')
      }
    } catch (error) {
      console.error('⚠️ Error exporting anatomical overlays:', error)
      // Continue without overlays if export fails
    }

    // Step 5: Build export data structure
    console.log('🔧 Step 5/6: Building export data structure...')
    const currentTemplate = defaultTemplateId ? templates.find(t => t.id === defaultTemplateId) : null
    const analysisStandards = currentTemplate?.analysisStandards || undefined
    const measurementDescriptions = currentTemplate?.measurementDescriptions || undefined

    const exportData: CephExportData = {
      version: '1.0',
      metadata: {
        fileName,
        exportDate: new Date().toISOString(),
        application: 'Cephalometric Analysis Tool',
        imageInfo: {
          name: currentImage.file?.name || 'cephalometric-image',
          width: currentImage.width,
          height: currentImage.height,
          url: currentImage.url,
          mimeType: mimeType,
          data: imageData
        }
      },
      patientName: patientName || undefined,
      clinicalNotes: clinicalNotes || undefined,
      referenceScale: referenceScale || undefined,
      anatomicalOverlays: anatomicalOverlaysData,
      analysisStandards: analysisStandards,
      measurementDescriptions: measurementDescriptions,
      templateName: currentTemplate?.name || undefined,
      points: currentImagePoints.map(point => ({
        id: point.id,
        name: point.name,
        description: point.description || '',
        type: point.type,
        x: point.x,
        y: point.y,
        visible: point.visible,
        imageId: point.imageId,
        intersectionData: point.intersectionData
      })),
      lines: lines.map(line => ({
        id: line.id,
        name: line.name,
        pointIds: line.pointIds,
        visible: line.visible,
        color: line.color,
        extendedMode: line.extendedMode
      })),
      angles: angles.map(angle => ({
        id: angle.id,
        name: angle.name,
        description: angle.description,
        type: angle.type,
        pointIds: angle.pointIds,
        lineIds: angle.lineIds,
        value: angle.value,
        visible: angle.visible,
        isCustom: angle.isCustom || false,
        standardValue: angle.standardValue,
        standardDeviation: angle.standardDeviation
      })),
      distances: distances.map(distance => ({
        id: distance.id,
        name: distance.name,
        description: distance.description,
        type: distance.type,
        pointIds: distance.pointIds,
        pointId: distance.pointId,
        lineId: distance.lineId,
        value: distance.value,
        visible: distance.visible,
        isCustom: distance.isCustom || false,
        isFreehand: distance.isFreehand || false,
        standardValue: distance.standardValue,
        standardDeviation: distance.standardDeviation
      })),
      measurements: {
        angular: angularMeasurementsForExport,
        linear: linearMeasurementsForExport
      }
    }

    console.log('✅ Export data structure complete:', {
      version: exportData.version,
      hasAnatomicalOverlays: !!exportData.anatomicalOverlays,
      overlaysSVGLength: exportData.anatomicalOverlays?.svgContent?.length || 0,
      sPoint: exportData.anatomicalOverlays?.sPoint,
      pointsCount: exportData.points.length
    })

    // Create the .ceph file content
    const jsonString = JSON.stringify(exportData, null, 2)

    // Validate file size before saving
    console.log('📏 Step 6/6: Validating file size...')
    try {
      validateFileSize(jsonString, fileName)
    } catch (error) {
      console.error('❌ File size validation failed:', error)
      toast.error(ERROR_MESSAGES.FILE_TOO_LARGE, {
        description: error instanceof Error ? error.message : 'File exceeds maximum size limit'
      })
      throw error
    }

    return jsonString
}

export async function exportToCeph(fileName: string) {
  console.log('🚀 Starting .ceph export...', { fileName })

  try {
    const jsonString = await buildCephJson(fileName)
    const { currentImagePath } = useCephalometricStore.getState()

    // Export to the same directory as the image if we're in Electron and have the image path
    if (window.electronAPI?.isElectron && currentImagePath) {
      try {
        // Get the directory of the current image
        const imagePath = currentImagePath.replace(/\\/g, '/')
        const lastSlashIndex = imagePath.lastIndexOf('/')
        const imageDirectory = lastSlashIndex !== -1 ? imagePath.substring(0, lastSlashIndex) : ''

        if (imageDirectory) {
          const cephFilePath = `${imageDirectory}/${fileName}.ceph`
          console.log('💾 Saving .ceph file to same directory as image:', cephFilePath)

          const result = await (window.electronAPI as any).writeFile(cephFilePath, jsonString)
          if (result.success) {
            console.log('✅ .ceph file saved successfully to:', cephFilePath)
            toast.success(SUCCESS_MESSAGES.EXPORT_COMPLETE, {
              description: `${fileName}.ceph`
            })
            return
          } else {
            console.error('❌ Failed to save .ceph file:', result.error)
            toast.warning('Failed to save to image directory', {
              description: 'Falling back to browser download'
            })
            // Fall back to browser download
          }
        }
      } catch (error) {
        console.error('❌ Error saving .ceph file to image directory:', error)
        toast.warning('Failed to save to image directory', {
          description: 'Falling back to browser download'
        })
        // Fall back to browser download
      }
    }

    // Fallback: Use browser download
    console.log('💾 Using browser download for .ceph file')
    const blob = new Blob([jsonString], { type: 'application/json' })
    const url = URL.createObjectURL(blob)

    const link = document.createElement('a')
    link.href = url
    link.download = `${fileName}.ceph`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)

    URL.revokeObjectURL(url)

    console.log('✅ .ceph file download initiated successfully')
    toast.success(SUCCESS_MESSAGES.EXPORT_COMPLETE, {
      description: `${fileName}.ceph (${formatBytes(estimateJsonSize(jsonString))})`
    })

  } catch (error) {
    // Global error handler
    console.error('❌ Fatal error during .ceph export:', error)

    const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred'
    const errorDescription = error instanceof Error && error.stack
      ? error.stack.split('\n').slice(0, 2).join('\n')
      : 'Please try again or contact support if the issue persists'

    toast.error(ERROR_MESSAGES.EXPORT_FAILED, {
      description: errorMessage
    })

    // Re-throw to allow caller to handle if needed
    throw error
  }
}

/**
 * Embedded (DentVault iframe) save: builds the same .ceph payload as exportToCeph,
 * posts it to the parent window via the bridge protocol and waits for the vault
 * to confirm the write (SAVE_CEPH → SAVE_CEPH_RESULT, 15 s timeout).
 */
export async function saveCephToParent(fileName: string): Promise<void> {
  const cleanName = fileName.endsWith('.ceph') ? fileName.slice(0, -5) : fileName
  const toastId = toast.loading('Saving analysis to vault...')

  try {
    const jsonString = await buildCephJson(cleanName)

    const result = await new Promise<{ success: boolean; path?: string; error?: string }>((resolve, reject) => {
      const timeout = setTimeout(() => {
        window.removeEventListener('message', handleResult)
        reject(new Error('Timed out waiting for the vault to confirm the save'))
      }, 15000)

      function handleResult(event: MessageEvent) {
        if (event.data?.type === 'SAVE_CEPH_RESULT') {
          clearTimeout(timeout)
          window.removeEventListener('message', handleResult)
          resolve(event.data)
        }
      }

      window.addEventListener('message', handleResult)
      window.parent.postMessage(
        { type: 'SAVE_CEPH', content: jsonString, filename: `${cleanName}.ceph` },
        '*'
      )
    })

    if (!result.success) {
      throw new Error(result.error || 'The vault reported a save failure')
    }

    toast.success('Analysis saved to vault', {
      id: toastId,
      description: result.path || `${cleanName}.ceph`
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    toast.error('Failed to save analysis to vault', { id: toastId, description: message })
    throw error
  }
}

