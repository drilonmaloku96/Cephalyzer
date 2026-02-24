import { useRef, useCallback, useEffect, useState } from 'react'
import { useCephalometricStore } from '@/stores/cephalometric'
import { Point } from '@/types/cephalometric'

interface CanvasOverlayProps {
  width: number
  height: number
  className?: string
}

interface ClickRipple {
  x: number
  y: number
  timestamp: number
  id: number
}

export function CanvasOverlay({ width, height, className }: CanvasOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [clickRipples, setClickRipples] = useState<ClickRipple[]>([])
  
  const {
    currentImage,
    points,
    lines,
    angles,
    pointsVisible,
    linesVisible,
    isPlacingPoint,
    viewport,
    addPoint,
    updatePoint,
    selectedPointId,
    setSelectedPoint,
    getPointsForCurrentImage,
    referenceScale
  } = useCephalometricStore()

  const getCanvasCoordinates = useCallback((clientX: number, clientY: number) => {
    const canvas = canvasRef.current
    if (!canvas) return { x: 0, y: 0 }
    
    const rect = canvas.getBoundingClientRect()
    const x = (clientX - rect.left - viewport.translateX) / viewport.scale
    const y = (clientY - rect.top - viewport.translateY) / viewport.scale
    
    return { x, y }
  }, [viewport])

  const handleCanvasClick = useCallback((e: React.MouseEvent) => {
    if (!currentImage || !isPlacingPoint) return

    const coords = getCanvasCoordinates(e.clientX, e.clientY)

    // Add click ripple animation - use canvas-relative coordinates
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

      // Remove ripple after animation completes (600ms)
      setTimeout(() => {
        setClickRipples(prev => prev.filter(r => r.id !== ripple.id))
      }, 600)
    }

    // Check if we're placing a reference point
    const currentImagePoints = getPointsForCurrentImage()
    const referencePoints = currentImagePoints.filter(p => p.type === 'reference')

    const pointType = referencePoints.length < 2 ? 'reference' : 'standard'

    const newPoint: Omit<Point, 'id'> = {
      name: `Point ${currentImagePoints.length + 1}`,
      x: coords.x,
      y: coords.y,
      type: pointType,
      visible: true,
      imageId: currentImage.id
    }

    addPoint(newPoint)
  }, [currentImage, isPlacingPoint, getCanvasCoordinates, addPoint, getPointsForCurrentImage])

  const handlePointClick = useCallback((pointId: string, e: React.MouseEvent) => {
    e.stopPropagation()
    setSelectedPoint(pointId)
  }, [setSelectedPoint])

  const drawCanvas = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    
    // Clear canvas
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    
    if (!currentImage || (!pointsVisible && !linesVisible)) return
    
    // Set up canvas transform
    ctx.save()
    ctx.scale(viewport.scale, viewport.scale)
    ctx.translate(viewport.translateX / viewport.scale, viewport.translateY / viewport.scale)
    
    const currentImagePoints = getPointsForCurrentImage()
    
    // Draw lines first (behind points) - controlled by linesVisible
    if (linesVisible) lines.forEach(line => {
      if (!line.visible) return
      
      const point1 = currentImagePoints.find(p => p.id === line.pointIds[0])
      const point2 = currentImagePoints.find(p => p.id === line.pointIds[1])
      
      if (point1 && point2) {
        ctx.strokeStyle = line.color || 'rgba(255, 255, 255, 0.55)'
        ctx.lineWidth = 1.2 / viewport.scale
        ctx.setLineDash([])
        
        // Extend line beyond points
        const dx = point2.x - point1.x
        const dy = point2.y - point1.y
        const length = Math.sqrt(dx * dx + dy * dy)
        const extendFactor = 1000 // Extend line by this much
        
        const startX = point1.x - (dx / length) * extendFactor
        const startY = point1.y - (dy / length) * extendFactor
        const endX = point2.x + (dx / length) * extendFactor
        const endY = point2.y + (dy / length) * extendFactor
        
        ctx.beginPath()
        ctx.moveTo(startX, startY)
        ctx.lineTo(endX, endY)
        ctx.stroke()
      }
    })
    
    // Draw soft tissue bezier curve
    const softTissuePoints = currentImagePoints.filter(p => p.type === 'soft_tissue')
    if (softTissuePoints.length > 2) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)'
      ctx.lineWidth = 1.5 / viewport.scale
      ctx.setLineDash([])
      
      ctx.beginPath()
      ctx.moveTo(softTissuePoints[0].x, softTissuePoints[0].y)
      
      for (let i = 1; i < softTissuePoints.length - 1; i++) {
        const current = softTissuePoints[i]
        const next = softTissuePoints[i + 1]
        const controlX = (current.x + next.x) / 2
        const controlY = (current.y + next.y) / 2
        
        ctx.quadraticCurveTo(current.x, current.y, controlX, controlY)
      }
      
      const last = softTissuePoints[softTissuePoints.length - 1]
      ctx.lineTo(last.x, last.y)
      ctx.stroke()
    }
    
    // Draw points - controlled by pointsVisible
    if (pointsVisible) currentImagePoints.forEach(point => {
      if (!point.visible) return
      
      const isSelected = point.id === selectedPointId
      const radius = (isSelected ? 8 : 6) / viewport.scale
      
      // Point color based on type
      let fillColor = '#9ca3af' // standard - grey
      if (point.type === 'reference') fillColor = '#f87171' // soft red
      else if (point.type === 'intersection') fillColor = '#fbbf24' // soft amber
      else if (point.type === 'soft_tissue') fillColor = '#d1d5db' // light grey
      
      // Draw point
      ctx.fillStyle = fillColor
      ctx.strokeStyle = isSelected ? '#ffffff' : '#000000'
      ctx.lineWidth = (isSelected ? 3 : 2) / viewport.scale
      
      ctx.beginPath()
      ctx.arc(point.x, point.y, radius, 0, 2 * Math.PI)
      ctx.fill()
      ctx.stroke()
      
      // Draw label
      ctx.fillStyle = '#000000'
      ctx.font = `${12 / viewport.scale}px Arial`
      ctx.textAlign = 'center'
      ctx.fillText(point.name, point.x, point.y - radius - 5 / viewport.scale)
    })
    
    // Draw angle arcs - controlled by linesVisible
    if (linesVisible) angles.forEach(angle => {
      if (!angle.visible || !angle.pointIds || angle.type !== 'three_point') return
      
      const [p1Id, p2Id, p3Id] = angle.pointIds
      const p1 = currentImagePoints.find(p => p.id === p1Id)
      const p2 = currentImagePoints.find(p => p.id === p2Id)
      const p3 = currentImagePoints.find(p => p.id === p3Id)
      
      if (p1 && p2 && p3) {
        const angle1 = Math.atan2(p1.y - p2.y, p1.x - p2.x)
        const angle2 = Math.atan2(p3.y - p2.y, p3.x - p2.x)
        const radius = 30 / viewport.scale
        
        ctx.strokeStyle = '#8b5cf6'
        ctx.lineWidth = 2 / viewport.scale
        ctx.setLineDash([5 / viewport.scale, 5 / viewport.scale])
        
        ctx.beginPath()
        ctx.arc(p2.x, p2.y, radius, angle1, angle2)
        ctx.stroke()
        
        // Draw angle value
        if (angle.value) {
          const midAngle = (angle1 + angle2) / 2
          const textX = p2.x + Math.cos(midAngle) * (radius + 10 / viewport.scale)
          const textY = p2.y + Math.sin(midAngle) * (radius + 10 / viewport.scale)
          
          ctx.fillStyle = '#8b5cf6'
          ctx.font = `${10 / viewport.scale}px Arial`
          ctx.textAlign = 'center'
          ctx.fillText(`${angle.value.toFixed(1)}°`, textX, textY)
        }
      }
    })
    
    // Draw reference scale if available
    if (referenceScale) {
      const p1 = currentImagePoints.find(p => p.id === referenceScale.pointIds[0])
      const p2 = currentImagePoints.find(p => p.id === referenceScale.pointIds[1])
      
      if (p1 && p2) {
        ctx.strokeStyle = '#dc2626'
        ctx.lineWidth = 3 / viewport.scale
        ctx.setLineDash([])
        
        ctx.beginPath()
        ctx.moveTo(p1.x, p1.y)
        ctx.lineTo(p2.x, p2.y)
        ctx.stroke()
        
        // Draw scale label
        const midX = (p1.x + p2.x) / 2
        const midY = (p1.y + p2.y) / 2
        
        ctx.fillStyle = '#dc2626'
        ctx.font = `${12 / viewport.scale}px Arial`
        ctx.textAlign = 'center'
        ctx.fillText(`${referenceScale.realWorldDistance}mm`, midX, midY - 10 / viewport.scale)
      }
    }
    
    ctx.restore()
  }, [
    currentImage,
    pointsVisible,
    linesVisible,
    viewport,
    getPointsForCurrentImage,
    lines,
    angles,
    selectedPointId,
    referenceScale
  ])

  useEffect(() => {
    drawCanvas()
  }, [drawCanvas])

  return (
    <div style={{ position: 'relative', width, height }}>
      <canvas
        ref={canvasRef}
        width={width}
        height={height}
        className={className}
        onClick={handleCanvasClick}
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          cursor: isPlacingPoint ? 'crosshair' : 'default'
        }}
      />
      {/* Click ripple animations */}
      {clickRipples.map(ripple => (
        <div
          key={ripple.id}
          className="pointer-events-none absolute"
          style={{
            left: ripple.x,
            top: ripple.y,
            width: '0px',
            height: '0px'
          }}
        >
          {/* Outer ripple - bright cyan */}
          <div
            className="absolute rounded-full border-4 border-cyan-400"
            style={{
              left: '-20px',
              top: '-20px',
              width: '40px',
              height: '40px',
              animation: 'ripple-outer 800ms ease-out forwards',
              boxShadow: '0 0 20px rgba(34, 211, 238, 0.6)'
            }}
          />
          {/* Inner ripple - bright yellow */}
          <div
            className="absolute rounded-full bg-yellow-400 border-2 border-yellow-300"
            style={{
              left: '-10px',
              top: '-10px',
              width: '20px',
              height: '20px',
              animation: 'ripple-inner 800ms ease-out forwards',
              boxShadow: '0 0 15px rgba(250, 204, 21, 0.8)'
            }}
          />
        </div>
      ))}
    </div>
  )
}