import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { 
  Trash2, 
  Compass,
  Eye,
  EyeOff,
  RefreshCw
} from 'lucide-react'
import { useCephalometricStore } from '@/stores/cephalometric'
import { AddAngleDialog } from './AddAngleDialog'

export function AngleManager() {
  const {
    angles,
    lines,
    currentImage,
    updateAngle,
    removeAngle,
    calculateAngle,
    getLineById,
    getPointById
  } = useCephalometricStore()


  const handleToggleVisibility = (angleId: string, currentVisibility: boolean) => {
    updateAngle(angleId, { visible: !currentVisibility })
  }

  const handleRecalculateAngle = (angleId: string) => {
    calculateAngle(angleId)
  }

  const getAngleDescription = (angle: any) => {
    // Default angles store landmark/line *names* in their id fields (the engine
    // resolves them by name), so fall back to the raw value when lookup fails.
    if (angle.type === 'three_point' && angle.pointIds) {
      return angle.pointIds
        .map((id: string) => getPointById(id)?.name || id)
        .join(' – ')
    }
    if (angle.lineIds) {
      const l1 = getLineById(angle.lineIds[0])
      const l2 = getLineById(angle.lineIds[1])
      return `${l1?.name || angle.lineIds[0] || 'Unknown'} ∩ ${l2?.name || angle.lineIds[1] || 'Unknown'}`
    }
    return 'Unknown'
  }

  return (
    <Card className="bg-gray-800 border-gray-700">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-sm text-white">
          <Compass className="h-4 w-4" />
          Angle Measurement
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {/* Add Angle Button */}
        <AddAngleDialog />

        {/* Angles List */}
        <div className="space-y-2">
          <Label className="text-xs font-medium text-gray-300">
            Measured Angles ({angles.length})
          </Label>
          
          {angles.length === 0 ? (
            <p className="text-xs text-gray-400 text-center py-4">
              No angles measured yet. Create lines first, then measure angles between them.
            </p>
          ) : (
            <div className="space-y-1">
              {angles.map((angle) => {
                const description = getAngleDescription(angle)
                
                return (
                  <div
                    key={angle.id}
                    className="p-2 border border-gray-600 bg-gray-700/30 hover:bg-gray-700/50 rounded-lg transition-colors"
                  >
                    <div className="flex items-center justify-between">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium text-white">{angle.name}</span>
                          {angle.value && (
                            <Badge className="text-xs bg-purple-600 text-white">
                              {angle.value.toFixed(1)}°
                            </Badge>
                          )}
                        </div>
                        <div className="text-xs text-gray-300">
                          {description}
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleRecalculateAngle(angle.id)}
                          title="Recalculate angle"
                          className="text-gray-400 hover:text-white hover:bg-gray-700 h-6 w-6 p-0"
                        >
                          <RefreshCw className="h-3 w-3" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleToggleVisibility(angle.id, angle.visible)}
                          className="text-gray-400 hover:text-white hover:bg-gray-700 h-6 w-6 p-0"
                        >
                          {angle.visible ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => removeAngle(angle.id)}
                          className="text-red-400 hover:text-red-300 hover:bg-red-900/20 h-6 w-6 p-0"
                        >
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Requirements */}
        {lines.length < 2 && (
          <div className="p-2 bg-amber-900/30 rounded border border-amber-800/50">
            <div className="text-xs text-amber-300">
              <strong>Requirements:</strong> You need at least 2 lines to measure angles. Create lines in the Lines tab first.
            </div>
          </div>
        )}

        {/* Instructions */}
        <div className="p-2 bg-blue-900/30 rounded border border-blue-800/50">
          <div className="text-xs text-blue-300">
            <strong>How to use:</strong> Select two lines to measure the angle between them. The angle will be calculated automatically when both lines have their points placed.
          </div>
        </div>
      </CardContent>
    </Card>
  )
}