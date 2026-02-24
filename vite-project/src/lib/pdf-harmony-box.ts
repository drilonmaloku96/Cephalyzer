import { useCephalometricStore } from '@/stores/cephalometric'
import { calculateCephalometricAngle } from './pdf-measurements'

// Harmony Box data structure (copied from HarmonyBox component)
const harmonyBoxData = [
  {
    title: 'SNA',
    values: [62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103]
  },
  {
    title: 'NL-NSL',
    values: [' ', 14, ' ', 13, ' ', 12, ' ', 11, ' ', 10, ' ', 9, ' ', 8, ' ', 7, ' ', 6, ' ', 5, ' ', 4, ' ', 3, ' ', 2, ' ', 1, ' ', 0]
  },
  {
    title: 'NSBa',
    values: [141, 140, 139, 138, 137, 136, 135, 134, 133, 132, 131, 130, 129, 128, 127, 126, 125, 124, 123, 122, 121, ' ']
  },
  {
    title: 'ML-NSL',
    values: [43, 42, 41, 40, 39, 38, 37, 36, 35, 34, 33, 32, 31, 30, 29, 28, 27, 26, 25, 24, 23, 22, 21, 20, 19, 18, 17, 16, 15, 14, 13]
  },
  {
    title: 'SNB',
    values: [64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98]
  },
  {
    title: 'ML-NL',
    values: [28, 27, 26, 25, 24, 23, 22, 21, 20, 19, 18, 17, 16, 15, 14, 13, 12]
  }
]

// Helper function to get a point by name (for Harmony Box measurements)
const getPointForHarmony = (name: string, points: any[]) => 
  points.find(p => p.name === name && p.x >= 0 && p.y >= 0)

// Calculate current measurement values for Harmony Box columns (copied from HarmonyBox component)
const calculateCurrentMeasurementForHarmony = (measurementName: string, points: any[]): number | null => {
  try {
    switch (measurementName) {
      case 'SNA': {
        const s = getPointForHarmony('S', points), n = getPointForHarmony('N', points), a = getPointForHarmony('A', points)
        if (s && n && a) {
          const angle1 = Math.atan2(s.y - n.y, s.x - n.x)
          const angle2 = Math.atan2(a.y - n.y, a.x - n.x)
          let result = Math.abs(angle2 - angle1) * (180 / Math.PI)
          if (result > 180) result = 360 - result
          return Math.round(result * 10) / 10
        }
        break
      }
      case 'SNB': {
        const s = getPointForHarmony('S', points), n = getPointForHarmony('N', points), b = getPointForHarmony('B', points)
        if (s && n && b) {
          const angle1 = Math.atan2(s.y - n.y, s.x - n.x)
          const angle2 = Math.atan2(b.y - n.y, b.x - n.x)
          let result = Math.abs(angle2 - angle1) * (180 / Math.PI)
          if (result > 180) result = 360 - result
          return Math.round(result * 10) / 10
        }
        break
      }
      case 'NL-NSL': {
        const spa = getPointForHarmony('Spa', points), spp = getPointForHarmony('Spp', points), n = getPointForHarmony('N', points), s = getPointForHarmony('S', points)
        if (spa && spp && n && s) {
          const nl_vector = { x: spp.x - spa.x, y: spp.y - spa.y }
          const nsl_vector = { x: s.x - n.x, y: s.y - n.y }
          const dotProduct = nl_vector.x * nsl_vector.x + nl_vector.y * nsl_vector.y
          const magnitude1 = Math.sqrt(nl_vector.x * nl_vector.x + nl_vector.y * nl_vector.y)
          const magnitude2 = Math.sqrt(nsl_vector.x * nsl_vector.x + nsl_vector.y * nsl_vector.y)
          if (magnitude1 > 0 && magnitude2 > 0) {
            const cosAngle = dotProduct / (magnitude1 * magnitude2)
            const clampedCos = Math.max(-1, Math.min(1, cosAngle))
            let result = Math.acos(clampedCos) * (180 / Math.PI)
            if (result > 90) result = 180 - result
            return Math.round(result * 10) / 10
          }
        }
        break
      }
      case 'NSBa': {
        const n = getPointForHarmony('N', points), s = getPointForHarmony('S', points), ba = getPointForHarmony('Ba', points)
        if (n && s && ba) {
          const angle1 = Math.atan2(n.y - s.y, n.x - s.x)
          const angle2 = Math.atan2(ba.y - s.y, ba.x - s.x)
          let result = Math.abs(angle2 - angle1) * (180 / Math.PI)
          if (result > 180) result = 360 - result
          return Math.round(result * 10) / 10
        }
        break
      }
      case 'ML-NSL': {
        const me = getPointForHarmony('Me', points), t2 = getPointForHarmony('T2', points), n = getPointForHarmony('N', points), s = getPointForHarmony('S', points)
        if (me && t2 && n && s) {
          const ml_vector = { x: me.x - t2.x, y: me.y - t2.y }
          const nsl_vector = { x: s.x - n.x, y: s.y - n.y }
          const dotProduct = ml_vector.x * nsl_vector.x + ml_vector.y * nsl_vector.y
          const magnitude1 = Math.sqrt(ml_vector.x * ml_vector.x + ml_vector.y * ml_vector.y)
          const magnitude2 = Math.sqrt(nsl_vector.x * nsl_vector.x + nsl_vector.y * nsl_vector.y)
          if (magnitude1 > 0 && magnitude2 > 0) {
            const cosAngle = dotProduct / (magnitude1 * magnitude2)
            const clampedCos = Math.max(-1, Math.min(1, cosAngle))
            let result = Math.acos(clampedCos) * (180 / Math.PI)
            if (result > 90) result = 180 - result
            return Math.round(result * 10) / 10
          }
        }
        break
      }
      case 'ML-NL': {
        const me = getPointForHarmony('Me', points), t2 = getPointForHarmony('T2', points), spa = getPointForHarmony('Spa', points), spp = getPointForHarmony('Spp', points)
        if (me && t2 && spa && spp) {
          const ml_vector = { x: me.x - t2.x, y: me.y - t2.y }
          const nl_vector = { x: spp.x - spa.x, y: spp.y - spa.y }
          const dotProduct = ml_vector.x * nl_vector.x + ml_vector.y * nl_vector.y
          const magnitude1 = Math.sqrt(ml_vector.x * ml_vector.x + ml_vector.y * ml_vector.y)
          const magnitude2 = Math.sqrt(nl_vector.x * nl_vector.x + nl_vector.y * nl_vector.y)
          if (magnitude1 > 0 && magnitude2 > 0) {
            const cosAngle = dotProduct / (magnitude1 * magnitude2)
            const clampedCos = Math.max(-1, Math.min(1, cosAngle))
            let result = Math.acos(clampedCos) * (180 / Math.PI)
            if (result > 90) result = 180 - result
            return Math.round(result * 10) / 10
          }
        }
        break
      }
    }
  } catch (error) {
    console.error('Error calculating measurement:', error)
  }
  return null
}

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
    console.log('🎨 Creating manual HarmonyBox canvas for PDF...')
    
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
        console.log('📊 PDF Fresh SNA calculation for orange line:', currentSNAMeasurement)
        
        // Debug if calculation returns 0
        if (currentSNAMeasurement === 0) {
          console.log('⚠️ SNA calculation returned 0! Debugging...')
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
            
            console.log('⚠️ Manual SNA calculation debug:', {
              S: { x: sPoint.x, y: sPoint.y },
              N: { x: nPoint.x, y: nPoint.y },
              A: { x: aPoint.x, y: aPoint.y },
              angle1: angle1 * (180 / Math.PI),
              angle2: angle2 * (180 / Math.PI),
              rawResult: result,
              manualResult: manualResult
            })
          }
        }
        
        // Debug the actual point coordinates
        const sPoint = currentPoints.find(p => p.name === 'S')
        const nPoint = currentPoints.find(p => p.name === 'N')
        const aPoint = currentPoints.find(p => p.name === 'A')
        console.log('📊 Point coordinates for SNA calculation:', {
          S: sPoint ? { x: sPoint.x, y: sPoint.y, valid: sPoint.x >= 0 && sPoint.y >= 0 } : 'NOT FOUND',
          N: nPoint ? { x: nPoint.x, y: nPoint.y, valid: nPoint.x >= 0 && nPoint.y >= 0 } : 'NOT FOUND', 
          A: aPoint ? { x: aPoint.x, y: aPoint.y, valid: aPoint.x >= 0 && aPoint.y >= 0 } : 'NOT FOUND'
        })
      } else {
        console.log('📊 Missing required points (S, N, A) for SNA calculation')
        currentSNAMeasurement = null
      }
      
      const totalGaps = snaColumn.values.length + 1
      const gapSize = 100 / totalGaps
      
      console.log('📊 PDF Calculation Summary [FIRST CHECK]:', {
        hasRequiredPoints,
        currentSNAMeasurement,
        harmonyBoxOrangeLineOffset,
        gapSize: gapSize.toFixed(2),
        totalGaps,
        pointsFound: {
          S: currentPoints.find(p => p.name === 'S'),
          N: currentPoints.find(p => p.name === 'N'), 
          A: currentPoints.find(p => p.name === 'A')
        }
      })
      
      if (currentSNAMeasurement !== null) {
        // Auto-align with current SNA measurement, but position 1.5 units upward
        const snaPosition = findValuePositionForHarmony(currentSNAMeasurement, snaColumn.values)
        const oneAndHalfUnitsUp = 1.5 * gapSize // 1.5 vertical units upward
        orangeLinePosition = snaPosition - oneAndHalfUnitsUp
        console.log('📊 PDF Auto-aligned position [VALID SNA]:', {
          snaValue: currentSNAMeasurement,
          snaPosition: snaPosition.toFixed(2),
          oneAndHalfUnitsUp: oneAndHalfUnitsUp.toFixed(2),
          finalPosition: orangeLinePosition.toFixed(2)
        })
      } else {
        // Fallback to default position between 81 and 82 (exact same logic)
        const index81 = snaColumn.values.indexOf(81) // index 19
        const index82 = snaColumn.values.indexOf(82) // index 20
        if (index81 !== -1 && index82 !== -1) {
          orangeLinePosition = gapSize * (index81 + 1.5)
        } else {
          orangeLinePosition = 50 // Default middle position
        }
        console.log('📊 PDF Using fallback position [NULL SNA]:', orangeLinePosition)
      }
      
      // Apply manual offset (EXACTLY as in HarmonyBox component)
      const beforeOffset = orangeLinePosition
      orangeLinePosition += harmonyBoxOrangeLineOffset
      
      // Additional PDF-only offset: move 2.0 units more upward for PDF export (1.5 + 0.5)
      const additionalPDFOffset = -2.0 * gapSize // 2.0 units upward (negative = up)
      orangeLinePosition += additionalPDFOffset
      
      console.log('📊 PDF Final Position:', { 
        snaValue: currentSNAMeasurement,
        beforeUserOffset: beforeOffset.toFixed(2), 
        userOffset: harmonyBoxOrangeLineOffset,
        afterUserOffset: (beforeOffset + harmonyBoxOrangeLineOffset).toFixed(2),
        additionalPDFOffset: additionalPDFOffset.toFixed(2),
        final: orangeLinePosition.toFixed(2),
        isValidSNA: currentSNAMeasurement !== null && currentSNAMeasurement !== 0
      })
    }
    
    const actualOrangeLineY = topMargin + (orangeLinePosition / 100) * columnHeight
    
    console.log('📊 PDF Orange Line Drawing:', {
      orangeLinePosition: orangeLinePosition.toFixed(2),
      actualOrangeLineY: actualOrangeLineY.toFixed(2),
      topMargin,
      columnHeight,
      canvasHeight: canvas.height,
      timestamp: new Date().toLocaleTimeString()
    })
    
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
        console.log('📊 PDF Column Rendering [CURRENT SNA VALUES]:', {
          orangeLineUsed: currentSNAMeasurement,
          blueBoxUsed: currentMeasurement,
          areSame: currentSNAMeasurement === currentMeasurement,
          orangeLinePosition: orangeLinePosition.toFixed(2),
          bothNonZero: currentSNAMeasurement !== 0 && currentMeasurement !== 0
        })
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
            console.log('📊 Blue Box Position Calculation:', {
              measurement: currentMeasurement,
              valuePosition: valuePosition.toFixed(2),
              squareY: squareY.toFixed(2),
              orangeLineY: actualOrangeLineY.toFixed(2),
              positionsMatch: Math.abs(squareY - actualOrangeLineY) < 1,
              pixelDifference: (squareY - actualOrangeLineY).toFixed(2)
            })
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
    
    console.log('✅ Manual HarmonyBox canvas created successfully')
    resolve(canvas)
  })
}