import { useCallback, useRef, useEffect, useState } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Slider } from '@/components/ui/slider'
import { Sun, Contrast, ZoomIn } from 'lucide-react'
import { useCephalometricStore } from '@/stores/cephalometric'
import { Point } from '@/types/cephalometric'
import { AnatomicalOverlay } from './AnatomicalOverlay'

type DragAdjustMode = 'brightness' | 'contrast' | 'zoom' | null

interface ClickRipple {
  x: number
  y: number
  timestamp: number
  id: number
}

export function ImageCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const imageRef = useRef<HTMLImageElement>(null)
  const [isPanning, setIsPanning] = useState(false)
  const [lastPanPoint, setLastPanPoint] = useState({ x: 0, y: 0 })
  const [actualImageDimensions, setActualImageDimensions] = useState<{width: number, height: number} | null>(null)
  const [clickRipples, setClickRipples] = useState<ClickRipple[]>([])

  // Drag adjustment mode state
  const [dragAdjustMode, setDragAdjustMode] = useState<DragAdjustMode>(null)
  const [isDragAdjusting, setIsDragAdjusting] = useState(false)
  const [dragStartX, setDragStartX] = useState(0)
  const [dragStartValue, setDragStartValue] = useState(0)
  const wasDragAdjustingRef = useRef(false)
  
  // Platform-specific performance optimizations
  const isIntelMac = typeof window !== 'undefined' && (window as any).electronAPI?.isIntelMac
  const isAppleSilicon = typeof window !== 'undefined' && (window as any).electronAPI?.isAppleSilicon
  const isWindows = typeof window !== 'undefined' && (window as any).electronAPI?.isWindows
  const animationFrameRef = useRef<number>(0)
  const renderingRef = useRef<boolean>(false)
  
  const {
    currentImage,
    points,
    lines,
    angles,
    pointsVisible,
    linesVisible,
    softTissueVisible,
    isPlacingPoint,
    isPlacingSequence,
    viewport,
    setViewport,
    addPoint,
    updatePoint,
    selectedPointId,
    setSelectedPoint,
    setIsPlacingPoint,
    getPointsForCurrentImage,
    referenceScale,
    nextPointInSequence,
    anatomicalOverlayVisible,
    updateImageSettings,
    scrollWheelZoom
  } = useCephalometricStore()

  // Debug logging and reset actual dimensions when image changes
  useEffect(() => {
    console.log('ImageCanvas: currentImage updated:', {
      hasImage: !!currentImage,
      imageId: currentImage?.id,
      imageUrl: currentImage?.url?.substring(0, 50) + '...',
      imageWidth: currentImage?.width,
      imageHeight: currentImage?.height,
      fileName: currentImage?.file?.name,
      isTiff: currentImage?.file?.name?.toLowerCase().endsWith('.tif') || currentImage?.file?.name?.toLowerCase().endsWith('.tiff'),
      isDataUrl: currentImage?.url?.startsWith('data:')
    })
    
    // Reset actual dimensions when image changes
    setActualImageDimensions(null)
  }, [currentImage])

  const getCanvasCoordinates = useCallback((clientX: number, clientY: number) => {
    const canvas = canvasRef.current
    const container = containerRef.current
    if (!canvas || !container) return { x: 0, y: 0 }
    
    const rect = container.getBoundingClientRect()
    
    // Get coordinates relative to the container
    const containerX = clientX - rect.left
    const containerY = clientY - rect.top
    
    // Convert to image coordinates (accounting for object-contain scaling and zoom)
    if (!currentImage) return { x: 0, y: 0 }
    
    // Use actual image dimensions if available (for TIF/TIFF converted files)
    const imageWidth = actualImageDimensions?.width ?? currentImage.width
    const imageHeight = actualImageDimensions?.height ?? currentImage.height
    
    const imageAspect = imageWidth / imageHeight
    const containerAspect = rect.width / rect.height
    
    let imageDisplayWidth = rect.width
    let imageDisplayHeight = rect.height
    let offsetX = 0
    let offsetY = 0
    
    if (imageAspect > containerAspect) {
      // Image is wider than container - fit by width
      imageDisplayHeight = rect.width / imageAspect
      offsetY = (rect.height - imageDisplayHeight) / 2
    } else {
      // Image is taller than container - fit by height
      imageDisplayWidth = rect.height * imageAspect
      offsetX = (rect.width - imageDisplayWidth) / 2
    }
    
    // Account for pan translation then zoom scale (matching CSS transform order)
    const scaledWidth = imageDisplayWidth * viewport.scale
    const scaledHeight = imageDisplayHeight * viewport.scale
    const scaledOffsetX = (offsetX + viewport.translateX) + (imageDisplayWidth - scaledWidth) / 2
    const scaledOffsetY = (offsetY + viewport.translateY) + (imageDisplayHeight - scaledHeight) / 2
    
    // Convert to normalized coordinates (0-1)
    const normalizedX = (containerX - scaledOffsetX) / scaledWidth
    const normalizedY = (containerY - scaledOffsetY) / scaledHeight
    
    // Convert to image pixel coordinates using actual dimensions
    const x = normalizedX * imageWidth
    const y = normalizedY * imageHeight
    
    return { x, y }
  }, [currentImage, viewport, actualImageDimensions])

  const handleCanvasClick = useCallback((e: React.MouseEvent) => {
    // Prevent point placement after a drag adjustment
    if (wasDragAdjustingRef.current) {
      wasDragAdjustingRef.current = false
      return
    }
    // Don't place points while in drag adjust mode
    if (dragAdjustMode) return
    if (!currentImage || !isPlacingPoint || !selectedPointId) return

    // Add ripple effect at click location
    const canvas = canvasRef.current
    if (canvas) {
      const rect = canvas.getBoundingClientRect()
      const ripple: ClickRipple = {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
        timestamp: Date.now(),
        id: Math.random()
      }
      setClickRipples(prev => [...prev, ripple])

      // Remove ripple after animation completes
      setTimeout(() => {
        setClickRipples(prev => prev.filter(r => r.id !== ripple.id))
      }, 600)
    }

    const coords = getCanvasCoordinates(e.clientX, e.clientY)
    
    console.log('ImageCanvas: Point placement:', {
      pointId: selectedPointId,
      clickCoords: { x: e.clientX, y: e.clientY },
      calculatedCoords: coords,
      storedImageWidth: currentImage.width,
      storedImageHeight: currentImage.height,
      actualImageWidth: actualImageDimensions?.width,
      actualImageHeight: actualImageDimensions?.height,
      dimensionsMatch: actualImageDimensions?.width === currentImage.width && actualImageDimensions?.height === currentImage.height,
      isTiff: currentImage.file?.name?.toLowerCase().endsWith('.tif') || currentImage.file?.name?.toLowerCase().endsWith('.tiff')
    })
    
    // Update the selected point with the clicked coordinates
    updatePoint(selectedPointId, {
      x: coords.x,
      y: coords.y
    })
    
    // Handle sequence mode vs single point mode
    if (isPlacingSequence) {
      // In sequence mode, move to next point automatically
      nextPointInSequence()
    } else {
      // In single point mode, stop placing
      setIsPlacingPoint(false)
      setSelectedPoint(null)
    }
  }, [currentImage, isPlacingPoint, selectedPointId, isPlacingSequence, getCanvasCoordinates, updatePoint, setIsPlacingPoint, setSelectedPoint, nextPointInSequence, dragAdjustMode])

  // Zoom slider handler
  const handleZoomChange = useCallback((value: number[]) => {
    const newScale = value[0]
    setViewport({ 
      ...viewport, 
      scale: newScale 
    })
  }, [viewport, setViewport])

  // Right-click pan handlers + left-click drag adjustment
  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    if (e.button === 2) { // Right mouse button
      e.preventDefault()
      setIsPanning(true)
      setLastPanPoint({ x: e.clientX, y: e.clientY })
    } else if (e.button === 0 && dragAdjustMode && currentImage) {
      // Left button + drag adjust mode active
      e.preventDefault()
      setIsDragAdjusting(true)
      setDragStartX(e.clientX)
      if (dragAdjustMode === 'brightness') {
        setDragStartValue(currentImage.brightness)
      } else if (dragAdjustMode === 'contrast') {
        setDragStartValue(currentImage.contrast)
      } else if (dragAdjustMode === 'zoom') {
        setDragStartValue(viewport.scale)
      }
    }
  }, [dragAdjustMode, currentImage, viewport.scale])

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    // Handle drag adjustment mode
    if (isDragAdjusting && dragAdjustMode && currentImage) {
      e.preventDefault()
      const deltaX = e.clientX - dragStartX

      if (dragAdjustMode === 'brightness') {
        const newVal = Math.max(0, Math.min(200, dragStartValue + deltaX * 0.5))
        updateImageSettings(currentImage.id, { brightness: Math.round(newVal) })
      } else if (dragAdjustMode === 'contrast') {
        const newVal = Math.max(0, Math.min(200, dragStartValue + deltaX * 0.5))
        updateImageSettings(currentImage.id, { contrast: Math.round(newVal) })
      } else if (dragAdjustMode === 'zoom') {
        const newVal = Math.max(0.1, Math.min(5, dragStartValue + deltaX * 0.005))
        setViewport({ ...viewport, scale: newVal })
      }
      return
    }

    if (!isPanning) return

    e.preventDefault()
    const deltaX = e.clientX - lastPanPoint.x
    const deltaY = e.clientY - lastPanPoint.y

    setViewport({
      ...viewport,
      translateX: viewport.translateX + deltaX,
      translateY: viewport.translateY + deltaY
    })

    setLastPanPoint({ x: e.clientX, y: e.clientY })
  }, [isPanning, lastPanPoint, viewport, setViewport, isDragAdjusting, dragAdjustMode, dragStartX, dragStartValue, currentImage, updateImageSettings])

  const handleMouseUp = useCallback((e: React.MouseEvent) => {
    if (e.button === 2) { // Right mouse button
      setIsPanning(false)
    } else if (e.button === 0 && isDragAdjusting) {
      setIsDragAdjusting(false)
      setDragAdjustMode(null) // Auto-deactivate after one drag; point placement resumes
      wasDragAdjustingRef.current = true
    }
  }, [isDragAdjusting])

  const handleContextMenu = useCallback((e: React.MouseEvent) => {
    e.preventDefault() // Prevent right-click context menu when panning
  }, [])

  const handlePointClick = useCallback((pointId: string, e: React.MouseEvent) => {
    e.stopPropagation()
    setSelectedPoint(pointId)
  }, [setSelectedPoint])


  const drawCanvas = useCallback(() => {
    // Platform optimization: prevent multiple simultaneous renders
    if ((isIntelMac || isWindows || isAppleSilicon) && renderingRef.current) return
    
    const canvas = canvasRef.current
    const container = containerRef.current
    if (!canvas || !container || !currentImage) return
    
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    
    // Platform-specific rendering optimizations
    if (isWindows) {
      // Windows D3D optimizations
      renderingRef.current = true
      ctx.imageSmoothingEnabled = true
      ctx.imageSmoothingQuality = 'high'
      ctx.filter = 'none'
      // Windows-specific canvas optimizations
      if ((ctx as any).webkitBackingStorePixelRatio) {
        ctx.scale((ctx as any).webkitBackingStorePixelRatio, (ctx as any).webkitBackingStorePixelRatio)
      }
    } else if (isIntelMac) {
      // Intel Mac optimizations
      renderingRef.current = true
      ctx.imageSmoothingEnabled = true
      ctx.imageSmoothingQuality = 'high'
      ctx.filter = 'none'
    } else if (isAppleSilicon) {
      // Apple Silicon optimizations
      renderingRef.current = true
      ctx.imageSmoothingEnabled = true
      ctx.imageSmoothingQuality = 'high'
      // Native performance optimizations for M-series chips
      ctx.globalCompositeOperation = 'source-over'
    }
    
    // Set canvas size to match container
    const rect = container.getBoundingClientRect()
    canvas.width = rect.width
    canvas.height = rect.height
    
    // Clear canvas
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    
    if (!pointsVisible && !linesVisible && !softTissueVisible) return
    
    const currentImagePoints = getPointsForCurrentImage()
    
    // Use actual image dimensions if available (for TIF/TIFF converted files)
    const imageWidth = actualImageDimensions?.width ?? currentImage.width
    const imageHeight = actualImageDimensions?.height ?? currentImage.height
    
    // Calculate image display dimensions (object-contain behavior)
    const imageAspect = imageWidth / imageHeight
    const containerAspect = canvas.width / canvas.height
    
    let imageDisplayWidth = canvas.width
    let imageDisplayHeight = canvas.height
    let offsetX = 0
    let offsetY = 0
    
    if (imageAspect > containerAspect) {
      // Image is wider than container - fit by width
      imageDisplayHeight = canvas.width / imageAspect
      offsetY = (canvas.height - imageDisplayHeight) / 2
    } else {
      // Image is taller than container - fit by height
      imageDisplayWidth = canvas.height * imageAspect
      offsetX = (canvas.width - imageDisplayWidth) / 2
    }
    
    // Helper function to convert image coordinates to canvas coordinates
    const imageToCanvas = (imageX: number, imageY: number) => {
      // Account for pan translation then zoom scale (matching CSS transform order)
      const scaledWidth = imageDisplayWidth * viewport.scale
      const scaledHeight = imageDisplayHeight * viewport.scale
      const scaledOffsetX = (offsetX + viewport.translateX) + (imageDisplayWidth - scaledWidth) / 2
      const scaledOffsetY = (offsetY + viewport.translateY) + (imageDisplayHeight - scaledHeight) / 2
      
      const x = scaledOffsetX + (imageX / imageWidth) * scaledWidth
      const y = scaledOffsetY + (imageY / imageHeight) * scaledHeight
      return { x, y }
    }
    
    // Draw lines first (behind points) - controlled by linesVisible
    if (linesVisible) lines.forEach(line => {
      if (!line.visible) return
    
      const point1 = currentImagePoints.find(p => p.id === line.pointIds[0])
      const point2 = currentImagePoints.find(p => p.id === line.pointIds[1])
      
      // Debug logging for line rendering issues
      if (!point1 || !point2) {
        console.warn(`⚠ Line "${line.name}": Missing points - Point1: ${point1 ? point1.name : 'not found'}, Point2: ${point2 ? point2.name : 'not found'}`)
        console.warn(`   Point IDs: [${line.pointIds[0]}, ${line.pointIds[1]}]`)
        return
      }
      
      if (point1.x < 0 || point1.y < 0 || point2.x < 0 || point2.y < 0) {
        console.warn(`⚠ Line "${line.name}": Points not placed - ${point1.name}: (${point1.x}, ${point1.y}), ${point2.name}: (${point2.x}, ${point2.y})`)
        return
      }
      
      // Only draw if both points exist and are placed (have valid coordinates)
      if (point1 && point2 && point1.x >= 0 && point1.y >= 0 && point2.x >= 0 && point2.y >= 0) {
        // Successfully rendering line
        const canvasP1 = imageToCanvas(point1.x, point1.y)
        const canvasP2 = imageToCanvas(point2.x, point2.y)
        
        ctx.strokeStyle = line.color || 'rgba(255, 255, 255, 0.55)' // Use custom color or default subtle white
        ctx.lineWidth = 1.2
        ctx.setLineDash([])
        
        ctx.beginPath()
        
        if (line.extendedMode) {
          // Extend line beyond points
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
    
    // Draw soft tissue bezier curve (only if softTissueVisible)
    if (softTissueVisible) {
      const softTissuePoints = currentImagePoints.filter(p => p.type === 'soft_tissue')
      if (softTissuePoints.length > 2) {
        // Subtle glow underneath
        ctx.save()
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)'
        ctx.lineWidth = 5
        ctx.setLineDash([])
        const firstPointGlow = imageToCanvas(softTissuePoints[0].x, softTissuePoints[0].y)
        ctx.beginPath()
        ctx.moveTo(firstPointGlow.x, firstPointGlow.y)
        for (let i = 1; i < softTissuePoints.length - 1; i++) {
          const current = imageToCanvas(softTissuePoints[i].x, softTissuePoints[i].y)
          const next = imageToCanvas(softTissuePoints[i + 1].x, softTissuePoints[i + 1].y)
          ctx.quadraticCurveTo(current.x, current.y, (current.x + next.x) / 2, (current.y + next.y) / 2)
        }
        const lastPointGlow = imageToCanvas(softTissuePoints[softTissuePoints.length - 1].x, softTissuePoints[softTissuePoints.length - 1].y)
        ctx.lineTo(lastPointGlow.x, lastPointGlow.y)
        ctx.stroke()
        ctx.restore()

        // Main soft tissue line — thin, white, clinical
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)'
        ctx.lineWidth = 1.5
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
    
    // Draw points — clean crosshair style (only placed points)
    currentImagePoints.forEach(point => {
      if (!point.visible || point.x < 0 || point.y < 0) return // Skip unplaced points

      // Handle visibility based on point type
      if (point.type === 'soft_tissue') {
        return // Never draw individual soft tissue points - only show the curve
      } else {
        if (!pointsVisible) return // Skip non-soft tissue points if not visible
      }

      const canvasPos = imageToCanvas(point.x, point.y)
      const isSelected = point.id === selectedPointId

      // Crosshair dimensions
      const armLength = isSelected ? 6 : 4.5
      const lineWidth = isSelected ? 1.8 : 1.2

      // Subtle color coding — muted, clinical tones
      let color = 'rgba(255, 255, 255, 0.85)' // standard — white
      if (point.type === 'reference') color = 'rgba(248, 113, 113, 0.85)' // reference — soft red
      else if (point.type === 'intersection') color = 'rgba(251, 191, 36, 0.85)' // intersection — soft amber

      ctx.save()

      // Dark halo behind crosshair for contrast on light/dark backgrounds
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.5)'
      ctx.lineWidth = lineWidth + 2
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.moveTo(canvasPos.x - armLength, canvasPos.y)
      ctx.lineTo(canvasPos.x + armLength, canvasPos.y)
      ctx.moveTo(canvasPos.x, canvasPos.y - armLength)
      ctx.lineTo(canvasPos.x, canvasPos.y + armLength)
      ctx.stroke()

      // Main crosshair
      ctx.strokeStyle = color
      ctx.lineWidth = lineWidth
      ctx.beginPath()
      ctx.moveTo(canvasPos.x - armLength, canvasPos.y)
      ctx.lineTo(canvasPos.x + armLength, canvasPos.y)
      ctx.moveTo(canvasPos.x, canvasPos.y - armLength)
      ctx.lineTo(canvasPos.x, canvasPos.y + armLength)
      ctx.stroke()

      // Small center dot
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.arc(canvasPos.x, canvasPos.y, isSelected ? 1.5 : 1, 0, 2 * Math.PI)
      ctx.fill()

      // Selected ring
      if (isSelected) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)'
        ctx.lineWidth = 1
        ctx.setLineDash([2, 2])
        ctx.beginPath()
        ctx.arc(canvasPos.x, canvasPos.y, armLength + 3, 0, 2 * Math.PI)
        ctx.stroke()
        ctx.setLineDash([])
      }

      ctx.restore()

      // Label — dark translucent pill, white text
      const fontSize = 10
      ctx.font = `500 ${fontSize}px Inter, system-ui, sans-serif`
      ctx.textAlign = 'center'

      const textY = canvasPos.y - armLength - 8
      const textWidth = ctx.measureText(point.name).width
      const padH = 4
      const padV = 2
      const pillHeight = fontSize + padV * 2
      const pillWidth = textWidth + padH * 2
      const pillX = canvasPos.x - pillWidth / 2
      const pillY = textY - fontSize - padV + 1

      // Rounded pill background
      const r = 3
      ctx.fillStyle = 'rgba(0, 0, 0, 0.6)'
      ctx.beginPath()
      ctx.moveTo(pillX + r, pillY)
      ctx.lineTo(pillX + pillWidth - r, pillY)
      ctx.arcTo(pillX + pillWidth, pillY, pillX + pillWidth, pillY + r, r)
      ctx.lineTo(pillX + pillWidth, pillY + pillHeight - r)
      ctx.arcTo(pillX + pillWidth, pillY + pillHeight, pillX + pillWidth - r, pillY + pillHeight, r)
      ctx.lineTo(pillX + r, pillY + pillHeight)
      ctx.arcTo(pillX, pillY + pillHeight, pillX, pillY + pillHeight - r, r)
      ctx.lineTo(pillX, pillY + r)
      ctx.arcTo(pillX, pillY, pillX + r, pillY, r)
      ctx.closePath()
      ctx.fill()

      // Label text
      ctx.fillStyle = 'rgba(255, 255, 255, 0.9)'
      ctx.fillText(point.name, canvasPos.x, textY)
    })
    
    // Draw angle arcs - only if lines are visible
    if (linesVisible) {
      angles.forEach(angle => {
        if (!angle.visible || !angle.pointIds || angle.type !== 'three_point') return

      const [p1Id, p2Id, p3Id] = angle.pointIds
      const p1 = currentImagePoints.find(p => p.id === p1Id)
      const p2 = currentImagePoints.find(p => p.id === p2Id)
      const p3 = currentImagePoints.find(p => p.id === p3Id)

      if (p1 && p2 && p3) {
        const canvasP1 = imageToCanvas(p1.x, p1.y)
        const canvasP2 = imageToCanvas(p2.x, p2.y)
        const canvasP3 = imageToCanvas(p3.x, p3.y)

        const angle1 = Math.atan2(canvasP1.y - canvasP2.y, canvasP1.x - canvasP2.x)
        const angle2 = Math.atan2(canvasP3.y - canvasP2.y, canvasP3.x - canvasP2.x)
        const radius = 30

        // Subtle arc — thin, white, dashed
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)'
        ctx.lineWidth = 1
        ctx.setLineDash([3, 3])

        ctx.beginPath()
        ctx.arc(canvasP2.x, canvasP2.y, radius, angle1, angle2)
        ctx.stroke()
        ctx.setLineDash([])

        // Angle value in dark pill
        if (angle.value) {
          const midAngle = (angle1 + angle2) / 2
          const textX = canvasP2.x + Math.cos(midAngle) * (radius + 14)
          const textY = canvasP2.y + Math.sin(midAngle) * (radius + 14)

          const label = `${angle.value.toFixed(1)}°`
          ctx.font = '500 10px Inter, system-ui, sans-serif'
          ctx.textAlign = 'center'
          const tw = ctx.measureText(label).width
          const ph = 4, pv = 2, rr = 3
          const pw = tw + ph * 2, pht = 10 + pv * 2
          const px = textX - pw / 2, py = textY - 10 / 2 - pv

          ctx.fillStyle = 'rgba(0, 0, 0, 0.5)'
          ctx.beginPath()
          ctx.moveTo(px + rr, py)
          ctx.lineTo(px + pw - rr, py)
          ctx.arcTo(px + pw, py, px + pw, py + rr, rr)
          ctx.lineTo(px + pw, py + pht - rr)
          ctx.arcTo(px + pw, py + pht, px + pw - rr, py + pht, rr)
          ctx.lineTo(px + rr, py + pht)
          ctx.arcTo(px, py + pht, px, py + pht - rr, rr)
          ctx.lineTo(px, py + rr)
          ctx.arcTo(px, py, px + rr, py, rr)
          ctx.closePath()
          ctx.fill()

          ctx.fillStyle = 'rgba(255, 255, 255, 0.8)'
          ctx.fillText(label, textX, textY + 3)
        }
      }
    })
    }
    
    // Draw reference scale if available - visible when points or lines are visible
    if (referenceScale && (pointsVisible || linesVisible)) {
      const p1 = currentImagePoints.find(p => p.id === referenceScale.pointIds[0])
      const p2 = currentImagePoints.find(p => p.id === referenceScale.pointIds[1])

      if (p1 && p2) {
        const canvasP1 = imageToCanvas(p1.x, p1.y)
        const canvasP2 = imageToCanvas(p2.x, p2.y)

        // Thin white scale line
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)'
        ctx.lineWidth = 1.5
        ctx.setLineDash([])

        ctx.beginPath()
        ctx.moveTo(canvasP1.x, canvasP1.y)
        ctx.lineTo(canvasP2.x, canvasP2.y)
        ctx.stroke()

        // Small end caps
        const dx = canvasP2.x - canvasP1.x
        const dy = canvasP2.y - canvasP1.y
        const len = Math.sqrt(dx * dx + dy * dy)
        const nx = -dy / len * 4
        const ny = dx / len * 4

        ctx.beginPath()
        ctx.moveTo(canvasP1.x + nx, canvasP1.y + ny)
        ctx.lineTo(canvasP1.x - nx, canvasP1.y - ny)
        ctx.moveTo(canvasP2.x + nx, canvasP2.y + ny)
        ctx.lineTo(canvasP2.x - nx, canvasP2.y - ny)
        ctx.stroke()

        // Scale label in dark pill
        const midX = (canvasP1.x + canvasP2.x) / 2
        const midY = (canvasP1.y + canvasP2.y) / 2
        const label = `${referenceScale.realWorldDistance}mm`
        ctx.font = '500 10px Inter, system-ui, sans-serif'
        ctx.textAlign = 'center'
        const tw = ctx.measureText(label).width
        const ph = 4, pv = 2, rr = 3
        const pw = tw + ph * 2, pht = 10 + pv * 2
        const px = midX - pw / 2, py = midY - 16 - pht

        ctx.fillStyle = 'rgba(0, 0, 0, 0.6)'
        ctx.beginPath()
        ctx.moveTo(px + rr, py)
        ctx.lineTo(px + pw - rr, py)
        ctx.arcTo(px + pw, py, px + pw, py + rr, rr)
        ctx.lineTo(px + pw, py + pht - rr)
        ctx.arcTo(px + pw, py + pht, px + pw - rr, py + pht, rr)
        ctx.lineTo(px + rr, py + pht)
        ctx.arcTo(px, py + pht, px, py + pht - rr, rr)
        ctx.lineTo(px, py + rr)
        ctx.arcTo(px, py, px + rr, py, rr)
        ctx.closePath()
        ctx.fill()

        ctx.fillStyle = 'rgba(255, 255, 255, 0.85)'
        ctx.fillText(label, midX, midY - 16 - pv + 1)
      }
    }
    
    // Platform optimization: mark rendering complete and schedule GC if needed
    if (isWindows || isIntelMac || isAppleSilicon) {
      renderingRef.current = false
      // Request garbage collection periodically for memory optimization
      if (typeof (window as any).electronAPI?.forceGC === 'function') {
        const gcDelay: number = isWindows ? 800 : (isAppleSilicon ? 1200 : 1000); // Platform-specific GC timing
        (window as any).electronAPI.requestIdleCallback(() => {
          (window as any).electronAPI.forceGC()
        }, gcDelay)
      }
    }

  }, [
    currentImage,
    pointsVisible,
    linesVisible,
    softTissueVisible,
    viewport,
    getPointsForCurrentImage,
    lines,
    angles,
    selectedPointId,
    isPlacingPoint,
    isPlacingSequence,
    referenceScale,
    actualImageDimensions
  ])

  useEffect(() => {
    if (isWindows || isIntelMac || isAppleSilicon) {
      // Platform optimization: use RAF for smoother rendering
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current)
      }
      animationFrameRef.current = requestAnimationFrame(() => {
        drawCanvas()
      })
    } else {
      drawCanvas()
    }
  }, [drawCanvas, isWindows, isIntelMac, isAppleSilicon])

  // Handle canvas resize and force redraw
  useEffect(() => {
    const handleResize = () => {
      // Force a redraw after a small delay to ensure proper sizing
      setTimeout(() => {
        drawCanvas()
      }, 50)
    }
    
    const resizeObserver = new ResizeObserver(handleResize)
    
    if (containerRef.current) {
      resizeObserver.observe(containerRef.current)
    }
    
    // Also listen to window resize
    window.addEventListener('resize', handleResize)
    
    return () => {
      resizeObserver.disconnect()
      window.removeEventListener('resize', handleResize)
    }
  }, [drawCanvas])

  // Force redraw when points change  
  useEffect(() => {
    if (isWindows || isIntelMac || isAppleSilicon) {
      // Platform optimization: use RAF instead of setTimeout for better performance
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current)
      }
      
      const rafCount = isAppleSilicon ? 1 : 2 // Apple Silicon needs fewer RAFs
      
      animationFrameRef.current = requestAnimationFrame(() => {
        if (rafCount === 2) {
          requestAnimationFrame(() => { // Double RAF for Intel/Windows
            drawCanvas()
          })
        } else {
          drawCanvas() // Single RAF for Apple Silicon
        }
      })
      return () => {
        if (animationFrameRef.current) {
          cancelAnimationFrame(animationFrameRef.current)
        }
      }
    } else {
      const timer = setTimeout(() => {
        drawCanvas()
      }, 10)
      return () => clearTimeout(timer)
    }
  }, [points, drawCanvas, isWindows, isIntelMac, isAppleSilicon])

  // Refs to avoid stale closures in wheel handler
  const viewportRef = useRef(viewport)
  viewportRef.current = viewport
  const scrollWheelZoomRef = useRef(scrollWheelZoom)
  scrollWheelZoomRef.current = scrollWheelZoom

  // Scroll wheel zoom
  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const handleWheel = (e: WheelEvent) => {
      if (!scrollWheelZoomRef.current) return
      e.preventDefault()
      const zoomStep = 0.12
      const delta = e.deltaY > 0 ? -zoomStep : zoomStep
      const current = viewportRef.current
      const newScale = Math.max(0.1, Math.min(5, current.scale + delta))
      setViewport({ ...current, scale: newScale })
    }

    container.addEventListener('wheel', handleWheel, { passive: false })
    return () => container.removeEventListener('wheel', handleWheel)
  }, [setViewport])

  // Keyboard handler for drag adjustment modes (B/C/Z)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Skip when typing in inputs/textareas
      const tag = (e.target as HTMLElement)?.tagName?.toLowerCase()
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return

      const key = e.key.toLowerCase()

      if (key === 'b') {
        setDragAdjustMode(prev => prev === 'brightness' ? null : 'brightness')
      } else if (key === 'c' && !e.ctrlKey && !e.metaKey) {
        setDragAdjustMode(prev => prev === 'contrast' ? null : 'contrast')
      } else if (key === 'z' && !e.ctrlKey && !e.metaKey) {
        setDragAdjustMode(prev => prev === 'zoom' ? null : 'zoom')
      } else if (key === 'escape') {
        setDragAdjustMode(null)
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [])

  if (!currentImage) {
    return (
      <Card className="w-full h-full flex items-center justify-center bg-gray-800/30 border-gray-700/30">
        <CardContent>
          <p className="text-gray-500 text-sm">No image uploaded</p>
        </CardContent>
      </Card>
    )
  }

  const imageStyle = {
    filter: `brightness(${currentImage.brightness}%) contrast(${currentImage.contrast}%)`,
    transform: `translate(${viewport.translateX}px, ${viewport.translateY}px) scale(${viewport.scale})`,
    transformOrigin: 'center center'
  }

  return (
    <Card className="bg-gray-800/30 border-gray-700/30 overflow-hidden h-full">
      <CardContent className="p-0 h-full">
        <div
          ref={containerRef}
          className="relative w-full h-full bg-gray-900 overflow-hidden"
        >
          {/* Background Image */}
          <img
            ref={imageRef}
            src={currentImage.url}
            alt="Cephalometric analysis"
            className="absolute inset-0 w-full h-full object-contain select-none"
            style={imageStyle}
            draggable={false}
            onLoad={(e) => {
              const img = e.target as HTMLImageElement
              const dimensions = {
                width: img.naturalWidth,
                height: img.naturalHeight
              }
              setActualImageDimensions(dimensions)
              
              console.log('ImageCanvas: Image loaded successfully in DOM:', {
                naturalWidth: img.naturalWidth,
                naturalHeight: img.naturalHeight,
                displayWidth: img.width,
                displayHeight: img.height,
                storedWidth: currentImage?.width,
                storedHeight: currentImage?.height,
                dimensionMatch: img.naturalWidth === currentImage?.width && img.naturalHeight === currentImage?.height,
                actualDimensions: dimensions
              })
            }}
            onError={(e) => {
              console.error('ImageCanvas: Image failed to load in DOM:', e)
            }}
          />
          
          {/* Canvas Overlay */}
          <canvas
            ref={canvasRef}
            width={800}
            height={400}
            className="absolute inset-0 w-full h-full"
            onClick={handleCanvasClick}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onContextMenu={handleContextMenu}
            style={{
              cursor: dragAdjustMode ? 'ew-resize' : isPanning ? 'move' : isPlacingPoint ? 'crosshair' : 'inherit',
              pointerEvents: 'auto'
            }}
          />

          {/* Click Ripple Effects */}
          {clickRipples.map(ripple => (
            <div
              key={ripple.id}
              className="pointer-events-none absolute"
              style={{
                left: ripple.x,
                top: ripple.y,
                width: '0px',
                height: '0px',
                zIndex: 9999
              }}
            >
              {/* Outer ripple - subtle blue */}
              <div
                className="absolute rounded-full border-2 border-blue-400/60"
                style={{
                  left: '-16px',
                  top: '-16px',
                  width: '32px',
                  height: '32px',
                  animation: 'ripple-elegant 600ms ease-out forwards',
                  boxShadow: '0 0 8px rgba(96, 165, 250, 0.3)'
                }}
              />
              {/* Inner dot - soft white */}
              <div
                className="absolute rounded-full bg-white/80"
                style={{
                  left: '-4px',
                  top: '-4px',
                  width: '8px',
                  height: '8px',
                  animation: 'ripple-dot 600ms ease-out forwards',
                  boxShadow: '0 0 6px rgba(255, 255, 255, 0.4)'
                }}
              />
            </div>
          ))}

          {/* Anatomical Overlays */}
          {currentImage && (
            <AnatomicalOverlay
              visible={anatomicalOverlayVisible}
              containerRef={containerRef}
            />
          )}
          
          {/* Drag Adjust Mode Indicator */}
          {dragAdjustMode && currentImage && (
            <div className="absolute top-3 right-3 z-50 bg-gray-900/90 backdrop-blur-sm border border-gray-700/50 rounded-md px-3 py-1.5 shadow-lg shadow-black/20">
              <div className="flex items-center gap-2 text-xs">
                {dragAdjustMode === 'brightness' && (
                  <Sun className="h-3.5 w-3.5 text-yellow-400" />
                )}
                {dragAdjustMode === 'contrast' && (
                  <Contrast className="h-3.5 w-3.5 text-gray-300" />
                )}
                {dragAdjustMode === 'zoom' && (
                  <ZoomIn className="h-3.5 w-3.5 text-gray-300" />
                )}
                <span className="text-gray-200 font-medium capitalize">{dragAdjustMode}</span>
                <span className="text-gray-500 font-mono">
                  {dragAdjustMode === 'brightness' && `${currentImage.brightness}%`}
                  {dragAdjustMode === 'contrast' && `${currentImage.contrast}%`}
                  {dragAdjustMode === 'zoom' && `${Math.round(viewport.scale * 100)}%`}
                </span>
              </div>
            </div>
          )}

          {/* Floating Zoom Slider */}
          {currentImage && (
            <div className="absolute bottom-3 left-1/2 transform -translate-x-1/2 bg-gray-900/90 backdrop-blur-sm border border-gray-700/50 rounded-md px-3 py-1.5 shadow-lg shadow-black/20">
              <div className="flex items-center gap-2.5 min-w-[180px]">
                <span className="text-xs text-gray-500 whitespace-nowrap">Zoom</span>
                <Slider
                  value={[viewport.scale]}
                  onValueChange={handleZoomChange}
                  min={0.1}
                  max={5}
                  step={0.1}
                  className="flex-1"
                />
                <span className="text-xs text-gray-500 font-mono w-8 text-right">
                  {Math.round(viewport.scale * 100)}%
                </span>
              </div>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  )
}