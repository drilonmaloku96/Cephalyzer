import { useState, useEffect } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Badge } from '@/components/ui/badge'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { 
  Plus, 
  Trash2, 
  Edit2,
  Minus,
  Eye,
  EyeOff,
  ChevronDown,
  ChevronUp,
  Palette,
  ArrowLeftRight,
  Maximize,
  ArrowUpDown,
  Settings
} from 'lucide-react'
import { useCephalometricStore } from '@/stores/cephalometric'
import { Line } from '@/types/cephalometric'
import { toast } from 'sonner'

export function LineManager() {
  const {
    lines,
    currentImage,
    addLine,
    updateLine,
    removeLine,
    getPointsForCurrentImage,
    getPointById,
    calculatePixelDistance,
    calculateRealWorldDistance
  } = useCephalometricStore()

  const [newLineName, setNewLineName] = useState('')
  const [selectedPoint1, setSelectedPoint1] = useState('')
  const [selectedPoint2, setSelectedPoint2] = useState('')
  const [editingLineId, setEditingLineId] = useState<string | null>(null)
  const [editingName, setEditingName] = useState('')
  const [isAddLineOpen, setIsAddLineOpen] = useState(false)
  const [colorPickerOpenFor, setColorPickerOpenFor] = useState<string | null>(null)
  const [isGlobalControlsOpen, setIsGlobalControlsOpen] = useState(false)
  const [globalColorPickerOpen, setGlobalColorPickerOpen] = useState(false)

  // Available colors for lines
  const lineColors = [
    { name: 'Default', value: '', color: '#9ca3af' },
    { name: 'Blue', value: '#3b82f6', color: '#3b82f6' },
    { name: 'Red', value: '#ef4444', color: '#ef4444' },
    { name: 'Orange', value: '#f97316', color: '#f97316' },
    { name: 'Yellow', value: '#eab308', color: '#eab308' }
  ]

  // Freehand endpoints are per-measurement patient data — not selectable landmarks
  const currentImagePoints = getPointsForCurrentImage().filter((p) => p.type !== 'freehand')

  // Close color pickers when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (colorPickerOpenFor && !(event.target as Element).closest('.color-picker-container')) {
        setColorPickerOpenFor(null)
      }
      if (globalColorPickerOpen && !(event.target as Element).closest('.global-color-picker-container')) {
        setGlobalColorPickerOpen(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [colorPickerOpenFor, globalColorPickerOpen])

  const handleAddLine = () => {
    if (!currentImage || !newLineName.trim() || !selectedPoint1 || !selectedPoint2) return

    if (selectedPoint1 === selectedPoint2) {
      alert('Please select two different points')
      return
    }

    // Line names are the lookup key for template restore, intersection
    // wiring and angle descriptions — duplicates make those ambiguous.
    const trimmedName = newLineName.trim()
    if (lines.some(l => l.name === trimmedName)) {
      toast.error(`A line named "${trimmedName}" already exists`, {
        description: 'Line names must be unique — choose a different name.'
      })
      return
    }

    const line: Omit<Line, 'id'> = {
      name: trimmedName,
      pointIds: [selectedPoint1, selectedPoint2],
      visible: false,
      color: '', // Default — uses canvas grey/white style
      extendedMode: false // Default to non-extended (point-to-point)
    }
    
    addLine(line)
    setNewLineName('')
    setSelectedPoint1('')
    setSelectedPoint2('')
  }

  const handleEditLine = (lineId: string, currentName: string) => {
    setEditingLineId(lineId)
    setEditingName(currentName)
  }

  const handleSaveEdit = () => {
    if (editingLineId && editingName.trim()) {
      const trimmedName = editingName.trim()
      if (lines.some(l => l.name === trimmedName && l.id !== editingLineId)) {
        toast.error(`A line named "${trimmedName}" already exists`, {
          description: 'Line names must be unique — choose a different name.'
        })
        return
      }
      updateLine(editingLineId, { name: trimmedName })
      setEditingLineId(null)
      setEditingName('')
    }
  }

  const handleCancelEdit = () => {
    setEditingLineId(null)
    setEditingName('')
  }

  const handleToggleVisibility = (lineId: string, currentVisibility: boolean) => {
    updateLine(lineId, { visible: !currentVisibility })
  }

  const handleRemoveLine = (lineId: string) => {
    removeLine(lineId)
  }

  const handleColorChange = (lineId: string, color: string | undefined) => {
    updateLine(lineId, { color })
    setColorPickerOpenFor(null)
  }

  const handleToggleExtendedMode = (lineId: string, currentExtendedMode: boolean | undefined) => {
    updateLine(lineId, { extendedMode: !currentExtendedMode })
  }

  // Global controls
  const handleToggleAllVisibility = () => {
    const hasVisibleLines = lines.some(line => line.visible)
    const newVisibility = !hasVisibleLines
    
    lines.forEach(line => {
      updateLine(line.id, { visible: newVisibility })
    })
  }

  const handleToggleAllExtendedMode = () => {
    const hasExtendedLines = lines.some(line => line.extendedMode)
    const newExtendedMode = !hasExtendedLines
    
    lines.forEach(line => {
      updateLine(line.id, { extendedMode: newExtendedMode })
    })
  }

  const handleChangeAllColors = (color: string) => {
    lines.forEach(line => {
      updateLine(line.id, { color })
    })
    setGlobalColorPickerOpen(false)
  }

  const getLineDistance = (line: Line) => {
    const pixelDistance = calculatePixelDistance(line.pointIds[0], line.pointIds[1])
    const realWorldDistance = calculateRealWorldDistance(line.pointIds[0], line.pointIds[1])
    
    return {
      pixels: pixelDistance ? Math.round(pixelDistance) : null,
      realWorld: realWorldDistance ? realWorldDistance.toFixed(2) : null
    }
  }


  return (
    <Card className="bg-gray-800 border-gray-700">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-sm text-white">
          <Minus className="h-4 w-4" />
          Line Management
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {/* Add New Line - Collapsible */}
        <Collapsible open={isAddLineOpen} onOpenChange={setIsAddLineOpen}>
          <div className="border border-gray-600 rounded-lg bg-gray-700/50">
            <CollapsibleTrigger asChild>
              <Button
                variant="ghost"
                className="w-full justify-between p-3 h-auto hover:bg-gray-700/30"
              >
                <Label className="text-xs font-medium text-gray-300 cursor-pointer">Add New Line</Label>
                {isAddLineOpen ? (
                  <ChevronUp className="h-4 w-4 text-gray-400" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-gray-400" />
                )}
              </Button>
            </CollapsibleTrigger>
            <CollapsibleContent className="px-3 pb-3">
              <div className="space-y-2">
                <Input
                  placeholder="Line name"
                  value={newLineName}
                  onChange={(e) => setNewLineName(e.target.value)}
                  disabled={!currentImage}
                  className="bg-gray-700 border-gray-600 text-white placeholder-gray-400 text-xs h-7"
                />
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <Label className="text-xs text-gray-300">First Point</Label>
                    <Select value={selectedPoint1} onValueChange={setSelectedPoint1}>
                      <SelectTrigger className="bg-gray-700 border-gray-600 text-white h-7">
                        <SelectValue placeholder="Select first point" />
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
                    <Label className="text-xs text-gray-300">Second Point</Label>
                    <Select value={selectedPoint2} onValueChange={setSelectedPoint2}>
                      <SelectTrigger className="bg-gray-700 border-gray-600 text-white h-7">
                        <SelectValue placeholder="Select second point" />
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
                </div>
                <Button
                  onClick={handleAddLine}
                  disabled={!currentImage || !newLineName.trim() || !selectedPoint1 || !selectedPoint2}
                  className="w-full bg-blue-600 hover:bg-blue-700 text-xs h-7"
                >
                  <Plus className="h-3 w-3 mr-1" />
                  Add Line
                </Button>
              </div>
            </CollapsibleContent>
          </div>
        </Collapsible>

        {/* Lines List */}
        <div className="space-y-2">
          <Label className="text-xs font-medium text-gray-300">
            Lines ({lines.length})
          </Label>
          
          {lines.length === 0 ? (
            <p className="text-xs text-gray-400 text-center py-4">
              No lines created yet
            </p>
          ) : (
            <div className="space-y-1">
              {lines.map((line) => {
                const point1 = getPointById(line.pointIds[0])
                const point2 = getPointById(line.pointIds[1])
                const distance = getLineDistance(line)
                
                return (
                  <div
                    key={line.id}
                    className="p-2 border border-gray-600 bg-gray-700/30 hover:bg-gray-700/50 rounded-lg transition-colors"
                  >
                    <div className="flex items-center gap-2">
                      <div className="flex-1">
                        {editingLineId === line.id ? (
                          <div className="flex gap-2">
                            <Input
                              value={editingName}
                              onChange={(e) => setEditingName(e.target.value)}
                              className="h-8 bg-gray-700 border-gray-600 text-white"
                            />
                            <Button
                              size="sm"
                              onClick={handleSaveEdit}
                              className="text-xs"
                            >
                              Save
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={handleCancelEdit}
                              className="text-xs"
                            >
                              Cancel
                            </Button>
                          </div>
                        ) : (
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-medium text-white">{line.name}</span>
                              <Badge variant="outline" className="text-xs border-blue-500 text-blue-400">
                                Line
                              </Badge>
                            </div>
                            <div className="text-xs text-gray-300">
                              From: {point1?.name || 'Unknown'} → To: {point2?.name || 'Unknown'}
                            </div>
                            {distance.pixels && (
                              <div className="text-xs text-blue-400">
                                Distance: {distance.pixels}px
                                {distance.realWorld && ` (${distance.realWorld}mm)`}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleToggleVisibility(line.id, line.visible)}
                          className="text-gray-400 hover:text-white hover:bg-gray-700"
                          title={line.visible ? "Hide line" : "Show line"}
                        >
                          {line.visible ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleToggleExtendedMode(line.id, line.extendedMode)}
                          className="text-gray-400 hover:text-white hover:bg-gray-700"
                          title={line.extendedMode ? "Switch to point-to-point" : "Switch to extended line"}
                        >
                          {line.extendedMode ? <Maximize className="h-4 w-4" /> : <ArrowLeftRight className="h-4 w-4" />}
                        </Button>
                        <div className="relative color-picker-container">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setColorPickerOpenFor(colorPickerOpenFor === line.id ? null : line.id)}
                            className="text-gray-400 hover:text-white hover:bg-gray-700"
                            style={{ color: line.color || '#9ca3af' }}
                          >
                            <Palette className="h-4 w-4" />
                          </Button>
                          {colorPickerOpenFor === line.id && (
                            <div className="absolute top-8 right-0 z-50 bg-gray-900 border border-gray-600 rounded-lg p-3 shadow-xl min-w-[180px]">
                              <div className="text-xs text-gray-300 mb-2 font-medium">Line Color</div>
                              <div className="space-y-1">
                                {lineColors.map((colorOption) => (
                                  <button
                                    key={colorOption.name}
                                    onClick={() => handleColorChange(line.id, colorOption.value)}
                                    className={`w-full flex items-center gap-3 px-3 py-2 rounded-md hover:bg-gray-700 transition-colors ${
                                      (line.color === colorOption.value) || (!line.color && colorOption.value === '') ? 'bg-gray-700 ring-1 ring-gray-500' : ''
                                    }`}
                                  >
                                    <div
                                      className="w-4 h-4 rounded-full border-2 border-gray-500 flex-shrink-0"
                                      style={{ backgroundColor: colorOption.color }}
                                    />
                                    <span className="text-sm text-gray-200 flex-1 text-left">
                                      {colorOption.name}
                                    </span>
                                    {((line.color === colorOption.value) || (!line.color && colorOption.value === '')) && (
                                      <div className="w-2 h-2 bg-gray-400 rounded-full flex-shrink-0" />
                                    )}
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleEditLine(line.id, line.name)}
                          className="text-gray-400 hover:text-white hover:bg-gray-700"
                          title="Edit line name"
                        >
                          <Edit2 className="h-4 w-4" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            if (confirm(`Delete line "${line.name}"? This action cannot be undone.`)) {
                              handleRemoveLine(line.id)
                            }
                          }}
                          className="text-gray-400 hover:text-red-400 hover:bg-red-900/20"
                          title="Delete line"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>



        {/* Global Controls - Collapsible */}
        {lines.length > 0 && (
          <Collapsible open={isGlobalControlsOpen} onOpenChange={setIsGlobalControlsOpen}>
            <div className="border border-blue-600/50 rounded-lg bg-blue-900/10">
              <CollapsibleTrigger asChild>
                <Button
                  variant="ghost"
                  className="w-full justify-between p-3 h-auto hover:bg-blue-900/20"
                >
                  <Label className="text-xs font-medium text-blue-300 cursor-pointer">Global Line Controls</Label>
                  {isGlobalControlsOpen ? (
                    <ChevronUp className="h-4 w-4 text-blue-400" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-blue-400" />
                  )}
                </Button>
              </CollapsibleTrigger>
              <CollapsibleContent className="px-3 pb-3">
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    {/* Show/Hide All Lines */}
                    <Button
                      onClick={handleToggleAllVisibility}
                      variant="outline"
                      className="border-gray-600 bg-gray-700 text-gray-200 hover:bg-gray-600 hover:text-white hover:border-gray-500 text-xs h-8"
                    >
                      {lines.some(line => line.visible) ? (
                        <>
                          <EyeOff className="h-3 w-3 mr-1" />
                          Hide All
                        </>
                      ) : (
                        <>
                          <Eye className="h-3 w-3 mr-1" />
                          Show All
                        </>
                      )}
                    </Button>

                    {/* Toggle All Extended Mode */}
                    <Button
                      onClick={handleToggleAllExtendedMode}
                      variant="outline"
                      className="border-gray-600 bg-gray-700 text-gray-200 hover:bg-gray-600 hover:text-white hover:border-gray-500 text-xs h-8"
                    >
                      {lines.some(line => line.extendedMode) ? (
                        <>
                          <ArrowLeftRight className="h-3 w-3 mr-1" />
                          All P2P
                        </>
                      ) : (
                        <>
                          <Maximize className="h-3 w-3 mr-1" />
                          All Extended
                        </>
                      )}
                    </Button>
                  </div>

                  {/* Change All Colors */}
                  <div className="relative global-color-picker-container">
                    <Button
                      onClick={() => setGlobalColorPickerOpen(!globalColorPickerOpen)}
                      variant="outline"
                      className="w-full border-gray-600 bg-gray-700 text-gray-200 hover:bg-gray-600 hover:text-white hover:border-gray-500 text-xs h-8"
                    >
                      <Palette className="h-3 w-3 mr-1" />
                      Change All Colors
                    </Button>
                    
                    {globalColorPickerOpen && (
                      <div className="absolute top-10 left-0 right-0 z-50 bg-gray-900 border border-gray-600 rounded-lg p-3 shadow-xl">
                        <div className="text-xs text-gray-300 mb-2 font-medium">Set All Lines Color</div>
                        <div className="space-y-1">
                          {lineColors.map((colorOption) => (
                            <button
                              key={colorOption.name}
                              onClick={() => handleChangeAllColors(colorOption.value)}
                              className="w-full flex items-center gap-3 px-3 py-2 rounded-md hover:bg-gray-700 transition-colors"
                            >
                              <div 
                                className="w-4 h-4 rounded-full border-2 border-gray-500 flex-shrink-0"
                                style={{ backgroundColor: colorOption.color }}
                              />
                              <span className="text-sm text-gray-200 flex-1 text-left">
                                {colorOption.name}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </CollapsibleContent>
            </div>
          </Collapsible>
        )}

        {/* Line Instructions */}
        <div className="p-3 bg-gray-700 rounded-lg">
          <div className="text-sm text-white">
            <strong>Lines:</strong> Lines extend infinitely through the selected points. 
            They are not terminated at the point locations but continue beyond them.
          </div>
        </div>

        {/* Requirements */}
        {currentImagePoints.length < 2 && (
          <div className="p-2 bg-amber-900/30 rounded border border-amber-800/50">
            <div className="text-xs text-amber-300">
              <strong>Requirements:</strong> You need at least 2 points to create a line.
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}