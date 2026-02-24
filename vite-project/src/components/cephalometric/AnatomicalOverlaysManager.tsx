import React from 'react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import { useCephalometricStore } from '@/stores/cephalometric'
import { 
  Eye,
  EyeOff,
  Shapes
} from 'lucide-react'

export function AnatomicalOverlaysManager() {
  const { 
    anatomicalOverlayVisible, 
    toggleAnatomicalOverlay,
    individualOverlayVisibility,
    setIndividualOverlayVisibility
  } = useCephalometricStore()

  const overlayItems = [
    {
      key: 'nasalFloor' as const,
      label: 'Nasal Floor',
      description: 'Outline of nasal floor based on Spp, Spa, and A points'
    },
    {
      key: 'cranialBase' as const,
      label: 'Cranial Base',
      description: 'Cranial base outline based on Ba and S points'
    },
    {
      key: 'mandible' as const,
      label: 'Mandible',
      description: 'Mandible outline based on Ar, Go, Me, Gn, and Pog points'
    },
    {
      key: 'upperIncisor' as const,
      label: 'Upper Incisor',
      description: 'Upper incisor outline based on OK Ap1 and OK IS1 points'
    },
    {
      key: 'lowerIncisor' as const,
      label: 'Lower Incisor',
      description: 'Lower incisor outline based on UK IS1 and UK AP1 points'
    }
  ]


  return (
    <div className="space-y-4">
      {/* Master Toggle */}
      <div className="space-y-3">
        <Button
          variant={anatomicalOverlayVisible ? "default" : "outline"}
          size="sm"
          onClick={toggleAnatomicalOverlay}
          className={`w-full justify-start ${
            anatomicalOverlayVisible 
              ? "bg-blue-600 hover:bg-blue-700 text-white border-blue-600" 
              : "border-gray-600 bg-gray-800 text-gray-300 hover:bg-gray-700 hover:text-white"
          }`}
        >
          <Shapes className="h-4 w-4 mr-2" />
          {anatomicalOverlayVisible ? 'Hide All Overlays' : 'Show All Overlays'}
        </Button>
        <p className="text-xs text-gray-400">
          Master toggle to show/hide all anatomical overlays
        </p>
      </div>

      <Separator className="bg-gray-700" />

      {/* Individual Overlay Controls */}
      {anatomicalOverlayVisible && (
        <div className="space-y-3">
          <h4 className="text-sm font-medium text-gray-300">Individual Overlays</h4>
          <div className="space-y-3">
            {overlayItems.map((item) => (
              <div key={item.key} className="space-y-2">
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id={`overlay-${item.key}`}
                    checked={individualOverlayVisibility[item.key]}
                    onCheckedChange={(checked) => 
                      setIndividualOverlayVisibility(item.key, checked === true)
                    }
                  />
                  {individualOverlayVisibility[item.key] ? (
                    <Eye className="h-4 w-4 text-blue-400" />
                  ) : (
                    <EyeOff className="h-4 w-4 text-gray-500" />
                  )}
                  <Label 
                    htmlFor={`overlay-${item.key}`}
                    className="text-sm text-gray-300 cursor-pointer"
                  >
                    {item.label}
                  </Label>
                </div>
                <p className="text-xs text-gray-500 ml-6">
                  {item.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}