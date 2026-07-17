import React, { useState } from 'react'
import { ImageViewer } from './ImageViewer'
import { ClinicalNotes } from './ClinicalNotes'
import { Button } from '@/components/ui/button'
import { useCephalometricStore } from '@/stores/cephalometric'
import { useScrollIndicator } from '@/hooks/useScrollIndicator'
import { ChevronDown, Settings, Ruler } from 'lucide-react'

interface LeftSidebarProps {
  isVisible: boolean
  onToggle: () => void
}

export function LeftSidebar({ isVisible, onToggle }: LeftSidebarProps) {
  const { currentImage, measureToolActive, setMeasureToolActive } = useCephalometricStore()

  // Callback ref (not useRef) — the early return below means the node isn't
  // there at mount; the state update on attach re-triggers the hook's effect
  const [contentEl, setContentEl] = useState<HTMLDivElement | null>(null)
  const { showArrow, scrollDown } = useScrollIndicator(contentEl)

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
        <div className="flex-1 relative overflow-hidden">
          <div ref={setContentEl} className="h-full overflow-auto p-3 space-y-5">
            {/* Image Controls */}
            <div>
              <h3 className="text-xs font-medium text-gray-400 mb-2.5">Image Controls</h3>
              <ImageViewer />
            </div>

            {/* Tools */}
            <div>
              <h3 className="text-xs font-medium text-gray-400 mb-2.5">Tools</h3>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setMeasureToolActive(!measureToolActive)}
                className={`w-full border-gray-500 hover:border-gray-400 ${
                  measureToolActive
                    ? 'bg-emerald-900/40 text-emerald-300 border-emerald-600/60 hover:bg-emerald-900/60'
                    : 'bg-gray-800 text-gray-400 hover:bg-gray-600 hover:text-white'
                }`}
                title="Click two points on the image to measure the distance between them"
              >
                <Ruler className="h-4 w-4 mr-2" />
                Measure Distance{measureToolActive ? ': On' : ''}
              </Button>
            </div>

            {/* Clinical Notes */}
            <div>
              <h3 className="text-xs font-medium text-gray-400 mb-2.5">Clinical Notes</h3>
              <ClinicalNotes />
            </div>
          </div>

          {showArrow && (
            <button
              onClick={scrollDown}
              className="absolute bottom-2 left-1/2 -translate-x-1/2 z-50 h-7 w-7 flex items-center justify-center rounded-full bg-gray-800/90 border border-gray-700/60 text-gray-400 hover:text-gray-200 hover:bg-gray-700/90 shadow-lg transition-colors"
              title="Scroll for more"
            >
              <ChevronDown className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
