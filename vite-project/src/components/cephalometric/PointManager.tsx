import { useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Badge } from '@/components/ui/badge'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { 
  Plus, 
  Trash2, 
  Edit2, 
  MousePointer,
  Eye,
  EyeOff,
  GripVertical,
  ChevronDown,
  ChevronUp,
  RotateCcw
} from 'lucide-react'
import { useCephalometricStore } from '@/stores/cephalometric'
import type { Point } from '@/types/cephalometric'
import { PROTECTED_LANDMARK_NAMES } from '@/lib/measurement-calculations'
import { toast } from 'sonner'

export function PointManager() {
  const {
    currentImage,
    isPlacingPoint,
    isPlacingSequence,
    selectedPointId,
    addPoint,
    updatePoint,
    removePoint,
    clearAllPoints,
    setSelectedPoint,
    setIsPlacingPoint,
    getPointsForCurrentImage,
    lines,
    createLineIntersectionPoint,
    createPerpendicularIntersectionPoint,
    reorderPoints
  } = useCephalometricStore()

  const [newPointName, setNewPointName] = useState('')
  const [newPointDescription, setNewPointDescription] = useState('')
  const [newPointType, setNewPointType] = useState<Point['type']>('standard')
  const [editingPointId, setEditingPointId] = useState<string | null>(null)
  const [editingName, setEditingName] = useState('')
  const [isAddPointOpen, setIsAddPointOpen] = useState(false)

  // Drag-and-drop state
  const [dragIndex, setDragIndex] = useState<number | null>(null)
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null)

  const handleDragStart = (e: React.DragEvent, index: number) => {
    setDragIndex(index)
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', String(index))
  }

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    setDragOverIndex(index)
  }

  const handleDrop = (e: React.DragEvent, index: number) => {
    e.preventDefault()
    if (dragIndex !== null && dragIndex !== index && currentImage) {
      // Translate list indices to store image-point indices (freehand points are hidden here)
      const fromIndex = allImagePoints.indexOf(currentImagePoints[dragIndex])
      const toIndex = allImagePoints.indexOf(currentImagePoints[index])
      if (fromIndex >= 0 && toIndex >= 0) {
        reorderPoints(currentImage.id, fromIndex, toIndex)
      }
    }
    setDragIndex(null)
    setDragOverIndex(null)
  }

  const handleDragEnd = () => {
    setDragIndex(null)
    setDragOverIndex(null)
  }

  // Intersection point state
  const [intersectionType, setIntersectionType] = useState<'line-line' | 'point-line'>('line-line')
  const [selectedLine1, setSelectedLine1] = useState('')
  const [selectedLine2, setSelectedLine2] = useState('')
  const [selectedIntersectionPoint, setSelectedIntersectionPoint] = useState('')
  const [selectedIntersectionLine, setSelectedIntersectionLine] = useState('')

  // Freehand measure-tool endpoints are managed via their distance, not this list
  const allImagePoints = getPointsForCurrentImage()
  const currentImagePoints = allImagePoints.filter((p: Point) => p.type !== 'freehand')

  const handleAddPoint = () => {
    if (!currentImage || !newPointName.trim()) return

    // Point names are the lookup key for every measurement and for template
    // line/angle/distance wiring — duplicates make those lookups ambiguous.
    const trimmedName = newPointName.trim()
    if (allImagePoints.some((p: Point) => p.name === trimmedName)) {
      toast.error(`A point named "${trimmedName}" already exists`, {
        description: 'Point names must be unique — choose a different name.'
      })
      return
    }

    if (newPointType === 'intersection') {
      handleCreateIntersectionPoint()
      return
    }

    const point: Omit<Point, 'id'> = {
      name: trimmedName,
      description: newPointDescription.trim() || undefined,
      x: -1, // Use -1 to indicate unplaced point
      y: -1,
      type: newPointType,
      visible: true,
      imageId: currentImage.id
    }
    
    addPoint(point)
    setNewPointName('')
    setNewPointDescription('')
    
    // Focus back to name field for quick adding of multiple points
    setTimeout(() => {
      const nameField = document.querySelector('[data-field="name"]') as HTMLInputElement
      if (nameField) {
        nameField.focus()
      }
    }, 100)
  }
  
  const handleCreateIntersectionPoint = () => {
    if (!currentImage || !newPointName.trim()) return
    
    if (intersectionType === 'line-line') {
      if (!selectedLine1 || !selectedLine2) {
        alert('Please select two lines for intersection')
        return
      }
      if (selectedLine1 === selectedLine2) {
        alert('Please select two different lines')
        return
      }
      createLineIntersectionPoint(selectedLine1, selectedLine2, newPointName.trim(), currentImage.id)
    } else if (intersectionType === 'point-line') {
      if (!selectedIntersectionPoint || !selectedIntersectionLine) {
        alert('Please select a point and a line for perpendicular intersection')
        return
      }
      createPerpendicularIntersectionPoint(selectedIntersectionPoint, selectedIntersectionLine, newPointName.trim(), currentImage.id)
    }
    
    // Reset form
    setNewPointName('')
    setNewPointDescription('')
    setSelectedLine1('')
    setSelectedLine2('')
    setSelectedIntersectionPoint('')
    setSelectedIntersectionLine('')
    setNewPointType('standard')
  }

  const handleKeyDown = (e: React.KeyboardEvent, field: 'name' | 'description') => {
    if (e.key === 'Enter') {
      e.preventDefault()
      if (field === 'name' && newPointName.trim()) {
        // If name field and has content, move to description or add point
        const descriptionField = document.querySelector('[data-field="description"]') as HTMLTextAreaElement
        if (descriptionField) {
          descriptionField.focus()
        } else {
          handleAddPoint()
        }
      } else if (field === 'description') {
        // If description field, add the point
        handleAddPoint()
      }
    }
  }

  const handleEditPoint = (pointId: string, currentName: string) => {
    setEditingPointId(pointId)
    setEditingName(currentName)
  }

  const handleSaveEdit = () => {
    if (editingPointId && editingName.trim()) {
      // All standard measurements look landmarks up by name — renaming a
      // protected landmark would silently break every measurement using it.
      const original = currentImagePoints.find((p: Point) => p.id === editingPointId)
      const newName = editingName.trim()
      if (original && original.name !== newName && PROTECTED_LANDMARK_NAMES.has(original.name)) {
        toast.error(`"${original.name}" cannot be renamed`, {
          description: 'This landmark name is required by the measurement calculations.'
        })
        setEditingPointId(null)
        setEditingName('')
        return
      }
      if (original && original.name !== newName && PROTECTED_LANDMARK_NAMES.has(newName)) {
        toast.error(`"${newName}" is a reserved landmark name`, {
          description: 'Choose a different name to avoid corrupting the standard measurements.'
        })
        return
      }
      if (
        original &&
        original.name !== newName &&
        allImagePoints.some((p: Point) => p.name === newName && p.id !== editingPointId)
      ) {
        toast.error(`A point named "${newName}" already exists`, {
          description: 'Point names must be unique — choose a different name.'
        })
        return
      }
      updatePoint(editingPointId, { name: newName })
      setEditingPointId(null)
      setEditingName('')
    }
  }

  const handleCancelEdit = () => {
    setEditingPointId(null)
    setEditingName('')
  }

  const handleToggleVisibility = (pointId: string, currentVisibility: boolean) => {
    updatePoint(pointId, { visible: !currentVisibility })
  }

  const handlePlacePoint = (pointId: string) => {
    setSelectedPoint(pointId)
    setIsPlacingPoint(true)
  }

  const handleRePlace = (pointId: string) => {
    setSelectedPoint(pointId)
    setIsPlacingPoint(true)
  }


  const handleClearAllPoints = () => {
    if (confirm('Are you sure you want to clear all point placements? The points will remain in the list but will need to be placed again.')) {
      clearAllPoints()
    }
  }

  const isPointPlaced = (point: Point) => {
    return point.x >= 0 && point.y >= 0
  }

  const isPointCalculated = (point: Point) => {
    return point.type === 'intersection' && point.x >= 0 && point.y >= 0
  }

  const isIntersectionPoint = (point: Point) => {
    return point.type === 'intersection'
  }

  const getPointTypeColor = (type: Point['type']) => {
    switch (type) {
      case 'standard': return 'bg-blue-100 text-blue-800'
      case 'reference': return 'bg-red-100 text-red-800'
      case 'intersection': return 'bg-amber-100 text-amber-800'
      case 'soft_tissue': return 'bg-green-100 text-green-800'
      default: return 'bg-gray-100 text-gray-800'
    }
  }

  const getPointTypeLabel = (type: Point['type']) => {
    switch (type) {
      case 'standard': return 'Standard'
      case 'reference': return 'Reference'
      case 'intersection': return 'Intersection'
      case 'soft_tissue': return 'Soft Tissue'
      default: return 'Unknown'
    }
  }

  return (
    <Card className="bg-gray-800 border-gray-700">
      <CardHeader className="pb-1">
        <CardTitle className="flex items-center gap-2 text-sm text-white">
          <MousePointer className="h-4 w-4" />
          Point Management
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {/* Add New Point - Collapsible */}
        <Collapsible open={isAddPointOpen} onOpenChange={setIsAddPointOpen}>
          <div className="border border-gray-600 rounded-lg bg-gray-700/50">
            <CollapsibleTrigger asChild>
              <Button
                variant="ghost"
                className="w-full justify-between p-3 h-auto hover:bg-gray-700/30"
              >
                <Label className="text-xs font-medium text-gray-300 cursor-pointer">Add New Point</Label>
                {isAddPointOpen ? (
                  <ChevronUp className="h-4 w-4 text-gray-400" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-gray-400" />
                )}
              </Button>
            </CollapsibleTrigger>
            <CollapsibleContent className="px-3 pb-3">
              <div className="space-y-2">
                <Input
                  placeholder="Point name (Enter to continue)"
                  value={newPointName}
                  onChange={(e) => setNewPointName(e.target.value)}
                  onKeyDown={(e) => handleKeyDown(e, 'name')}
                  disabled={!currentImage}
                  className="bg-gray-700 border-gray-600 text-white placeholder-gray-400 text-xs h-7"
                  data-field="name"
                />
                <Textarea
                  placeholder="Placement description/instructions (Tab from name, Enter to add)"
                  value={newPointDescription}
                  onChange={(e) => setNewPointDescription(e.target.value)}
                  onKeyDown={(e) => handleKeyDown(e, 'description')}
                  disabled={!currentImage}
                  className="bg-gray-700 border-gray-600 text-white placeholder-gray-400 text-xs min-h-[60px] resize-none"
                  data-field="description"
                />
                <Select value={newPointType} onValueChange={(value) => setNewPointType(value as Point['type'])}>
                  <SelectTrigger className="bg-gray-700 border-gray-600 text-white h-7">
                    <SelectValue placeholder="Select point type" />
                  </SelectTrigger>
                  <SelectContent className="bg-gray-800 border-gray-600">
                    <SelectItem value="standard" className="text-white hover:bg-gray-700">Standard Point</SelectItem>
                    <SelectItem value="reference" className="text-white hover:bg-gray-700">Reference Point (for scaling)</SelectItem>
                    <SelectItem value="intersection" className="text-white hover:bg-gray-700">Intersection Point</SelectItem>
                    <SelectItem value="soft_tissue" className="text-white hover:bg-gray-700">Soft Tissue Point</SelectItem>
                  </SelectContent>
                </Select>
                
                {/* Intersection Point Options */}
                {newPointType === 'intersection' && (
                  <div className="space-y-2 pt-2 border-t border-gray-600">
                    <Label className="text-xs text-gray-300">Intersection Type</Label>
                    <div className="grid grid-cols-2 gap-2">
                      <Button
                        variant={intersectionType === 'line-line' ? 'default' : 'outline'}
                        onClick={() => setIntersectionType('line-line')}
                        className="text-xs h-7"
                      >
                        Line ∩ Line
                      </Button>
                      <Button
                        variant={intersectionType === 'point-line' ? 'default' : 'outline'}
                        onClick={() => setIntersectionType('point-line')}
                        className="text-xs h-7"
                      >
                        Point ⊥ Line
                      </Button>
                    </div>
                    
                    {intersectionType === 'line-line' && (
                      <div className="space-y-2">
                        <Label className="text-xs text-gray-300">Select two lines for intersection</Label>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <Label className="text-xs text-gray-300">First Line</Label>
                            <Select value={selectedLine1} onValueChange={setSelectedLine1}>
                              <SelectTrigger className="bg-gray-700 border-gray-600 text-white h-7">
                                <SelectValue placeholder="Select first line" />
                              </SelectTrigger>
                              <SelectContent className="bg-gray-800 border-gray-600">
                                {lines.map((line) => (
                                  <SelectItem key={line.id} value={line.id} className="text-white hover:bg-gray-700">
                                    {line.name}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          <div>
                            <Label className="text-xs text-gray-300">Second Line</Label>
                            <Select value={selectedLine2} onValueChange={setSelectedLine2}>
                              <SelectTrigger className="bg-gray-700 border-gray-600 text-white h-7">
                                <SelectValue placeholder="Select second line" />
                              </SelectTrigger>
                              <SelectContent className="bg-gray-800 border-gray-600">
                                {lines.map((line) => (
                                  <SelectItem key={line.id} value={line.id} className="text-white hover:bg-gray-700">
                                    {line.name}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        </div>
                      </div>
                    )}
                    
                    {intersectionType === 'point-line' && (
                      <div className="space-y-2">
                        <Label className="text-xs text-gray-300">Select point and line for perpendicular intersection</Label>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <Label className="text-xs text-gray-300">Point</Label>
                            <Select value={selectedIntersectionPoint} onValueChange={setSelectedIntersectionPoint}>
                              <SelectTrigger className="bg-gray-700 border-gray-600 text-white h-7">
                                <SelectValue placeholder="Select point" />
                              </SelectTrigger>
                              <SelectContent className="bg-gray-800 border-gray-600">
                                {currentImagePoints.map((point) => (
                                  <SelectItem key={point.id} value={point.id} className="text-white hover:bg-gray-700">
                                    {point.name}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          <div>
                            <Label className="text-xs text-gray-300">Line</Label>
                            <Select value={selectedIntersectionLine} onValueChange={setSelectedIntersectionLine}>
                              <SelectTrigger className="bg-gray-700 border-gray-600 text-white h-7">
                                <SelectValue placeholder="Select line" />
                              </SelectTrigger>
                              <SelectContent className="bg-gray-800 border-gray-600">
                                {lines.map((line) => (
                                  <SelectItem key={line.id} value={line.id} className="text-white hover:bg-gray-700">
                                    {line.name}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}
                <div className="flex gap-2">
                  <Button
                    onClick={handleAddPoint}
                    disabled={!currentImage || !newPointName.trim() || (newPointType === 'intersection' && 
                      ((intersectionType === 'line-line' && (!selectedLine1 || !selectedLine2)) ||
                       (intersectionType === 'point-line' && (!selectedIntersectionPoint || !selectedIntersectionLine))))}
                    className="flex-1 bg-blue-600 hover:bg-blue-700 text-xs h-7"
                  >
                    <Plus className="h-3 w-3 mr-1" />
                    {newPointType === 'intersection' ? 'Create Intersection' : 'Add Point'}
                  </Button>
                  {isPlacingPoint && (
                    <Button
                      variant="outline"
                      onClick={() => setIsPlacingPoint(false)}
                      className="border-gray-600 text-gray-400 hover:bg-gray-700 hover:text-white text-xs h-7"
                    >
                      Cancel
                    </Button>
                  )}
                </div>
              </div>
            </CollapsibleContent>
          </div>
        </Collapsible>


        {/* Points List */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label className="text-xs font-medium text-gray-300">
              Points ({currentImagePoints.length})
            </Label>
          </div>
          
          {currentImagePoints.length === 0 ? (
            <p className="text-xs text-gray-400 text-center py-4">
              No points added yet
            </p>
          ) : (
            <div className="space-y-0.5">
              {currentImagePoints.map((point, index) => (
                <div
                  key={point.id}
                  draggable
                  onDragStart={(e) => handleDragStart(e, index)}
                  onDragOver={(e) => handleDragOver(e, index)}
                  onDrop={(e) => handleDrop(e, index)}
                  onDragEnd={handleDragEnd}
                  className={`p-1.5 border rounded-lg transition-colors ${
                    dragOverIndex === index && dragIndex !== index
                      ? 'border-blue-400 bg-blue-900/20'
                      : selectedPointId === point.id
                        ? 'border-blue-500 bg-blue-900/30'
                        : 'border-gray-600 bg-gray-700/30 hover:bg-gray-700/50'
                  } ${dragIndex === index ? 'opacity-40' : ''}`}
                  onClick={() => setSelectedPoint(point.id)}
                  style={{ cursor: dragIndex !== null ? 'grabbing' : 'pointer' }}
                >
                  <div className="flex items-center gap-2">
                    <div
                      className="flex-shrink-0 cursor-grab active:cursor-grabbing text-gray-500 hover:text-gray-300 transition-colors"
                      onMouseDown={(e) => e.stopPropagation()}
                    >
                      <GripVertical className="h-4 w-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      {editingPointId === point.id ? (
                        <div className="flex gap-2">
                          <Input
                            value={editingName}
                            onChange={(e) => setEditingName(e.target.value)}
                            className="h-8"
                          />
                          <Button
                            size="sm"
                            onClick={handleSaveEdit}
                          >
                            Save
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={handleCancelEdit}
                          >
                            Cancel
                          </Button>
                        </div>
                      ) : (
                        <div className="space-y-0">
                          <div className="flex items-center gap-2 flex-wrap gap-y-0.5">
                            <span className="text-sm font-medium text-white">{point.name}</span>
                            <Badge className={`text-xs ${getPointTypeColor(point.type)}`}>
                              {getPointTypeLabel(point.type)}
                            </Badge>
                            {isIntersectionPoint(point) && !isPointCalculated(point) && (
                              <Badge variant="outline" className="text-xs border-purple-500 text-purple-400">
                                Awaiting Calculation
                              </Badge>
                            )}
                            {isIntersectionPoint(point) && isPointCalculated(point) && (
                              <Badge variant="outline" className="text-xs border-green-500 text-green-400">
                                Calculated
                              </Badge>
                            )}
                            {(point.name === 'IP1' || point.name === 'IP2') && (
                              <Badge className="text-xs bg-red-600 text-white">
                                PERMANENT
                              </Badge>
                            )}
                            {!isIntersectionPoint(point) && !isPointPlaced(point) && (
                              <Badge variant="outline" className="text-xs border-amber-500 text-amber-400">
                                Not Placed
                              </Badge>
                            )}
                          </div>
                          <div className="text-xs text-gray-400">
                            {isIntersectionPoint(point) && isPointCalculated(point) 
                              ? `(${Math.round(point.x)}, ${Math.round(point.y)}) - Calculated`
                              : isIntersectionPoint(point) 
                                ? 'Awaiting calculation'
                                : isPointPlaced(point) 
                                  ? `(${Math.round(point.x)}, ${Math.round(point.y)})`
                                  : 'Awaiting placement'
                            }
                          </div>
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {!isIntersectionPoint(point) && !isPointPlaced(point) && !isPlacingSequence && (
                        <Button
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation()
                            handlePlacePoint(point.id)
                          }}
                          className="bg-blue-600 hover:bg-blue-700 text-white text-xs h-6"
                        >
                          Place
                        </Button>
                      )}
                      {!isIntersectionPoint(point) && isPointPlaced(point) && !isPlacingSequence && (
                        <Button
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation()
                            handleRePlace(point.id)
                          }}
                          className="bg-green-600 hover:bg-green-700 text-white text-xs h-6"
                          title="Correct placement - click to re-place"
                        >
                          Correct
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={(e) => {
                          e.stopPropagation()
                          handleToggleVisibility(point.id, point.visible)
                        }}
                        className="text-gray-400 hover:text-white hover:bg-gray-700 h-6 w-6 p-0"
                      >
                        {point.visible ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={(e) => {
                          e.stopPropagation()
                          handleEditPoint(point.id, point.name)
                        }}
                        className="text-gray-400 hover:text-white hover:bg-gray-700 h-6 w-6 p-0"
                        disabled={point.name === 'IP1' || point.name === 'IP2'}
                        title={point.name === 'IP1' || point.name === 'IP2' ? 'Cannot edit permanent reference point' : 'Edit point name'}
                      >
                        <Edit2 className="h-3 w-3" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={(e) => {
                          e.stopPropagation()
                          if (point.name === 'IP1' || point.name === 'IP2') {
                            alert(`Cannot delete ${point.name}: This is a permanent reference point required for measurements.`)
                            return
                          }
                          if (confirm(`Delete point "${point.name}"? This action cannot be undone.`)) {
                            removePoint(point.id)
                          }
                        }}
                        className="text-gray-400 hover:text-red-400 hover:bg-red-900/20 h-6 w-6 p-0"
                        disabled={point.name === 'IP1' || point.name === 'IP2'}
                        title={point.name === 'IP1' || point.name === 'IP2' ? 'Cannot delete permanent reference point' : 'Delete point'}
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Clear All Points */}
        {currentImagePoints.length > 0 && (
          <div className="border border-orange-600/50 rounded-lg bg-orange-900/10">
            <div className="p-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <RotateCcw className="h-4 w-4 text-orange-400" />
                  <Label className="text-xs font-medium text-orange-300">Clear All Placements</Label>
                </div>
                <Button
                  onClick={handleClearAllPoints}
                  variant="outline"
                  className="border-orange-500 text-orange-400 hover:bg-orange-900/20 text-xs h-7"
                >
                  Clear All
                </Button>
              </div>
              <div className="mt-2 text-xs text-orange-300/70">
                Reset all point placements (points remain in list)
              </div>
            </div>
          </div>
        )}


        {/* Requirements */}
        {lines.length < 2 && (
          <div className="p-2 bg-amber-900/30 rounded border border-amber-800/50">
            <div className="text-xs text-amber-300">
              <strong>Note:</strong> You need at least 2 lines to create line-line intersection points.
            </div>
          </div>
        )}
        
        {currentImagePoints.length === 0 && (
          <div className="p-2 bg-amber-900/30 rounded border border-amber-800/50">
            <div className="text-xs text-amber-300">
              <strong>Note:</strong> You need at least 1 point and 1 line to create point-line intersection points.
            </div>
          </div>
        )}

      </CardContent>
    </Card>
  )
}