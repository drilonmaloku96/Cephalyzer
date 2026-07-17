import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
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
  PanelRightClose,
  ChevronDown,
  Loader2,
  ArrowLeft
} from 'lucide-react'
import { toast } from 'sonner'
import { ImageUpload } from './ImageUpload'
import { ImageViewer } from './ImageViewer'
import { ImageCanvas } from './ImageCanvas'
import { ClinicalNotes } from './ClinicalNotes'
import { ConfigurationTabs } from './ConfigurationTabs'
import { LeftSidebar } from './LeftSidebar'
import { Analysis } from './Analysis'
import { TemplateManager } from './TemplateManager'
import { ExportDialog } from './ExportDialog'
import { LoadCephButton } from './LoadDialog'
import { FloatingPointIndicator } from './FloatingPointIndicator'
import { HarmonyBox } from './HarmonyBox'
import { SettingsDialog } from './SettingsDialog'
import { useCephalometricStore } from '@/stores/cephalometric'
import { ComparisonPage } from './ComparisonPage'
import { TemplateEditorPage } from './TemplateEditorPage'
import { AutoSaveIndicator } from '@/components/AutoSaveIndicator'
import { startAutoSave } from '@/lib/store-autosave'
import { saveCephToParent } from '@/lib/ceph-export'
import { exportToPDF } from '@/lib/pdf-export-main'
import { isEmbedded } from '@/lib/embed'
import { useScrollIndicator } from '@/hooks/useScrollIndicator'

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
  const [showTemplateEditor, setShowTemplateEditor] = useState(false)
  const [rightSidebarVisible, setRightSidebarVisible] = useState(true)
  const currentImagePoints = getPointsForCurrentImage()

  // Embedded-in-DentVault mode: the vault owns the file lifecycle, so the
  // standalone Load/Export/Compare/Clear toolbar is replaced by a single Save flow
  const embedded = isEmbedded()
  const [isSaving, setIsSaving] = useState(false)
  const [showSaveDialog, setShowSaveDialog] = useState(false)
  const [saveCeph, setSaveCeph] = useState(true)
  const [savePDF, setSavePDF] = useState(true)
  const [includeHarmonyBox, setIncludeHarmonyBox] = useState(true)
  const [saveFileName, setSaveFileName] = useState('')

  // Right-panel scroll arrow (callback ref — panel mounts conditionally)
  const [rightPanelEl, setRightPanelEl] = useState<HTMLDivElement | null>(null)
  const { showArrow: showRightArrow, scrollDown: scrollRightPanel } = useScrollIndicator(rightPanelEl)

  const sanitizeFileName = (name: string) => name.replace(/[\\/:*?"<>|]/g, '').trim()

  const handleSave = () => {
    // Filename mirrors the X-ray's basename so the analysis lands next to it in the
    // vault and DentVault's sibling-.ceph lookup reopens it on the next Analyze click
    const base = currentImage?.file?.name?.replace(/\.[^.]+$/, '')
      || patientName
      || 'cephalometric-analysis'
    setSaveFileName(sanitizeFileName(base))
    setShowSaveDialog(true)
  }

  const handleConfirmSave = async () => {
    const fileName = sanitizeFileName(saveFileName)
    if (!fileName) {
      toast.error('Please enter a file name')
      return
    }

    setIsSaving(true)
    try {
      if (saveCeph) {
        await saveCephToParent(fileName)
      }
      if (savePDF) {
        try {
          await exportToPDF(fileName, includeHarmonyBox, patientName || '')
        } catch (error) {
          // PDF failure is non-fatal — the .ceph (if requested) is already saved
          console.error('PDF export failed:', error)
        }
      }
      setShowSaveDialog(false)
      if (isEmbedded()) {
        window.parent.postMessage({ type: 'NAVIGATE_BACK' }, '*')
      }
    } catch (error) {
      console.error('Vault save failed:', error)
    } finally {
      setIsSaving(false)
    }
  }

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

  // Embedded: Escape backs out to DentVault (unless a dialog/overlay is consuming it)
  useEffect(() => {
    if (!embedded) return
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return
      window.parent.postMessage({ type: 'NAVIGATE_BACK' }, '*')
    }
    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [embedded])

  // Auto-start placement sequence when there are unplaced points (works even when right sidebar is hidden)
  useEffect(() => {
    const unplacedPoints = currentImagePoints.filter(p =>
      (p.x < 0 || p.y < 0) && p.type !== 'intersection' && p.type !== 'freehand'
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

  // If the template editor is open, render it instead of the main app
  if (showTemplateEditor) {
    return <TemplateEditorPage onBack={() => setShowTemplateEditor(false)} />
  }

  return (
    <div className="h-screen bg-gray-950">
      {/* Header */}
      <header className="bg-gray-900/95 backdrop-blur-xl border-b border-gray-800/60 px-5 py-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            {embedded ? (
              <button
                type="button"
                onClick={() => window.parent.postMessage({ type: 'NAVIGATE_BACK' }, '*')}
                className="group relative shrink-0 rounded-md overflow-hidden focus:outline-none focus:ring-2 focus:ring-blue-500/60"
                title="Back to DentVault (Esc)"
              >
                <img
                  src={`${import.meta.env.BASE_URL}cephalyzer-logo.jpg`}
                  alt="Back to DentVault"
                  className="h-10 w-auto object-contain rounded-md transition-opacity group-hover:opacity-25"
                />
                <span className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                  <ArrowLeft className="h-5 w-5 text-white" />
                </span>
              </button>
            ) : (
              <img
                src={`${import.meta.env.BASE_URL}cephalyzer-logo.jpg`}
                alt="Cephalyzer"
                className="h-10 w-auto object-contain rounded-md"
              />
            )}
            <div className="flex flex-col justify-center">
              <div className="flex items-center gap-2.5">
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

            {!embedded && (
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
            )}
          </div>
          <div className="flex items-center gap-1.5">
            {!embedded && <LoadCephButton />}
            {currentImage && (
              <>
                {!embedded && (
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
                  </>
                )}
                {embedded && (
                  <Button
                    size="sm"
                    onClick={handleSave}
                    disabled={isSaving}
                    className="bg-blue-600 hover:bg-blue-500 text-white h-8 px-3 text-xs"
                    title="Save analysis to the patient vault"
                  >
                    {isSaving ? (
                      <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4 mr-1.5" />
                    )}
                    Save
                  </Button>
                )}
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

              {/* Settings Button and Image Upload (auto-hide after upload).
                  Embedded: no upload UI — DentVault pushes the image over the bridge,
                  but ImageUpload must stay mounted (it owns the message listener). */}
              {embedded ? (
                <div className="hidden">
                  <ImageUpload />
                </div>
              ) : (
                (!currentImage || showUpload) && (
                  <div className="p-3 border-b border-gray-800/50 space-y-3">
                    <div className="flex justify-end">
                      <SettingsDialog />
                    </div>
                    <ImageUpload />
                  </div>
                )
              )}

              {/* Main Canvas Area */}
              <div className={`flex-1 overflow-hidden relative py-3 pr-3 ${currentImage ? 'pl-[252px]' : 'pl-3'}`}>
                {currentImage ? (
                  <div className="relative h-full">
                    <ImageCanvas />
                    <FloatingPointIndicator />
                  </div>
                ) : embedded ? (
                  <div className="h-full flex items-center justify-center">
                    <div className="text-center max-w-xs">
                      <Loader2 className="mx-auto mb-4 h-8 w-8 text-gray-500 animate-spin" />
                      <p className="text-gray-400 text-sm">Loading X-ray…</p>
                    </div>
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
                <div className="h-full relative overflow-hidden">
                  <div ref={setRightPanelEl} className="h-full overflow-auto relative">
                    {/* Purple tint overlay */}
                    <div className="absolute inset-0 bg-gradient-to-br from-purple-500/28 via-purple-600/22 to-purple-700/25 pointer-events-none" />
                    <div className="relative h-full bg-gray-900/80">
                      <ConfigurationTabs
                        allSectionsCollapsed={allSectionsCollapsed}
                        onToggleAllSections={setAllSectionsCollapsed}
                        onOpenTemplateEditor={() => setShowTemplateEditor(true)}
                      />
                    </div>
                  </div>

                  {showRightArrow && (
                    <button
                      onClick={scrollRightPanel}
                      className="absolute bottom-2 left-1/2 -translate-x-1/2 z-50 h-7 w-7 flex items-center justify-center rounded-full bg-gray-800/90 border border-gray-700/60 text-gray-400 hover:text-gray-200 hover:bg-gray-700/90 shadow-lg transition-colors"
                      title="Scroll for more"
                    >
                      <ChevronDown className="h-4 w-4" />
                    </button>
                  )}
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

      {/* Vault save options (embedded mode only) */}
      {embedded && (
        <Dialog open={showSaveDialog} onOpenChange={(open) => !isSaving && setShowSaveDialog(open)}>
          <DialogContent className="sm:max-w-sm bg-gray-900 border-gray-700/50 text-white">
            <DialogHeader>
              <DialogTitle className="text-base font-medium text-white">Save Analysis</DialogTitle>
              <DialogDescription className="text-sm text-gray-400">
                Saved next to the X-ray as <span className="text-gray-300 font-medium">{saveFileName}</span>
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-2.5">
                <label className="flex items-center gap-2.5 text-sm text-gray-300 cursor-pointer">
                  <Checkbox
                    checked={saveCeph}
                    onCheckedChange={(checked) => setSaveCeph(checked === true)}
                  />
                  Analysis file (.ceph)
                </label>
                <label className="flex items-center gap-2.5 text-sm text-gray-300 cursor-pointer">
                  <Checkbox
                    checked={savePDF}
                    onCheckedChange={(checked) => setSavePDF(checked === true)}
                  />
                  PDF report
                </label>
                {savePDF && (
                  <label className="flex items-center gap-2.5 text-sm text-gray-400 cursor-pointer pl-6">
                    <Checkbox
                      checked={includeHarmonyBox}
                      onCheckedChange={(checked) => setIncludeHarmonyBox(checked === true)}
                    />
                    Include Harmony Box page
                  </label>
                )}
              </div>
            </div>
            <DialogFooter>
              <Button
                variant="ghost"
                onClick={() => setShowSaveDialog(false)}
                disabled={isSaving}
                className="text-gray-400 hover:text-gray-200 h-8 px-4 text-sm"
              >
                Cancel
              </Button>
              <Button
                onClick={handleConfirmSave}
                disabled={isSaving || (!saveCeph && !savePDF)}
                className="bg-blue-600 hover:bg-blue-500 text-white h-8 px-4 text-sm"
              >
                {isSaving ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                    Saving...
                  </>
                ) : (
                  'Save'
                )}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  )
}