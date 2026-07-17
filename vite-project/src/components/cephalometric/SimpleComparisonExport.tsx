import { useState, useMemo, useEffect } from 'react'
import { jsPDF } from 'jspdf'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Download, FolderOpen } from 'lucide-react'
import { useCephalometricStore } from '@/stores/cephalometric'
import {
  formatMeasurementValue,
  formatMeasurementDifference,
  type ComparisonCephFile,
  type ComparisonMeasurement
} from '@/lib/comparison-data'
import { renderComparisonToDataUrl, type ComparisonAlignment, type ComparisonRenderFile } from '@/lib/comparison-render'

interface SimpleComparisonExportProps {
  ceph1File: ComparisonCephFile | null
  ceph2File: ComparisonCephFile | null
  comparisonData: ComparisonMeasurement[]
  renderFile1?: ComparisonRenderFile
  renderFile2?: ComparisonRenderFile
  ceph1Visible?: boolean
  ceph2Visible?: boolean
  /** Same superimposition mode as on screen, so the PDF image matches */
  alignment?: ComparisonAlignment
}

export function SimpleComparisonExport({
  ceph1File,
  ceph2File,
  comparisonData,
  renderFile1,
  renderFile2,
  ceph1Visible = true,
  ceph2Visible = true,
  alignment = 'NL'
}: SimpleComparisonExportProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [isExporting, setIsExporting] = useState(false)
  const [patientName, setPatientName] = useState('')
  const [fileName, setFileName] = useState('')
  const [saveDirectory, setSaveDirectory] = useState('')

  // The store is only used for the filename template and patient name —
  // all measurement values come from the .ceph files via comparisonData
  const { getComparisonExportTemplate, patientName: storePatientName } = useCephalometricStore()

  const handleBrowseDirectory = async () => {
    if (window.electronAPI?.isElectron) {
      try {
        const result = await window.electronAPI.showOpenDialog({
          title: 'Select Save Directory for Comparison Export',
          defaultPath: saveDirectory || undefined,
          filters: [],
          properties: ['openDirectory']
        })

        if (!result.canceled && result.filePaths.length > 0) {
          setSaveDirectory(result.filePaths[0])
        }
      } catch (error) {
        console.error('Error opening directory dialog:', error)
        toast.error('Error opening directory dialog. Please enter the path manually.')
      }
    } else {
      toast.info('Directory selection is only available in the desktop version.')
    }
  }

  const exportToPDF = async () => {
    if (!ceph1File || !ceph2File) return

    setIsExporting(true)

    const finalFileName = fileName.trim() || `cephalometric-comparison-${new Date().toISOString().split('T')[0]}.pdf`
    const fullFileName = finalFileName.endsWith('.pdf') ? finalFileName : `${finalFileName}.pdf`

    try {
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
        compress: true
      })

      const pageWidth = pdf.internal.pageSize.getWidth()
      const pageHeight = pdf.internal.pageSize.getHeight()
      const margin = 15

      // Title
      pdf.setFontSize(16)
      pdf.setFont('helvetica', 'bold')
      pdf.text('Cephalometric Analysis Comparison', pageWidth / 2, margin, { align: 'center' })

      // Patient / date line
      let yPos = margin + 12
      pdf.setFontSize(10)
      pdf.setFont('helvetica', 'normal')

      let infoLine = `Export Date: ${new Date().toLocaleDateString('en-GB')}`
      if (patientName) infoLine = `Patient: ${patientName} | ` + infoLine

      pdf.text(infoLine, pageWidth / 2, yPos, { align: 'center' })
      yPos += 10

      // Overlay image — rendered fresh offscreen (white background, continuous
      // lines, centered default view) instead of screenshotting the screen canvas
      const imageWidthMm = 160
      const imageHeightMm = 95
      const canvasImage = renderComparisonToDataUrl(
        [
          ...(renderFile1 ? [{ file: renderFile1, color: '#ef4444', visible: ceph1Visible }] : []),
          ...(renderFile2 ? [{ file: renderFile2, color: '#3b82f6', visible: ceph2Visible }] : [])
        ],
        Math.round(imageWidthMm * 10),
        Math.round(imageHeightMm * 10),
        alignment
      )
      if (canvasImage) {
        const canvasX = (pageWidth - imageWidthMm) / 2
        pdf.addImage(canvasImage, 'PNG', canvasX, yPos, imageWidthMm, imageHeightMm, undefined, 'FAST')
        // Thin border around the tracing image
        pdf.setDrawColor(180, 180, 180)
        pdf.setLineWidth(0.2)
        pdf.rect(canvasX, yPos, imageWidthMm, imageHeightMm)
        yPos += imageHeightMm + 5

        // Color legend so the printout is self-explanatory
        pdf.setFontSize(8)
        const legendX = canvasX
        pdf.setFillColor(239, 68, 68)
        pdf.rect(legendX, yPos - 2, 5, 1.5, 'F')
        pdf.setTextColor(0, 0, 0)
        pdf.text(`Ceph 1: ${ceph1File.file.name}`, legendX + 7, yPos)
        pdf.setFillColor(59, 130, 246)
        pdf.rect(legendX + 85, yPos - 2, 5, 1.5, 'F')
        pdf.text(`Ceph 2: ${ceph2File.file.name}`, legendX + 92, yPos)
        yPos += 8
      }

      // Measurements table
      pdf.setFontSize(12)
      pdf.setFont('helvetica', 'bold')
      pdf.text('Measurements Comparison', margin, yPos)
      yPos += 8

      const colWidths = [30, 26, 18, 20, 18, 20, 22]
      const colPositions = [margin]
      for (let i = 0; i < colWidths.length - 1; i++) {
        colPositions.push(colPositions[i] + colWidths[i])
      }
      const headers = ['Measurement', 'Standard', 'Ceph 1', 'Ceph 1 vs Std', 'Ceph 2', 'Ceph 2 vs Std', 'Ceph 1&2 Diff.']

      const drawTableHeader = () => {
        pdf.setFontSize(8)
        pdf.setFont('helvetica', 'bold')
        pdf.setTextColor(0, 0, 0)
        headers.forEach((header, i) => {
          pdf.text(header, colPositions[i] + 1, yPos)
        })
        yPos += 6
        pdf.setLineWidth(0.3)
        pdf.setDrawColor(0, 0, 0)
        pdf.line(margin, yPos - 1, pageWidth - margin, yPos - 1)
        pdf.setLineWidth(0.2)
        pdf.setDrawColor(180, 180, 180)
        for (let i = 1; i < colPositions.length; i++) {
          pdf.line(colPositions[i], yPos - 7, colPositions[i], yPos - 1)
        }
        yPos += 2
        pdf.setFont('helvetica', 'normal')
        pdf.setFontSize(7)
      }

      drawTableHeader()

      comparisonData.forEach((measurement, index) => {
        // Start a new page (with fresh header) if this row would overflow
        if (yPos > pageHeight - margin - 5) {
          pdf.addPage()
          yPos = margin
          drawTableHeader()
        }

        const rowData = [
          measurement.name,
          measurement.standardMean !== null && measurement.standardDeviation !== null
            ? `${measurement.standardMean.toFixed(1)} ± ${measurement.standardDeviation.toFixed(1)}${measurement.unit}`
            : '-',
          formatMeasurementValue(measurement.ceph1Value, measurement.unit),
          measurement.ceph1Value !== null && measurement.standardMean !== null
            ? formatMeasurementDifference(measurement.ceph1Value - measurement.standardMean, measurement.unit)
            : '-',
          formatMeasurementValue(measurement.ceph2Value, measurement.unit),
          measurement.ceph2Value !== null && measurement.standardMean !== null
            ? formatMeasurementDifference(measurement.ceph2Value - measurement.standardMean, measurement.unit)
            : '-',
          formatMeasurementDifference(measurement.difference, measurement.unit)
        ]

        if (index % 2 === 1) {
          pdf.setFillColor(240, 240, 240)
          pdf.rect(margin, yPos - 2, pageWidth - 2 * margin, 4, 'F')
        }

        rowData.forEach((data, i) => {
          let maxChars
          if (i === 0) maxChars = 16
          else if (i === 1) maxChars = 12
          else maxChars = 8

          const truncatedData = data.length > maxChars ? data.substring(0, maxChars - 2) + '..' : data
          pdf.setTextColor(0, 0, 0)
          pdf.text(truncatedData, colPositions[i] + 1, yPos)
        })

        pdf.setLineWidth(0.1)
        pdf.setDrawColor(200, 200, 200)
        for (let i = 1; i < colPositions.length; i++) {
          pdf.line(colPositions[i], yPos - 2, colPositions[i], yPos + 2)
        }

        yPos += 4
      })

      pdf.setLineWidth(0.3)
      pdf.setDrawColor(0, 0, 0)
      pdf.line(margin, yPos, pageWidth - margin, yPos)
      yPos += 5

      // Status summary cards
      const cardWidth = 45
      const cardHeight = 20
      const cardGap = 8

      if (yPos + cardHeight + 15 > pageHeight - margin) {
        pdf.addPage()
        yPos = margin
      }

      pdf.setFontSize(10)
      pdf.setFont('helvetica', 'bold')
      pdf.text('Status Summary', margin, yPos)
      yPos += 8

      const countStatus = (key: 'ceph1Status' | 'ceph2Status', status: string) =>
        comparisonData.filter(m => m[key] === status).length

      const drawStatusCard = (x: number, y: number, title: string, ceph1Count: number, ceph2Count: number) => {
        pdf.setFillColor(200, 200, 200)
        pdf.roundedRect(x, y, cardWidth, cardHeight, 2, 2, 'F')

        pdf.setFontSize(8)
        pdf.setFont('helvetica', 'bold')
        pdf.setTextColor(0, 0, 0)
        pdf.text(title, x + 2, y + 4)

        pdf.setFont('helvetica', 'normal')
        pdf.setFontSize(7)
        pdf.text(`C1: ${ceph1Count}`, x + 2, y + 8)
        pdf.text(`C2: ${ceph2Count}`, x + 2, y + 12)

        const change = ceph2Count - ceph1Count
        pdf.text(change > 0 ? `+${change}` : `${change}`, x + 2, y + 16)
      }

      drawStatusCard(margin, yPos, 'Normal', countStatus('ceph1Status', 'normal'), countStatus('ceph2Status', 'normal'))
      drawStatusCard(margin + cardWidth + cardGap, yPos, 'Warning', countStatus('ceph1Status', 'warning'), countStatus('ceph2Status', 'warning'))
      drawStatusCard(margin + 2 * (cardWidth + cardGap), yPos, 'Alert', countStatus('ceph1Status', 'alert'), countStatus('ceph2Status', 'alert'))

      // Save — via Electron file API when a directory is chosen, otherwise browser download
      if (window.electronAPI?.isElectron && saveDirectory.trim()) {
        const pdfFilePath = `${saveDirectory}/${fullFileName}`
        try {
          const pdfDataUri = pdf.output('datauristring')
          const base64Data = pdfDataUri.split(',')[1]

          const result = await window.electronAPI!.writeBinaryFile(pdfFilePath, base64Data)
          if (!result.success) {
            throw new Error(result.error || 'Failed to write PDF file')
          }

          toast.success(`Comparison PDF saved to ${pdfFilePath}`)

          try {
            await window.electronAPI!.openFile(pdfFilePath)
          } catch (error) {
            console.error('Failed to auto-open comparison PDF:', error)
          }
        } catch (error) {
          console.error('Error saving comparison PDF via Electron:', error)
          // Fall back to a regular download
          pdf.save(fullFileName)
          toast.warning(`Could not save to ${saveDirectory} — downloaded as ${fullFileName} instead.`)
        }
      } else {
        pdf.save(fullFileName)
        toast.success(`Comparison PDF exported as ${fullFileName}`)
      }

      setIsOpen(false)
    } catch (error) {
      console.error('Error exporting PDF:', error)
      toast.error('Error generating PDF. Please try again.')
    } finally {
      setIsExporting(false)
    }
  }

  const canExport = ceph1File && ceph2File

  // Detect source directories (Electron) to pre-fill the save location
  const { filesFromDifferentPaths, commonDirectory, ceph1Directory, ceph2Directory } = useMemo(() => {
    if (!ceph1File || !ceph2File) {
      return { filesFromDifferentPaths: false, commonDirectory: '', ceph1Directory: '', ceph2Directory: '' }
    }

    const getDirectory = (cephFile: ComparisonCephFile): string => {
      if (cephFile.file.webkitRelativePath) {
        return cephFile.file.webkitRelativePath.split('/').slice(0, -1).join('/')
      }
      // Electron exposes the source path on File objects
      const fullPath = (cephFile.file as File & { path?: string }).path
      if (fullPath) {
        return fullPath.split(/[\\/]/).slice(0, -1).join('/')
      }
      return ''
    }

    const ceph1Dir = getDirectory(ceph1File)
    const ceph2Dir = getDirectory(ceph2File)

    const pathsDiffer = ceph1Dir !== ceph2Dir && !!(ceph1Dir || ceph2Dir)

    return {
      filesFromDifferentPaths: pathsDiffer,
      commonDirectory: !pathsDiffer && ceph1Dir ? ceph1Dir : '',
      ceph1Directory: ceph1Dir,
      ceph2Directory: ceph2Dir
    }
  }, [ceph1File, ceph2File])

  // Default filename and directory whenever the loaded files change
  useEffect(() => {
    if (ceph1File && ceph2File) {
      const template = getComparisonExportTemplate()
      const currentPatient = storePatientName || patientName

      if (currentPatient) {
        const sanitizedPatientName = currentPatient.replace(/[^a-zA-Z0-9]/g, '_')
        setFileName(`${sanitizedPatientName}_${template}`)
      } else {
        const name1 = ceph1File.file.name.replace(/\.[^/.]+$/, '')
        const name2 = ceph2File.file.name.replace(/\.[^/.]+$/, '')
        setFileName(`${name1}_vs_${name2}_${template}`)
      }

      setSaveDirectory(commonDirectory)
    }
  }, [ceph1File, ceph2File, getComparisonExportTemplate, storePatientName, patientName, commonDirectory])

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          disabled={!canExport}
          className="border-gray-600 bg-gray-800 text-gray-200 hover:bg-gray-700 hover:text-white hover:border-gray-500"
        >
          <Download className="h-4 w-4 mr-2" />
          Export PDF
        </Button>
      </DialogTrigger>

      <DialogContent className="bg-gray-900 border-gray-700 text-white max-w-md">
        <DialogHeader>
          <DialogTitle className="text-white">Export Comparison Report</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="patient-name" className="text-gray-300">
              Patient Name (Optional)
            </Label>
            <Input
              id="patient-name"
              value={patientName}
              onChange={(e) => setPatientName(e.target.value)}
              placeholder="Enter patient name"
              className="bg-gray-800 border-gray-600 text-white placeholder-gray-400"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="file-name" className="text-gray-300">
              PDF File Name
            </Label>
            <Input
              id="file-name"
              value={fileName}
              onChange={(e) => setFileName(e.target.value)}
              placeholder="Enter PDF file name (without .pdf extension)"
              className="bg-gray-800 border-gray-600 text-white placeholder-gray-400"
            />
            <p className="text-xs text-gray-400">
              File will be saved as: {fileName.trim() ? (fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`) : 'cephalometric-comparison-[date].pdf'}
            </p>
          </div>

          {window.electronAPI?.isElectron && (
            <div className="space-y-2">
              <Label htmlFor="save-directory" className="text-gray-300">
                Save Directory {filesFromDifferentPaths ? '(Required)' : '(Auto-detected)'}
              </Label>
              <div className="flex gap-2">
                <Input
                  id="save-directory"
                  value={saveDirectory}
                  onChange={(e) => setSaveDirectory(e.target.value)}
                  placeholder={filesFromDifferentPaths ?
                    'Select directory - files from different locations' :
                    'Auto-detected from ceph files or use browser default'
                  }
                  className={`flex-1 bg-gray-800 border-gray-600 text-white placeholder-gray-400 ${
                    filesFromDifferentPaths && !saveDirectory ? 'border-yellow-500' : ''
                  }`}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleBrowseDirectory}
                  className="border-gray-600 bg-gray-800 text-gray-200 hover:bg-gray-700 hover:text-white hover:border-gray-500"
                  title="Browse for directory"
                >
                  <FolderOpen className="h-4 w-4" />
                </Button>
              </div>
              <div className="text-xs space-y-1">
                {commonDirectory && (
                  <p className="text-green-400">
                    ✓ Using common directory: {commonDirectory}
                  </p>
                )}
                {filesFromDifferentPaths && (
                  <div className="space-y-1">
                    <p className="text-yellow-400">
                      ⚠ Files from different directories:
                    </p>
                    <p className="text-gray-400 ml-4">
                      File 1: {ceph1Directory || 'Unknown location'}
                    </p>
                    <p className="text-gray-400 ml-4">
                      File 2: {ceph2Directory || 'Unknown location'}
                    </p>
                    <p className="text-gray-400">
                      Please select where to save the comparison report.
                    </p>
                  </div>
                )}
                {!commonDirectory && !filesFromDifferentPaths && (
                  <p className="text-gray-400">
                    No directory information available. Will use browser's default download folder.
                  </p>
                )}
              </div>
            </div>
          )}

          <div className="bg-gray-800 border border-gray-600 rounded p-3">
            <p className="text-sm text-gray-300">
              <strong>Export includes:</strong> Anatomical overlay comparison image
              and complete measurements comparison table with differences and standard deviations.
            </p>
            {!window.electronAPI?.isElectron && (
              <p className="mt-2 text-xs text-gray-400">
                ℹ <strong>Save location:</strong> Your browser's download folder.
              </p>
            )}
          </div>

          <div className="flex gap-3 pt-4">
            <Button
              variant="outline"
              onClick={() => setIsOpen(false)}
              className="flex-1 border-gray-600 bg-gray-800 text-gray-200 hover:bg-gray-700"
            >
              Cancel
            </Button>
            <Button
              onClick={exportToPDF}
              disabled={Boolean(isExporting || (window.electronAPI?.isElectron && filesFromDifferentPaths && !saveDirectory.trim()))}
              className="flex-1 bg-blue-600 hover:bg-blue-700 text-white disabled:bg-gray-600 disabled:cursor-not-allowed"
            >
              {isExporting ? 'Exporting...' : 'Export PDF'}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
