import { useEffect, useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { toast } from 'sonner'
import { useCephalometricStore } from '@/stores/cephalometric'

/**
 * Names a freshly placed freehand measurement. Opens when the measure tool
 * completes a two-click pair (namingFreehandDistanceId in ui-slice). Saving
 * keeps the measurement under the entered name; cancelling (button, X,
 * Escape, outside click) removes it entirely — an unnamed accidental pair
 * never lingers.
 */
export function NameDistanceDialog() {
  const {
    namingFreehandDistanceId,
    setNamingFreehandDistanceId,
    distances,
    updateDistance,
    removeDistance
  } = useCephalometricStore()

  const distance = namingFreehandDistanceId
    ? distances.find(d => d.id === namingFreehandDistanceId)
    : undefined

  const [name, setName] = useState('')

  useEffect(() => {
    if (distance) setName(distance.name)
  }, [distance?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!distance) return null

  const handleSave = () => {
    const trimmed = name.trim()
    if (trimmed && distances.some(d => d.name === trimmed && d.id !== distance.id)) {
      toast.error(`A measurement named "${trimmed}" already exists`, {
        description: 'Measurement names must be unique — choose a different name.'
      })
      return
    }
    if (trimmed) updateDistance(distance.id, { name: trimmed })
    setNamingFreehandDistanceId(null)
  }

  const handleCancel = () => {
    removeDistance(distance.id) // cascades: removes the two freehand endpoints too
    setNamingFreehandDistanceId(null)
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) handleCancel() }}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Name this measurement</DialogTitle>
          <DialogDescription>
            {distance.value !== undefined
              ? `Measured distance: ${distance.value.toFixed(1)} mm`
              : 'No reference scale set — place IP1 and IP2 to measure this distance in millimeters.'}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="freehand-distance-name">Name</Label>
          <Input
            id="freehand-distance-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                handleSave()
              }
            }}
            placeholder="e.g. Airway Width"
            autoFocus
            onFocus={(e) => e.target.select()}
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={handleCancel}>
            Discard
          </Button>
          <Button onClick={handleSave}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
