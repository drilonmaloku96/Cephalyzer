import { useState, useEffect } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { 
  Ruler,
  CheckCircle,
  Trash2
} from 'lucide-react'
import { useCephalometricStore } from '@/stores/cephalometric'
import { ReferenceScale as ReferenceScaleType } from '@/types/cephalometric'

export function ReferenceScale() {
  const {
    referenceScale,
    setReferenceScale,
    clearReferenceScale,
    getPointsForCurrentImage,
    calculatePixelDistance
  } = useCephalometricStore()

  const [realWorldDistance, setRealWorldDistance] = useState(25) // Default 25mm

  const currentImagePoints = getPointsForCurrentImage()
  // Only count the first 2 reference points for scaling (typically IP1 and IP2)
  const allReferencePoints = currentImagePoints.filter(p => p.type === 'reference')
  const placedReferencePoints = allReferencePoints.filter(p => p.x >= 0 && p.y >= 0)
  const referencePoints = placedReferencePoints.slice(0, 2) // Only use first 2

  const handleSetScale = () => {
    if (referencePoints.length >= 2 && realWorldDistance > 0) {
      const pixelDistance = calculatePixelDistance(referencePoints[0].id, referencePoints[1].id)
      
      if (pixelDistance) {
        const scaleFactor = pixelDistance / realWorldDistance
        
        const scale: ReferenceScaleType = {
          pointIds: [referencePoints[0].id, referencePoints[1].id],
          realWorldDistance,
          pixelDistance,
          scaleFactor
        }
        
        setReferenceScale(scale)
      }
    }
  }

  const handleClearScale = () => {
    clearReferenceScale()
  }

  const canSetScale = referencePoints.length >= 2 && realWorldDistance > 0

  // Auto-calculate scale when both reference points are placed
  useEffect(() => {
    if (referencePoints.length >= 2 && realWorldDistance > 0 && !referenceScale) {
      console.log('Auto-calculating reference scale: 2 reference points placed')
      
      const pixelDistance = calculatePixelDistance(referencePoints[0].id, referencePoints[1].id)
      
      if (pixelDistance) {
        const scaleFactor = pixelDistance / realWorldDistance
        
        const scale = {
          pointIds: [referencePoints[0].id, referencePoints[1].id] as [string, string],
          realWorldDistance,
          pixelDistance,
          scaleFactor
        }
        
        setReferenceScale(scale)
        console.log('Auto-set reference scale:', realWorldDistance + 'mm =', pixelDistance.toFixed(1) + 'px')
      }
    }
  }, [referencePoints.length, realWorldDistance, referenceScale, calculatePixelDistance, setReferenceScale])

  return (
    <div className="space-y-3 p-3">
            {/* Compact Instructions */}
            <div className="p-2 bg-blue-900/30 rounded-lg border border-blue-800/50">
              <div className="text-xs text-blue-300">
                <strong>Auto-Setup:</strong> Place IP1 and IP2 → Auto-calibrates to 25mm (or manually adjust)
              </div>
            </div>

            {/* Compact Status and Input */}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-xs text-gray-300">Points Status</Label>
                <div className="flex items-center gap-1">
                  <Badge variant={referencePoints.length >= 2 ? "default" : "secondary"} className="text-xs">
                    {referencePoints.length}/2 placed
                  </Badge>
                  {referencePoints.length >= 2 && (
                    <CheckCircle className="h-3 w-3 text-green-400" />
                  )}
                </div>
                {referencePoints.length < 2 && (
                  <div className="text-xs text-gray-400 mt-1">
                    Place IP1 and IP2 for auto-scale
                  </div>
                )}
              </div>
              <div>
                <Label htmlFor="distance" className="text-xs text-gray-300">Distance (mm)</Label>
                <Input
                  id="distance"
                  type="number"
                  value={realWorldDistance}
                  onChange={(e) => setRealWorldDistance(Number(e.target.value))}
                  min="0.1"
                  step="0.1"
                  placeholder="25.0"
                  className="bg-gray-700 border-gray-600 text-white text-xs h-7"
                />
              </div>
            </div>

            {/* Compact Scale Info */}
            {referenceScale && (
              <div className="p-2 bg-green-900/30 rounded-lg border border-green-800/50">
                <div className="flex items-center gap-1 mb-1">
                  <CheckCircle className="h-3 w-3 text-green-400" />
                  <span className="text-xs font-medium text-green-300">
                    {/* Check if this is using IP1 and IP2 for auto-scaling indication */}
                    {referencePoints.length >= 2 && 
                     (referencePoints[0].name === 'IP1' || referencePoints[0].name === 'IP2') &&
                     (referencePoints[1].name === 'IP1' || referencePoints[1].name === 'IP2') 
                      ? 'Auto-Calibrated' : 'Manually Calibrated'}
                  </span>
                </div>
                <div className="text-xs text-green-400">
                  {referenceScale.realWorldDistance}mm = {referenceScale.pixelDistance.toFixed(0)}px
                </div>
              </div>
            )}

            {/* Compact Action Buttons */}
            <div className="flex gap-1">
              <Button
                onClick={handleSetScale}
                disabled={!canSetScale}
                className="flex-1 bg-blue-600 hover:bg-blue-700 text-xs h-7"
              >
                <Ruler className="h-3 w-3 mr-1" />
                Set Scale
              </Button>
              {referenceScale && (
                <Button
                  variant="outline"
                  onClick={handleClearScale}
                  className="border-gray-600 text-gray-400 hover:bg-gray-700 hover:text-white h-7 px-2"
                >
                  <Trash2 className="h-3 w-3" />
                </Button>
              )}
            </div>

            {/* Compact Warnings */}
            {referencePoints.length < 2 && (
              <div className="p-2 bg-amber-900/30 rounded border border-amber-800/50">
                <div className="text-xs text-amber-300">
                  <strong>Auto-Scale:</strong> Place IP1 and IP2 points to automatically set 25mm reference scale
                </div>
              </div>
            )}
    </div>
  )
}