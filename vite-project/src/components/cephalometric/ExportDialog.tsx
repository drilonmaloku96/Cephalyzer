import { useState, useEffect } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Download, FileText, Image, Share, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { useCephalometricStore } from '@/stores/cephalometric'
import { exportToPDF } from '@/lib/pdf-export'
import { exportToCeph } from '@/lib/ceph-export'
import { trackPDFExport, trackCephExport } from '@/lib/analytics'
import { ERROR_MESSAGES, SUCCESS_MESSAGES } from '@/lib/constants'

export function ExportDialog() {
  const [isOpen, setIsOpen] = useState(false)
  const [exportPDF, setExportPDF] = useState(true)
  const [exportCeph, setExportCeph] = useState(true)
  const [includeHarmonyBox, setIncludeHarmonyBox] = useState(true)
  const [fileName, setFileName] = useState('')
  const [isExporting, setIsExporting] = useState(false)
  
  const { currentImage, patientName, getNormalExportTemplate } = useCephalometricStore()
  
  // Generate default filename using template
  const generateDefaultFileName = () => {
    const template = getNormalExportTemplate()
    const currentPatient = patientName?.trim()
    
    if (currentPatient) {
      // Use patient name + template
      const sanitizedPatientName = currentPatient.replace(/[^a-zA-Z0-9]/g, '_')
      return `${sanitizedPatientName}_${template}`
    } else {
      // Fallback to current image name or template
      const imageName = currentImage?.file?.name?.replace(/\.[^/.]+$/, '')
      return imageName ? `${imageName}_${template}` : template
    }
  }
  
  // Update filename when patient name or template changes
  useEffect(() => {
    if (!fileName.trim()) { // Only update if user hasn't manually set a filename
      setFileName(generateDefaultFileName())
    }
  }, [patientName, currentImage])
  
  const defaultFileName = generateDefaultFileName()
  
  const handleExport = async () => {
    if (!currentImage) {
      toast.error('No image loaded', {
        description: 'Please upload an image before exporting.',
        duration: 4000
      })
      return
    }

    // Validate that at least one format is selected
    if (!exportPDF && !exportCeph) {
      toast.warning('No format selected', {
        description: 'Please select at least one export format (PDF or .ceph).',
        duration: 4000
      })
      return
    }

    console.log('Export button clicked:', { exportPDF, exportCeph, includeHarmonyBox, fileName, patientName })

    setIsExporting(true)

    // Track which exports succeeded and failed
    const exportedFormats: string[] = []
    const failedFormats: string[] = []

    try {
      const finalFileName = fileName.trim() || defaultFileName

      // Show initial progress toast only for dual exports
      let progressToastId: string | number | undefined
      if (exportPDF && exportCeph) {
        progressToastId = toast.loading('Preparing export...', {
          description: 'Exporting both PDF and .ceph files...'
        })
      }

      // Export PDF if selected
      if (exportPDF) {
        try {
          if (progressToastId) {
            toast.loading('Generating PDF...', {
              id: progressToastId,
              description: 'Creating PDF report with measurements...'
            })
          }

          console.log('Starting PDF export...')
          await exportToPDF(finalFileName, includeHarmonyBox, patientName?.trim() || '')
          console.log('PDF export completed')

          exportedFormats.push('PDF')
          trackPDFExport()
        } catch (error) {
          console.error('PDF export failed:', error)
          failedFormats.push('PDF')
          // Error toast is already shown by exportToPDF, we just track the failure
        }
      }

      // Export .ceph if selected
      if (exportCeph) {
        try {
          if (progressToastId) {
            toast.loading('Creating .ceph file...', {
              id: progressToastId,
              description: 'Saving analysis data...'
            })
          }

          console.log('Starting .ceph export...')
          await exportToCeph(finalFileName)
          console.log('.ceph export completed')

          exportedFormats.push('.ceph')
          trackCephExport()
        } catch (error) {
          console.error('.ceph export failed:', error)
          failedFormats.push('.ceph')
          // Error toast is already shown by exportToCeph, we just track the failure
        }
      }

      // Dismiss progress toast if it exists
      if (progressToastId) {
        toast.dismiss(progressToastId)
      }

      // Show summary toast only for dual exports
      if (exportPDF && exportCeph) {
        if (exportedFormats.length === 2) {
          // Both succeeded - success toasts already shown by individual functions
          toast.success('All exports complete', {
            description: 'PDF and .ceph files exported successfully',
            duration: 5000
          })
        } else if (exportedFormats.length === 1) {
          // One succeeded, one failed
          toast.warning('Partial export completed', {
            description: `${exportedFormats[0]} exported, but ${failedFormats[0]} export failed`,
            duration: 6000
          })
        } else {
          // Both failed - error toasts already shown by individual functions
          toast.error('All exports failed', {
            description: 'Please check the errors above and try again',
            duration: 6000,
            action: {
              label: 'Retry',
              onClick: () => handleExport()
            }
          })
        }
      }

      // Close dialog only if at least one export succeeded
      if (exportedFormats.length > 0) {
        setIsOpen(false)
      }

    } catch (error) {
      // Unexpected error outside of individual export functions
      console.error('Unexpected export error:', error)

      const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred'

      toast.error('Export failed', {
        description: `${errorMessage}. Please try again.`,
        duration: 6000,
        action: {
          label: 'Retry',
          onClick: () => handleExport()
        }
      })

      // Don't close dialog on error - let user see error and potentially retry
    } finally {
      setIsExporting(false)
    }
  }
  
  const canExport = (exportPDF || exportCeph) && currentImage
  
  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="border-gray-600 bg-gray-800 text-gray-200 hover:bg-gray-700 hover:text-white hover:border-gray-500"
        >
          <Share className="h-4 w-4 mr-2 text-gray-200" />
          Export
        </Button>
      </DialogTrigger>
      <DialogContent className="bg-gray-800 border-gray-700">
        <DialogHeader>
          <DialogTitle className="text-white">Export Analysis</DialogTitle>
          <DialogDescription className="text-sm text-gray-400">
            Export your cephalometric analysis as PDF report or .ceph file.
          </DialogDescription>
        </DialogHeader>
        
        <div className="space-y-4">
          {/* Patient Name Display */}
          <div className="space-y-2">
            <Label className="text-gray-300">
              Patient Name
            </Label>
            <div className="bg-gray-700 border border-gray-600 rounded-md px-3 py-2 text-white">
              {patientName || <span className="text-gray-400 italic">No patient name set</span>}
            </div>
            <p className="text-xs text-gray-500">
              Patient name is set when uploading an image. {!patientName && 'Upload an image to set the patient name.'}
            </p>
          </div>
          
          {/* File Name Input */}
          <div className="space-y-2">
            <Label htmlFor="filename" className="text-gray-300">
              File Name
            </Label>
            <Input
              id="filename"
              value={fileName}
              onChange={(e) => setFileName(e.target.value)}
              placeholder={defaultFileName}
              className="bg-gray-700 border-gray-600 text-white"
            />
            <p className="text-xs text-gray-500">
              Filename generated using template from settings. {patientName ? 'Patient name + template' : 'Image name + template or template only'}.
            </p>
          </div>
          
          {/* Export Options */}
          <div className="space-y-3">
            <Label className="text-gray-300">Export Formats</Label>
            
            <div className="flex items-center space-x-2">
              <Checkbox
                id="pdf"
                checked={exportPDF}
                onCheckedChange={(checked) => setExportPDF(checked === true)}
              />
              <Label htmlFor="pdf" className="text-sm text-gray-300 flex items-center">
                <FileText className="h-4 w-4 mr-2" />
                PDF Report
                <span className="ml-2 text-xs text-gray-500">
                  (Image + measurements table)
                </span>
              </Label>
            </div>
            
            <div className="flex items-center space-x-2">
              <Checkbox
                id="ceph"
                checked={exportCeph}
                onCheckedChange={(checked) => setExportCeph(checked === true)}
              />
              <Label htmlFor="ceph" className="text-sm text-gray-300 flex items-center">
                <Image className="h-4 w-4 mr-2" />
                .ceph Data
                <span className="ml-2 text-xs text-gray-500">
                  (Analysis data file)
                </span>
              </Label>
            </div>
            
            {exportPDF && (
              <div className="flex items-center space-x-2 ml-6">
                <Checkbox
                  id="harmony"
                  checked={includeHarmonyBox}
                  onCheckedChange={(checked) => setIncludeHarmonyBox(checked === true)}
                />
                <Label htmlFor="harmony" className="text-sm text-gray-300">
                  Include Harmony Box
                  <span className="ml-2 text-xs text-gray-500">
                    (Adds harmony analysis page)
                  </span>
                </Label>
              </div>
            )}
          </div>
          
          {/* Harmony Box Warning Note */}
          {exportPDF && includeHarmonyBox && (
            <div className="text-sm text-orange-400 bg-orange-900/20 p-3 rounded border border-orange-800/30">
              <div className="flex items-center gap-2">
                <span className="text-orange-400">⚠️</span>
                Make sure you aligned the Harmony Box before export!
              </div>
            </div>
          )}
          
          {/* Export Button */}
          <div className="flex justify-end space-x-2 pt-4">
            <Button
              variant="outline"
              onClick={() => setIsOpen(false)}
              className="border-gray-600 text-gray-300 hover:bg-gray-700"
            >
              Cancel
            </Button>
            <Button
              onClick={(e) => {
                console.log('Export button clicked event:', e)
                handleExport()
              }}
              disabled={!canExport || isExporting}
              className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isExporting ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Exporting...
                </>
              ) : (
                <>
                  <Download className="h-4 w-4 mr-2" />
                  Export
                </>
              )}
            </Button>
          </div>
          
          {!currentImage && (
            <div className="text-sm text-amber-400 bg-amber-900/20 p-2 rounded">
              Please upload an image first to enable export.
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}