import { useEffect, useRef, useState, useCallback } from 'react'

interface ComparisonAnatomicalCanvasProps {
  ceph1Points: any[]
  ceph2Points: any[]
  ceph1Overlays?: {
    svgContent: string
    sPoint: { x: number; y: number } | null
  }
  ceph2Overlays?: {
    svgContent: string
    sPoint: { x: number; y: number } | null
  }
  width: number
  height: number
  ceph1Visible?: boolean
  ceph2Visible?: boolean
  zoomLevel?: number
}

interface Viewport {
  scale: number
  translateX: number
  translateY: number
}

export function ComparisonAnatomicalCanvas({
  ceph1Points,
  ceph2Points,
  ceph1Overlays,
  ceph2Overlays,
  width,
  height,
  ceph1Visible = true,
  ceph2Visible = true,
  zoomLevel = 100
}: ComparisonAnatomicalCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const [isLoaded, setIsLoaded] = useState(false)
  const [viewport, setViewport] = useState<Viewport>({ scale: 1, translateX: 0, translateY: 0 })
  const [isDragging, setIsDragging] = useState(false)
  const [lastMousePos, setLastMousePos] = useState({ x: 0, y: 0 })

  // Mouse event handlers for pan/zoom
  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    setIsDragging(true)
    setLastMousePos({ x: e.clientX, y: e.clientY })
  }, [])

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (!isDragging) return

    const deltaX = e.clientX - lastMousePos.x
    const deltaY = e.clientY - lastMousePos.y

    setViewport(prev => ({
      ...prev,
      translateX: prev.translateX + deltaX,
      translateY: prev.translateY + deltaY
    }))

    setLastMousePos({ x: e.clientX, y: e.clientY })
  }, [isDragging, lastMousePos])

  const handleMouseUp = useCallback(() => {
    setIsDragging(false)
  }, [])

  const handleWheel = useCallback((e: React.WheelEvent) => {
    e.preventDefault()
    
    const delta = e.deltaY > 0 ? 0.9 : 1.1
    const newScale = Math.min(Math.max(viewport.scale * delta, 0.1), 5)

    // Since we use a center-based zoom transform (translate to center, scale, translate back),
    // the zoom should naturally center around the canvas center where S-points are aligned.
    // We don't need to adjust translateX/Y for this type of zoom.
    setViewport({
      scale: newScale,
      translateX: viewport.translateX,
      translateY: viewport.translateY
    })
  }, [viewport])

  // Function to parse SVG path data and convert to canvas paths
  const parseSVGPath = (pathData: string): Path2D => {
    return new Path2D(pathData)
  }

  // Function to render soft tissue bezier curve
  const renderSoftTissue = (
    ctx: CanvasRenderingContext2D,
    points: any[],
    color: string,
    imageSize: { width: number; height: number }
  ) => {
    // Use the EXACT same filtering as the main canvas - no extra conditions
    const softTissuePoints = points.filter(p => p.type === 'soft_tissue')
    
    // Use the EXACT same condition as main canvas
    if (softTissuePoints.length <= 2) return
    
    console.log('Soft tissue points found:', softTissuePoints.length, softTissuePoints.map(p => ({ name: p.name, x: p.x, y: p.y })))

    ctx.save()
    
    // Use EXACTLY the same transformation logic as anatomical overlays
    const imageAspect = imageSize.width / imageSize.height
    const canvasAspect = width / height
    
    let contentScale, contentWidth, contentHeight, contentOffsetX, contentOffsetY
    
    if (imageAspect > canvasAspect) {
      // Image is wider than canvas - fit by width
      contentScale = width / imageSize.width
      contentWidth = width
      contentHeight = imageSize.height * contentScale
      contentOffsetX = 0
      contentOffsetY = (height - contentHeight) / 2
    } else {
      // Image is taller than canvas - fit by height
      contentScale = height / imageSize.height
      contentWidth = imageSize.width * contentScale
      contentHeight = height
      contentOffsetX = (width - contentWidth) / 2
      contentOffsetY = 0
    }
    
    // Calculate where the S-point should appear (canvas center)
    const canvasCenterX = width / 2
    const canvasCenterY = height / 2
    
    // Find S-point from the points data for proper alignment
    const sPoint = points.find(p => p.name === 'S')
    let sPointX = canvasCenterX // Default if no S-point
    let sPointY = canvasCenterY // Default if no S-point
    
    if (sPoint && sPoint.x >= 0 && sPoint.y >= 0) {
      // Calculate where the S-point currently appears in the base scaled content
      sPointX = contentOffsetX + (sPoint.x * contentScale)
      sPointY = contentOffsetY + (sPoint.y * contentScale)
    }
    
    // Calculate the offset needed to move S-point to canvas center
    const sPointOffsetX = canvasCenterX - sPointX
    const sPointOffsetY = canvasCenterY - sPointY
    
    // Apply transforms EXACTLY like anatomical overlays
    ctx.translate(canvasCenterX, canvasCenterY) // Move origin to canvas center
    ctx.translate(viewport.translateX, viewport.translateY) // Apply user pan
    ctx.scale(viewport.scale, viewport.scale) // Apply user zoom around center
    ctx.translate(-canvasCenterX, -canvasCenterY) // Move origin back
    
    // Now position the content so its S-point appears at canvas center
    ctx.translate(contentOffsetX + sPointOffsetX, contentOffsetY + sPointOffsetY)
    ctx.scale(contentScale, contentScale)

    // Create an imageToCanvas function that works in the transformed coordinate space
    const imageToCanvas = (imageX: number, imageY: number) => {
      // Since we've already applied the transforms, just return the coordinates
      return { x: imageX, y: imageY }
    }

    // Set stroke style - EXACT same as main canvas
    ctx.strokeStyle = color
    ctx.lineWidth = 3 / viewport.scale
    ctx.setLineDash([])
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    
    // Use the EXACT same bezier curve algorithm as the main ImageCanvas
    const firstPoint = imageToCanvas(softTissuePoints[0].x, softTissuePoints[0].y)
    ctx.beginPath()
    ctx.moveTo(firstPoint.x, firstPoint.y)
    
    // EXACT same loop structure as main canvas
    for (let i = 1; i < softTissuePoints.length - 1; i++) {
      const current = imageToCanvas(softTissuePoints[i].x, softTissuePoints[i].y)
      const next = imageToCanvas(softTissuePoints[i + 1].x, softTissuePoints[i + 1].y)
      const controlX = (current.x + next.x) / 2
      const controlY = (current.y + next.y) / 2
      
      ctx.quadraticCurveTo(current.x, current.y, controlX, controlY)
    }
    
    // EXACT same ending as main canvas
    const lastPoint = imageToCanvas(softTissuePoints[softTissuePoints.length - 1].x, softTissuePoints[softTissuePoints.length - 1].y)
    ctx.lineTo(lastPoint.x, lastPoint.y)
    ctx.stroke()
    
    ctx.restore()
  }

  // Function to render SVG overlays with color tinting
  const renderOverlays = (
    ctx: CanvasRenderingContext2D,
    overlays: any,
    color: string,
    imageSize: { width: number; height: number }
  ) => {
    if (!overlays?.svgContent) return

    try {
      // Parse SVG content
      const parser = new DOMParser()
      const svgDoc = parser.parseFromString(overlays.svgContent, 'image/svg+xml')
      const paths = svgDoc.querySelectorAll('path')

      ctx.save()
      
      // Calculate base scaling factor to fit content to canvas while preserving aspect ratio
      const imageAspect = imageSize.width / imageSize.height
      const canvasAspect = width / height
      
      let contentScale, contentWidth, contentHeight, contentOffsetX, contentOffsetY
      
      if (imageAspect > canvasAspect) {
        // Image is wider than canvas - fit by width
        contentScale = width / imageSize.width
        contentWidth = width
        contentHeight = imageSize.height * contentScale
        contentOffsetX = 0
        contentOffsetY = (height - contentHeight) / 2
      } else {
        // Image is taller than canvas - fit by height
        contentScale = height / imageSize.height
        contentWidth = imageSize.width * contentScale
        contentHeight = height
        contentOffsetX = (width - contentWidth) / 2
        contentOffsetY = 0
      }
      
      console.log('Aspect ratio calculation:', {
        imageSize,
        canvasSize: { width, height },
        imageAspect,
        canvasAspect,
        contentScale,
        contentDimensions: { contentWidth, contentHeight },
        contentOffset: { contentOffsetX, contentOffsetY }
      })
      
      // Calculate where the S-point should appear (canvas center)
      const canvasCenterX = width / 2
      const canvasCenterY = height / 2
      
      // Calculate where the S-point currently appears in the base scaled content
      let sPointX = canvasCenterX // Default if no S-point
      let sPointY = canvasCenterY // Default if no S-point
      
      if (overlays.sPoint) {
        sPointX = contentOffsetX + (overlays.sPoint.x * contentScale)
        sPointY = contentOffsetY + (overlays.sPoint.y * contentScale)
      }
      
      // Calculate the offset needed to move S-point to canvas center
      const sPointOffsetX = canvasCenterX - sPointX
      const sPointOffsetY = canvasCenterY - sPointY
      
      // Apply transforms: First translate to position the content so S-point is at center,
      // then apply user viewport transforms (pan/zoom) around that center point
      ctx.translate(canvasCenterX, canvasCenterY) // Move origin to canvas center
      ctx.translate(viewport.translateX, viewport.translateY) // Apply user pan
      ctx.scale(viewport.scale, viewport.scale) // Apply user zoom around center
      ctx.translate(-canvasCenterX, -canvasCenterY) // Move origin back
      
      // Now position the content so its S-point appears at canvas center
      ctx.translate(contentOffsetX + sPointOffsetX, contentOffsetY + sPointOffsetY)
      // Apply uniform scaling to preserve proper proportions
      ctx.scale(contentScale, contentScale)

      paths.forEach((pathElement) => {
        const pathData = pathElement.getAttribute('d')
        if (!pathData) return

        const path2D = parseSVGPath(pathData)
        
        // Set stroke style
        ctx.strokeStyle = color
        ctx.lineWidth = 3 / viewport.scale // Line width only affected by user zoom
        ctx.setLineDash([8 / viewport.scale, 4 / viewport.scale])
        ctx.lineCap = 'round'
        ctx.lineJoin = 'round'
        
        // Draw the path
        ctx.stroke(path2D)
      })

      ctx.restore()
    } catch (error) {
      console.error('Error rendering overlay:', error)
    }
  }

  // Main rendering function
  const renderCanvas = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    // Clear canvas with dark background
    ctx.fillStyle = '#1f2937'
    ctx.fillRect(0, 0, width, height)

    console.log('Rendering comparison canvas with overlays:', {
      ceph1Overlays: !!ceph1Overlays,
      ceph2Overlays: !!ceph2Overlays,
      ceph1SPoint: ceph1Overlays?.sPoint,
      ceph2SPoint: ceph2Overlays?.sPoint,
      viewport
    })

    // Extract image dimensions from the first available ceph file or use defaults
    const getImageSize = (overlays: any) => {
      // Try to extract from SVG viewBox
      if (overlays?.svgContent) {
        const viewBoxMatch = overlays.svgContent.match(/viewBox="0 0 (\d+) (\d+)"/)
        if (viewBoxMatch) {
          return { width: parseInt(viewBoxMatch[1]), height: parseInt(viewBoxMatch[2]) }
        }
      }
      return { width: 800, height: 600 } // Default fallback
    }

    // Use the first available image size for consistent scaling
    const imageSize = ceph1Overlays ? getImageSize(ceph1Overlays) : 
                     ceph2Overlays ? getImageSize(ceph2Overlays) : 
                     { width: 800, height: 600 }

    console.log('Using image size for scaling:', imageSize)

    // Render first ceph file overlays in red (if visible)
    if (ceph1Overlays && ceph1Visible) {
      renderOverlays(ctx, ceph1Overlays, '#ef4444', imageSize)
    }

    // Render second ceph file overlays in blue (if visible)
    if (ceph2Overlays && ceph2Visible) {
      renderOverlays(ctx, ceph2Overlays, '#3b82f6', imageSize)
    }

    // Render soft tissue lines for both ceph files
    if (ceph1Points && ceph1Visible) {
      renderSoftTissue(ctx, ceph1Points, '#ef4444', imageSize)
    }

    if (ceph2Points && ceph2Visible) {
      renderSoftTissue(ctx, ceph2Points, '#3b82f6', imageSize)
    }

    // S-point is used for alignment but not displayed to the user

    setIsLoaded(true)
  }, [ceph1Overlays, ceph2Overlays, ceph1Points, ceph2Points, ceph1Visible, ceph2Visible, viewport, width, height, zoomLevel])

  // Add event listeners
  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    // Prevent default wheel behavior
    const preventWheel = (e: WheelEvent) => e.preventDefault()
    container.addEventListener('wheel', preventWheel, { passive: false })

    return () => {
      container.removeEventListener('wheel', preventWheel)
    }
  }, [])

  // Re-render when viewport changes
  useEffect(() => {
    renderCanvas()
  }, [renderCanvas])

  // Update viewport when zoom level changes
  useEffect(() => {
    setViewport(prev => ({ ...prev, scale: zoomLevel / 100 }))
  }, [zoomLevel])

  // Reset viewport when new data is loaded
  useEffect(() => {
    setViewport({ scale: zoomLevel / 100, translateX: 0, translateY: 0 })
  }, [ceph1Overlays, ceph2Overlays, zoomLevel])

  return (
    <div 
      ref={containerRef}
      className="relative w-full h-full bg-gray-800 rounded-lg overflow-hidden cursor-grab"
      style={{ cursor: isDragging ? 'grabbing' : 'grab' }}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
      onWheel={handleWheel}
    >
      <canvas
        id="comparison-canvas"
        ref={canvasRef}
        width={width}
        height={height}
        className="w-full h-full"
      />
      
      {/* Controls Overlay */}
      <div className="absolute top-4 left-4 bg-black/50 rounded-lg p-3 text-white text-sm">
        <div className="space-y-1">
          <div>Zoom: {(viewport.scale * 100).toFixed(0)}%</div>
          <div className="text-xs text-gray-300">
            Scroll to zoom, drag to pan
          </div>
        </div>
      </div>

      {/* Legend */}
      <div className="absolute top-4 right-4 bg-black/50 rounded-lg p-3 text-white text-sm">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <div className="w-4 h-1 bg-red-500"></div>
            <span>Ceph File 1</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-4 h-1 bg-blue-500"></div>
            <span>Ceph File 2</span>
          </div>
          <div className="text-xs text-gray-300 mt-2">
            Shows anatomical overlays & soft tissue lines
          </div>
        </div>
      </div>
      
      {!isLoaded && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="text-white text-sm">Loading comparison...</div>
        </div>
      )}
      
      {isLoaded && !ceph1Overlays && !ceph2Overlays && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="text-gray-400 text-sm text-center">
            <p>No anatomical overlays found in the uploaded .ceph files.</p>
            <p className="text-xs mt-2">Make sure to export .ceph files with anatomical overlays enabled.</p>
          </div>
        </div>
      )}
    </div>
  )
}