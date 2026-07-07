import jsPDF from 'jspdf'
import { toast } from 'sonner'
import { useCephalometricStore } from '@/stores/cephalometric'
import { createExportCanvas } from './pdf-export-canvas'
import { createHarmonyBoxCanvas } from './pdf-harmony-box'
import { getMeasurementsData } from './pdf-measurements'
import { PDF_CONSTANTS } from './constants'
import { isEmbedded } from './embed'

/**
 * Main PDF Export Function
 * Generates a professional cephalometric analysis report with measurements, clinical notes, and optional harmony box
 *
 * @param fileName - Base filename for the exported PDF (without extension)
 * @param includeHarmonyBox - Whether to include harmony box analysis as a second page
 * @param patientName - Patient name to display in the report header
 */
export async function exportToPDF(fileName: string, includeHarmonyBox: boolean = true, patientName: string = '') {
  console.log('🚀 Starting PDF export...', { fileName, includeHarmonyBox })

  let canvas: HTMLCanvasElement | null = null

  try {
    // ============================================================
    // SECTION 1: Canvas Creation and Validation
    // ============================================================

    try {
      const result = await createExportCanvas()
      if (!result) {
        throw new Error('Failed to create export canvas')
      }
      canvas = result
      console.log('✅ Canvas created successfully')

      // Validate canvas dimensions are finite and positive
      if (!isFinite(canvas.width) || !isFinite(canvas.height) || canvas.width <= 0 || canvas.height <= 0) {
        throw new Error(`Invalid canvas dimensions: ${canvas.width}x${canvas.height}`)
      }
    } catch (error) {
      console.error('❌ Error in canvas creation:', error)
      const errorMessage = error instanceof Error ? error.message : 'Unknown error'
      toast.error(`Canvas creation failed: ${errorMessage}`)
      throw new Error(`Canvas creation failed: ${errorMessage}`)
    }

    // Get current state from store
    const state = useCephalometricStore.getState()
    const { clinicalNotes, currentImagePath } = state

    // ============================================================
    // SECTION 2: PDF Document Initialization
    // ============================================================

    const pdf = new jsPDF({
      orientation: 'landscape',
      unit: 'mm',
      format: 'a4'
    })

    // Validate PDF was created successfully
    if (!pdf) {
      throw new Error('Failed to initialize PDF document')
    }

    // ============================================================
    // SECTION 3: Document Header (Title and Patient Info)
    // ============================================================

    pdf.setFontSize(16)
    pdf.setFont('helvetica', 'bold')
    pdf.text('Cephalometric Analysis Report', PDF_CONSTANTS.MARGIN_LEFT, PDF_CONSTANTS.MARGIN_TOP)
  
    // Add patient/file info section
    pdf.setFontSize(10)
    pdf.setFont('helvetica', 'normal')
    let yPos = 30

    if (patientName) {
      pdf.text(`Patient: ${patientName}`, PDF_CONSTANTS.MARGIN_LEFT, yPos)
      yPos += 5
    }

    pdf.text(`File: ${fileName}`, PDF_CONSTANTS.MARGIN_LEFT, yPos)
    yPos += 5
    pdf.text(`Date: ${new Date().toLocaleDateString('en-GB')}`, PDF_CONSTANTS.MARGIN_LEFT, yPos)

    // ============================================================
    // SECTION 4: Image Rendering and Scaling
    // ============================================================

    // Convert canvas to JPEG data URI
    const imgData = canvas.toDataURL('image/jpeg', 0.8)

    // Define image constraints
    const imgMaxWidth = PDF_CONSTANTS.IMAGE_WIDTH
    const imgMaxHeight = PDF_CONSTANTS.PAGE_HEIGHT_MM - 40 // Leave margin for header/footer

    // Calculate image dimensions maintaining aspect ratio
    let imgWidth = imgMaxWidth
    let imgHeight = (canvas.height / canvas.width) * imgWidth

    // Validate calculated dimensions
    if (!isFinite(imgHeight) || imgHeight <= 0) {
      console.error('Invalid image height calculation:', {
        canvasHeight: canvas.height,
        canvasWidth: canvas.width,
        imgWidth
      })
      toast.error('Invalid image dimensions calculated for PDF')
      throw new Error('Invalid image dimensions calculated for PDF')
    }

    // If height exceeds max, scale by height instead
    if (imgHeight > imgMaxHeight) {
      imgHeight = imgMaxHeight
      imgWidth = (canvas.width / canvas.height) * imgHeight

      // Validate recalculated dimensions
      if (!isFinite(imgWidth) || imgWidth <= 0) {
        console.error('Invalid image width calculation:', {
          canvasHeight: canvas.height,
          canvasWidth: canvas.width,
          imgHeight
        })
        toast.error('Invalid image dimensions calculated for PDF')
        throw new Error('Invalid image dimensions calculated for PDF')
      }
    }

    const imageStartY = yPos + 5 // Start image after header info
    pdf.addImage(imgData, 'JPEG', PDF_CONSTANTS.MARGIN_LEFT, imageStartY, imgWidth, imgHeight)
  
    // ============================================================
    // SECTION 5: Measurements Table Layout
    // ============================================================

    // Position table on the right side of the page
    const tableStartX = imgWidth + 30 // Margin after image
    const tableWidth = PDF_CONSTANTS.PAGE_WIDTH_MM - tableStartX - 10 // Use remaining space with 10mm right margin
    const tableStartY = imageStartY // Align table with image

    // Retrieve measurement data from store
    const { angularMeasurements, linearMeasurements, hasRefScale } = getMeasurementsData()

    // Log measurement counts for debugging
    console.log(`📊 PDF Export - Angular measurements: ${angularMeasurements.length}, Linear measurements: ${linearMeasurements.length}, Has reference scale: ${hasRefScale}`)
  
    // Table title positioned at the very top
    pdf.setFontSize(12)
    pdf.setFont('helvetica', 'bold')
    pdf.text('Measurements', tableStartX, tableStartY)

    // ============================================================
    // SECTION 6: Measurements Table Generation Function
    // ============================================================

    /**
     * Creates a formatted measurements table with headers, data rows, and styling
     * @param measurements - Array of measurement objects to display
     * @param startY - Y-coordinate to start the table
     * @param title - Optional section title (e.g., "Angular Measurements")
     * @returns Final Y-coordinate after table is rendered
     */
    const createMeasurementsTable = (measurements: any[], startY: number, title?: string) => {
      let currentY = startY

      // Render section title if provided
      if (title) {
        pdf.setFontSize(11)
        pdf.setFont('helvetica', 'bold')
        pdf.text(title, tableStartX, currentY)
        currentY += 5
      }

      // Define table column widths as percentages of total table width
      const colWidths = {
        measurement: tableWidth * 0.22,
        current: tableWidth * 0.13,
        standard: tableWidth * 0.18,
        difference: tableWidth * 0.12,
        description: tableWidth * 0.35
      }

      // Draw table headers with enhanced styling
      pdf.setFontSize(9)
      pdf.setFont('helvetica', 'bold')

      // Add header background for visual distinction
      pdf.setFillColor(230, 230, 230) // Light grey
      pdf.rect(tableStartX, currentY - 3, tableWidth, 5, 'F')

      // Header text with padding for readability
      pdf.setTextColor(0, 0, 0) // Black text
      pdf.text('Measurement', tableStartX + 2, currentY)
      pdf.text('Standard', tableStartX + colWidths.measurement + 2, currentY)
      pdf.text('Current', tableStartX + colWidths.measurement + colWidths.current + 2, currentY)
      pdf.text('Difference', tableStartX + colWidths.measurement + colWidths.current + colWidths.standard + 2, currentY)
      pdf.text('Description', tableStartX + colWidths.measurement + colWidths.current + colWidths.standard + colWidths.difference + 2, currentY)

      // Draw header separator line
      currentY += 1
      pdf.setLineWidth(0.5)
      pdf.line(tableStartX, currentY, tableStartX + tableWidth, currentY)
      currentY += 3

      // Reset font for table body
      pdf.setFont('helvetica', 'normal')
      pdf.setFontSize(8)

      // Iterate through each measurement and render table rows
      measurements.forEach((measurement, index) => {
        const current = measurement.current
        const standard = measurement.standard
        const currentText = current !== null ? `${current.toFixed(1)}${measurement.type === 'angular' ? '°' : ' mm'}` : '-'
        const standardText = standard ? `${standard.value.toFixed(1)}${measurement.type === 'angular' ? '°' : ' mm'} ± ${standard.deviation.toFixed(1)}` : 'Custom'

        // Calculate difference from standard
        let differenceText = '-'
        let descriptionText = ''
        if (current !== null && standard) {
          const difference = current - standard.value
          const unit = measurement.type === 'angular' ? '°' : ' mm'
          differenceText = `${difference > 0 ? '+' : ''}${difference.toFixed(1)}${unit}`

          // Generate clinical description based on standard deviation
          if (standard.deviation > 0) {
            const standardDeviationDifference = difference / standard.deviation
            descriptionText = state.getMeasurementDescription(measurement.name, standardDeviationDifference)

            // Fallback description for significant deviations (≥1 SD) if no custom description
            if (!descriptionText) {
              const absDeviation = Math.abs(standardDeviationDifference)
              if (absDeviation >= 2) {
                descriptionText = standardDeviationDifference > 0 ? 'Significantly increased' : 'Significantly decreased'
              } else if (absDeviation >= 1) {
                descriptionText = standardDeviationDifference > 0 ? 'Moderately increased' : 'Moderately decreased'
              }
              // No description for measurements within 1 SD (normal range)
            }
          }
        }
        if (!descriptionText && current === null) {
          descriptionText = 'Not placed'
        }

        // Check if we need a new page (leave space for bottom margin)
        if (currentY > PDF_CONSTANTS.PAGE_HEIGHT_MM - 15) {
          pdf.addPage()
          currentY = PDF_CONSTANTS.MARGIN_TOP

          // Re-add headers on new page
          pdf.setFontSize(9)
          pdf.setFont('helvetica', 'bold')

          // Add header background
          pdf.setFillColor(230, 230, 230)
          pdf.rect(tableStartX, currentY - 3, tableWidth, 5, 'F')

          // Header text with padding
          pdf.setTextColor(0, 0, 0)
          pdf.text('Measurement', tableStartX + 2, currentY)
          pdf.text('Standard', tableStartX + colWidths.measurement + 2, currentY)
          pdf.text('Current', tableStartX + colWidths.measurement + colWidths.current + 2, currentY)
          pdf.text('Difference', tableStartX + colWidths.measurement + colWidths.current + colWidths.standard + 2, currentY)
          pdf.text('Description', tableStartX + colWidths.measurement + colWidths.current + colWidths.standard + colWidths.difference + 2, currentY)
          currentY += 2
          pdf.line(tableStartX, currentY, tableStartX + tableWidth, currentY)
          currentY += 5
          pdf.setFont('helvetica', 'normal')
          pdf.setFontSize(8)
        }

        // Calculate row height based on description text wrapping
        const descriptionX = tableStartX + colWidths.measurement + colWidths.current + colWidths.standard + colWidths.difference
        const descriptionWidth = colWidths.description - 2 // Account for padding
        const wrappedDescription = pdf.splitTextToSize(descriptionText, descriptionWidth)
        const textHeight = Array.isArray(wrappedDescription) ? wrappedDescription.length * 3 : 3
        const rowHeight = Math.max(6, textHeight + 1) // Increased vertical spacing

        // Calculate vertically centered background position
        const textBaseline = currentY
        const backgroundStartY = textBaseline - (rowHeight / 2) + 1 // Center around text baseline

        // Draw alternating row background (darker grey for odd rows)
        if (index % 2 === 1) {
          pdf.setFillColor(220, 220, 220) // Darker grey for contrast
          pdf.rect(tableStartX, backgroundStartY, tableWidth, rowHeight, 'F')
        }

        // Draw row data with padding
        pdf.text(measurement.name, tableStartX + 2, currentY)
        pdf.text(standardText, tableStartX + colWidths.measurement + 2, currentY)
        pdf.text(currentText, tableStartX + colWidths.measurement + colWidths.current + 2, currentY)
        pdf.text(differenceText, tableStartX + colWidths.measurement + colWidths.current + colWidths.standard + 2, currentY)

        // Render description text (handles wrapping)
        pdf.text(wrappedDescription, descriptionX + 2, currentY)

        currentY += rowHeight
      })

      // Draw vertical table lines for column separation
      pdf.setLineWidth(0.3)
      pdf.setDrawColor(160, 160, 160) // Grey for visibility

      const tableEndY = currentY
      const tableTopY = startY + (title ? 5 : 0) + 1

      // Draw column separators
      pdf.line(tableStartX + colWidths.measurement, tableTopY, tableStartX + colWidths.measurement, tableEndY)
      pdf.line(tableStartX + colWidths.measurement + colWidths.current, tableTopY, tableStartX + colWidths.measurement + colWidths.current, tableEndY)
      pdf.line(tableStartX + colWidths.measurement + colWidths.current + colWidths.standard, tableTopY, tableStartX + colWidths.measurement + colWidths.current + colWidths.standard, tableEndY)
      pdf.line(tableStartX + colWidths.measurement + colWidths.current + colWidths.standard + colWidths.difference, tableTopY, tableStartX + colWidths.measurement + colWidths.current + colWidths.standard + colWidths.difference, tableEndY)

      // Draw table border
      pdf.setLineWidth(0.3)
      pdf.setDrawColor(0, 0, 0)
      pdf.rect(tableStartX, tableTopY, tableWidth, tableEndY - tableTopY)

      return currentY
    }

    // ============================================================
    // SECTION 7: Render Measurements Tables
    // ============================================================

    // Render angular measurements table
    let currentY = tableStartY + 8 // Start after main title
    if (angularMeasurements.length > 0) {
      currentY = createMeasurementsTable(angularMeasurements, currentY, 'Angular Measurements')
    }

    // Render linear measurements table (only if reference scale is set)
    if (hasRefScale && linearMeasurements.length > 0) {
      currentY = createMeasurementsTable(linearMeasurements, currentY + 3, 'Linear Measurements')
    } else if (!hasRefScale) {
      currentY += 5
      pdf.setFont('helvetica', 'italic')
      pdf.setFontSize(8)
      pdf.text('Linear measurements require reference scale calibration', tableStartX, currentY)
    }

    // ============================================================
    // SECTION 8: Clinical Notes Section (Below X-ray Image)
    // ============================================================

    // Add clinical notes section as a bordered box below the X-ray image (if notes exist)
    if (clinicalNotes && clinicalNotes.trim()) {
      // Position box directly below the image
      const notesBoxStartY = imageStartY + imgHeight + 10 // 10mm gap below image
      const notesBoxWidth = imgWidth // Match image width
      const notesBoxPadding = 4 // Internal padding
      const notesMaxWidth = notesBoxWidth - (notesBoxPadding * 2) // Text area width

      // Calculate text content height
      pdf.setFontSize(10)
      pdf.setFont('helvetica', 'normal')
      const lines = pdf.splitTextToSize(clinicalNotes.trim(), notesMaxWidth)
      const lineHeight = 5 // mm per line
      const titleHeight = 7 // Space for title
      const notesBoxHeight = titleHeight + (lines.length * lineHeight) + (notesBoxPadding * 2)

      // Check if box fits on current page
      if (notesBoxStartY + notesBoxHeight > PDF_CONSTANTS.PAGE_HEIGHT_MM - PDF_CONSTANTS.MARGIN_BOTTOM) {
        // Box would overflow, add new page
        pdf.addPage()
        const newPageY = PDF_CONSTANTS.MARGIN_TOP

        // Draw box border on new page
        pdf.setDrawColor(100, 100, 100) // Gray border
        pdf.setLineWidth(0.5)
        pdf.rect(PDF_CONSTANTS.MARGIN_LEFT, newPageY, notesBoxWidth, notesBoxHeight)

        // Add title
        pdf.setFontSize(11)
        pdf.setFont('helvetica', 'bold')
        pdf.text('Clinical Notes', PDF_CONSTANTS.MARGIN_LEFT + notesBoxPadding, newPageY + 6)

        // Add notes text
        let textY = newPageY + titleHeight + notesBoxPadding
        pdf.setFontSize(9)
        pdf.setFont('helvetica', 'normal')
        lines.forEach((line: string) => {
          pdf.text(line, PDF_CONSTANTS.MARGIN_LEFT + notesBoxPadding, textY)
          textY += lineHeight
        })
      } else {
        // Draw box border below image
        pdf.setDrawColor(100, 100, 100) // Gray border
        pdf.setLineWidth(0.5)
        pdf.rect(PDF_CONSTANTS.MARGIN_LEFT, notesBoxStartY, notesBoxWidth, notesBoxHeight)

        // Add title
        pdf.setFontSize(11)
        pdf.setFont('helvetica', 'bold')
        pdf.text('Clinical Notes', PDF_CONSTANTS.MARGIN_LEFT + notesBoxPadding, notesBoxStartY + 6)

        // Add notes text
        let textY = notesBoxStartY + titleHeight + notesBoxPadding
        pdf.setFontSize(9)
        pdf.setFont('helvetica', 'normal')
        lines.forEach((line: string) => {
          pdf.text(line, PDF_CONSTANTS.MARGIN_LEFT + notesBoxPadding, textY)
          textY += lineHeight
        })
      }
    }

    // ============================================================
    // SECTION 9: Harmony Box Analysis (Optional Second Page)
    // ============================================================

    // Add Harmony Box as a new page (if requested)
    if (includeHarmonyBox) {
      console.log('📊 Attempting to add Harmony Box to PDF...')
      const harmonyCanvas = await createHarmonyBoxCanvas()
      if (harmonyCanvas) {
        console.log('✅ Harmony Box canvas created, adding to PDF')
        pdf.addPage()

        // Add Harmony Box title
        pdf.setFontSize(16)
        pdf.setFont('helvetica', 'bold')
        pdf.text('Harmony Box Analysis', PDF_CONSTANTS.MARGIN_LEFT, PDF_CONSTANTS.MARGIN_TOP)

        // Convert Harmony Box canvas to JPEG
        const harmonyImgData = harmonyCanvas.toDataURL('image/jpeg', 0.8)
        const harmonyMaxWidth = PDF_CONSTANTS.PAGE_WIDTH_MM - (PDF_CONSTANTS.MARGIN_LEFT + PDF_CONSTANTS.MARGIN_RIGHT)
        const harmonyMaxHeight = PDF_CONSTANTS.PAGE_HEIGHT_MM - 60 // Space for title and margins

        // Calculate Harmony Box image dimensions maintaining aspect ratio
        let harmonyImgWidth = harmonyMaxWidth
        let harmonyImgHeight = (harmonyCanvas.height / harmonyCanvas.width) * harmonyImgWidth

        // If height exceeds max, scale by height instead
        if (harmonyImgHeight > harmonyMaxHeight) {
          harmonyImgHeight = harmonyMaxHeight
          harmonyImgWidth = (harmonyCanvas.width / harmonyCanvas.height) * harmonyImgHeight
        }

        // Center the Harmony Box on the page
        const harmonyImgX = (PDF_CONSTANTS.PAGE_WIDTH_MM - harmonyImgWidth) / 2
        const harmonyImgY = 30

        pdf.addImage(harmonyImgData, 'JPEG', harmonyImgX, harmonyImgY, harmonyImgWidth, harmonyImgHeight)
        console.log('✅ Harmony Box added to PDF successfully')
      } else {
        console.warn('❌ Harmony Box canvas creation failed - skipping Harmony Box page')
      }
    } else {
      console.log('⏭️ Harmony Box not requested, skipping')
    }

    // ============================================================
    // SECTION 10: PDF Export Validation
    // ============================================================

    // Validate PDF has content before export
    const pdfPageCount = pdf.getNumberOfPages()
    if (pdfPageCount === 0) {
      throw new Error('PDF generation failed - no pages created')
    }

    // Validate PDF output can be generated
    try {
      pdf.output('datauristring')
    } catch (error) {
      console.error('PDF output generation failed:', error)
      toast.error('PDF generation failed - unable to create output')
      throw new Error('PDF output generation failed')
    }

    console.log(`✅ PDF generated successfully with ${pdfPageCount} page(s)`)

    // ============================================================
    // SECTION 11: Export to File (Embedded, Electron or Browser)
    // ============================================================

    // If we're embedded in DentVault, route the PDF to the parent via the bridge
    if (isEmbedded()) {
      const pdfDataUri = pdf.output('datauristring')
      const base64Data = pdfDataUri.split(',')[1]

      const result = await new Promise<{ success: boolean; path?: string; error?: string }>((resolve, reject) => {
        const timeout = setTimeout(() => {
          window.removeEventListener('message', handleResult)
          reject(new Error('Timed out waiting for the vault to confirm the PDF save'))
        }, 30000)

        function handleResult(event: MessageEvent) {
          if (event.data?.type === 'SAVE_PDF_RESULT') {
            clearTimeout(timeout)
            window.removeEventListener('message', handleResult)
            resolve(event.data)
          }
        }

        window.addEventListener('message', handleResult)
        window.parent.postMessage(
          { type: 'SAVE_PDF', base64: base64Data, filename: `${fileName}.pdf` },
          '*'
        )
      })

      if (!result.success) {
        throw new Error(result.error || 'The vault reported a PDF save failure')
      }

      console.log('✅ PDF saved to vault:', result.path)
      toast.success('PDF saved to vault', {
        description: result.path || `${fileName}.pdf`
      })
      return
    }

    // If we're in Electron environment, use save dialog and auto-open
    if (window.electronAPI?.isElectron) {
      try {
        let pdfFilePath: string

        // If we have the current image path, try to save in same directory
        if (currentImagePath) {
          const imagePath = currentImagePath.replace(/\\/g, '/')
          const lastSlashIndex = imagePath.lastIndexOf('/')
          const imageDirectory = lastSlashIndex !== -1 ? imagePath.substring(0, lastSlashIndex) : ''

          if (imageDirectory) {
            pdfFilePath = `${imageDirectory}/${fileName}.pdf`
            console.log('Saving PDF to same directory as image:', pdfFilePath)
          } else {
            // Fallback: show save dialog
            const saveResult = await (window.electronAPI as any).showSaveDialog({
              defaultPath: `${fileName}.pdf`,
              filters: [{ name: 'PDF Files', extensions: ['pdf'] }]
            })

            if (saveResult.canceled) {
              console.log('PDF export cancelled by user')
              toast.info('PDF export cancelled')
              return
            }
            pdfFilePath = saveResult.filePath
          }
        } else {
          // No image path, show save dialog
          const saveResult = await (window.electronAPI as any).showSaveDialog({
            defaultPath: `${fileName}.pdf`,
            filters: [{ name: 'PDF Files', extensions: ['pdf'] }]
          })

          if (saveResult.canceled) {
            console.log('PDF export cancelled by user')
            toast.info('PDF export cancelled')
            return
          }
          pdfFilePath = saveResult.filePath
        }

        // Convert PDF to base64 string for file writing
        const pdfDataUri = pdf.output('datauristring')
        const base64Data = pdfDataUri.split(',')[1] // Remove data:application/pdf;base64, prefix

        const result = await (window.electronAPI as any).writeBinaryFile(pdfFilePath, base64Data)
        if (result.success) {
          console.log('PDF saved successfully to:', pdfFilePath)
          toast.success('PDF exported successfully')

          // Auto-open the PDF file with system default viewer
          try {
            const openResult = await (window.electronAPI as any).openFile(pdfFilePath)
            if (openResult.success) {
              console.log('PDF opened automatically with system PDF viewer')
            } else {
              console.error('Failed to auto-open PDF:', openResult.error)
            }
          } catch (error) {
            console.error('Failed to auto-open PDF:', error)
          }

          return
        } else {
          console.error('Failed to save PDF file:', result.error)
          toast.error('Failed to save PDF file to disk')
          throw new Error('Failed to save PDF file to disk')
        }
      } catch (error) {
        console.error('Error with Electron PDF export:', error)
        const errorMessage = error instanceof Error ? error.message : 'Unknown error'
        toast.error(`Electron PDF export failed: ${errorMessage}`)
        throw error // Re-throw to prevent fallback to blob method
      }
    }

    // Fallback: Use browser download with auto-open
    console.log('Using browser download for PDF file')

    try {
      // Create a blob and auto-open in new tab
      const pdfBlob = pdf.output('blob')
      const pdfUrl = URL.createObjectURL(pdfBlob)

      // Auto-open PDF in new tab/window
      const newWindow = window.open(pdfUrl, '_blank')
      if (newWindow) {
        console.log('PDF opened automatically in new tab')
        // Clean up the blob URL after a delay to allow the PDF to load
        setTimeout(() => URL.revokeObjectURL(pdfUrl), 1000)
      } else {
        console.warn('Failed to auto-open PDF (popup blocked?), falling back to download')
        // Fallback: trigger download
        pdf.save(`${fileName}.pdf`)
      }

      // Also trigger download in parallel so user gets the file locally
      pdf.save(`${fileName}.pdf`)
      console.log('PDF download triggered successfully')
      toast.success('PDF exported successfully')
    } catch (error) {
      console.error('Error with PDF download:', error)
      const errorMessage = error instanceof Error ? error.message : 'Unknown error'
      toast.error(`PDF download failed: ${errorMessage}`)
      throw new Error(`PDF download failed: ${errorMessage}`)
    }
  } catch (error) {
    // ============================================================
    // SECTION 12: Error Handling and Cleanup
    // ============================================================

    console.error('❌ PDF export failed:', error)
    const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred'
    toast.error(`PDF export failed: ${errorMessage}`)
    throw error
  } finally {
    // ============================================================
    // SECTION 13: Canvas Cleanup
    // ============================================================

    // Clean up canvas from DOM if it exists
    if (canvas && canvas.parentNode) {
      canvas.parentNode.removeChild(canvas)
      console.log('✅ Canvas cleaned up from DOM')
    }

    // Clear canvas context to free memory
    if (canvas) {
      const ctx = canvas.getContext('2d')
      if (ctx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height)
        console.log('✅ Canvas context cleared')
      }
    }
  }
}