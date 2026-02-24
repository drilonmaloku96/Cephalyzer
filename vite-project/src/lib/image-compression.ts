/**
 * Image compression utilities for reducing .ceph file sizes
 *
 * Strategy:
 * 1. Resize images to reasonable max dimensions (2048px)
 * 2. Convert to JPEG with quality 0.7
 * 3. Use canvas-based compression
 *
 * Expected results:
 * - 50-70% file size reduction
 * - Maintains diagnostic quality
 * - Fast compression (<1 second)
 */

export interface CompressionOptions {
  maxWidth?: number
  maxHeight?: number
  quality?: number // 0.0 to 1.0
  format?: 'image/jpeg' | 'image/png'
}

const DEFAULT_OPTIONS: Required<CompressionOptions> = {
  maxWidth: 2048,
  maxHeight: 2048,
  quality: 0.7, // 70% quality - good balance between size and clarity
  format: 'image/jpeg'
}

/**
 * Compresses an image file using canvas
 * @param file - Original image file
 * @param options - Compression options
 * @returns Base64 data URL of compressed image
 */
export async function compressImage(
  file: File,
  options: CompressionOptions = {}
): Promise<string> {
  const opts = { ...DEFAULT_OPTIONS, ...options }

  return new Promise((resolve, reject) => {
    const reader = new FileReader()

    reader.onload = (e) => {
      const img = new Image()

      img.onload = () => {
        try {
          // Calculate new dimensions
          const { width, height } = calculateDimensions(
            img.width,
            img.height,
            opts.maxWidth,
            opts.maxHeight
          )

          // Create canvas
          const canvas = document.createElement('canvas')
          canvas.width = width
          canvas.height = height

          const ctx = canvas.getContext('2d')
          if (!ctx) {
            reject(new Error('Could not get canvas context'))
            return
          }

          // Enable image smoothing for better quality
          ctx.imageSmoothingEnabled = true
          ctx.imageSmoothingQuality = 'high'

          // Draw image at new size
          ctx.drawImage(img, 0, 0, width, height)

          // Convert to data URL with compression
          const compressedDataUrl = canvas.toDataURL(opts.format, opts.quality)

          console.log('Image compression results:', {
            originalSize: formatBytes(file.size),
            compressedSize: formatBytes(estimateDataUrlSize(compressedDataUrl)),
            originalDimensions: `${img.width}×${img.height}`,
            compressedDimensions: `${width}×${height}`,
            compressionRatio: `${((1 - estimateDataUrlSize(compressedDataUrl) / file.size) * 100).toFixed(1)}%`
          })

          resolve(compressedDataUrl)
        } catch (error) {
          reject(error)
        }
      }

      img.onerror = () => {
        reject(new Error('Failed to load image'))
      }

      img.src = e.target?.result as string
    }

    reader.onerror = () => {
      reject(new Error('Failed to read file'))
    }

    reader.readAsDataURL(file)
  })
}

/**
 * Compresses an image from a data URL
 * @param dataUrl - Original image data URL
 * @param width - Original width
 * @param height - Original height
 * @param options - Compression options
 * @returns Compressed data URL
 */
export async function compressDataUrl(
  dataUrl: string,
  width: number,
  height: number,
  options: CompressionOptions = {}
): Promise<string> {
  const opts = { ...DEFAULT_OPTIONS, ...options }

  return new Promise((resolve, reject) => {
    const img = new Image()

    img.onload = () => {
      try {
        // Calculate new dimensions
        const { width: newWidth, height: newHeight } = calculateDimensions(
          width,
          height,
          opts.maxWidth,
          opts.maxHeight
        )

        // Create canvas
        const canvas = document.createElement('canvas')
        canvas.width = newWidth
        canvas.height = newHeight

        const ctx = canvas.getContext('2d')
        if (!ctx) {
          reject(new Error('Could not get canvas context'))
          return
        }

        // Enable image smoothing
        ctx.imageSmoothingEnabled = true
        ctx.imageSmoothingQuality = 'high'

        // Draw image
        ctx.drawImage(img, 0, 0, newWidth, newHeight)

        // Convert to compressed data URL
        const compressedDataUrl = canvas.toDataURL(opts.format, opts.quality)

        console.log('Data URL compression results:', {
          originalSize: formatBytes(estimateDataUrlSize(dataUrl)),
          compressedSize: formatBytes(estimateDataUrlSize(compressedDataUrl)),
          originalDimensions: `${width}×${height}`,
          compressedDimensions: `${newWidth}×${newHeight}`
        })

        resolve(compressedDataUrl)
      } catch (error) {
        reject(error)
      }
    }

    img.onerror = () => {
      reject(new Error('Failed to load image from data URL'))
    }

    img.crossOrigin = 'anonymous'
    img.src = dataUrl
  })
}

/**
 * Calculate new dimensions maintaining aspect ratio
 */
function calculateDimensions(
  width: number,
  height: number,
  maxWidth: number,
  maxHeight: number
): { width: number; height: number } {
  // If already within limits, return original
  if (width <= maxWidth && height <= maxHeight) {
    return { width, height }
  }

  // Calculate aspect ratio
  const aspectRatio = width / height

  // Calculate new dimensions
  let newWidth = width
  let newHeight = height

  if (width > maxWidth) {
    newWidth = maxWidth
    newHeight = newWidth / aspectRatio
  }

  if (newHeight > maxHeight) {
    newHeight = maxHeight
    newWidth = newHeight * aspectRatio
  }

  // Round to integers
  return {
    width: Math.round(newWidth),
    height: Math.round(newHeight)
  }
}

/**
 * Estimate size of base64 data URL in bytes
 */
function estimateDataUrlSize(dataUrl: string): number {
  // Remove data URL prefix (e.g., "data:image/jpeg;base64,")
  const base64Data = dataUrl.split(',')[1] || dataUrl

  // Base64 encoding adds ~33% overhead
  // But we can estimate from string length
  return Math.ceil(base64Data.length * 0.75)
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
 * Check if compression would be beneficial
 * @param file - Image file
 * @returns True if file should be compressed
 */
export function shouldCompress(file: File): boolean {
  // Compress if file is larger than 500KB
  const SIZE_THRESHOLD = 500 * 1024

  return file.size > SIZE_THRESHOLD
}

/**
 * Get compression settings based on file size
 * @param fileSize - File size in bytes
 * @returns Recommended compression options
 */
export function getRecommendedSettings(fileSize: number): CompressionOptions {
  // Very large files (>5MB) - aggressive compression
  if (fileSize > 5 * 1024 * 1024) {
    return {
      maxWidth: 1536,
      maxHeight: 1536,
      quality: 0.6,
      format: 'image/jpeg'
    }
  }

  // Large files (>2MB) - moderate compression
  if (fileSize > 2 * 1024 * 1024) {
    return {
      maxWidth: 2048,
      maxHeight: 2048,
      quality: 0.7,
      format: 'image/jpeg'
    }
  }

  // Medium files (>500KB) - light compression
  if (fileSize > 500 * 1024) {
    return {
      maxWidth: 2048,
      maxHeight: 2048,
      quality: 0.8,
      format: 'image/jpeg'
    }
  }

  // Small files - no compression needed
  return {
    maxWidth: 4096,
    maxHeight: 4096,
    quality: 0.9,
    format: 'image/jpeg'
  }
}
