import { useState, useMemo, useEffect } from 'react'
import { jsPDF } from 'jspdf'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Download, FolderOpen } from 'lucide-react'
import { getAllMeasurements } from '@/lib/measurement-calculations'
import { useCephalometricStore } from '@/stores/cephalometric'

declare global {
  interface Window {
    electronAPI?: {
      showOpenDialog: (options: {
        title: string
        defaultPath?: string
        filters: { name: string; extensions: string[] }[]
        properties: string[]
      }) => Promise<{ canceled: boolean; filePaths: string[] }>
      isElectron: boolean
    }
  }
}

interface CephFile {
  file: File
  data: any
  points: any[]
  anatomicalOverlays?: {
    svgContent: string
    sPoint: { x: number; y: number } | null
  }
}

interface SimpleComparisonExportProps {
  ceph1File: CephFile | null
  ceph2File: CephFile | null
}

interface ComparisonMeasurement {
  name: string
  ceph1Value: number | null
  ceph2Value: number | null
  difference: number | null
  standardMean: number | null
  standardDeviation: number | null
  unit: string
  ceph1Status: 'normal' | 'warning' | 'alert'
  ceph2Status: 'normal' | 'warning' | 'alert'
}

export function SimpleComparisonExport({ ceph1File, ceph2File }: SimpleComparisonExportProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [isExporting, setIsExporting] = useState(false)
  const [patientName, setPatientName] = useState('')
  const [fileName, setFileName] = useState('')
  const [saveDirectory, setSaveDirectory] = useState('')
  
  // Get analysis standards and settings from the main cephalometric store
  const { angles, distances, getComparisonExportTemplate, patientName: storePatientName } = useCephalometricStore()
  
  const comparisonData = useMemo(() => {
    if (!ceph1File && !ceph2File) return []

    const measurements: ComparisonMeasurement[] = []

    // Helper function to calculate measurements for a ceph file
    const calculateMeasurements = (cephFile: CephFile) => {
      if (!cephFile) return { angular: [], linear: [] }

      const { data, points } = cephFile
      const lines = data.lines || []
      const angles = data.angles || []
      const distances = data.distances || []
      const referenceScale = data.referenceScale

      const hasRefScale = !!referenceScale
      const calculateRealWorldDistance = (id1: string, id2: string): number | null => {
        const point1 = points.find(p => p.id === id1 || p.name === id1)
        const point2 = points.find(p => p.id === id2 || p.name === id2)
        
        if (!point1 || !point2) return null
        
        const pixelDistance = Math.sqrt(
          Math.pow(point2.x - point1.x, 2) + Math.pow(point2.y - point1.y, 2)
        )
        
        if (!hasRefScale) return pixelDistance
        return (pixelDistance / referenceScale.scaleFactor)
      }

      return getAllMeasurements(points, calculateRealWorldDistance, hasRefScale, angles, distances, lines, referenceScale)
    }

    // Calculate measurements for both files
    const ceph1Measurements = ceph1File ? calculateMeasurements(ceph1File) : { angularMeasurements: [] as any[], linearMeasurements: [] as any[], hasRefScale: false }
    const ceph2Measurements = ceph2File ? calculateMeasurements(ceph2File) : { angularMeasurements: [] as any[], linearMeasurements: [] as any[], hasRefScale: false }

    // Safely get measurements arrays
    const ceph1Angular = (ceph1Measurements as any).angularMeasurements || []
    const ceph1Linear = (ceph1Measurements as any).linearMeasurements || []
    const ceph2Angular = (ceph2Measurements as any).angularMeasurements || []
    const ceph2Linear = (ceph2Measurements as any).linearMeasurements || []

    // Combine all measurement names
    const allMeasurementNames = new Set([
      ...ceph1Angular.map((m: any) => m.name),
      ...ceph1Linear.map((m: any) => m.name),
      ...ceph2Angular.map((m: any) => m.name),
      ...ceph2Linear.map((m: any) => m.name)
    ])

    // Helper function to get status based on standard deviation (SAME as UI)
    const getStatus = (value: number | null, standard: any): 'normal' | 'warning' | 'alert' => {
      if (value === null || !standard) return 'normal'
      
      const deviation = Math.abs(value - standard.value)
      const stdDev = standard.deviation

      if (deviation <= stdDev) return 'normal'
      if (deviation <= 2 * stdDev) return 'warning'
      return 'alert'
    }

    // Use the SAME store-first approach as the UI table
    // This ensures we always show standard values for known measurements
    const allStoreAngles = angles.filter(a => !a.isCustom) // Only built-in angles
    const allStoreDistances = distances.filter(d => !d.isCustom) // Only built-in distances
    
    // Process all angles from store
    allStoreAngles.forEach(angle => {
      const name = angle.name
      
      // Find measurement values in both files
      const ceph1AngularMeasurement = ceph1Angular.find((m: any) => m.name === name)
      const ceph2AngularMeasurement = ceph2Angular.find((m: any) => m.name === name)

      const ceph1Value = ceph1AngularMeasurement?.current || null
      const ceph2Value = ceph2AngularMeasurement?.current || null
      
      // Calculate difference (Ceph2 - Ceph1)
      const difference = (ceph1Value !== null && ceph2Value !== null) 
        ? ceph2Value - ceph1Value 
        : null

      // Get standard values directly from the store angle
      const standard = {
        value: angle.standardValue ?? 0,
        deviation: angle.standardDeviation ?? 0
      }

      measurements.push({
        name,
        ceph1Value,
        ceph2Value,
        difference,
        standardMean: standard.value,
        standardDeviation: standard.deviation,
        unit: '°',
        ceph1Status: getStatus(ceph1Value, standard),
        ceph2Status: getStatus(ceph2Value, standard)
      })
    })
    
    // Process all distances from store
    allStoreDistances.forEach(distance => {
      const name = distance.name
      
      // Find measurement values in both files
      const ceph1LinearMeasurement = ceph1Linear.find((m: any) => m.name === name)
      const ceph2LinearMeasurement = ceph2Linear.find((m: any) => m.name === name)

      const ceph1Value = ceph1LinearMeasurement?.current || null
      const ceph2Value = ceph2LinearMeasurement?.current || null
      
      // Calculate difference (Ceph2 - Ceph1)
      const difference = (ceph1Value !== null && ceph2Value !== null) 
        ? ceph2Value - ceph1Value 
        : null

      // Get standard values directly from the store distance
      const standard = {
        value: distance.standardValue ?? 0,
        deviation: distance.standardDeviation ?? 0
      }

      measurements.push({
        name,
        ceph1Value,
        ceph2Value,
        difference,
        standardMean: standard.value,
        standardDeviation: standard.deviation,
        unit: 'mm',
        ceph1Status: getStatus(ceph1Value, standard),
        ceph2Status: getStatus(ceph2Value, standard)
      })
    })

    // Sort measurements: angular first, then linear
    const angularNames = [
      'SNA', 'SNB', 'ANB', 'SNPg', 'NS-Ba', 'Gn-Go-Ar', 'ML-NSL', 'NL-NSL', 
      'ML-NL', 'H-Winkel', 'Nasolabialwinkel', 'Interinzisalwinkel', '1er-NA', '1er-NB'
    ]
    const linearNames = ['Wits', '1er-NA (mm)', '1er-NB (mm)', 'Kinngrübchen-NB (mm)']

    return measurements.sort((a, b) => {
      const aAngularIndex = angularNames.indexOf(a.name)
      const bAngularIndex = angularNames.indexOf(b.name)
      const aLinearIndex = linearNames.indexOf(a.name)
      const bLinearIndex = linearNames.indexOf(b.name)

      // Angular measurements first
      if (aAngularIndex !== -1 && bAngularIndex !== -1) {
        return aAngularIndex - bAngularIndex
      }
      if (aAngularIndex !== -1 && bAngularIndex === -1) return -1
      if (aAngularIndex === -1 && bAngularIndex !== -1) return 1

      // Then linear measurements
      if (aLinearIndex !== -1 && bLinearIndex !== -1) {
        return aLinearIndex - bLinearIndex
      }
      if (aLinearIndex !== -1 && bLinearIndex === -1) return -1
      if (aLinearIndex === -1 && bLinearIndex !== -1) return 1

      // Alphabetical for others
      return a.name.localeCompare(b.name)
    })
  }, [ceph1File, ceph2File, angles, distances])

  const captureCanvas = (): string | null => {
    try {
      console.log('Starting canvas capture...')
      const canvas = document.getElementById('comparison-canvas') as HTMLCanvasElement
      if (!canvas) {
        console.error('Canvas not found')
        return null
      }
      
      console.log('Canvas found, dimensions:', canvas.width, canvas.height)
      
      // Create a new canvas for export with white background and continuous lines
      const exportCanvas = document.createElement('canvas')
      exportCanvas.width = canvas.width
      exportCanvas.height = canvas.height
      const exportCtx = exportCanvas.getContext('2d')
      
      if (!exportCtx) {
        console.error('Could not get export canvas context')
        return null
      }
      
      // Fill with white background
      exportCtx.fillStyle = '#ffffff'
      exportCtx.fillRect(0, 0, exportCanvas.width, exportCanvas.height)
      console.log('White background applied')
      
      // Get the original canvas context to read pixel data
      const originalCtx = canvas.getContext('2d')
      if (!originalCtx) {
        console.error('Could not get original canvas context')
        return null
      }
      
      // Get the image data from the original canvas
      const imageData = originalCtx.getImageData(0, 0, canvas.width, canvas.height)
      const data = imageData.data
      
      // Process pixels: replace dark background with white, keep colored lines
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i]
        const g = data[i + 1] 
        const b = data[i + 2]
        const a = data[i + 3]
        
        // Check if pixel is dark background (gray-800: #1f2937)
        const isDarkBackground = (
          r >= 25 && r <= 35 &&   // Red component around 31
          g >= 35 && g <= 45 &&   // Green component around 41
          b >= 50 && b <= 60      // Blue component around 55
        )
        
        if (isDarkBackground || a === 0) {
          // Replace with white background
          data[i] = 255     // R
          data[i + 1] = 255 // G
          data[i + 2] = 255 // B
          data[i + 3] = 255 // A
        }
        // Keep all other pixels (colored lines) as they are
      }
      
      // Put the processed image data onto the export canvas
      exportCtx.putImageData(imageData, 0, 0)
      
      console.log('Canvas processing complete')
      
      // Convert to data URL
      const dataURL = exportCanvas.toDataURL('image/png', 1.0)
      console.log('Canvas capture successful, data URL length:', dataURL.length)
      return dataURL
    } catch (error) {
      console.error('Error in captureCanvas:', error)
      return null
    }
  }

  const renderOverlayForPrint = (
    ctx: CanvasRenderingContext2D,
    overlays: any,
    color: string,
    canvasWidth: number,
    canvasHeight: number
  ) => {
    if (!overlays?.svgContent) return

    try {
      // Parse SVG content
      const parser = new DOMParser()
      const svgDoc = parser.parseFromString(overlays.svgContent, 'image/svg+xml')
      const paths = svgDoc.querySelectorAll('path')

      ctx.save()
      
      // Apply the same aspect ratio and positioning logic as the original canvas
      const imageSize = { width: 800, height: 600 } // Default fallback
      
      // Try to extract from SVG viewBox
      const viewBoxMatch = overlays.svgContent.match(/viewBox="0 0 (\d+) (\d+)"/)
      if (viewBoxMatch) {
        imageSize.width = parseInt(viewBoxMatch[1])
        imageSize.height = parseInt(viewBoxMatch[2])
      }
      
      // Calculate base scaling factor to fit content to canvas while preserving aspect ratio
      const imageAspect = imageSize.width / imageSize.height
      const canvasAspect = canvasWidth / canvasHeight
      
      let contentScale, contentWidth, contentHeight, contentOffsetX, contentOffsetY
      
      if (imageAspect > canvasAspect) {
        // Image is wider than canvas - fit by width
        contentScale = canvasWidth / imageSize.width
        contentWidth = canvasWidth
        contentHeight = imageSize.height * contentScale
        contentOffsetX = 0
        contentOffsetY = (canvasHeight - contentHeight) / 2
      } else {
        // Image is taller than canvas - fit by height
        contentScale = canvasHeight / imageSize.height
        contentWidth = imageSize.width * contentScale
        contentHeight = canvasHeight
        contentOffsetX = (canvasWidth - contentWidth) / 2
        contentOffsetY = 0
      }
      
      // Calculate where the S-point should appear (canvas center)
      const canvasCenterX = canvasWidth / 2
      const canvasCenterY = canvasHeight / 2
      
      // Calculate where the S-point currently appears in the base scaled content
      let sPointX = canvasCenterX // Default if no S-point
      let sPointY = canvasCenterY // Default if no S-point
      
      if (overlays.sPoint) {
        sPointX = contentOffsetX + (overlays.sPoint.x * contentScale)
        sPointY = contentOffsetY + (overlays.sPoint.y * contentScale)
      }
      
      // Calculate the offset needed to move S-point to canvas center
      const sPointOffsetX = canvasCenterX - sPointX
      const sPointOffsetY = canvasCenterY - sPointY
      
      // Apply transforms for positioning
      ctx.translate(contentOffsetX + sPointOffsetX, contentOffsetY + sPointOffsetY)
      ctx.scale(contentScale, contentScale)

      paths.forEach((pathElement) => {
        const pathData = pathElement.getAttribute('d')
        if (!pathData) return

        const path2D = new Path2D(pathData)
        
        // Set stroke style with CONTINUOUS lines for print
        ctx.strokeStyle = color
        ctx.lineWidth = 2 // Slightly thinner for print
        ctx.setLineDash([]) // NO DASHES - continuous lines
        ctx.lineCap = 'round'
        ctx.lineJoin = 'round'
        
        // Draw the path
        ctx.stroke(path2D)
      })

      ctx.restore()
    } catch (error) {
      console.error('Error rendering overlay for print:', error)
    }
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
  
  const handleBrowseDirectory = async () => {
    // Check if we're in Electron environment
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
        alert('Error opening directory dialog. Please enter the path manually.')
      }
    } else {
      // Fallback for web environment
      alert('Directory selection is only available in the desktop version. Please enter the path manually.')
    }
  }

  const exportToPDF = async () => {
    if (!ceph1File || !ceph2File) return

    setIsExporting(true)
    
    // Use custom filename or generate default
    const finalFileName = fileName.trim() || `cephalometric-comparison-${new Date().toISOString().split('T')[0]}.pdf`
    const fullFileName = finalFileName.endsWith('.pdf') ? finalFileName : `${finalFileName}.pdf`
    
    try {
      // Create new jsPDF instance in portrait mode
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4'
      })

      const pageWidth = pdf.internal.pageSize.getWidth()
      const pageHeight = pdf.internal.pageSize.getHeight()
      const margin = 15 // Reduced margin for more space

      // Add title
      pdf.setFontSize(16) // Smaller title
      pdf.setFont('helvetica', 'bold')
      pdf.text('Cephalometric Analysis Comparison', pageWidth / 2, margin, { align: 'center' })

      // Add patient info in a more compact way
      let yPos = margin + 12
      pdf.setFontSize(10) // Smaller font
      pdf.setFont('helvetica', 'normal')
      
      let infoLine = `Export Date: ${new Date().toLocaleDateString('en-GB')}`
      if (patientName) infoLine = `Patient: ${patientName} | ` + infoLine
      
      pdf.text(infoLine, pageWidth / 2, yPos, { align: 'center' })
      yPos += 15

      // Capture and add canvas image
      const canvasImage = captureCanvas()
      if (canvasImage) {
        const canvasWidth = 160 // Wider to use more space
        const canvasHeight = 95 // Proportional height
        const canvasX = (pageWidth - canvasWidth) / 2 // Center the image
        const canvasY = yPos
        
        pdf.addImage(canvasImage, 'PNG', canvasX, canvasY, canvasWidth, canvasHeight)
        yPos += canvasHeight + 10 // Less spacing
      }

      // Add measurements table
      pdf.setFontSize(12) // Smaller table title
      pdf.setFont('helvetica', 'bold')
      pdf.text('Measurements Comparison', margin, yPos)
      yPos += 8

      // Table headers - optimized with better spacing and column order
      pdf.setFontSize(8) // Smaller font for table
      pdf.setFont('helvetica', 'bold')
      const availableWidth = pageWidth - 2 * margin
      // Adjusted column widths for new order: Measurement|Standard|Ceph 1|Ceph 1 vs Std|Ceph 2|Ceph 2 vs Std|Ceph 1&2 Diff.
      const colWidths = [30, 26, 18, 20, 18, 20, 22] // Better balanced widths
      const colPositions = [margin]
      for (let i = 0; i < colWidths.length - 1; i++) {
        colPositions.push(colPositions[i] + colWidths[i])
      }

      const headers = ['Measurement', 'Standard', 'Ceph 1', 'Ceph 1 vs Std', 'Ceph 2', 'Ceph 2 vs Std', 'Ceph 1&2 Diff.']
      headers.forEach((header, i) => {
        pdf.text(header, colPositions[i] + 1, yPos) // Add 1mm padding from left edge
      })
      
      yPos += 6
      
      // Draw header line
      pdf.setLineWidth(0.3)
      pdf.line(margin, yPos - 1, pageWidth - margin, yPos - 1)
      
      // Draw vertical column separators for header
      pdf.setLineWidth(0.2)
      pdf.setDrawColor(180, 180, 180) // Light gray
      for (let i = 1; i < colPositions.length; i++) {
        pdf.line(colPositions[i], yPos - 7, colPositions[i], yPos - 1)
      }
      
      yPos += 2

      // Table data - compact layout for single page
      pdf.setFont('helvetica', 'normal')
      pdf.setFontSize(7) // Even smaller font for data rows
      
      comparisonData.forEach((measurement, index) => {
        // Reorder data to match new column structure: Measurement|Standard|Ceph 1|Ceph 1 vs Std|Ceph 2|Ceph 2 vs Std|Ceph 1&2 Diff.
        const rowData = [
          measurement.name,
          measurement.standardMean !== null && measurement.standardDeviation !== null
            ? `${measurement.standardMean.toFixed(1)} ± ${measurement.standardDeviation.toFixed(1)}${measurement.unit}`
            : '-',
          formatValue(measurement.ceph1Value, measurement.unit),
          measurement.ceph1Value !== null && measurement.standardMean !== null
            ? formatDifference(measurement.ceph1Value - measurement.standardMean, measurement.unit)
            : '-',
          formatValue(measurement.ceph2Value, measurement.unit),
          measurement.ceph2Value !== null && measurement.standardMean !== null
            ? formatDifference(measurement.ceph2Value - measurement.standardMean, measurement.unit)
            : '-',
          formatDifference(measurement.difference, measurement.unit)
        ]
        
        // Add alternating row background for better readability
        if (index % 2 === 1) {
          pdf.setFillColor(240, 240, 240) // Light gray background
          pdf.rect(margin, yPos - 2, pageWidth - 2 * margin, 4, 'F')
        }

        rowData.forEach((data, i) => {
          // Adjust text truncation based on column width
          let maxChars
          if (i === 0) maxChars = 16 // Measurement names
          else if (i === 1) maxChars = 12 // Standard values
          else maxChars = 8 // Other values
          
          const truncatedData = data.length > maxChars ? data.substring(0, maxChars - 2) + '..' : data
          pdf.setTextColor(0, 0, 0) // Ensure black text
          pdf.text(truncatedData, colPositions[i] + 1, yPos) // Add 1mm padding from left edge
        })
        
        // Draw vertical column separators for each row
        pdf.setLineWidth(0.1)
        pdf.setDrawColor(200, 200, 200) // Light gray separators
        for (let i = 1; i < colPositions.length; i++) {
          pdf.line(colPositions[i], yPos - 2, colPositions[i], yPos + 2)
        }

        yPos += 4 // Tighter row spacing
      })

      // Draw final border line
      pdf.setLineWidth(0.3)
      pdf.setDrawColor(0, 0, 0)
      pdf.line(margin, yPos, pageWidth - margin, yPos)
      
      yPos += 5

      // Add status summary - card-based design like comparison page
      pdf.setFontSize(10)
      pdf.setFont('helvetica', 'bold')
      pdf.text('Status Summary', margin, yPos)
      yPos += 8
      
      // Calculate status counts
      const ceph1Normal = comparisonData.filter(m => m.ceph1Status === 'normal').length
      const ceph2Normal = comparisonData.filter(m => m.ceph2Status === 'normal').length
      const ceph1Warning = comparisonData.filter(m => m.ceph1Status === 'warning').length
      const ceph2Warning = comparisonData.filter(m => m.ceph2Status === 'warning').length
      const ceph1Alert = comparisonData.filter(m => m.ceph1Status === 'alert').length
      const ceph2Alert = comparisonData.filter(m => m.ceph2Status === 'alert').length
      
      // Calculate changes
      const normalChange = ceph2Normal - ceph1Normal
      const warningChange = ceph2Warning - ceph1Warning
      const alertChange = ceph2Alert - ceph1Alert
      
      // Card dimensions and positioning
      const cardWidth = 45
      const cardHeight = 20
      const cardGap = 8
      const cardStartX = margin
      
      // Helper function to draw a status card
      const drawStatusCard = (x: number, y: number, title: string, icon: string, ceph1Count: number, ceph2Count: number, change: number) => {
        // Draw card background (light gray)
        pdf.setFillColor(200, 200, 200)
        pdf.roundedRect(x, y, cardWidth, cardHeight, 2, 2, 'F')
        
        // Draw header with title (no icon)
        pdf.setFontSize(8)
        pdf.setFont('helvetica', 'bold')
        pdf.setTextColor(0, 0, 0)
        pdf.text(title, x + 2, y + 4)
        
        // Draw data
        pdf.setFont('helvetica', 'normal')
        pdf.setFontSize(7)
        pdf.setTextColor(0, 0, 0)
        
        // C1 and C2 counts
        pdf.text(`C1: ${ceph1Count}`, x + 2, y + 8)
        pdf.text(`C2: ${ceph2Count}`, x + 2, y + 12)
        
        // Change indicator
        let changeText = change === 0 ? '0' : (change > 0 ? `+${change}` : `${change}`)
        pdf.text(changeText, x + 2, y + 16)
      }
      
      // Draw the three status cards side by side
      drawStatusCard(cardStartX, yPos, 'Normal', '', ceph1Normal, ceph2Normal, normalChange)
      drawStatusCard(cardStartX + cardWidth + cardGap, yPos, 'Warning', '', ceph1Warning, ceph2Warning, warningChange)
      drawStatusCard(cardStartX + 2 * (cardWidth + cardGap), yPos, 'Alert', '', ceph1Alert, ceph2Alert, alertChange)
      
      yPos += cardHeight + 8


      
      // If we're in Electron environment, save properly and auto-open
      if (window.electronAPI?.isElectron && saveDirectory.trim()) {
        try {
          let pdfFilePath: string = `${saveDirectory}/${fullFileName}`
          console.log('Saving comparison PDF to specified directory:', pdfFilePath)

          // Convert PDF to base64 string for file writing
          const pdfDataUri = pdf.output('datauristring')
          const base64Data = pdfDataUri.split(',')[1] // Remove data:application/pdf;base64, prefix

          const result = await (window.electronAPI as any).writeBinaryFile(pdfFilePath, base64Data)
          if (result.success) {
            console.log('Comparison PDF saved successfully to:', pdfFilePath)

            // Auto-open the PDF file with system default viewer
            try {
              const openResult = await (window.electronAPI as any).openFile(pdfFilePath)
              if (openResult.success) {
                console.log('Comparison PDF opened automatically with system PDF viewer')
              } else {
                console.error('Failed to auto-open comparison PDF:', openResult.error)
              }
            } catch (error) {
              console.error('Failed to auto-open comparison PDF:', error)
            }
          } else {
            console.error('Failed to save comparison PDF file:', result.error)
            throw new Error('Failed to save comparison PDF file to disk')
          }
        } catch (error) {
          console.error('Error with Electron comparison PDF export:', error)
          // Fallback to regular save
          pdf.save(fullFileName)
        }
      } else {
        // Browser or Electron without directory - use standard download
        pdf.save(fullFileName)
        console.log('Comparison PDF download triggered')
      }

    } catch (error) {
      console.error('Error exporting PDF:', error)
      alert('Error generating PDF. Please try again.')
    } finally {
      setIsExporting(false)
      setIsOpen(false)
      
      // Show save location info to user
      if (saveDirectory.trim()) {
        setTimeout(() => {
          if (window.electronAPI?.isElectron) {
            alert(`PDF exported! Intended location: ${saveDirectory}/${fullFileName}`)
          } else {
            alert(`PDF exported to your Downloads folder. Intended location was: ${saveDirectory}/${fullFileName}`)
          }
        }, 1000)
      }
    }
  }

  const canExport = ceph1File && ceph2File
  
  // Check file directories and determine save behavior
  const { filesFromDifferentPaths, commonDirectory, ceph1Directory, ceph2Directory } = useMemo(() => {
    if (!ceph1File || !ceph2File) {
      return { filesFromDifferentPaths: false, commonDirectory: '', ceph1Directory: '', ceph2Directory: '' }
    }
    
    // Try to extract directory paths from various file properties
    let ceph1Dir = ''
    let ceph2Dir = ''
    
    // Method 1: Try webkitRelativePath (when files are selected from folders)
    if (ceph1File.file.webkitRelativePath) {
      ceph1Dir = ceph1File.file.webkitRelativePath.split('/').slice(0, -1).join('/')
    }
    if (ceph2File.file.webkitRelativePath) {
      ceph2Dir = ceph2File.file.webkitRelativePath.split('/').slice(0, -1).join('/')
    }
    
    // Method 2: Try to extract from file path if available (Electron)
    if (!ceph1Dir && (ceph1File.file as any).path) {
      const fullPath = (ceph1File.file as any).path
      ceph1Dir = fullPath.split(/[\\/]/).slice(0, -1).join('/')
    }
    if (!ceph2Dir && (ceph2File.file as any).path) {
      const fullPath = (ceph2File.file as any).path
      ceph2Dir = fullPath.split(/[\\/]/).slice(0, -1).join('/')
    }
    
    const pathsDiffer = ceph1Dir !== ceph2Dir && (ceph1Dir || ceph2Dir)
    const common = !pathsDiffer && ceph1Dir ? ceph1Dir : ''
    
    return {
      filesFromDifferentPaths: pathsDiffer,
      commonDirectory: common,
      ceph1Directory: ceph1Dir,
      ceph2Directory: ceph2Dir
    }
  }, [ceph1File, ceph2File])
  
  // Set default filename and directory when files change
  useEffect(() => {
    if (ceph1File && ceph2File) {
      const template = getComparisonExportTemplate()
      const currentPatient = storePatientName || patientName
      
      if (currentPatient) {
        // Use patient name + template
        const sanitizedPatientName = currentPatient.replace(/[^a-zA-Z0-9]/g, '_')
        setFileName(`${sanitizedPatientName}_${template}`)
      } else {
        // Fallback to file names if no patient name
        const name1 = ceph1File.file.name.replace(/\.[^/.]+$/, '') // Remove extension
        const name2 = ceph2File.file.name.replace(/\.[^/.]+$/, '') // Remove extension
        setFileName(`${name1}_vs_${name2}_${template}`)
      }
      
      // Set default save directory
      if (commonDirectory) {
        setSaveDirectory(commonDirectory)
      } else if (filesFromDifferentPaths) {
        setSaveDirectory('') // Clear directory to force user selection
      } else {
        setSaveDirectory('') // No directory info available
      }
    }
  }, [ceph1File, ceph2File, getComparisonExportTemplate, storePatientName, patientName, commonDirectory, filesFromDifferentPaths])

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
            <p className="text-xs text-gray-500">
              Filename generated using template from settings. {storePatientName || patientName ? 'Patient name + template' : 'File names + template'}.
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
                    "Select directory - files from different locations" :
                    "Auto-detected from ceph files or use browser default"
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
              <strong>Export includes:</strong> Anatomical overlay comparison image with white background
              and complete measurements comparison table with differences and standard deviations.
            </p>
            {window.electronAPI?.isElectron ? (
              <div className="mt-2 text-xs space-y-1">
                {commonDirectory && (
                  <p className="text-green-400">
                    ✓ <strong>Auto-save location:</strong> {commonDirectory}
                  </p>
                )}
                {filesFromDifferentPaths && (
                  <p className="text-yellow-400">
                    ⚠ <strong>Manual save required:</strong> Files from different directories.
                  </p>
                )}
                {!commonDirectory && !filesFromDifferentPaths && (
                  <p className="text-gray-400">
                    ℹ <strong>Default save:</strong> Browser's download folder.
                  </p>
                )}
              </div>
            ) : (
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