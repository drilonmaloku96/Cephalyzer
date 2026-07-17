import { useState, useCallback } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Plus, Triangle } from 'lucide-react'
import { toast } from 'sonner'
import { useCephalometricStore } from '@/stores/cephalometric'

export function AddAngleDialog() {
  const [isOpen, setIsOpen] = useState(false)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [line1Id, setLine1Id] = useState('')
  const [line2Id, setLine2Id] = useState('')
  const [standardValue, setStandardValue] = useState(0)
  const [standardDeviation, setStandardDeviation] = useState(0)

  const {
    lines,
    angles,
    distances,
    addAngle,
    calculateAngle,
    templates,
    defaultTemplateId,
    updateTemplate
  } = useCephalometricStore()

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) {
      e.preventDefault()
    }

    // Basic validation
    if (!name.trim()) {
      alert('Please enter a name for the angle')
      return
    }

    // Names are the lookup key for standards, descriptions and template
    // wiring (shared across angles and distances) — duplicates corrupt them.
    const trimmedName = name.trim()
    if (
      angles.some(a => a.name === trimmedName) ||
      distances.some(d => d.name === trimmedName)
    ) {
      toast.error(`A measurement named "${trimmedName}" already exists`, {
        description: 'Measurement names must be unique — choose a different name.'
      })
      return
    }

    if (!line1Id || !line2Id) {
      alert('Please select two lines for the angle measurement')
      return
    }

    if (line1Id === line2Id) {
      alert('Please select two different lines')
      return
    }

    // Check if lines exist
    const line1 = lines.find(l => l.id === line1Id)
    const line2 = lines.find(l => l.id === line2Id)
    
    if (!line1 || !line2) {
      alert('Selected lines not found. Please try again.')
      return
    }

    const angleData = {
      name: name.trim(),
      description: description.trim() || '',
      type: 'line_line' as const,
      lineIds: [line1Id, line2Id] as [string, string],
      visible: true,
      isCustom: true,
      standardValue: standardValue || undefined,
      standardDeviation: standardDeviation || undefined
    }

    try {
      addAngle(angleData)
      
      // Reset form state
      setName('')
      setDescription('')
      setLine1Id('')
      setLine2Id('')
      setStandardValue(0)
      setStandardDeviation(0)
      setIsOpen(false)
      
    } catch (error) {
      console.error('Error adding angle:', error)
      alert('Failed to add angle. Please try again.')
    }
  }

  const canSubmit = name.trim() && line1Id && line2Id && lines.length >= 2

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="border-blue-600 text-blue-400 hover:bg-blue-700 hover:text-white"
        >
          <Triangle className="h-4 w-4 mr-2" />
          Add Angle
        </Button>
      </DialogTrigger>
      <DialogContent className="bg-gray-800 border-gray-700 max-w-md">
        <DialogHeader>
          <DialogTitle className="text-white">Add Custom Angle Measurement</DialogTitle>
          <DialogDescription className="text-sm text-gray-400">
            Create a custom angle measurement between two lines.
          </DialogDescription>
        </DialogHeader>
        
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Name */}
          <div className="space-y-2">
            <Label htmlFor="angle-name" className="text-gray-300">
              Measurement Name *
            </Label>
            <Input
              id="angle-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Custom Angle"
              className="bg-gray-700 border-gray-600 text-white"
            />
          </div>

          {/* Description */}
          <div className="space-y-2">
            <Label htmlFor="angle-description" className="text-gray-300">
              Description
            </Label>
            <Input
              id="angle-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional description"
              className="bg-gray-700 border-gray-600 text-white"
            />
          </div>



          {/* Line Selection */}
          <div className="space-y-3">
            <Label className="text-gray-300">Select Lines *</Label>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-xs text-gray-400">Line 1</Label>
                <Select key={`line1-${lines.length}`} value={line1Id} onValueChange={setLine1Id}>
                  <SelectTrigger className="bg-gray-700 border-gray-600 text-white">
                    <SelectValue placeholder="Line 1" />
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
              <div>
                <Label className="text-xs text-gray-400">Line 2</Label>
                <Select key={`line2-${lines.length}`} value={line2Id} onValueChange={setLine2Id}>
                  <SelectTrigger className="bg-gray-700 border-gray-600 text-white">
                    <SelectValue placeholder="Line 2" />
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

          {/* Standard Values */}
          <div className="space-y-3">
            <Label className="text-gray-300">Standard Values (Optional)</Label>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-xs text-gray-400">Standard (°)</Label>
                <Input
                  type="number"
                  value={standardValue || ''}
                  onChange={(e) => setStandardValue(Number(e.target.value))}
                  placeholder="0"
                  className="bg-gray-700 border-gray-600 text-white"
                />
              </div>
              <div>
                <Label className="text-xs text-gray-400">Deviation (±°)</Label>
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

          {/* Requirements */}
          {lines.length < 2 && (
            <div className="p-2 bg-amber-900/30 rounded border border-amber-800/50">
              <div className="text-xs text-amber-300">
                <strong>Requirements:</strong> You need at least 2 lines to create an angle. Create lines in the Lines tab first.
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="flex justify-end space-x-2 pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsOpen(false)}
              className="border-gray-600 text-gray-300 hover:bg-gray-700"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={!canSubmit}
              className="bg-blue-600 hover:bg-blue-700"
            >
              Add Angle
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}