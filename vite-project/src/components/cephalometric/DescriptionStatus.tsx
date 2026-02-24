import { useCephalometricStore } from '@/stores/cephalometric'
import { Badge } from '@/components/ui/badge'
import { defaultMeasurementDescriptions } from '@/data/default-descriptions'

export function DescriptionStatus() {
  const { measurementDescriptions } = useCephalometricStore()
  
  const totalStandardMeasurements = Object.keys(defaultMeasurementDescriptions).length
  const populatedDescriptions = Object.keys(measurementDescriptions).length
  
  return (
    <Badge variant="outline" className="text-xs border-gray-600 text-gray-400">
      Descriptions: {populatedDescriptions}/{totalStandardMeasurements}
    </Badge>
  )
}