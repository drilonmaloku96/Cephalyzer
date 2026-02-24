import UTIF from 'utif'

/**
 * Converts a TIF/TIFF file to a PNG data URL that can be displayed in the browser
 * @param file - The TIF/TIFF file to convert
 * @returns Promise<string> - Data URL of the converted PNG image
 */
export async function convertTiffToPng(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    
    reader.onload = (event) => {
      try {
        const arrayBuffer = event.target?.result as ArrayBuffer
        
        // Parse the TIFF file
        const ifds = UTIF.decode(arrayBuffer)
        
        if (ifds.length === 0) {
          reject(new Error('No images found in TIFF file'))
          return
        }
        
        // Use the first image (page) in the TIFF
        const firstImage = ifds[0]
        
        // Convert TIFF to RGBA
        UTIF.decodeImage(arrayBuffer, firstImage)
        
        // Create a canvas to render the image
        const canvas = document.createElement('canvas')
        const ctx = canvas.getContext('2d')
        
        if (!ctx) {
          reject(new Error('Failed to create canvas context'))
          return
        }
        
        // Set canvas dimensions
        canvas.width = firstImage.width
        canvas.height = firstImage.height
        
        // Create ImageData from the TIFF data
        const imageData = ctx.createImageData(firstImage.width, firstImage.height)
        
        // UTIF provides RGBA data
        const rgba = new Uint8Array(firstImage.data)
        
        // Copy the RGBA data to ImageData
        for (let i = 0; i < rgba.length; i++) {
          imageData.data[i] = rgba[i]
        }
        
        // Put the image data on the canvas
        ctx.putImageData(imageData, 0, 0)
        
        // Convert canvas to PNG data URL
        const pngDataUrl = canvas.toDataURL('image/png')
        resolve(pngDataUrl)
        
      } catch (error) {
        reject(new Error(`Failed to convert TIFF: ${error instanceof Error ? error.message : 'Unknown error'}`))
      }
    }
    
    reader.onerror = () => {
      reject(new Error('Failed to read TIFF file'))
    }
    
    reader.readAsArrayBuffer(file)
  })
}

/**
 * Checks if a file is a TIF/TIFF file based on its extension
 * @param file - The file to check
 * @returns boolean - True if the file is a TIF/TIFF file
 */
export function isTiffFile(file: File): boolean {
  const fileName = file.name.toLowerCase()
  return fileName.endsWith('.tif') || fileName.endsWith('.tiff')
}

/**
 * Gets image dimensions from a TIF/TIFF file
 * @param file - The TIF/TIFF file
 * @returns Promise<{width: number, height: number}> - Image dimensions
 */
export async function getTiffDimensions(file: File): Promise<{width: number, height: number}> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    
    reader.onload = (event) => {
      try {
        const arrayBuffer = event.target?.result as ArrayBuffer
        const ifds = UTIF.decode(arrayBuffer)
        
        if (ifds.length === 0) {
          reject(new Error('No images found in TIFF file'))
          return
        }
        
        const firstImage = ifds[0]
        resolve({
          width: firstImage.width,
          height: firstImage.height
        })
        
      } catch (error) {
        reject(new Error(`Failed to get TIFF dimensions: ${error instanceof Error ? error.message : 'Unknown error'}`))
      }
    }
    
    reader.onerror = () => {
      reject(new Error('Failed to read TIFF file'))
    }
    
    reader.readAsArrayBuffer(file)
  })
}