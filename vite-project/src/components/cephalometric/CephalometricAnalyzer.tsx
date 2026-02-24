import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from '@/components/ui/resizable'
import {
  Upload,
  Settings,
  Save,
  Download,
  Ruler,
  FolderOpen,
  Minimize2,
  X,
  Box,
  BarChart3,
  PanelRightOpen,
  PanelRightClose
} from 'lucide-react'
import { ImageUpload } from './ImageUpload'
import { ImageViewer } from './ImageViewer'
import { ImageCanvas } from './ImageCanvas'
import { ClinicalNotes } from './ClinicalNotes'
import { ConfigurationTabs } from './ConfigurationTabs'
import { LeftSidebar } from './LeftSidebar'
import { Analysis } from './Analysis'
import { TemplateManager } from './TemplateManager'
import { ExportDialog } from './ExportDialog'
import { LoadDialog } from './LoadDialog'
import { FloatingPointIndicator } from './FloatingPointIndicator'
import { HarmonyBox } from './HarmonyBox'
import { SettingsDialog } from './SettingsDialog'
import { useCephalometricStore } from '@/stores/cephalometric'
import { ComparisonPage } from './ComparisonPage'
import { AutoSaveIndicator } from '@/components/AutoSaveIndicator'
import { startAutoSave } from '@/lib/store-autosave'

export function CephalometricAnalyzer() {
  const {
    currentImage,
    referenceScale,
    getPointsForCurrentImage,
    lines,
    angles,
    setCurrentImage,
    showHarmonyBox,
    setShowHarmonyBox,
    patientName,
    setPatientName,
    undoLastPoint,
    startPlacementSequence,
    isPlacingPoint,
    isPlacingSequence,
    isLoadingCephFile,
    autoSaveStatus,
    lastAutoSaveTime
  } = useCephalometricStore()

  const [showUpload, setShowUpload] = useState(!currentImage)
  const [allSectionsCollapsed, setAllSectionsCollapsed] = useState(false)
  const [showComparisonPage, setShowComparisonPage] = useState(false)
  const [rightSidebarVisible, setRightSidebarVisible] = useState(true)
  const currentImagePoints = getPointsForCurrentImage()

  // Auto-hide upload when image is loaded
  useEffect(() => {
    console.log('CephalometricAnalyzer: currentImage updated:', {
      hasImage: !!currentImage,
      imageId: currentImage?.id,
      fileName: currentImage?.file?.name,
      showUpload: showUpload
    })
    
    if (currentImage) {
      setShowUpload(false)
    }
  }, [currentImage, showUpload])

  // Add keyboard shortcut for undo (Ctrl+Z)
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      // Ctrl+Z for undo
      if (event.ctrlKey && event.key === 'z' && !event.shiftKey) {
        event.preventDefault()
        undoLastPoint()
      }
    }

    // Add event listener to document
    document.addEventListener('keydown', handleKeyDown)

    // Cleanup
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [undoLastPoint])

  // Auto-start placement sequence when there are unplaced points (works even when right sidebar is hidden)
  useEffect(() => {
    const unplacedPoints = currentImagePoints.filter(p =>
      (p.x < 0 || p.y < 0) && p.type !== 'intersection'
    )
    if (unplacedPoints.length > 0 && !isPlacingSequence && !isPlacingPoint && currentImage && !isLoadingCephFile) {
      startPlacementSequence()
    }
  }, [currentImagePoints, isPlacingSequence, isPlacingPoint, currentImage, startPlacementSequence, isLoadingCephFile])

  // Auto-save disabled
  // useEffect(() => {
  //   const cleanup = startAutoSave()

  //   return () => {
  //     cleanup() // Stop auto-save on unmount
  //   }
  // }, [])

  const handleExportData = () => {
    const data = {
      image: currentImage?.file.name,
      points: currentImagePoints,
      lines: lines,
      angles: angles,
      referenceScale: referenceScale,
      timestamp: new Date().toISOString()
    }
    
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `cephalometric-analysis-${Date.now()}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  // If comparison page is open, render it instead of the main app
  if (showComparisonPage) {
    return <ComparisonPage onBack={() => setShowComparisonPage(false)} />
  }

  return (
    <div className="h-screen bg-gray-950">
      {/* Header */}
      <header className="bg-gray-900/95 backdrop-blur-xl border-b border-gray-800/60 px-5 py-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img
              src="/cephalyzer-logo.jpg"
              alt="Cephalyzer"
              className="h-10 w-auto object-contain rounded-md"
            />
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-base font-semibold tracking-tight text-white">Cephalyzer</h1>
                {patientName && (
                  <div className="bg-gray-800 border border-gray-700/50 rounded-md px-2.5 py-0.5">
                    <span className="text-xs font-medium text-gray-300">
                      {patientName}
                    </span>
                  </div>
                )}
              </div>
              <p className="text-xs text-gray-500">Cephalometric tracing & analysis</p>
            </div>
          </div>

          {/* Center - Control Buttons */}
          <div className="flex items-center gap-0.5 bg-gray-800/50 rounded-md p-0.5 border border-gray-700/40">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                console.log('Harmony Box button clicked')
                setShowHarmonyBox(true)
              }}
              className="text-gray-400 hover:bg-gray-700/50 hover:text-gray-200 h-8 px-3 text-xs"
              title="Open Harmony Box"
            >
              <Box className="h-4 w-4 mr-1.5" />
              Harmony Box
            </Button>

            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShowComparisonPage(true)}
              className="text-gray-400 hover:bg-gray-700/50 hover:text-gray-200 h-8 px-3 text-xs"
              title="Open Comparison Mode"
            >
              <BarChart3 className="h-4 w-4 mr-1.5" />
              Compare
            </Button>
          </div>
          <div className="flex items-center gap-1.5">
            <LoadDialog />
            {currentImage && (
              <>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setCurrentImage(null)
                    setPatientName(null)
                    setShowUpload(true)
                  }}
                  disabled={!currentImage}
                  className="text-gray-400 hover:bg-gray-800/60 hover:text-gray-200 h-8 px-3 text-xs disabled:opacity-40"
                >
                  <X className="h-4 w-4 mr-1.5" />
                  Clear
                </Button>
                <ExportDialog />
                <div className="w-px h-5 bg-gray-700/30 mx-0.5" />
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setRightSidebarVisible(!rightSidebarVisible)}
                  className="bg-purple-500/8 text-purple-400/70 hover:bg-purple-500/12 hover:text-purple-300 border border-purple-500/20 h-8 w-8 p-0 transition-all"
                  title={rightSidebarVisible ? 'Hide configuration panel' : 'Show configuration panel'}
                >
                  {rightSidebarVisible ? (
                    <PanelRightClose className="h-4 w-4" />
                  ) : (
                    <PanelRightOpen className="h-4 w-4" />
                  )}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setAllSectionsCollapsed(!allSectionsCollapsed)}
                  className="text-gray-400 hover:bg-gray-800/60 hover:text-gray-200 h-8 w-8 p-0"
                  title={allSectionsCollapsed ? 'Expand all sections' : 'Collapse all sections'}
                >
                  <Minimize2 className="h-4 w-4" />
                </Button>
              </>
            )}
          </div>
        </div>
      </header>
      {/* Subtle divider */}
      <div className="h-px bg-gray-800/60" />

      {/* Main Content */}
      <div className="flex h-[calc(100vh-57px)]">
        <ResizablePanelGroup direction="horizontal" className="flex-1">
          {/* Left Panel - Image and Controls */}
          <ResizablePanel defaultSize={65} minSize={45}>
            <div className="h-full flex flex-col bg-gray-900 relative">
              {/* Left Sidebar */}
              <LeftSidebar
                isVisible={true}
                onToggle={() => {}}
              />

              {/* Settings Button and Image Upload (auto-hide after upload) */}
              {(!currentImage || showUpload) && (
                <div className="p-3 border-b border-gray-800/50 space-y-3">
                  <div className="flex justify-end">
                    <SettingsDialog />
                  </div>
                  <ImageUpload />
                </div>
              )}

              {/* Main Canvas Area */}
              <div className={`flex-1 overflow-hidden relative py-3 pr-3 ${currentImage ? 'pl-[252px]' : 'pl-3'}`}>
                {currentImage ? (
                  <div className="relative h-full">
                    <ImageCanvas />
                    <FloatingPointIndicator />
                  </div>
                ) : (
                  <div className="h-full flex items-center justify-center">
                    <div className="text-center max-w-xs">
                      <div className="mx-auto mb-5 w-14 h-14 rounded-xl bg-gray-800/80 border border-gray-700/50 flex items-center justify-center">
                        <Upload className="h-6 w-6 text-gray-500" />
                      </div>
                      <h3 className="text-base font-medium text-gray-200 mb-1.5">
                        Upload a Cephalometric Image
                      </h3>
                      <p className="text-gray-500 text-sm">
                        Upload an X-ray image to begin analysis
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </ResizablePanel>

          {rightSidebarVisible && (
            <>
              <ResizableHandle withHandle className="bg-purple-500/20 hover:bg-purple-500/25 transition-colors duration-200" />

              {/* Right Panel - Continuous Scrollable Toolbar */}
              <ResizablePanel defaultSize={35} minSize={25}>
                <div className="h-full overflow-auto relative">
                  {/* Purple tint overlay */}
                  <div className="absolute inset-0 bg-gradient-to-br from-purple-500/28 via-purple-600/22 to-purple-700/25 pointer-events-none" />
                  <div className="relative h-full bg-gray-900/80">
                    <ConfigurationTabs
                      allSectionsCollapsed={allSectionsCollapsed}
                      onToggleAllSections={setAllSectionsCollapsed}
                    />
                  </div>
                </div>
              </ResizablePanel>
            </>
          )}
        </ResizablePanelGroup>
      </div>

      {/* Auto-save indicator - DISABLED */}
      {/* <AutoSaveIndicator
        status={autoSaveStatus}
        lastSaveTime={lastAutoSaveTime}
      /> */}

      {/* Harmony Box Overlay */}
      {showHarmonyBox && <HarmonyBox />}
    </div>
  )
}