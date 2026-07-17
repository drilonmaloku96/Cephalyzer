import { useEffect, useRef, useState, useCallback } from 'react'
import { Button } from '@/components/ui/button'
import { RotateCcw } from 'lucide-react'
import {
  renderComparisonScene,
  fileHasRenderableContent,
  type ComparisonAlignment,
  type ComparisonRenderFile
} from '@/lib/comparison-render'

interface ComparisonAnatomicalCanvasProps {
  file1?: ComparisonRenderFile
  file2?: ComparisonRenderFile
  file1Label?: string
  file2Label?: string
  width: number
  height: number
  file1Visible?: boolean
  file2Visible?: boolean
  alignment: ComparisonAlignment
  /** Zoom percentage (100 = 1×). Controlled by the parent. */
  zoomLevel: number
  onZoomChange: (zoomLevel: number) => void
}

const ALIGNMENT_LEGEND: Record<ComparisonAlignment, string> = {
  NL: 'Aligned at S, palatal planes (Spa–Spp) parallel',
  SN: 'Aligned at S along the S–N line',
  S: 'Overlays aligned at the S point'
}

const MIN_ZOOM = 25
const MAX_ZOOM = 300

export function ComparisonAnatomicalCanvas({
  file1,
  file2,
  file1Label = 'Ceph File 1',
  file2Label = 'Ceph File 2',
  width,
  height,
  file1Visible = true,
  file2Visible = true,
  alignment,
  zoomLevel,
  onZoomChange
}: ComparisonAnatomicalCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [isDragging, setIsDragging] = useState(false)
  const lastMousePos = useRef({ x: 0, y: 0 })
  const zoomLevelRef = useRef(zoomLevel)
  zoomLevelRef.current = zoomLevel
  const onZoomChangeRef = useRef(onZoomChange)
  onZoomChangeRef.current = onZoomChange

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    setIsDragging(true)
    lastMousePos.current = { x: e.clientX, y: e.clientY }
  }, [])

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (!isDragging) return
    const deltaX = e.clientX - lastMousePos.current.x
    const deltaY = e.clientY - lastMousePos.current.y
    lastMousePos.current = { x: e.clientX, y: e.clientY }
    setPan(prev => ({ x: prev.x + deltaX, y: prev.y + deltaY }))
  }, [isDragging])

  const handleMouseUp = useCallback(() => {
    setIsDragging(false)
  }, [])

  const resetView = useCallback(() => {
    setPan({ x: 0, y: 0 })
    onZoomChange(100)
  }, [onZoomChange])

  // Wheel zoom (native listener so preventDefault works — React wheel events are passive)
  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault()
      const factor = e.deltaY > 0 ? 0.9 : 1.1
      const next = Math.round(Math.min(Math.max(zoomLevelRef.current * factor, MIN_ZOOM), MAX_ZOOM))
      if (next !== zoomLevelRef.current) {
        onZoomChangeRef.current(next)
      }
    }

    container.addEventListener('wheel', handleWheel, { passive: false })
    return () => container.removeEventListener('wheel', handleWheel)
  }, [])

  // Reset the view when different files are loaded
  useEffect(() => {
    setPan({ x: 0, y: 0 })
  }, [file1, file2])

  const hasContent = fileHasRenderableContent(file1) || fileHasRenderableContent(file2)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    // Render at device resolution for crisp lines on high-DPI screens
    const dpr = window.devicePixelRatio || 1
    canvas.width = width * dpr
    canvas.height = height * dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    renderComparisonScene(ctx, {
      width,
      height,
      layers: [
        ...(file1 ? [{ file: file1, color: '#ef4444', visible: file1Visible }] : []),
        ...(file2 ? [{ file: file2, color: '#3b82f6', visible: file2Visible }] : [])
      ],
      viewport: {
        scale: zoomLevel / 100,
        translateX: pan.x,
        translateY: pan.y
      },
      dashed: true,
      alignment,
      background: '#1f2937'
    })
  }, [file1, file2, file1Visible, file2Visible, alignment, zoomLevel, pan, width, height])

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full bg-gray-800 rounded-lg overflow-hidden"
      style={{ cursor: isDragging ? 'grabbing' : 'grab' }}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
    >
      <canvas
        ref={canvasRef}
        style={{ width: `${width}px`, height: `${height}px` }}
        className="w-full h-full"
      />

      {/* Zoom / help overlay */}
      <div className="absolute top-4 left-4 bg-black/50 rounded-lg p-3 text-white text-sm">
        <div className="space-y-1">
          <div>Zoom: {zoomLevel}%</div>
          <div className="text-xs text-gray-300">
            Scroll to zoom, drag to pan
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={resetView}
            onMouseDown={(e) => e.stopPropagation()}
            className="h-6 px-2 text-xs text-gray-300 hover:text-white hover:bg-white/10"
          >
            <RotateCcw className="h-3 w-3 mr-1" />
            Reset view
          </Button>
        </div>
      </div>

      {/* Legend */}
      <div className="absolute top-4 right-4 bg-black/50 rounded-lg p-3 text-white text-sm max-w-[220px]">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <div className="w-4 h-1 bg-red-500 shrink-0"></div>
            <span className="truncate">{file1Label}</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-4 h-1 bg-blue-500 shrink-0"></div>
            <span className="truncate">{file2Label}</span>
          </div>
          <div className="text-xs text-gray-300 mt-2">
            {ALIGNMENT_LEGEND[alignment]}
          </div>
        </div>
      </div>

      {!hasContent && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="text-gray-400 text-sm text-center px-8">
            <p>No anatomical overlays or soft tissue found in the loaded files.</p>
            <p className="text-xs mt-2">
              Overlays are generated from the placed landmark points — make sure the .ceph files
              contain the anatomical landmarks (S, Ba, Ar, Go, Me, Pog, incisors) or soft tissue points.
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
