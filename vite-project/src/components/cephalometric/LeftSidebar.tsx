import React from 'react'
import { ImageViewer } from './ImageViewer'
import { ClinicalNotes } from './ClinicalNotes'
import { useCephalometricStore } from '@/stores/cephalometric'
import { Settings } from 'lucide-react'

interface LeftSidebarProps {
  isVisible: boolean
  onToggle: () => void
}

export function LeftSidebar({ isVisible, onToggle }: LeftSidebarProps) {
  const { currentImage } = useCephalometricStore()

  // Only show the sidebar if there's an image
  if (!currentImage) {
    return null
  }

  return (
    <div className="absolute top-0 left-0 w-60 h-full bg-gray-900/98 backdrop-blur-sm border-r border-gray-800/50 z-30 shadow-lg shadow-black/15">
      <div className="h-full flex flex-col">
        {/* Header */}
        <div className="px-3 py-2.5 border-b border-gray-800/50">
          <div className="flex items-center gap-2">
            <Settings className="h-4 w-4 text-gray-500" />
            <span className="text-sm font-medium text-gray-300">Tools & Notes</span>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-auto p-3 space-y-5">
          {/* Image Controls */}
          <div>
            <h3 className="text-xs font-medium text-gray-400 mb-2.5">Image Controls</h3>
            <ImageViewer />
          </div>

          {/* Clinical Notes */}
          <div>
            <h3 className="text-xs font-medium text-gray-400 mb-2.5">Clinical Notes</h3>
            <ClinicalNotes />
          </div>
        </div>
      </div>
    </div>
  )
}
