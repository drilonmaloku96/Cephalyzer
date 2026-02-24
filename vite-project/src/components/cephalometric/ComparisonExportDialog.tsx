import { useState } from 'react'
import { jsPDF } from 'jspdf'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Download } from 'lucide-react'

interface CephFile {
  file: File
  data: any
  points: any[]
  anatomicalOverlays?: {
    svgContent: string
    sPoint: { x: number; y: number } | null
  }
}

interface ComparisonExportDialogProps {
  ceph1File: CephFile | null
  ceph2File: CephFile | null
  canvasRef: React.RefObject<HTMLCanvasElement>
  measurementsData: any[]
}

export function ComparisonExportDialog({ 
  ceph1File, 
  ceph2File, 
  canvasRef, 
  measurementsData 
}: ComparisonExportDialogProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [isExporting, setIsExporting] = useState(false)
  const [patientName, setPatientName] = useState('')
  const [practitionerName, setPractitionerName] = useState('')
  const [notes, setNotes] = useState('')

  const captureCanvas = (): Promise<string> => {
    return new Promise((resolve) => {
      const canvas = canvasRef.current
      if (!canvas) {
        resolve('')
        return
      }
      
      // Convert canvas to data URL (base64 image)
      const dataURL = canvas.toDataURL('image/png', 1.0)
      resolve(dataURL)
    })
  }

  const formatValue = (value: number | null, unit: string) => {
    if (value === null) return '-'
    return `${value.toFixed(1)}${unit}`
  }

  const formatDifference = (difference: number | null, unit: string) => {
    if (difference === null) return '-'
    const sign = difference >= 0 ? '+' : ''
    return `${sign}${difference.toFixed(1)}${unit}`
  }

  const exportToPDF = async () => {
    if (!ceph1File || !ceph2File) return

    setIsExporting(true)
    
    try {
      // Create new jsPDF instance in landscape mode
      const pdf = new jsPDF({
        orientation: 'landscape',
        unit: 'mm',
        format: 'a4'
      })

      const pageWidth = pdf.internal.pageSize.getWidth()
      const pageHeight = pdf.internal.pageSize.getHeight()
      const margin = 20

      // Add title
      pdf.setFontSize(18)
      pdf.setFont('helvetica', 'bold')
      pdf.text('Cephalometric Analysis Comparison', pageWidth / 2, margin, { align: 'center' })

      // Add patient and practitioner info
      let yPos = margin + 15
      pdf.setFontSize(12)
      pdf.setFont('helvetica', 'normal')
      
      if (patientName) {
        pdf.text(`Patient: ${patientName}`, margin, yPos)
        yPos += 8
      }
      
      if (practitionerName) {
        pdf.text(`Practitioner: ${practitionerName}`, margin, yPos)
        yPos += 8
      }

      // Add file names
      pdf.text(`File 1: ${ceph1File.file.name}`, margin, yPos)
      yPos += 6
      pdf.text(`File 2: ${ceph2File.file.name}`, margin, yPos)
      yPos += 6
      
      pdf.text(`Export Date: ${new Date().toLocaleDateString('en-GB')}`, margin, yPos)
      yPos += 15

      // Capture and add canvas image
      const canvasImage = await captureCanvas()
      if (canvasImage) {
        const canvasWidth = 120 // Width in mm
        const canvasHeight = 90 // Height in mm
        const canvasX = margin
        const canvasY = yPos
        
        pdf.addImage(canvasImage, 'PNG', canvasX, canvasY, canvasWidth, canvasHeight)
        yPos += canvasHeight + 15
      }

      // Add measurements table
      pdf.setFontSize(14)
      pdf.setFont('helvetica', 'bold')
      pdf.text('Measurements Comparison', margin, yPos)
      yPos += 10

      // Table headers
      pdf.setFontSize(10)
      pdf.setFont('helvetica', 'bold')
      const colWidths = [35, 25, 25, 25, 30, 25, 25] // Column widths in mm
      const colPositions = [margin]
      for (let i = 0; i < colWidths.length - 1; i++) {
        colPositions.push(colPositions[i] + colWidths[i])
      }

      const headers = ['Measurement', 'Ceph 1', 'Ceph 2', 'Difference', 'Standard', 'Ceph 1 vs Std', 'Ceph 2 vs Std']
      headers.forEach((header, i) => {
        pdf.text(header, colPositions[i], yPos)
      })
      
      yPos += 8
      
      // Draw header line
      pdf.setLineWidth(0.5)
      pdf.line(margin, yPos - 2, pageWidth - margin, yPos - 2)
      yPos += 2

      // Table data
      pdf.setFont('helvetica', 'normal')
      measurementsData.forEach((measurement, index) => {
        // Check if we need a new page
        if (yPos > pageHeight - 30) {
          pdf.addPage()
          yPos = margin + 10
        }

        const rowData = [
          measurement.name,
          formatValue(measurement.ceph1Value, measurement.unit),
          formatValue(measurement.ceph2Value, measurement.unit),
          formatDifference(measurement.difference, measurement.unit),
          measurement.standardMean !== null && measurement.standardDeviation !== null
            ? `${measurement.standardMean.toFixed(1)} ± ${measurement.standardDeviation.toFixed(1)}${measurement.unit}`
            : '-',
          measurement.ceph1Value !== null && measurement.standardMean !== null
            ? formatDifference(measurement.ceph1Value - measurement.standardMean, measurement.unit)
            : '-',
          measurement.ceph2Value !== null && measurement.standardMean !== null
            ? formatDifference(measurement.ceph2Value - measurement.standardMean, measurement.unit)
            : '-'
        ]

        rowData.forEach((data, i) => {
          // Wrap text if too long
          const textLines = pdf.splitTextToSize(data, colWidths[i] - 2)
          pdf.text(textLines, colPositions[i], yPos)
        })

        yPos += 6

        // Add subtle row separator every few rows
        if (index % 5 === 4) {
          pdf.setDrawColor(200, 200, 200)
          pdf.line(margin, yPos - 1, pageWidth - margin, yPos - 1)
          yPos += 2
        }
      })

      // Add notes if provided
      if (notes.trim()) {
        yPos += 10
        if (yPos > pageHeight - 40) {
          pdf.addPage()
          yPos = margin + 10
        }
        
        pdf.setFontSize(12)
        pdf.setFont('helvetica', 'bold')
        pdf.text('Clinical Notes:', margin, yPos)
        yPos += 8
        
        pdf.setFont('helvetica', 'normal')
        pdf.setFontSize(10)
        const noteLines = pdf.splitTextToSize(notes, pageWidth - 2 * margin)
        pdf.text(noteLines, margin, yPos)
      }

      // Add footer
      const footerY = pageHeight - 10
      pdf.setFontSize(8)
      pdf.setFont('helvetica', 'italic')
      pdf.text('Generated with Claude Code', pageWidth / 2, footerY, { align: 'center' })

      // Save the PDF
      const fileName = `cephalometric-comparison-${new Date().toISOString().split('T')[0]}.pdf`
      pdf.save(fileName)

    } catch (error) {
      console.error('Error exporting PDF:', error)
      alert('Error generating PDF. Please try again.')
    } finally {
      setIsExporting(false)
      setIsOpen(false)
    }
  }

  const canExport = ceph1File && ceph2File && measurementsData.length > 0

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
            <Label htmlFor="practitioner-name" className="text-gray-300">
              Practitioner Name (Optional)
            </Label>
            <Input
              id="practitioner-name"
              value={practitionerName}
              onChange={(e) => setPractitionerName(e.target.value)}
              placeholder="Enter practitioner name"
              className="bg-gray-800 border-gray-600 text-white placeholder-gray-400"
            />
          </div>
          
          <div className="space-y-2">
            <Label htmlFor="notes" className="text-gray-300">
              Clinical Notes (Optional)
            </Label>
            <Textarea
              id="notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Enter any clinical observations or notes..."
              rows={3}
              className="bg-gray-800 border-gray-600 text-white placeholder-gray-400 resize-none"
            />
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
              disabled={isExporting}
              className="flex-1 bg-blue-600 hover:bg-blue-700 text-white"
            >
              {isExporting ? 'Exporting...' : 'Export PDF'}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}