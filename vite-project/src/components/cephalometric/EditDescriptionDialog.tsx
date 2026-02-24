import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import { Edit3 } from 'lucide-react'
import { useCephalometricStore } from '@/stores/cephalometric'
import { MeasurementDescription } from '@/types/cephalometric'

interface EditDescriptionDialogProps {
  measurementName: string
}

export function EditDescriptionDialog({ measurementName }: EditDescriptionDialogProps) {
  const { measurementDescriptions, setMeasurementDescription, defaultTemplateId, updateTemplate } = useCephalometricStore()
  const [open, setOpen] = useState(false)
  const [descriptions, setDescriptions] = useState<MeasurementDescription>({
    negative2SD: '',
    negative1SD: '',
    positive1SD: '',
    positive2SD: ''
  })

  // Load existing descriptions when dialog opens
  useEffect(() => {
    if (open) {
      const existing = measurementDescriptions[measurementName] || {}
      setDescriptions({
        negative2SD: existing.negative2SD || '',
        negative1SD: existing.negative1SD || '',
        positive1SD: existing.positive1SD || '',
        positive2SD: existing.positive2SD || ''
      })
    }
  }, [open, measurementName, measurementDescriptions])

  const handleSave = () => {
    setMeasurementDescription(measurementName, descriptions)
    
    // Auto-save to current template if one is selected
    if (defaultTemplateId) {
      const updatedDescriptions = { ...measurementDescriptions, [measurementName]: descriptions }
      updateTemplate(defaultTemplateId, { measurementDescriptions: updatedDescriptions })
    }
    
    setOpen(false)
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="h-6 w-6 p-0 border-gray-500 bg-gray-800 text-gray-200 hover:bg-blue-600 hover:text-white hover:border-blue-400"
          title="Edit description"
        >
          <Edit3 className="h-3 w-3" />
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[600px] bg-gray-800 border-gray-700">
        <DialogHeader>
          <DialogTitle className="text-white">Edit Description for {measurementName}</DialogTitle>
          <DialogDescription className="text-gray-400">
            Set custom descriptions that will appear based on how much the measurement differs from the standard.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 py-4">
          <div className="space-y-2">
            <Label htmlFor="negative2SD" className="text-sm font-medium text-gray-300">
              2+ Standard Deviations Below (Very Low)
            </Label>
            <Textarea
              id="negative2SD"
              value={descriptions.negative2SD}
              onChange={(e) => setDescriptions(prev => ({ ...prev, negative2SD: e.target.value }))}
              placeholder="Description when measurement is 2 or more standard deviations below normal..."
              className="bg-gray-700 border-gray-600 text-white"
              rows={2}
            />
          </div>
          
          <div className="space-y-2">
            <Label htmlFor="negative1SD" className="text-sm font-medium text-gray-300">
              1-2 Standard Deviations Below (Low)
            </Label>
            <Textarea
              id="negative1SD"
              value={descriptions.negative1SD}
              onChange={(e) => setDescriptions(prev => ({ ...prev, negative1SD: e.target.value }))}
              placeholder="Description when measurement is 1-2 standard deviations below normal..."
              className="bg-gray-700 border-gray-600 text-white"
              rows={2}
            />
          </div>
          
          <div className="space-y-2">
            <Label htmlFor="positive1SD" className="text-sm font-medium text-gray-300">
              1-2 Standard Deviations Above (High)
            </Label>
            <Textarea
              id="positive1SD"
              value={descriptions.positive1SD}
              onChange={(e) => setDescriptions(prev => ({ ...prev, positive1SD: e.target.value }))}
              placeholder="Description when measurement is 1-2 standard deviations above normal..."
              className="bg-gray-700 border-gray-600 text-white"
              rows={2}
            />
          </div>
          
          <div className="space-y-2">
            <Label htmlFor="positive2SD" className="text-sm font-medium text-gray-300">
              2+ Standard Deviations Above (Very High)
            </Label>
            <Textarea
              id="positive2SD"
              value={descriptions.positive2SD}
              onChange={(e) => setDescriptions(prev => ({ ...prev, positive2SD: e.target.value }))}
              placeholder="Description when measurement is 2 or more standard deviations above normal..."
              className="bg-gray-700 border-gray-600 text-white"
              rows={2}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} className="border-gray-500 bg-gray-800 text-gray-200 hover:bg-gray-600 hover:text-white hover:border-gray-400">
            Cancel
          </Button>
          <Button onClick={handleSave} className="bg-blue-600 hover:bg-blue-700 text-white border-blue-600 hover:border-blue-700">
            Save Descriptions
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}