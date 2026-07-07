import { useCallback } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Slider } from '@/components/ui/slider'
import { Label } from '@/components/ui/label'
import {
  RotateCcw,
  Sun,
  Contrast,
  Eye,
  EyeOff,
  User,
  Layers,
  MousePointer2
} from 'lucide-react'
import { useCephalometricStore } from '@/stores/cephalometric'

export function ImageViewer() {
  const {
    currentImage,
    updateImageSettings,
    pointsVisible,
    togglePointsVisibility,
    linesVisible,
    toggleLinesVisibility,
    softTissueVisible,
    toggleSoftTissueVisibility,
    anatomicalOverlayVisible,
    toggleAnatomicalOverlay,
    scrollWheelZoom,
    toggleScrollWheelZoom,
    viewport,
    setViewport
  } = useCephalometricStore()


  const handleBrightnessChange = useCallback((value: number[]) => {
    if (currentImage) {
      updateImageSettings(currentImage.id, { brightness: value[0] })
    }
  }, [currentImage, updateImageSettings])

  const handleContrastChange = useCallback((value: number[]) => {
    if (currentImage) {
      updateImageSettings(currentImage.id, { contrast: value[0] })
    }
  }, [currentImage, updateImageSettings])

  const handleZoomChange = useCallback((value: number[]) => {
    setViewport({ ...viewport, scale: value[0] / 100 })
  }, [viewport, setViewport])

  const handleResetView = useCallback(() => {
    // Reset viewport (zoom and pan)
    setViewport({ scale: 1, translateX: 0, translateY: 0 })

    // Reset brightness and contrast to defaults
    if (currentImage) {
      updateImageSettings(currentImage.id, {
        brightness: 100,
        contrast: 100
      })
    }
  }, [setViewport, currentImage, updateImageSettings])


  if (!currentImage) {
    return (
      <div className="flex items-center justify-center h-32 text-gray-500 text-sm">
        No image uploaded
      </div>
    )
  }


  return (
    <div className="space-y-4">
      {/* Brightness Control */}
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <Sun className="h-4 w-4 text-gray-400" />
          <Label className="text-sm text-gray-300">Brightness</Label>
          <span className="text-xs text-gray-400 ml-auto">{currentImage.brightness}%</span>
        </div>
        <Slider
          value={[currentImage.brightness]}
          onValueChange={handleBrightnessChange}
          min={0}
          max={200}
          step={1}
          className="w-full"
        />
      </div>

      {/* Contrast Control */}
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <Contrast className="h-4 w-4 text-gray-400" />
          <Label className="text-sm text-gray-300">Contrast</Label>
          <span className="text-xs text-gray-400 ml-auto">{currentImage.contrast}%</span>
        </div>
        <Slider
          value={[currentImage.contrast]}
          onValueChange={handleContrastChange}
          min={0}
          max={200}
          step={1}
          className="w-full"
        />
      </div>

      {/* Zoom Control */}
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <RotateCcw className="h-4 w-4 text-gray-400" />
          <Label className="text-sm text-gray-300">Zoom</Label>
          <span className="text-xs text-gray-400 ml-auto">{Math.round(viewport.scale * 100)}%</span>
        </div>
        <Slider
          value={[viewport.scale * 100]}
          onValueChange={handleZoomChange}
          min={10}
          max={500}
          step={10}
          className="w-full"
        />
        <Button
          variant="outline"
          size="sm"
          onClick={handleResetView}
          className="border-gray-500 bg-gray-800 text-gray-200 hover:bg-gray-600 hover:text-white hover:border-gray-400 w-full"
        >
          <RotateCcw className="h-4 w-4 mr-2" />
          Reset View
        </Button>
      </div>

      {/* Scroll Wheel Zoom Toggle */}
      <div className="space-y-2">
        <Label className="text-sm text-gray-300">Scroll Wheel</Label>
        <Button
          variant="outline"
          size="sm"
          onClick={toggleScrollWheelZoom}
          className={`w-full border-gray-500 hover:border-gray-400 ${
            scrollWheelZoom
              ? 'bg-blue-900/40 text-blue-300 border-blue-600/60 hover:bg-blue-900/60'
              : 'bg-gray-800 text-gray-400 hover:bg-gray-600 hover:text-white'
          }`}
        >
          <MousePointer2 className="h-4 w-4 mr-2" />
          Scroll to Zoom: {scrollWheelZoom ? 'On' : 'Off'}
        </Button>
      </div>

      {/* View Controls */}
      <div className="space-y-2">
        <Label className="text-sm text-gray-300">View Controls</Label>
        <div className="grid grid-cols-1 gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={togglePointsVisibility}
            className="border-gray-500 bg-gray-800 text-gray-200 hover:bg-gray-600 hover:text-white hover:border-gray-400"
          >
            {pointsVisible ? <EyeOff className="h-4 w-4 mr-2" /> : <Eye className="h-4 w-4 mr-2" />}
            {pointsVisible ? 'Hide Points' : 'Show Points'}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={toggleLinesVisibility}
            className="border-gray-500 bg-gray-800 text-gray-200 hover:bg-gray-600 hover:text-white hover:border-gray-400"
          >
            {linesVisible ? <EyeOff className="h-4 w-4 mr-2" /> : <Eye className="h-4 w-4 mr-2" />}
            {linesVisible ? 'Hide Lines' : 'Show Lines'}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={toggleSoftTissueVisibility}
            className="border-gray-500 bg-gray-800 text-gray-200 hover:bg-gray-600 hover:text-white hover:border-gray-400"
          >
            <User className="h-4 w-4 mr-2" />
            {softTissueVisible ? 'Hide Soft Tissue' : 'Show Soft Tissue'}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={toggleAnatomicalOverlay}
            className="border-gray-500 bg-gray-800 text-gray-200 hover:bg-gray-600 hover:text-white hover:border-gray-400"
          >
            <Layers className="h-4 w-4 mr-2" />
            {anatomicalOverlayVisible ? 'Hide Overlays' : 'Show Overlays'}
          </Button>
        </div>
      </div>

    </div>
  )
}

