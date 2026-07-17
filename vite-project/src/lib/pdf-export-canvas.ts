import { useCephalometricStore } from '@/stores/cephalometric'
import { drawAnatomicalOverlaysOnCanvas } from './pdf-anatomical-overlays'

// Helper function to create a clean canvas for PDF export
export function createExportCanvas(): Promise<HTMLCanvasElement | null> {
  const state = useCephalometricStore.getState()
  const { currentImage, getPointsForCurrentImage, softTissueVisible, lines, distances, referenceScale, anatomicalOverlayVisible, individualOverlayVisibility } = state
  
  if (!currentImage) return Promise.resolve(null)
  
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) return Promise.resolve(null)
  
  // Check if we have valid stored dimensions
  const hasValidStoredDimensions = currentImage.width && currentImage.height && 
                                   currentImage.width > 0 && currentImage.height > 0
  
  if (hasValidStoredDimensions) {
    // Use stored dimensions for canvas calculation
    const maxWidth = 1200
    const maxHeight = 800
    const imageAspect = currentImage.width / currentImage.height
    
    if (imageAspect > maxWidth / maxHeight) {
      canvas.width = maxWidth
      canvas.height = maxWidth / imageAspect
    } else {
      canvas.height = maxHeight
      canvas.width = maxHeight * imageAspect
    }
  } else {
    // Fallback: Load image first to get actual dimensions
    console.warn('Invalid stored image dimensions, will load image to get actual dimensions:', { 
      width: currentImage.width, 
      height: currentImage.height 
    })
    
    // Use default canvas size and adjust after image loads
    canvas.width = 1200
    canvas.height = 800
  }
  
  // Clear canvas with white background
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  
  // Draw the image
  const img = new Image()
  img.crossOrigin = 'anonymous'
  
  return new Promise((resolve) => {
    img.onload = () => {
      // Use actual loaded image dimensions
      const actualImageWidth = img.naturalWidth || img.width
      const actualImageHeight = img.naturalHeight || img.height
      
      console.log('Export Canvas - Image loaded:', {
        storedDimensions: { width: currentImage.width, height: currentImage.height },
        actualDimensions: { width: actualImageWidth, height: actualImageHeight },
        canvasDimensions: { width: canvas.width, height: canvas.height },
        hasValidStoredDimensions
      })
      
      // If we used fallback dimensions, recalculate canvas size now that we have actual dimensions
      if (!hasValidStoredDimensions && actualImageWidth > 0 && actualImageHeight > 0) {
        const maxWidth = 1200
        const maxHeight = 800
        const imageAspect = actualImageWidth / actualImageHeight
        
        if (imageAspect > maxWidth / maxHeight) {
          canvas.width = maxWidth
          canvas.height = maxWidth / imageAspect
        } else {
          canvas.height = maxHeight
          canvas.width = maxHeight * imageAspect
        }
        
        console.log('Adjusted canvas dimensions based on actual image:', { 
          newWidth: canvas.width, 
          newHeight: canvas.height,
          imageAspect 
        })
        
        // Clear canvas again with new dimensions
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(0, 0, canvas.width, canvas.height)
      }
      
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
      
      const currentImagePoints = getPointsForCurrentImage()
      
      // Helper function to convert image coordinates to canvas coordinates
      // Use actual image dimensions for coordinate conversion
      const imageToCanvas = (imageX: number, imageY: number) => {
        const x = (imageX / actualImageWidth) * canvas.width
        const y = (imageY / actualImageHeight) * canvas.height
        return { x, y }
      }
      
      // Draw soft tissue curve if visible
      if (softTissueVisible) {
        const softTissuePoints = currentImagePoints.filter(p => p.type === 'soft_tissue' && p.x >= 0 && p.y >= 0)
        if (softTissuePoints.length > 2) {
          ctx.strokeStyle = '#10b981'
          ctx.lineWidth = 3
          ctx.setLineDash([])
          
          const firstPoint = imageToCanvas(softTissuePoints[0].x, softTissuePoints[0].y)
          ctx.beginPath()
          ctx.moveTo(firstPoint.x, firstPoint.y)
          
          for (let i = 1; i < softTissuePoints.length - 1; i++) {
            const current = imageToCanvas(softTissuePoints[i].x, softTissuePoints[i].y)
            const next = imageToCanvas(softTissuePoints[i + 1].x, softTissuePoints[i + 1].y)
            const controlX = (current.x + next.x) / 2
            const controlY = (current.y + next.y) / 2
            
            ctx.quadraticCurveTo(current.x, current.y, controlX, controlY)
          }
          
          const lastPoint = imageToCanvas(softTissuePoints[softTissuePoints.length - 1].x, softTissuePoints[softTissuePoints.length - 1].y)
          ctx.lineTo(lastPoint.x, lastPoint.y)
          ctx.stroke()
        }
      }
      
      // Draw lines (only visible ones with placed points)
      lines.forEach(line => {
        if (!line.visible) return
        
        const point1 = currentImagePoints.find(p => p.id === line.pointIds[0])
        const point2 = currentImagePoints.find(p => p.id === line.pointIds[1])
        
        // Only draw if both points exist and are placed (have valid coordinates)
        if (point1 && point2 && point1.x >= 0 && point1.y >= 0 && point2.x >= 0 && point2.y >= 0) {
          const canvasP1 = imageToCanvas(point1.x, point1.y)
          const canvasP2 = imageToCanvas(point2.x, point2.y)
          
          ctx.strokeStyle = line.color || '#6b7280' // Use custom color or default grey
          ctx.lineWidth = 1.5
          ctx.setLineDash([])
          
          ctx.beginPath()
          
          if (line.extendedMode) {
            // Extend line beyond points (same as canvas rendering)
            const dx = canvasP2.x - canvasP1.x
            const dy = canvasP2.y - canvasP1.y
            const length = Math.sqrt(dx * dx + dy * dy)
            const extendFactor = 1000
            
            const startX = canvasP1.x - (dx / length) * extendFactor
            const startY = canvasP1.y - (dy / length) * extendFactor
            const endX = canvasP2.x + (dx / length) * extendFactor
            const endY = canvasP2.y + (dy / length) * extendFactor
            
            ctx.moveTo(startX, startY)
            ctx.lineTo(endX, endY)
          } else {
            // Point-to-point only (default)
            ctx.moveTo(canvasP1.x, canvasP1.y)
            ctx.lineTo(canvasP2.x, canvasP2.y)
          }
          
          ctx.stroke()
        }
      })
      
      // Draw subtle point indicators (no names, very small)
      currentImagePoints.forEach(point => {
        if (!point.visible || point.x < 0 || point.y < 0) return
        if (point.type === 'soft_tissue') return // Skip soft tissue points
        if (point.type === 'freehand') return // Drawn by the freehand-distance pass below
        
        const canvasPos = imageToCanvas(point.x, point.y)
        const radius = 2 // Very small radius
        
        // Point color based on type
        let fillColor = '#9ca3af' // standard - grey
        if (point.type === 'reference') fillColor = '#ef4444' // red
        else if (point.type === 'intersection') fillColor = '#f59e0b' // amber
        
        // Draw subtle point
        ctx.fillStyle = fillColor
        ctx.strokeStyle = '#ffffff'
        ctx.lineWidth = 1
        
        ctx.beginPath()
        ctx.arc(canvasPos.x, canvasPos.y, radius, 0, 2 * Math.PI)
        ctx.fill()
        ctx.stroke()
      })
      
      // Draw freehand distance measurements (segment + endpoints + name/value label)
      distances.forEach(distance => {
        if (!distance.isFreehand || !distance.visible || !distance.pointIds) return
        const p1 = currentImagePoints.find(p => p.id === distance.pointIds![0])
        const p2 = currentImagePoints.find(p => p.id === distance.pointIds![1])
        if (!p1 || !p2 || p1.x < 0 || p1.y < 0 || p2.x < 0 || p2.y < 0) return

        const canvasP1 = imageToCanvas(p1.x, p1.y)
        const canvasP2 = imageToCanvas(p2.x, p2.y)

        ctx.strokeStyle = '#059669' // emerald-600 — matches the on-screen freehand accent
        ctx.lineWidth = 1.5
        ctx.setLineDash([])
        ctx.beginPath()
        ctx.moveTo(canvasP1.x, canvasP1.y)
        ctx.lineTo(canvasP2.x, canvasP2.y)
        ctx.stroke()

        ctx.fillStyle = '#059669'
        ;[canvasP1, canvasP2].forEach(c => {
          ctx.beginPath()
          ctx.arc(c.x, c.y, 2.5, 0, 2 * Math.PI)
          ctx.fill()
        })

        // Name + value label at the midpoint; mm only via the IP1/IP2 scale —
        // uncalibrated shows no number at all
        const pixelLength = Math.hypot(p2.x - p1.x, p2.y - p1.y)
        const label = referenceScale
          ? `${distance.name} · ${(pixelLength / referenceScale.scaleFactor).toFixed(1)} mm`
          : distance.name
        ctx.font = '600 11px Helvetica, Arial, sans-serif'
        ctx.textAlign = 'center'
        const midX = (canvasP1.x + canvasP2.x) / 2
        const midY = (canvasP1.y + canvasP2.y) / 2 - 8
        const tw = ctx.measureText(label).width
        ctx.fillStyle = 'rgba(255, 255, 255, 0.85)'
        ctx.fillRect(midX - tw / 2 - 3, midY - 11, tw + 6, 14)
        ctx.fillStyle = '#065f46'
        ctx.fillText(label, midX, midY)
      })

      // Draw anatomical overlays if enabled in the app
      if (anatomicalOverlayVisible) {
        drawAnatomicalOverlaysOnCanvas(ctx, currentImagePoints, canvas, currentImage, individualOverlayVisibility, imageToCanvas)
      }
      
      resolve(canvas)
    }
    
    img.onerror = () => {
      resolve(null)
    }
    
    img.src = currentImage.url
  })
}