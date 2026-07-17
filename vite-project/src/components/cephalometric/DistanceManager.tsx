import { useState, useEffect } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Badge } from '@/components/ui/badge'
import { 
  Plus, 
  Trash2, 
  Move,
  Eye,
  EyeOff,
  RefreshCw
} from 'lucide-react'
import { useCephalometricStore } from '@/stores/cephalometric'
import { AddDistanceDialog } from './AddDistanceDialog'

interface DistanceManagerProps {
  /** Hide the Add Distance dialog (sidebar shows the list only; the Template Editor shows the full manager) */
  showAddDialog?: boolean
}

export function DistanceManager({ showAddDialog = true }: DistanceManagerProps) {
  const {
    distances,
    currentImage,
    updateDistance,
    removeDistance,
    calculateDistanceMeasurement,
    getPointById,
    getLineById,
    getPointsForCurrentImage,
    referenceScale
  } = useCephalometricStore()

  // Get current image points to track changes
  const currentImagePoints = getPointsForCurrentImage()
  const placedPoints = currentImagePoints.filter(p => p.x >= 0 && p.y >= 0)

  // Recalculate all distances when points change or reference scale changes
  useEffect(() => {
    if (placedPoints.length > 0 && referenceScale) {
      distances.forEach(distance => {
        calculateDistanceMeasurement(distance.id)
      })
    }
  }, [placedPoints.length, referenceScale, distances.length, calculateDistanceMeasurement])

  const handleToggleVisibility = (id: string) => {
    const distance = distances.find(d => d.id === id)
    if (distance) {
      updateDistance(id, { visible: !distance.visible })
    }
  }

  const handleDelete = (id: string) => {
    if (window.confirm('Are you sure you want to delete this distance measurement?')) {
      removeDistance(id)
    }
  }

  const handleRecalculate = (id: string) => {
    calculateDistanceMeasurement(id)
  }

  const getDistanceDescription = (distance: any) => {
    if (distance.isFreehand) {
      return 'Freehand measurement'
    }
    if (distance.type === 'point_point' && distance.pointIds?.length === 2) {
      const point1 = getPointById(distance.pointIds[0])
      const point2 = getPointById(distance.pointIds[1])
      return `${point1?.name || 'Point'} to ${point2?.name || 'Point'}`
    } else if (distance.type === 'point_line' && distance.pointId && distance.lineId) {
      const point = getPointById(distance.pointId)
      const line = getLineById(distance.lineId)
      return `${point?.name || 'Point'} to ${line?.name || 'Line'}`
    } else if (distance.type === 'specific') {
      return distance.description || 'Specific calculation'
    }
    return 'Unknown distance type'
  }

  const getDistanceValue = (distance: any) => {
    if (distance.value !== undefined && distance.value !== null) {
      return `${distance.value.toFixed(2)} mm`
    }
    // mm only via the IP1/IP2 scale — no scale means no honest number to show
    return referenceScale ? '—' : '— (place IP1/IP2 for mm)'
  }

  const sortedDistances = [...distances].sort((a, b) => {
    // Sort by name, with custom distances last
    if (a.isCustom && !b.isCustom) return 1
    if (!a.isCustom && b.isCustom) return -1
    return a.name.localeCompare(b.name)
  })

  return (
    <div className="space-y-4">
      <Card className="bg-gray-800 border-gray-700">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm text-gray-300 flex items-center gap-2">
            <Move className="h-4 w-4" />
            Distance Measurements
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          
          {/* Add Distance Button */}
          {showAddDialog && <AddDistanceDialog />}

          {/* Distance List */}
          <div className="space-y-2">
            {sortedDistances.length === 0 ? (
              <p className="text-sm text-gray-500 text-center py-4">
                No distance measurements yet. Add one to get started.
              </p>
            ) : (
              sortedDistances.map((distance) => (
                <div
                  key={distance.id}
                  className="flex items-center justify-between p-2 bg-gray-700 rounded-lg"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-white truncate">
                        {distance.name}
                      </span>
                      {distance.isCustom && (
                        <Badge variant="secondary" className="text-xs">
                          Custom
                        </Badge>
                      )}
                    </div>
                    <div className="text-xs text-gray-400 truncate">
                      {getDistanceDescription(distance)}
                    </div>
                    <div className="text-xs text-gray-300">
                      Value: {getDistanceValue(distance)}
                    </div>
                  </div>
                  
                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleToggleVisibility(distance.id)}
                      className="h-8 w-8 p-0 hover:bg-gray-600"
                      title={distance.visible ? 'Hide distance' : 'Show distance'}
                    >
                      {distance.visible ? (
                        <Eye className="h-3 w-3 text-gray-400" />
                      ) : (
                        <EyeOff className="h-3 w-3 text-gray-500" />
                      )}
                    </Button>
                    
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleRecalculate(distance.id)}
                      className="h-8 w-8 p-0 hover:bg-gray-600"
                      title="Recalculate distance"
                    >
                      <RefreshCw className="h-3 w-3 text-gray-400" />
                    </Button>
                    
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDelete(distance.id)}
                      className="h-8 w-8 p-0 hover:bg-gray-600 text-red-400 hover:text-red-300"
                      title="Delete distance"
                    >
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}