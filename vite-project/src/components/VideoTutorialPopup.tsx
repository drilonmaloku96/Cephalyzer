import { useState, useEffect } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { PlayCircle, X } from 'lucide-react'

interface VideoTutorialPopupProps {
  forceShow?: boolean
  onClose?: () => void
}

export function VideoTutorialPopup({ forceShow = false, onClose }: VideoTutorialPopupProps) {
  const [isOpen, setIsOpen] = useState(false)

  // Extract video ID from YouTube URL
  const videoId = 'o3Pj1aYGgIQ'
  const videoUrl = `https://www.youtube.com/watch?v=${videoId}`
  const thumbnailUrl = `https://img.youtube.com/vi/${videoId}/maxresdefault.jpg`

  useEffect(() => {
    // If forceShow is true, open the popup
    if (forceShow) {
      setIsOpen(true)
      return
    }

    // Check if user has already dismissed the popup
    const hasSeenPopup = localStorage.getItem('cephalyzer-tutorial-seen')

    // Only show on web, not in Electron
    const isWeb = !window.electronAPI?.isElectron

    if (!hasSeenPopup && isWeb) {
      // Show popup after a short delay for better UX
      const timer = setTimeout(() => {
        setIsOpen(true)
      }, 1500)

      return () => clearTimeout(timer)
    }
  }, [forceShow])

  const handleWatchVideo = () => {
    // Mark as seen only if not forced open
    if (!forceShow) {
      localStorage.setItem('cephalyzer-tutorial-seen', 'true')
    }

    // Open YouTube video in new tab
    window.open(videoUrl, '_blank', 'noopener,noreferrer')

    // Close popup
    setIsOpen(false)
    onClose?.()
  }

  const handleDismiss = () => {
    // Mark as seen only if not forced open
    if (!forceShow) {
      localStorage.setItem('cephalyzer-tutorial-seen', 'true')
    }

    // Close popup
    setIsOpen(false)
    onClose?.()
  }

  const handleDismissTemporary = () => {
    // Just close popup without marking as seen (will show again on next visit)
    setIsOpen(false)
    onClose?.()
  }

  const handleClose = (open: boolean) => {
    setIsOpen(open)
    if (!open) {
      onClose?.()
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent className="bg-gray-900 border-gray-700 text-white max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-white flex items-center gap-2">
            <PlayCircle className="h-5 w-5 text-blue-500" />
            Welcome to Cephalyzer!
          </DialogTitle>
          <DialogDescription className="text-gray-300 mt-3">
            New to cephalometric analysis? Watch our quick tutorial video to learn how to use all the features effectively.
          </DialogDescription>
        </DialogHeader>

        <div className="mt-4 space-y-4">
          {/* YouTube Thumbnail */}
          <div
            className="relative rounded-lg overflow-hidden cursor-pointer group"
            onClick={handleWatchVideo}
          >
            <img
              src={thumbnailUrl}
              alt="Cephalyzer Tutorial Video"
              className="w-full h-auto object-cover"
              onError={(e) => {
                // Fallback to HD thumbnail if maxres doesn't exist
                e.currentTarget.src = `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`
              }}
            />
            {/* Play button overlay */}
            <div className="absolute inset-0 bg-black bg-opacity-40 flex items-center justify-center group-hover:bg-opacity-50 transition-all">
              <div className="bg-red-600 rounded-full p-4 group-hover:scale-110 transition-transform">
                <PlayCircle className="h-12 w-12 text-white" fill="white" />
              </div>
            </div>
            {/* Duration badge (optional) */}
            <div className="absolute bottom-2 right-2 bg-black bg-opacity-80 text-white text-xs px-2 py-1 rounded">
              Tutorial Video
            </div>
          </div>

          <div className="bg-gray-800 border border-gray-700 rounded-lg p-4">
            <h3 className="text-sm font-semibold text-gray-200 mb-2">What you'll learn:</h3>
            <ul className="text-xs text-gray-400 space-y-1">
              <li>• How to upload and calibrate X-ray images</li>
              <li>• Placing anatomical landmarks accurately</li>
              <li>• Understanding measurement analysis</li>
              <li>• Using templates and comparison mode</li>
              <li>• Exporting professional reports</li>
            </ul>
          </div>

          <div className="flex gap-3">
            <Button
              onClick={handleWatchVideo}
              className="flex-1 bg-blue-600 hover:bg-blue-700 text-white"
            >
              <PlayCircle className="h-4 w-4 mr-2" />
              Watch Tutorial
            </Button>

            <Button
              onClick={handleDismiss}
              variant="outline"
              className="flex-1 border-gray-600 bg-gray-800 text-gray-200 hover:bg-gray-700"
            >
              Don't Show Again
            </Button>
          </div>

          <Button
            onClick={handleDismissTemporary}
            variant="ghost"
            className="w-full text-gray-400 hover:text-gray-200 hover:bg-gray-800 text-sm"
          >
            Maybe Later
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}