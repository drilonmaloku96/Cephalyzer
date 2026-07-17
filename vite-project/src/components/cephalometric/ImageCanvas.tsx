import { useCallback, useRef, useEffect, useState } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Slider } from '@/components/ui/slider'
import { Sun, Contrast, ZoomIn, X, Ruler } from 'lucide-react'
import { useCephalometricStore } from '@/stores/cephalometric'
import { Point, Line, Angle, Distance } from '@/types/cephalometric'
import { MEASUREMENT_GEOMETRY } from '@/lib/measurement-calculations'
import { AnatomicalOverlay } from './AnatomicalOverlay'
import { NameDistanceDialog } from './NameDistanceDialog'

type DragAdjustMode = 'brightness' | 'contrast' | 'zoom' | null

// ── Measurement highlight (image-space geometry of the clicked analysis row) ──

interface HighlightGeometry {
  segments: Array<{ p1: Point; p2: Point }>
  /** Vertex point the angle arc is drawn at (vertex angles only) */
  vertex: Point | null
  perpendicular: { from: Point; foot: { x: number; y: number } } | null
  /** Dashed extensions from a segment's near endpoint toward the two lines' crossing point (non-vertex angles) */
  extensions: Array<{ from: Point; to: { x: number; y: number } }>
  /** A reference/plane line (e.g. the occlusal plane) drawn solid between its two defining landmarks */
  referenceLine: { p1: Point; p2: Point } | null
}

const perpendicularFoot = (p: Point, a: Point, b: Point) => {
  const abx = b.x - a.x
  const aby = b.y - a.y
  const len2 = abx * abx + aby * aby
  if (len2 === 0) return null
  const t = ((p.x - a.x) * abx + (p.y - a.y) * aby) / len2
  return { x: a.x + t * abx, y: a.y + t * aby }
}

/**
 * Infinite-line intersection of segment a1→a2 with b1→b2. `s`/`u` are the
 * crossing's parameter along each line (0 at the first point, 1 at the
 * second) — outside [0,1] means the crossing lies beyond that segment.
 * Returns null for (near-)parallel lines, which have no finite crossing.
 */
function lineIntersection(a1: Point, a2: Point, b1: Point, b2: Point) {
  const d1x = a2.x - a1.x, d1y = a2.y - a1.y
  const d2x = b2.x - b1.x, d2y = b2.y - b1.y
  const denom = d1x * d2y - d1y * d2x
  if (Math.abs(denom) < 1e-6) return null
  const s = ((b1.x - a1.x) * d2y - (b1.y - a1.y) * d2x) / denom
  const x = a1.x + s * d1x
  const y = a1.y + s * d1y
  const len2b = d2x * d2x + d2y * d2y
  const u = len2b === 0 ? 0 : ((x - b1.x) * d2x + (y - b1.y) * d2y) / len2b
  return { x, y, s, u }
}

/**
 * For two segments whose angle is not already visible at a shared vertex,
 * find how far each needs a dashed extension (from its near endpoint,
 * toward the crossing point) so the formed angle reads visually. A segment
 * already spanning the crossing (s/u within [0,1]) needs no extension.
 */
function computeAngleExtensions(
  segA: { p1: Point; p2: Point },
  segB: { p1: Point; p2: Point }
): HighlightGeometry['extensions'] {
  const hit = lineIntersection(segA.p1, segA.p2, segB.p1, segB.p2)
  if (!hit) return []
  const to = { x: hit.x, y: hit.y }
  const extensions: HighlightGeometry['extensions'] = []
  if (hit.s > 1) extensions.push({ from: segA.p2, to })
  else if (hit.s < 0) extensions.push({ from: segA.p1, to })
  if (hit.u > 1) extensions.push({ from: segB.p2, to })
  else if (hit.u < 0) extensions.push({ from: segB.p1, to })
  return extensions
}

/**
 * Dashed extension of segment a→b out to `target`, a point known to lie on the
 * infinite line through a→b (a perpendicular foot or plane projection) —
 * returned only when `target` falls outside the [a,b] segment. Feeds into the
 * same `extensions` array/draw path as the angle extensions above.
 */
function computeReachExtension(
  a: Point,
  b: Point,
  target: { x: number; y: number }
): HighlightGeometry['extensions'][number] | null {
  const abx = b.x - a.x, aby = b.y - a.y
  const len2 = abx * abx + aby * aby
  if (len2 === 0) return null
  const t = ((target.x - a.x) * abx + (target.y - a.y) * aby) / len2
  if (t > 1) return { from: b, to: { x: target.x, y: target.y } }
  if (t < 0) return { from: a, to: { x: target.x, y: target.y } }
  return null
}

/**
 * Clips segment from→to to the image rectangle [0,w]×[0,h] (Liang-Barsky),
 * assuming `from` is inside (a placed landmark always is). Used so a dashed
 * angle extension stops at the X-ray border instead of running into empty
 * canvas when the lines' crossing point falls outside the picture.
 */
function clipToImageBounds(from: { x: number; y: number }, to: { x: number; y: number }, w: number, h: number) {
  const dx = to.x - from.x
  const dy = to.y - from.y
  let t0 = 0
  let t1 = 1
  const clip = (p: number, q: number) => {
    if (p === 0) return q >= 0
    const r = q / p
    if (p < 0) {
      if (r > t1) return false
      if (r > t0) t0 = r
    } else {
      if (r < t0) return false
      if (r < t1) t1 = r
    }
    return true
  }
  if (clip(-dx, from.x) && clip(dx, w - from.x) && clip(-dy, from.y) && clip(dy, h - from.y)) {
    return { x: from.x + t1 * dx, y: from.y + t1 * dy }
  }
  return to
}

/**
 * Resolves a measurement name to its placed defining geometry: standard
 * measurements via the engine's MEASUREMENT_GEOMETRY landmark map, custom
 * angles/distances via their stored line/point ids. Missing or unplaced
 * points simply drop out, so a partial construction still highlights.
 */
function resolveMeasurementHighlight(
  name: string,
  points: Point[],
  lines: Line[],
  angles: Angle[],
  distances: Distance[]
): HighlightGeometry | null {
  const placedByName = (pointName: string) =>
    points.find(pt => pt.name === pointName && pt.x >= 0 && pt.y >= 0) ?? null
  const placedById = (id: string) =>
    points.find(pt => pt.id === id && pt.x >= 0 && pt.y >= 0) ?? null

  const geometry = MEASUREMENT_GEOMETRY[name]
  if (geometry) {
    const segments: HighlightGeometry['segments'] = []
    geometry.segments.forEach(([name1, name2]) => {
      const p1 = placedByName(name1)
      const p2 = placedByName(name2)
      if (p1 && p2) segments.push({ p1, p2 })
    })

    let perpendicular: HighlightGeometry['perpendicular'] = null
    let perpendicularExtension: HighlightGeometry['extensions'][number] | null = null
    if (geometry.perpendicular) {
      const from = placedByName(geometry.perpendicular.from)
      const a = placedByName(geometry.perpendicular.to[0])
      const b = placedByName(geometry.perpendicular.to[1])
      const foot = from && a && b ? perpendicularFoot(from, a, b) : null
      if (from && foot) perpendicular = { from, foot }
      if (a && b && foot) perpendicularExtension = computeReachExtension(a, b, foot)
    }

    let referenceLine: HighlightGeometry['referenceLine'] = null
    const referenceLineExtensions: HighlightGeometry['extensions'] = []
    if (geometry.referenceLine) {
      const p1 = placedByName(geometry.referenceLine.line[0])
      const p2 = placedByName(geometry.referenceLine.line[1])
      if (p1 && p2) {
        referenceLine = { p1, p2 }
        geometry.referenceLine.reach.forEach(reachName => {
          const reachPoint = placedByName(reachName)
          const ext = reachPoint ? computeReachExtension(p1, p2, reachPoint) : null
          if (ext) referenceLineExtensions.push(ext)
        })
      }
    }

    if (segments.length === 0 && !perpendicular && !referenceLine) return null
    const vertex = geometry.vertex ? placedByName(geometry.vertex) : null
    const angleExtensions =
      !vertex && !perpendicular && segments.length === 2
        ? computeAngleExtensions(segments[0], segments[1])
        : []
    const extensions = [
      ...angleExtensions,
      ...(perpendicularExtension ? [perpendicularExtension] : []),
      ...referenceLineExtensions
    ]
    return { segments, vertex, perpendicular, extensions, referenceLine }
  }

  // Custom angle between two user lines
  const angle = angles.find(a => a.isCustom && a.name === name)
  if (angle) {
    const segments: HighlightGeometry['segments'] = []
    if (angle.type === 'line_line' && angle.lineIds) {
      angle.lineIds.forEach(lineId => {
        const line = lines.find(l => l.id === lineId)
        const p1 = line ? placedById(line.pointIds[0]) : null
        const p2 = line ? placedById(line.pointIds[1]) : null
        if (p1 && p2) segments.push({ p1, p2 })
      })
      const extensions = segments.length === 2 ? computeAngleExtensions(segments[0], segments[1]) : []
      return segments.length ? { segments, vertex: null, perpendicular: null, extensions, referenceLine: null } : null
    } else if (angle.type === 'three_point' && angle.pointIds) {
      const [aId, vertexId, bId] = angle.pointIds
      const pA = placedById(aId), pV = placedById(vertexId), pB = placedById(bId)
      if (pA && pV) segments.push({ p1: pV, p2: pA })
      if (pB && pV) segments.push({ p1: pV, p2: pB })
      const vertex = placedById(vertexId)
      return segments.length ? { segments, vertex, perpendicular: null, extensions: [], referenceLine: null } : null
    }
    return segments.length ? { segments, vertex: null, perpendicular: null, extensions: [], referenceLine: null } : null
  }

  // Custom distance (point–point or point–line)
  const distance = distances.find(d => d.isCustom && d.name === name)
  if (distance) {
    if (distance.type === 'point_point' && distance.pointIds) {
      const p1 = placedById(distance.pointIds[0])
      const p2 = placedById(distance.pointIds[1])
      if (p1 && p2) return { segments: [{ p1, p2 }], vertex: null, perpendicular: null, extensions: [], referenceLine: null }
    } else if (distance.type === 'point_line' && distance.pointId && distance.lineId) {
      const from = placedById(distance.pointId)
      const line = lines.find(l => l.id === distance.lineId)
      const a = line ? placedById(line.pointIds[0]) : null
      const b = line ? placedById(line.pointIds[1]) : null
      const foot = from && a && b ? perpendicularFoot(from, a, b) : null
      if (from && foot && a && b) {
        return { segments: [{ p1: a, p2: b }], vertex: null, perpendicular: { from, foot }, extensions: [], referenceLine: null }
      }
    }
  }
  return null
}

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

  // Freehand measure tool: endpoint being dragged + rubber-band mouse position (image coords)
  const [draggingFreehandPointId, setDraggingFreehandPointId] = useState<string | null>(null)
  const [measureMouse, setMeasureMouse] = useState<{ x: number; y: number } | null>(null)
  const wasDraggingEndpointRef = useRef(false)
  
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
    distances,
    highlightedMeasurement,
    setHighlightedMeasurement,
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
    scrollWheelZoom,
    measureToolActive,
    pendingFreehandStart,
    setPendingFreehandStart,
    setNamingFreehandDistanceId,
    addFreehandMeasurement,
    calculateDistanceMeasurement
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

  /**
   * The container→image mapping (object-contain letterboxing, then pan, then
   * zoom — matching the CSS transform order on the <img>). Shared by
   * click-coordinate conversion and freehand endpoint hit-testing.
   */
  const getImageTransform = useCallback(() => {
    const container = containerRef.current
    if (!container || !currentImage) return null

    const rect = container.getBoundingClientRect()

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

    return { rect, imageWidth, imageHeight, scaledWidth, scaledHeight, scaledOffsetX, scaledOffsetY }
  }, [currentImage, viewport, actualImageDimensions])

  const getCanvasCoordinates = useCallback((clientX: number, clientY: number) => {
    const t = getImageTransform()
    if (!t) return { x: 0, y: 0 }

    // Get coordinates relative to the container
    const containerX = clientX - t.rect.left
    const containerY = clientY - t.rect.top

    // Convert to normalized coordinates (0-1), then to image pixel coordinates
    const x = ((containerX - t.scaledOffsetX) / t.scaledWidth) * t.imageWidth
    const y = ((containerY - t.scaledOffsetY) / t.scaledHeight) * t.imageHeight

    return { x, y }
  }, [getImageTransform])

  /** Nearest visible freehand endpoint within grab radius of the cursor, or null */
  const hitTestFreehandEndpoint = useCallback((clientX: number, clientY: number) => {
    const t = getImageTransform()
    if (!t) return null

    const mouseX = clientX - t.rect.left
    const mouseY = clientY - t.rect.top

    const grabbablePointIds = new Set<string>()
    distances.forEach(d => {
      if (d.isFreehand && d.visible && d.pointIds) {
        grabbablePointIds.add(d.pointIds[0])
        grabbablePointIds.add(d.pointIds[1])
      }
    })
    if (grabbablePointIds.size === 0) return null

    const GRAB_RADIUS = 10
    let best: { id: string; dist: number } | null = null
    getPointsForCurrentImage().forEach(p => {
      if (p.type !== 'freehand' || !grabbablePointIds.has(p.id) || p.x < 0 || p.y < 0) return
      const cx = t.scaledOffsetX + (p.x / t.imageWidth) * t.scaledWidth
      const cy = t.scaledOffsetY + (p.y / t.imageHeight) * t.scaledHeight
      const dist = Math.hypot(mouseX - cx, mouseY - cy)
      if (dist <= GRAB_RADIUS && (!best || dist < best.dist)) best = { id: p.id, dist }
    })
    return best ? (best as { id: string; dist: number }).id : null
  }, [getImageTransform, distances, getPointsForCurrentImage])

  const addClickRipple = useCallback((e: React.MouseEvent) => {
    const canvas = canvasRef.current
    if (!canvas) return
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
  }, [])

  const handleCanvasClick = useCallback((e: React.MouseEvent) => {
    // Prevent point placement after a drag adjustment
    if (wasDragAdjustingRef.current) {
      wasDragAdjustingRef.current = false
      return
    }
    // Prevent placement after dragging a freehand endpoint
    if (wasDraggingEndpointRef.current) {
      wasDraggingEndpointRef.current = false
      return
    }
    // Don't place points while in drag adjust mode
    if (dragAdjustMode) return

    // Freehand measure tool: two clicks create a measurement; landmark placement is paused
    if (measureToolActive) {
      if (!currentImage) return
      addClickRipple(e)
      const coords = getCanvasCoordinates(e.clientX, e.clientY)
      if (!pendingFreehandStart) {
        setPendingFreehandStart(coords)
      } else {
        // Ignore near-zero segments (double-click on the same spot)
        if (Math.hypot(coords.x - pendingFreehandStart.x, coords.y - pendingFreehandStart.y) < 2) return
        const distanceId = addFreehandMeasurement(pendingFreehandStart, coords)
        setPendingFreehandStart(null)
        setMeasureMouse(null)
        if (distanceId) setNamingFreehandDistanceId(distanceId)
      }
      return
    }

    if (!currentImage || !isPlacingPoint || !selectedPointId) return

    // Add ripple effect at click location
    addClickRipple(e)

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
  }, [currentImage, isPlacingPoint, selectedPointId, isPlacingSequence, getCanvasCoordinates, updatePoint, setIsPlacingPoint, setSelectedPoint, nextPointInSequence, dragAdjustMode, measureToolActive, pendingFreehandStart, setPendingFreehandStart, addFreehandMeasurement, setNamingFreehandDistanceId, addClickRipple])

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
    } else if (e.button === 0 && currentImage) {
      // Grab a freehand endpoint for repositioning (drag adjust modes take priority above)
      const hitId = hitTestFreehandEndpoint(e.clientX, e.clientY)
      if (hitId) {
        e.preventDefault()
        setDraggingFreehandPointId(hitId)
      }
    }
  }, [dragAdjustMode, currentImage, viewport.scale, hitTestFreehandEndpoint])

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    // Reposition a grabbed freehand endpoint — distance recalculates live
    if (draggingFreehandPointId && currentImage) {
      e.preventDefault()
      const coords = getCanvasCoordinates(e.clientX, e.clientY)
      updatePoint(draggingFreehandPointId, { x: coords.x, y: coords.y })
      const parentDistance = distances.find(
        d => d.isFreehand && d.pointIds?.includes(draggingFreehandPointId)
      )
      if (parentDistance) calculateDistanceMeasurement(parentDistance.id)
      wasDraggingEndpointRef.current = true
      return
    }

    // Rubber-band preview while waiting for the second measure click
    if (measureToolActive && pendingFreehandStart) {
      setMeasureMouse(getCanvasCoordinates(e.clientX, e.clientY))
    }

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
  }, [isPanning, lastPanPoint, viewport, setViewport, isDragAdjusting, dragAdjustMode, dragStartX, dragStartValue, currentImage, updateImageSettings, draggingFreehandPointId, getCanvasCoordinates, updatePoint, distances, calculateDistanceMeasurement, measureToolActive, pendingFreehandStart])

  const handleMouseUp = useCallback((e: React.MouseEvent) => {
    if (e.button === 2) { // Right mouse button
      setIsPanning(false)
    } else if (e.button === 0 && draggingFreehandPointId) {
      setDraggingFreehandPointId(null)
      // Suppress the synthetic click that follows, so it never places a point
      wasDraggingEndpointRef.current = true
    } else if (e.button === 0 && isDragAdjusting) {
      setIsDragAdjusting(false)
      setDragAdjustMode(null) // Auto-deactivate after one drag; point placement resumes
      wasDragAdjustingRef.current = true
    }
  }, [isDragAdjusting, draggingFreehandPointId])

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
    
    // A highlight is explicit user intent — draw it even when layers are hidden.
    // Freehand measurements have their own visibility flag, independent of the layer toggles.
    const visibleFreehandDistances = distances.filter(d => d.isFreehand && d.visible)
    if (
      !pointsVisible && !linesVisible && !softTissueVisible && !highlightedMeasurement &&
      visibleFreehandDistances.length === 0 && !measureToolActive
    ) return
    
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
      if (point.type === 'freehand') {
        return // Freehand endpoints are drawn by the freehand-distance pass below
      } else if (point.type === 'soft_tissue') {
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
    
    // Freehand distance measurements — persistent emerald segments with endpoint
    // handles and a live name + value label (visibility governed per-distance)
    if (visibleFreehandDistances.length > 0 || (measureToolActive && pendingFreehandStart)) {
      const FH_ACCENT = 'rgba(52, 211, 153, 0.95)' // emerald-400 — distinct from white lines & cyan highlight
      const FH_GLOW = 'rgba(52, 211, 153, 0.25)'
      ctx.save()
      ctx.lineCap = 'round'

      const drawFreehandLabel = (label: string, centerX: number, textY: number) => {
        ctx.font = '500 10px Inter, system-ui, sans-serif'
        ctx.textAlign = 'center'
        const tw = ctx.measureText(label).width
        const ph = 4, pv = 2, rr = 3
        const pw = tw + ph * 2, pht = 10 + pv * 2
        const px = centerX - pw / 2, py = textY - 10 - pv + 1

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

        ctx.fillStyle = 'rgba(255, 255, 255, 0.9)'
        ctx.fillText(label, centerX, textY)
      }

      visibleFreehandDistances.forEach(d => {
        if (!d.pointIds) return
        const p1 = currentImagePoints.find(p => p.id === d.pointIds![0])
        const p2 = currentImagePoints.find(p => p.id === d.pointIds![1])
        if (!p1 || !p2 || p1.x < 0 || p1.y < 0 || p2.x < 0 || p2.y < 0) return

        const c1 = imageToCanvas(p1.x, p1.y)
        const c2 = imageToCanvas(p2.x, p2.y)

        // Soft glow underlay, then crisp segment
        ctx.setLineDash([])
        ctx.strokeStyle = FH_GLOW
        ctx.lineWidth = 6
        ctx.beginPath()
        ctx.moveTo(c1.x, c1.y)
        ctx.lineTo(c2.x, c2.y)
        ctx.stroke()
        ctx.strokeStyle = FH_ACCENT
        ctx.lineWidth = 1.8
        ctx.beginPath()
        ctx.moveTo(c1.x, c1.y)
        ctx.lineTo(c2.x, c2.y)
        ctx.stroke()

        // Draggable endpoint handles (enlarged while grabbed)
        ;[{ p: p1, c: c1 }, { p: p2, c: c2 }].forEach(({ p, c }) => {
          const r = draggingFreehandPointId === p.id ? 5 : 3.5
          ctx.fillStyle = 'rgba(0, 0, 0, 0.55)'
          ctx.beginPath()
          ctx.arc(c.x, c.y, r + 1.5, 0, 2 * Math.PI)
          ctx.fill()
          ctx.fillStyle = FH_ACCENT
          ctx.beginPath()
          ctx.arc(c.x, c.y, r, 0, 2 * Math.PI)
          ctx.fill()
        })

        // Live label from current coordinates (updates every drag frame);
        // mm only via the IP1/IP2 scale — uncalibrated shows no number at all
        const pixelLength = Math.hypot(p2.x - p1.x, p2.y - p1.y)
        const label = referenceScale
          ? `${d.name} · ${(pixelLength / referenceScale.scaleFactor).toFixed(1)} mm`
          : d.name
        drawFreehandLabel(label, (c1.x + c2.x) / 2, (c1.y + c2.y) / 2 - 10)
      })

      // First-click marker + dashed rubber band to the cursor
      if (measureToolActive && pendingFreehandStart) {
        const c = imageToCanvas(pendingFreehandStart.x, pendingFreehandStart.y)
        ctx.strokeStyle = FH_ACCENT
        ctx.lineWidth = 1.5
        ctx.setLineDash([])
        ctx.beginPath()
        ctx.arc(c.x, c.y, 5, 0, 2 * Math.PI)
        ctx.stroke()

        if (measureMouse) {
          const m = imageToCanvas(measureMouse.x, measureMouse.y)
          ctx.setLineDash([5, 4])
          ctx.beginPath()
          ctx.moveTo(c.x, c.y)
          ctx.lineTo(m.x, m.y)
          ctx.stroke()
          ctx.setLineDash([])
        }
      }

      ctx.restore()
    }

    // Measurement highlight — the clicked analysis row's defining geometry,
    // drawn last (on top) in an accent color
    if (highlightedMeasurement) {
      const highlight = resolveMeasurementHighlight(
        highlightedMeasurement, currentImagePoints, lines, angles, distances
      )
      if (highlight) {
        const ACCENT = 'rgba(34, 211, 238, 0.95)' // cyan-400
        const GLOW = 'rgba(34, 211, 238, 0.25)'
        ctx.save()
        ctx.lineCap = 'round'

        // Reference/plane line (e.g. the occlusal plane): same glow + crisp
        // treatment as the defining segments, drawn between its own landmarks
        if (highlight.referenceLine) {
          const { p1, p2 } = highlight.referenceLine
          const c1 = imageToCanvas(p1.x, p1.y)
          const c2 = imageToCanvas(p2.x, p2.y)
          ctx.setLineDash([])
          ctx.strokeStyle = GLOW
          ctx.lineWidth = 7
          ctx.beginPath()
          ctx.moveTo(c1.x, c1.y)
          ctx.lineTo(c2.x, c2.y)
          ctx.stroke()
          ctx.strokeStyle = ACCENT
          ctx.lineWidth = 2.2
          ctx.beginPath()
          ctx.moveTo(c1.x, c1.y)
          ctx.lineTo(c2.x, c2.y)
          ctx.stroke()
        }

        // Defining segments: soft glow underlay, then a crisp line
        highlight.segments.forEach(({ p1, p2 }) => {
          const c1 = imageToCanvas(p1.x, p1.y)
          const c2 = imageToCanvas(p2.x, p2.y)
          ctx.setLineDash([])
          ctx.strokeStyle = GLOW
          ctx.lineWidth = 7
          ctx.beginPath()
          ctx.moveTo(c1.x, c1.y)
          ctx.lineTo(c2.x, c2.y)
          ctx.stroke()
          ctx.strokeStyle = ACCENT
          ctx.lineWidth = 2.2
          ctx.beginPath()
          ctx.moveTo(c1.x, c1.y)
          ctx.lineTo(c2.x, c2.y)
          ctx.stroke()
        })

        // Non-vertex angle extensions: dashed rays from each segment's near
        // endpoint toward the two lines' crossing point, clipped to the image
        highlight.extensions.forEach(({ from, to }) => {
          const clipped = clipToImageBounds(from, to, imageWidth, imageHeight)
          const c1 = imageToCanvas(from.x, from.y)
          const c2 = imageToCanvas(clipped.x, clipped.y)
          ctx.strokeStyle = ACCENT
          ctx.lineWidth = 1.5
          ctx.setLineDash([5, 4])
          ctx.beginPath()
          ctx.moveTo(c1.x, c1.y)
          ctx.lineTo(c2.x, c2.y)
          ctx.stroke()
          ctx.setLineDash([])
        })

        // Perpendicular drop (dashed) with a square marker at its foot
        if (highlight.perpendicular) {
          const from = imageToCanvas(highlight.perpendicular.from.x, highlight.perpendicular.from.y)
          const foot = imageToCanvas(highlight.perpendicular.foot.x, highlight.perpendicular.foot.y)
          ctx.strokeStyle = ACCENT
          ctx.lineWidth = 1.5
          ctx.setLineDash([5, 4])
          ctx.beginPath()
          ctx.moveTo(from.x, from.y)
          ctx.lineTo(foot.x, foot.y)
          ctx.stroke()
          ctx.setLineDash([])
          ctx.fillStyle = ACCENT
          ctx.fillRect(foot.x - 2.5, foot.y - 2.5, 5, 5)
        }

        // Angle arc at the vertex, sweeping the inner angle between the rays
        if (highlight.vertex && highlight.segments.length >= 2) {
          const vertex = highlight.vertex
          const rayEnd = (seg: { p1: Point; p2: Point }) =>
            seg.p1.id === vertex.id ? seg.p2 : seg.p1
          const v = imageToCanvas(vertex.x, vertex.y)
          const e1 = imageToCanvas(rayEnd(highlight.segments[0]).x, rayEnd(highlight.segments[0]).y)
          const e2 = imageToCanvas(rayEnd(highlight.segments[1]).x, rayEnd(highlight.segments[1]).y)
          let a1 = Math.atan2(e1.y - v.y, e1.x - v.x)
          let a2 = Math.atan2(e2.y - v.y, e2.x - v.x)
          // arc() sweeps clockwise; swap ends when the clockwise sweep exceeds
          // 180° so the arc always traces the inner angle
          const sweep = ((a2 - a1) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI)
          if (sweep > Math.PI) [a1, a2] = [a2, a1]
          ctx.strokeStyle = ACCENT
          ctx.lineWidth = 1.5
          ctx.beginPath()
          ctx.arc(v.x, v.y, 30, a1, a2)
          ctx.stroke()
        }

        // Ring the involved landmarks
        const ringed = new Set<string>()
        const ringPoint = (pt: Point) => {
          if (ringed.has(pt.id)) return
          ringed.add(pt.id)
          const c = imageToCanvas(pt.x, pt.y)
          ctx.strokeStyle = ACCENT
          ctx.lineWidth = 1.5
          ctx.beginPath()
          ctx.arc(c.x, c.y, 8, 0, 2 * Math.PI)
          ctx.stroke()
        }
        highlight.segments.forEach(({ p1, p2 }) => { ringPoint(p1); ringPoint(p2) })
        if (highlight.perpendicular) ringPoint(highlight.perpendicular.from)

        ctx.restore()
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
    distances,
    highlightedMeasurement,
    selectedPointId,
    isPlacingPoint,
    isPlacingSequence,
    referenceScale,
    actualImageDimensions,
    measureToolActive,
    pendingFreehandStart,
    draggingFreehandPointId,
    measureMouse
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
        // Open dialogs own Escape (Radix closes them)
        if (document.querySelector('[role="dialog"]')) return
        const store = useCephalometricStore.getState()
        if (store.pendingFreehandStart) {
          // Cancel just the in-progress pair; the tool stays active
          e.preventDefault()
          store.setPendingFreehandStart(null)
        } else if (store.measureToolActive) {
          e.preventDefault()
          store.setMeasureToolActive(false)
        } else {
          setDragAdjustMode(null)
          setHighlightedMeasurement(null)
        }
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [setHighlightedMeasurement])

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
              cursor: draggingFreehandPointId ? 'grabbing' : dragAdjustMode ? 'ew-resize' : isPanning ? 'move' : (measureToolActive || isPlacingPoint) ? 'crosshair' : 'inherit',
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
          
          {/* Highlighted Measurement Indicator */}
          {highlightedMeasurement && (
            <div className="absolute top-3 left-3 z-50 bg-gray-900/90 backdrop-blur-sm border border-gray-700/50 rounded-md px-3 py-1.5 shadow-lg shadow-black/20">
              <div className="flex items-center gap-2 text-xs">
                <span className="w-2 h-2 rounded-full bg-cyan-400" />
                <span className="text-gray-200 font-medium">{highlightedMeasurement}</span>
                <button
                  onClick={() => setHighlightedMeasurement(null)}
                  className="text-gray-500 hover:text-white transition-colors"
                  title="Clear highlight (Esc)"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            </div>
          )}

          {/* Measure Distance Tool Indicator */}
          {measureToolActive && !dragAdjustMode && currentImage && (
            <div className="absolute top-3 right-3 z-50 bg-gray-900/90 backdrop-blur-sm border border-emerald-700/50 rounded-md px-3 py-1.5 shadow-lg shadow-black/20">
              <div className="flex items-center gap-2 text-xs">
                <Ruler className="h-3.5 w-3.5 text-emerald-400" />
                <span className="text-gray-200 font-medium">
                  {pendingFreehandStart
                    ? 'Click the second point'
                    : 'Measure distance — click two points'}
                </span>
                <span className="text-gray-500">Esc to exit</span>
              </div>
            </div>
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

          {/* Freehand measurement naming dialog */}
          <NameDistanceDialog />
        </div>
      </CardContent>
    </Card>
  )
}