import { useState } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Plus, Ruler } from 'lucide-react'
import { toast } from 'sonner'
import { useCephalometricStore } from '@/stores/cephalometric'

export function AddDistanceDialog() {
  const [isOpen, setIsOpen] = useState(false)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [distanceType, setDistanceType] = useState<'point_point' | 'point_line'>('point_point')
  const [point1Id, setPoint1Id] = useState('')
  const [point2Id, setPoint2Id] = useState('')
  const [pointId, setPointId] = useState('')
  const [lineId, setLineId] = useState('')
  const [standardValue, setStandardValue] = useState(0)
  const [standardDeviation, setStandardDeviation] = useState(0)

  const {
    getPointsForCurrentImage,
    lines,
    distances,
    angles,
    addDistance,
    calculateDistanceMeasurement,
    templates,
    defaultTemplateId,
    updateTemplate
  } = useCephalometricStore()

  // Freehand endpoints are per-measurement patient data — not selectable landmarks
  const currentImagePoints = getPointsForCurrentImage().filter(p => p.type !== 'freehand')

  const handleSubmit = () => {
    if (!name.trim()) return

    // Names are the lookup key for standards, descriptions and template
    // wiring (shared across angles and distances) — duplicates corrupt them.
    const trimmedName = name.trim()
    if (
      distances.some(d => d.name === trimmedName) ||
      angles.some(a => a.name === trimmedName)
    ) {
      toast.error(`A measurement named "${trimmedName}" already exists`, {
        description: 'Measurement names must be unique — choose a different name.'
      })
      return
    }

    const distanceData: any = {
      name: trimmedName,
      description: description.trim(),
      type: distanceType,
      visible: true,
      isCustom: true,
      standardValue: standardValue > 0 ? standardValue : undefined,
      standardDeviation: standardDeviation > 0 ? standardDeviation : undefined
    }

    if (distanceType === 'point_point') {
      if (!point1Id || !point2Id) {
        console.error('Missing point IDs for point-point distance')
        return
      }
      if (point1Id === point2Id) {
        alert('Please select two different points')
        return
      }
      distanceData.pointIds = [point1Id, point2Id]
    } else if (distanceType === 'point_line') {
      if (!pointId || !lineId) {
        console.error('Missing point or line ID for point-line distance')
        return
      }
      distanceData.pointId = pointId
      distanceData.lineId = lineId
    }

    try {
      // Zustand set() is synchronous — act on the returned id directly
      const newDistanceId = addDistance(distanceData)
      calculateDistanceMeasurement(newDistanceId)

      // Add to template standards if standard values are provided
      if (standardValue > 0 && defaultTemplateId) {
        const template = templates.find(t => t.id === defaultTemplateId)
        if (template) {
          const updatedStandards = {
            ...template.analysisStandards,
            [trimmedName]: { value: standardValue, deviation: standardDeviation }
          }
          updateTemplate(defaultTemplateId, { analysisStandards: updatedStandards })
        }
      }
    } catch (error) {
      console.error('Error adding distance:', error)
      return
    }

    // Reset form
    setName('')
    setDescription('')
    setPoint1Id('')
    setPoint2Id('')
    setPointId('')
    setLineId('')
    setStandardValue(0)
    setStandardDeviation(0)
    setIsOpen(false)
  }

  const canSubmit = name.trim() && 
    ((distanceType === 'point_point' && point1Id && point2Id) ||
     (distanceType === 'point_line' && pointId && lineId))

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="border-green-600 text-green-400 hover:bg-green-700 hover:text-white"
        >
          <Ruler className="h-4 w-4 mr-2" />
          Add Distance
        </Button>
      </DialogTrigger>
      <DialogContent className="bg-gray-800 border-gray-700 max-w-md">
        <DialogHeader>
          <DialogTitle className="text-white">Add Custom Distance Measurement</DialogTitle>
          <DialogDescription className="text-sm text-gray-400">
            Create a custom distance measurement between points or from a point to a line.
          </DialogDescription>
        </DialogHeader>
        
        <div className="space-y-4">
          {/* Name */}
          <div className="space-y-2">
            <Label htmlFor="distance-name" className="text-gray-300">
              Measurement Name *
            </Label>
            <Input
              id="distance-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Custom Distance"
              className="bg-gray-700 border-gray-600 text-white"
            />
          </div>

          {/* Description */}
          <div className="space-y-2">
            <Label htmlFor="distance-description" className="text-gray-300">
              Description
            </Label>
            <Input
              id="distance-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional description"
              className="bg-gray-700 border-gray-600 text-white"
            />
          </div>

          {/* Distance Type */}
          <div className="space-y-3">
            <Label className="text-gray-300">Distance Type *</Label>
            <RadioGroup value={distanceType} onValueChange={(value: any) => setDistanceType(value)}>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="point_point" id="point-point" />
                <Label htmlFor="point-point" className="text-sm text-gray-300">
                  Point to Point
                </Label>
              </div>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="point_line" id="point-line" />
                <Label htmlFor="point-line" className="text-sm text-gray-300">
                  Point to Line (Perpendicular)
                </Label>
              </div>
            </RadioGroup>
          </div>

          {/* Point Selection for Point-Point Distances */}
          {distanceType === 'point_point' && (
            <div className="space-y-3">
              <Label className="text-gray-300">Select Points *</Label>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label className="text-xs text-gray-400">From Point</Label>
                  <Select key={`point1-${currentImagePoints.length}`} value={point1Id} onValueChange={setPoint1Id}>
                    <SelectTrigger className="bg-gray-700 border-gray-600 text-white">
                      <SelectValue placeholder="From" />
                    </SelectTrigger>
                    <SelectContent className="bg-gray-700 border-gray-600">
                      {currentImagePoints.map(point => (
                        <SelectItem key={point.id} value={point.id} className="text-white">
                          {point.name} {point.x < 0 || point.y < 0 ? '(not placed)' : ''}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="text-xs text-gray-400">To Point</Label>
                  <Select key={`point2-${currentImagePoints.length}`} value={point2Id} onValueChange={setPoint2Id}>
                    <SelectTrigger className="bg-gray-700 border-gray-600 text-white">
                      <SelectValue placeholder="To" />
                    </SelectTrigger>
                    <SelectContent className="bg-gray-700 border-gray-600">
                      {currentImagePoints.map(point => (
                        <SelectItem key={point.id} value={point.id} className="text-white">
                          {point.name} {point.x < 0 || point.y < 0 ? '(not placed)' : ''}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>
          )}

          {/* Point and Line Selection for Point-Line Distances */}
          {distanceType === 'point_line' && (
            <div className="space-y-3">
              <Label className="text-gray-300">Select Point and Line *</Label>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label className="text-xs text-gray-400">Point</Label>
                  <Select key={`point-${currentImagePoints.length}`} value={pointId} onValueChange={setPointId}>
                    <SelectTrigger className="bg-gray-700 border-gray-600 text-white">
                      <SelectValue placeholder="Point" />
                    </SelectTrigger>
                    <SelectContent className="bg-gray-700 border-gray-600">
                      {currentImagePoints.map(point => (
                        <SelectItem key={point.id} value={point.id} className="text-white">
                          {point.name} {point.x < 0 || point.y < 0 ? '(not placed)' : ''}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="text-xs text-gray-400">Line</Label>
                  <Select key={`line-${lines.length}`} value={lineId} onValueChange={setLineId}>
                    <SelectTrigger className="bg-gray-700 border-gray-600 text-white">
                      <SelectValue placeholder="Line" />
                    </SelectTrigger>
                    <SelectContent className="bg-gray-700 border-gray-600">
                      {lines.map(line => (
                        <SelectItem key={line.id} value={line.id} className="text-white">
                          {line.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>
          )}

          {/* Standard Values */}
          <div className="space-y-3">
            <Label className="text-gray-300">Standard Values (Optional)</Label>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-xs text-gray-400">Standard (mm)</Label>
                <Input
                  type="number"
                  value={standardValue || ''}
                  onChange={(e) => setStandardValue(Number(e.target.value))}
                  placeholder="0"
                  className="bg-gray-700 border-gray-600 text-white"
                />
              </div>
              <div>
                <Label className="text-xs text-gray-400">Deviation (±mm)</Label>
                <Input
                  type="number"
                  value={standardDeviation || ''}
                  onChange={(e) => setStandardDeviation(Number(e.target.value))}
                  placeholder="0"
                  className="bg-gray-700 border-gray-600 text-white"
                />
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="flex justify-end space-x-2 pt-4">
            <Button
              variant="outline"
              onClick={() => setIsOpen(false)}
              className="border-gray-600 text-gray-300 hover:bg-gray-700"
            >
              Cancel
            </Button>
            <Button
              onClick={handleSubmit}
              disabled={!canSubmit}
              className="bg-green-600 hover:bg-green-700"
            >
              Add Distance
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}