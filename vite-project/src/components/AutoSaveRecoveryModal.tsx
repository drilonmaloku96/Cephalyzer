import { useState, useEffect } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Clock, AlertTriangle, CheckCircle, XCircle } from 'lucide-react'
import { hasAutoSaveData, getAutoSaveTimestamp, getAutoSaveAge, formatTimeAgo, clearAutoSave } from '@/lib/autosave'

interface AutoSaveRecoveryModalProps {
  onRestore: () => void
  onDiscard: () => void
}

/**
 * Modal that appears when auto-saved data is detected
 * Allows user to restore or discard previous work
 */
export function AutoSaveRecoveryModal({ onRestore, onDiscard }: AutoSaveRecoveryModalProps) {
  const [open, setOpen] = useState(false)
  const [timestamp, setTimestamp] = useState<Date | null>(null)
  const [ageSeconds, setAgeSeconds] = useState<number | null>(null)

  useEffect(() => {
    // Check for auto-save data on mount
    if (hasAutoSaveData()) {
      const ts = getAutoSaveTimestamp()
      const age = getAutoSaveAge()

      setTimestamp(ts)
      setAgeSeconds(age)
      setOpen(true)

      console.log('💾 Auto-save data detected, showing recovery modal')
    }
  }, [])

  const handleRestore = () => {
    setOpen(false)
    onRestore()
  }

  const handleDiscard = () => {
    clearAutoSave()
    setOpen(false)
    onDiscard()
  }

  if (!timestamp || ageSeconds === null) {
    return null
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-amber-500" />
            <DialogTitle>Recover Previous Work?</DialogTitle>
          </div>
          <DialogDescription>
            We found unsaved work from a previous session.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Timestamp Info */}
          <Alert>
            <Clock className="w-4 h-4" />
            <AlertDescription>
              <div className="space-y-1">
                <p className="font-medium">Last saved:</p>
                <p className="text-sm text-gray-400">
                  {timestamp.toLocaleString()}
                </p>
                <p className="text-xs text-gray-500">
                  ({formatTimeAgo(ageSeconds)})
                </p>
              </div>
            </AlertDescription>
          </Alert>

          {/* Options */}
          <div className="space-y-2">
            <div className="flex items-start gap-2 p-3 rounded-lg border border-green-900/50 bg-green-950/30">
              <CheckCircle className="w-4 h-4 text-green-400 mt-0.5 flex-shrink-0" />
              <div className="flex-1">
                <p className="text-sm font-medium text-green-300">Restore Previous Work</p>
                <p className="text-xs text-green-400/70 mt-1">
                  Continue where you left off with all your points, lines, and measurements intact.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2 p-3 rounded-lg border border-red-900/50 bg-red-950/30">
              <XCircle className="w-4 h-4 text-red-400 mt-0.5 flex-shrink-0" />
              <div className="flex-1">
                <p className="text-sm font-medium text-red-300">Start Fresh</p>
                <p className="text-xs text-red-400/70 mt-1">
                  Discard the saved work and begin a new analysis. This cannot be undone.
                </p>
              </div>
            </div>
          </div>
        </div>

        <DialogFooter className="flex gap-2 sm:gap-2">
          <Button
            variant="outline"
            onClick={handleDiscard}
            className="flex-1 border-red-900/50 hover:bg-red-950/50 hover:text-red-300"
          >
            <XCircle className="w-4 h-4 mr-2" />
            Start Fresh
          </Button>
          <Button
            onClick={handleRestore}
            className="flex-1 bg-green-600 hover:bg-green-700"
          >
            <CheckCircle className="w-4 h-4 mr-2" />
            Restore Work
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
