import { useEffect, useState } from 'react'
import { Cloud, CloudOff, Check, Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'

export type AutoSaveStatus = 'idle' | 'saving' | 'saved' | 'error'

interface AutoSaveIndicatorProps {
  status: AutoSaveStatus
  lastSaveTime?: Date | null
  className?: string
}

/**
 * Visual indicator showing auto-save status
 * Displays in the top-right corner of the application
 */
export function AutoSaveIndicator({ status, lastSaveTime, className }: AutoSaveIndicatorProps) {
  const [visible, setVisible] = useState(false)
  const [timeAgo, setTimeAgo] = useState<string>('')

  // Show indicator when status changes
  useEffect(() => {
    if (status !== 'idle') {
      setVisible(true)
    }

    // Hide "saved" status after 3 seconds
    if (status === 'saved') {
      const timer = setTimeout(() => {
        setVisible(false)
      }, 3000)
      return () => clearTimeout(timer)
    }
  }, [status])

  // Update "time ago" every 10 seconds
  useEffect(() => {
    if (!lastSaveTime) return

    const updateTimeAgo = () => {
      const seconds = Math.floor((Date.now() - lastSaveTime.getTime()) / 1000)

      if (seconds < 60) {
        setTimeAgo('just now')
      } else if (seconds < 3600) {
        const minutes = Math.floor(seconds / 60)
        setTimeAgo(`${minutes}m ago`)
      } else {
        const hours = Math.floor(seconds / 3600)
        setTimeAgo(`${hours}h ago`)
      }
    }

    updateTimeAgo()
    const interval = setInterval(updateTimeAgo, 10000) // Update every 10 seconds

    return () => clearInterval(interval)
  }, [lastSaveTime])

  if (!visible) return null

  return (
    <div
      className={cn(
        'fixed top-4 right-4 z-50 flex items-center gap-2 px-3 py-2 rounded-lg shadow-lg',
        'border transition-all duration-200',
        status === 'saving' && 'bg-blue-950/90 border-blue-900/50 text-blue-300',
        status === 'saved' && 'bg-green-950/90 border-green-900/50 text-green-300',
        status === 'error' && 'bg-red-950/90 border-red-900/50 text-red-300',
        className
      )}
    >
      {/* Icon */}
      {status === 'saving' && <Loader2 className="w-4 h-4 animate-spin" />}
      {status === 'saved' && <Check className="w-4 h-4" />}
      {status === 'error' && <CloudOff className="w-4 h-4" />}

      {/* Text */}
      <div className="flex items-center gap-2 text-sm">
        {status === 'saving' && <span>Saving...</span>}
        {status === 'saved' && (
          <span>
            Saved {timeAgo}
          </span>
        )}
        {status === 'error' && <span>Save failed</span>}
      </div>
    </div>
  )
}

/**
 * Compact version for embedding in toolbars
 */
export function AutoSaveIndicatorCompact({ status, lastSaveTime }: AutoSaveIndicatorProps) {
  if (status === 'idle') {
    return (
      <div className="flex items-center gap-1.5 text-xs text-gray-500">
        <Cloud className="w-3.5 h-3.5" />
        <span>Auto-save ready</span>
      </div>
    )
  }

  return (
    <div
      className={cn(
        'flex items-center gap-1.5 text-xs',
        status === 'saving' && 'text-blue-400',
        status === 'saved' && 'text-green-400',
        status === 'error' && 'text-red-400'
      )}
    >
      {status === 'saving' && (
        <>
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
          <span>Saving...</span>
        </>
      )}
      {status === 'saved' && (
        <>
          <Check className="w-3.5 h-3.5" />
          <span>Saved</span>
        </>
      )}
      {status === 'error' && (
        <>
          <CloudOff className="w-3.5 h-3.5" />
          <span>Save failed</span>
        </>
      )}
    </div>
  )
}
