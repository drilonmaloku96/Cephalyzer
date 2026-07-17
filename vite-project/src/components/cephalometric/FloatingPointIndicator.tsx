import { Play, Square } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useCephalometricStore } from '@/stores/cephalometric'

export function FloatingPointIndicator() {
  const {
    selectedPointId,
    isPlacingSequence,
    getPointsForCurrentImage,
    stopPlacementSequence,
    startPlacementSequence,
    measureToolActive
  } = useCephalometricStore()

  const currentImagePoints = getPointsForCurrentImage()

  // The measure tool owns the canvas; hide the placement pill so the two don't contradict
  if (measureToolActive) return null

  // Only show if there are unplaced points and we're in placement mode
  const hasUnplacedPoints = currentImagePoints.some(
    p => (p.x < 0 || p.y < 0) && p.type !== 'intersection' && p.type !== 'freehand'
  )

  if (!hasUnplacedPoints) return null

  const currentPoint = selectedPointId ? currentImagePoints.find(p => p.id === selectedPointId) : null

  return (
    <div className="absolute top-3 left-1/2 transform -translate-x-1/2 z-50 pointer-events-none">
      <div className="bg-gray-900/90 backdrop-blur-sm border border-gray-700/50 rounded-md shadow-lg shadow-black/20 px-3 py-2 pointer-events-auto">
        {isPlacingSequence && currentPoint ? (
          <div className="flex items-center gap-2 text-xs max-w-80">
            <div className="w-2 h-2 rounded-full bg-gray-400 animate-pulse shrink-0" />
            <div className="flex flex-col min-w-0">
              <span className="text-white font-medium text-xs truncate">{currentPoint.name}</span>
              {currentPoint.description && (
                <span className="text-gray-500 text-xs leading-tight truncate">{currentPoint.description}</span>
              )}
            </div>
            <Button
              onClick={stopPlacementSequence}
              variant="ghost"
              size="sm"
              className="text-gray-500 hover:text-red-400 hover:bg-red-900/15 h-5 w-5 p-0 ml-1 shrink-0"
              title="Stop placement"
            >
              <Square className="h-2.5 w-2.5" />
            </Button>
          </div>
        ) : (
          <div className="flex items-center gap-2 text-xs">
            <div className="w-2 h-2 rounded-full bg-gray-600 shrink-0" />
            <span className="text-gray-400 text-xs">Ready to place</span>
            <Button
              onClick={startPlacementSequence}
              variant="ghost"
              size="sm"
              className="text-gray-300 hover:text-white hover:bg-gray-700/50 h-6 px-2 text-xs"
              title="Start placing points"
            >
              <Play className="h-2.5 w-2.5 mr-0.5" />
              Start
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}
