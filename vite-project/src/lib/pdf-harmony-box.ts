import { useCephalometricStore } from '@/stores/cephalometric'
import { calculateCephalometricAngle } from './measurement-calculations'
import { harmonyBoxData } from './harmony-data'

// Find the position of a value in a column (EXACT copy from HarmonyBox component)
const findValuePositionForHarmony = (value: number, columnValues: any[]): number => {
  // Find the closest numeric value in the column
  let closestIndex = -1
  let minDifference = Infinity
  
  for (let i = 0; i < columnValues.length; i++) {
    const colValue = columnValues[i]
    if (typeof colValue === 'number') {
      const difference = Math.abs(colValue - value)
      if (difference < minDifference) {
        minDifference = difference
        closestIndex = i
      }
    }
  }
  
  if (closestIndex === -1) return -1
  
  // Calculate position using the same spacing as values
  const totalGaps = columnValues.length + 1
  const gapSize = 100 / totalGaps
  return gapSize * (closestIndex + 1)
}

// Create Harmony Box canvas for PDF export by manually recreating it
export function createHarmonyBoxCanvas(): Promise<HTMLCanvasElement | null> {
  return new Promise((resolve) => {
    
    const state = useCephalometricStore.getState()
    const { getPointsForCurrentImage, harmonyBoxOrangeLineOffset } = state
    
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')
    if (!ctx) return resolve(null)
    
    // Set canvas size for PDF
    canvas.width = 1000
    canvas.height = 600
    
    // White background
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    
    const currentPoints = getPointsForCurrentImage()
    
    // Calculate layout
    const columnCount = harmonyBoxData.length
    const leftMargin = 120
    const rightMargin = 20
    const topMargin = 80
    const bottomMargin = 40
    
    const availableWidth = canvas.width - leftMargin - rightMargin
    const availableHeight = canvas.height - topMargin - bottomMargin
    const columnWidth = availableWidth / columnCount
    const columnHeight = availableHeight
    
    // Calculate orange line position (EXACT same logic as HarmonyBox component)
    const snaColumn = harmonyBoxData.find(col => col.title === 'SNA')
    let orangeLinePosition = 50 // default percentage
    let currentSNAMeasurement: number | null = null // Declare outside the block
    
    if (snaColumn) {
      // Try to get SNA from stored angles first, then calculate if needed
      
      // Check if we have the required points for SNA calculation
      const hasRequiredPoints = currentPoints.find(p => p.name === 'S' && p.x >= 0 && p.y >= 0) &&
                                currentPoints.find(p => p.name === 'N' && p.x >= 0 && p.y >= 0) &&
                                currentPoints.find(p => p.name === 'A' && p.x >= 0 && p.y >= 0)
      
      if (hasRequiredPoints) {
        // Always calculate fresh like HarmonyBox does - don't use stored values
        currentSNAMeasurement = calculateCephalometricAngle('SNA', currentPoints)
        
        // Debug if calculation returns 0
        if (currentSNAMeasurement === 0) {
          const sPoint = currentPoints.find(p => p.name === 'S')
          const nPoint = currentPoints.find(p => p.name === 'N')
          const aPoint = currentPoints.find(p => p.name === 'A')
          
          if (sPoint && nPoint && aPoint) {
            // Manual calculation to debug
            const angle1 = Math.atan2(sPoint.y - nPoint.y, sPoint.x - nPoint.x)
            const angle2 = Math.atan2(aPoint.y - nPoint.y, aPoint.x - nPoint.x)
            let result = Math.abs(angle2 - angle1) * (180 / Math.PI)
            if (result > 180) result = 360 - result
            const manualResult = Math.round(result * 10) / 10
            
          }
        }
        
        // Debug the actual point coordinates
        const sPoint = currentPoints.find(p => p.name === 'S')
        const nPoint = currentPoints.find(p => p.name === 'N')
        const aPoint = currentPoints.find(p => p.name === 'A')
      } else {
        currentSNAMeasurement = null
      }
      
      const totalGaps = snaColumn.values.length + 1
      const gapSize = 100 / totalGaps
      
      
      if (currentSNAMeasurement !== null) {
        // Auto-align with current SNA measurement, but position 1.5 units upward
        const snaPosition = findValuePositionForHarmony(currentSNAMeasurement, snaColumn.values)
        const oneAndHalfUnitsUp = 1.5 * gapSize // 1.5 vertical units upward
        orangeLinePosition = snaPosition - oneAndHalfUnitsUp
      } else {
        // Fallback to default position between 81 and 82 (exact same logic)
        const index81 = snaColumn.values.indexOf(81) // index 19
        const index82 = snaColumn.values.indexOf(82) // index 20
        if (index81 !== -1 && index82 !== -1) {
          orangeLinePosition = gapSize * (index81 + 1.5)
        } else {
          orangeLinePosition = 50 // Default middle position
        }
      }
      
      // Apply manual offset (EXACTLY as in HarmonyBox component)
      const beforeOffset = orangeLinePosition
      orangeLinePosition += harmonyBoxOrangeLineOffset
      
      // Additional PDF-only offset: move 2.0 units more upward for PDF export (1.5 + 0.5)
      const additionalPDFOffset = -2.0 * gapSize // 2.0 units upward (negative = up)
      orangeLinePosition += additionalPDFOffset
      
    }
    
    const actualOrangeLineY = topMargin + (orangeLinePosition / 100) * columnHeight
    
    
    // Draw green polygon (same logic as HarmonyBox component)
    if (snaColumn) {
      const gapSize = 100 / (snaColumn.values.length + 1)
      const canvasGapSize = (gapSize / 100) * columnHeight
      
      const normalHeight = 4 * canvasGapSize
      const expandedHeight = 16 * canvasGapSize
      
      ctx.fillStyle = 'rgba(34, 197, 94, 0.2)' // green-200/20
      
      // SNA column: 4 units tall
      ctx.fillRect(leftMargin, actualOrangeLineY - normalHeight / 2, columnWidth, normalHeight)
      
      // NL-NSL column: 14 units tall
      const nlNslHeight = expandedHeight - 2 * canvasGapSize
      ctx.fillRect(leftMargin + columnWidth, actualOrangeLineY - nlNslHeight / 2, columnWidth, nlNslHeight)
      
      // NSBa column: 14 units tall
      const nsBaHeight = expandedHeight - 2 * canvasGapSize
      ctx.fillRect(leftMargin + columnWidth * 2, actualOrangeLineY - nsBaHeight / 2, columnWidth, nsBaHeight)
      
      // ML-NSL column: 11.5 units tall (expanded minus 2 units from top and 2.5 from bottom)
      const mlNslHeight = expandedHeight - 4.5 * canvasGapSize
      ctx.fillRect(leftMargin + columnWidth * 3, actualOrangeLineY - mlNslHeight / 2, columnWidth, mlNslHeight)
      
      // SNB column: 3.5 units tall
      const snbHeight = normalHeight - 0.5 * canvasGapSize
      ctx.fillRect(leftMargin + columnWidth * 4, actualOrangeLineY - snbHeight / 2, columnWidth, snbHeight)
    }
    
    // Draw orange horizontal line
    ctx.strokeStyle = '#f97316'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.moveTo(leftMargin, actualOrangeLineY)
    ctx.lineTo(canvas.width - rightMargin, actualOrangeLineY)
    ctx.stroke()
    
    // Add timestamp indicator to verify this is the latest version
    ctx.fillStyle = '#f97316'
    ctx.font = '10px Arial'
    ctx.textAlign = 'left'
    const timestamp = new Date().toLocaleTimeString()
    ctx.fillText(`Updated: ${timestamp}`, 10, canvas.height - 10)
    
    // Draw each column
    harmonyBoxData.forEach((column, columnIndex) => {
      const columnX = leftMargin + columnIndex * columnWidth
      
      // Always calculate fresh for column rendering to ensure accuracy
      const currentMeasurement = calculateCephalometricAngle(column.title, currentPoints)
      
      if (column.title === 'SNA') {
      }
      
      // Draw column header
      ctx.fillStyle = '#000000'
      ctx.font = 'bold 18px Arial'
      ctx.textAlign = 'center'
      ctx.fillText(column.title, columnX + columnWidth / 2, 50)
      
      // Draw column values
      ctx.font = '14px Arial'
      column.values.forEach((value, valueIndex) => {
        const totalGaps = column.values.length + 1
        const valueGapSize = columnHeight / totalGaps
        const valueY = topMargin + valueGapSize * (valueIndex + 1)
        
        if (value !== ' ') {
          ctx.fillText(value.toString(), columnX + columnWidth / 2, valueY)
        }
      })
      
      // Draw blue square around current measurement
      if (currentMeasurement !== null) {
        const valuePosition = findValuePositionForHarmony(currentMeasurement, column.values)
        if (valuePosition !== -1) {
          const squareY = topMargin + (valuePosition / 100) * columnHeight
          
          if (column.title === 'SNA') {
          }
          const squareWidth = 15  // Halved from 30 to 15
          const squareHeight = 9   // Halved from 18 to 9
          
          ctx.strokeStyle = '#3b82f6'
          ctx.lineWidth = 2
          ctx.fillStyle = 'rgba(59, 130, 246, 0.1)'
          
          const squareX = columnX + columnWidth / 2 - squareWidth / 2
          // Adjust Y position to center on text baseline (text is drawn at squareY, so box should be slightly above)
          const squareYPos = squareY - squareHeight / 2 - 4  // Move up by 4px to better align with text
          
          ctx.fillRect(squareX, squareYPos, squareWidth, squareHeight)
          ctx.strokeRect(squareX, squareYPos, squareWidth, squareHeight)
        }
      }
      
      // Draw SNA column reference lines and labels
      if (column.title === 'SNA') {
        const lineLeftX = columnX - 25
        const labelLeftX = 80
        
        const totalGaps = column.values.length + 1
        const valueGapSize = columnHeight / totalGaps
        
        // Retrognath line (red)
        const retroStartY = topMargin + (column.values.indexOf(62) + 1) * valueGapSize
        const retroEndY = topMargin + (column.values.indexOf(78) + 1) * valueGapSize
        
        ctx.strokeStyle = '#ef4444'
        ctx.lineWidth = 4
        ctx.beginPath()
        ctx.moveTo(lineLeftX, retroStartY)
        ctx.lineTo(lineLeftX, retroEndY)
        ctx.stroke()
        
        ctx.fillStyle = '#ef4444'
        ctx.font = 'bold 12px Arial'
        ctx.textAlign = 'right'
        ctx.fillText('Retrognath', labelLeftX, (retroStartY + retroEndY) / 2)
        
        // Orthognath line (yellow)
        const orthoStartY = topMargin + (column.values.indexOf(78) + 1) * valueGapSize
        const orthoEndY = topMargin + (column.values.indexOf(85) + 1) * valueGapSize
        
        ctx.strokeStyle = '#eab308'
        ctx.lineWidth = 4
        ctx.beginPath()
        ctx.moveTo(lineLeftX, orthoStartY)
        ctx.lineTo(lineLeftX, orthoEndY)
        ctx.stroke()
        
        ctx.fillStyle = '#eab308'
        ctx.fillText('Orthognath', labelLeftX, (orthoStartY + orthoEndY) / 2)
        
        // Prognath line (blue)
        const progStartY = topMargin + (column.values.indexOf(85) + 1) * valueGapSize
        const progEndY = topMargin + column.values.length * valueGapSize
        
        ctx.strokeStyle = '#3b82f6'
        ctx.lineWidth = 4
        ctx.beginPath()
        ctx.moveTo(lineLeftX, progStartY)
        ctx.lineTo(lineLeftX, progEndY)
        ctx.stroke()
        
        ctx.fillStyle = '#3b82f6'
        ctx.fillText('Prognath', labelLeftX, (progStartY + progEndY) / 2)
      }
    })
    
    resolve(canvas)
  })
}