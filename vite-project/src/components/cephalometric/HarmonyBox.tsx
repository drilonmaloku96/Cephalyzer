import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { X, ChevronUp, ChevronDown, RotateCcw } from 'lucide-react'
import { useCephalometricStore } from '@/stores/cephalometric'
import { calculateSpecificAngle } from '@/lib/measurement-calculations'

// Helper function to get a point by name
const getPoint = (name: string, points: any[]) => 
  points.find(p => p.name === name && p.x >= 0 && p.y >= 0)

// Calculate current measurement values for Harmony Box columns
const calculateCurrentMeasurement = (measurementName: string, points: any[]): number | null => {
  try {
    switch (measurementName) {
      case 'SNA': {
        const s = getPoint('S', points), n = getPoint('N', points), a = getPoint('A', points)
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
        const s = getPoint('S', points), n = getPoint('N', points), b = getPoint('B', points)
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
        const spa = getPoint('Spa', points), spp = getPoint('Spp', points), n = getPoint('N', points), s = getPoint('S', points)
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
        const n = getPoint('N', points), s = getPoint('S', points), ba = getPoint('Ba', points)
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
        const me = getPoint('Me', points), t2 = getPoint('T2', points), n = getPoint('N', points), s = getPoint('S', points)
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
        const me = getPoint('Me', points), t2 = getPoint('T2', points), spa = getPoint('Spa', points), spp = getPoint('Spp', points)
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

// Find the position of a value in a column
const findValuePosition = (value: number, columnValues: any[]): number => {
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

// Define the harmony box data structure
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

export function HarmonyBox() {
  const { 
    setShowHarmonyBox, 
    getPointsForCurrentImage, 
    harmonyBoxOrangeLineOffset, 
    setHarmonyBoxOrangeLineOffset
  } = useCephalometricStore()
  const currentPoints = getPointsForCurrentImage()
  const maxValues = Math.max(...harmonyBoxData.map(col => col.values.length))

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-2">
      <Card className="w-full max-w-[90vw] h-[98vh] bg-gray-900 border-gray-700 overflow-hidden">
        <CardHeader className="border-b border-gray-800 pb-4">
          <div className="flex items-center justify-between">
            <CardTitle className="text-2xl font-bold text-white">
              Harmony Box
            </CardTitle>
            <div className="flex items-center gap-2">
              {/* Orange Line Controls */}
              <div className="flex items-center gap-1 border border-gray-600 rounded-lg bg-gray-800/50 p-1">
                <span className="text-xs text-gray-400 px-2">Orange Line:</span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setHarmonyBoxOrangeLineOffset(harmonyBoxOrangeLineOffset - 1)}
                  className="h-6 w-6 p-0 text-orange-400 hover:text-orange-300 hover:bg-orange-900/20"
                  title="Move line up"
                >
                  <ChevronUp className="h-3 w-3" />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setHarmonyBoxOrangeLineOffset(harmonyBoxOrangeLineOffset + 1)}
                  className="h-6 w-6 p-0 text-orange-400 hover:text-orange-300 hover:bg-orange-900/20"
                  title="Move line down"
                >
                  <ChevronDown className="h-3 w-3" />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setHarmonyBoxOrangeLineOffset(0)}
                  className="h-6 w-6 p-0 text-gray-400 hover:text-gray-300 hover:bg-gray-700"
                  title="Reset to default position"
                >
                  <RotateCcw className="h-3 w-3" />
                </Button>
              </div>
              
              
              <Button
                variant="outline"
                size="icon"
                onClick={() => {
                  console.log('Harmony Box close button clicked')
                  setShowHarmonyBox(false)
                }}
                className="border-gray-600 bg-gray-800 text-gray-200 hover:bg-gray-700 hover:text-white hover:border-gray-500"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-12 h-full overflow-auto">
          <div className="flex gap-4 justify-center h-full relative harmony-box-content" style={{ position: 'relative' }}>
            {/* Columns container with polygon overlay */}
            <div className="flex gap-4 relative">
              {/* Orange horizontal line and green polygon */}
              {(() => {
                const snaColumn = harmonyBoxData.find(col => col.title === 'SNA')
                if (snaColumn) {
                  const currentSNAMeasurement = calculateSpecificAngle('SNA', currentPoints)
                  
                  // Debug point coordinates
                  const sPoint = currentPoints.find(p => p.name === 'S')
                  const nPoint = currentPoints.find(p => p.name === 'N')
                  const aPoint = currentPoints.find(p => p.name === 'A')
                  console.log('🎨 HarmonyBox Point coordinates:', {
                    S: sPoint ? { x: sPoint.x, y: sPoint.y, valid: sPoint.x >= 0 && sPoint.y >= 0 } : 'NOT FOUND',
                    N: nPoint ? { x: nPoint.x, y: nPoint.y, valid: nPoint.x >= 0 && nPoint.y >= 0 } : 'NOT FOUND', 
                    A: aPoint ? { x: aPoint.x, y: aPoint.y, valid: aPoint.x >= 0 && aPoint.y >= 0 } : 'NOT FOUND',
                    calculatedSNA: currentSNAMeasurement
                  })
                  const totalGaps = snaColumn.values.length + 1
                  const gapSize = 100 / totalGaps
                  
                  let orangeLinePosition
                  if (currentSNAMeasurement !== null) {
                    // Auto-align with current SNA measurement, but position 1.5 units upward
                    const snaPosition = findValuePosition(currentSNAMeasurement, snaColumn.values)
                    const oneAndHalfUnitsUp = 1.5 * gapSize // 1.5 vertical units upward
                    orangeLinePosition = snaPosition - oneAndHalfUnitsUp
                    console.log('🎨 HarmonyBox Orange Line [MAIN CALC]:', {
                      snaValue: currentSNAMeasurement,
                      snaPosition: snaPosition.toFixed(2),
                      oneAndHalfUnitsUp: oneAndHalfUnitsUp.toFixed(2),
                      finalPosition: orangeLinePosition.toFixed(2),
                      offset: harmonyBoxOrangeLineOffset
                    })
                  } else {
                    // Fallback to default position between 81 and 82
                    const index81 = snaColumn.values.indexOf(81) // index 19
                    const index82 = snaColumn.values.indexOf(82) // index 20
                    if (index81 !== -1 && index82 !== -1) {
                      orangeLinePosition = gapSize * (index81 + 1.5)
                    } else {
                      orangeLinePosition = 50 // Default middle position
                    }
                    console.log('🎨 HarmonyBox Using fallback position:', orangeLinePosition)
                  }
                  
                  // Apply manual offset
                  orangeLinePosition += harmonyBoxOrangeLineOffset
                  
                  // Calculate green polygon dimensions (4 vertical units)
                  // Each unit in SNA column is one value, so 4 units = 4 * gapSize
                  const polygonHeight = 4 * gapSize
                  const polygonTop = orangeLinePosition - (polygonHeight / 2)
                  
                  // Calculate column positions for the stepped polygon
                  const columnCount = harmonyBoxData.length
                  const columnWidth = 100 / columnCount // Each column takes equal width
                  
                  // Define heights for each segment
                  const normalHeight = 4 * gapSize // 4 units
                  const expandedHeight = 16 * gapSize // 4 + 6 + 6 = 16 units
                  
                  return (
                      <>
                        {/* Collection of rectangular segments */}
                        <div className="absolute inset-0 z-5">
                          {/* Single polygon background only, no borders */}
                          <div className="absolute inset-0">
                            {/* SNA column: 4 units tall */}
                            <div
                              className="absolute bg-green-200/20"
                              style={{
                                left: '0%',
                                width: `${columnWidth}%`,
                                top: `${orangeLinePosition - normalHeight / 2}%`,
                                height: `${normalHeight}%`
                              }}
                            />
                            
                            {/* NL-NSL column: 14 units tall (16 minus 1 from top and 1 from bottom) */}
                            <div
                              className="absolute bg-green-200/20"
                              style={{
                                left: `${columnWidth}%`,
                                width: `${columnWidth}%`,
                                top: `${orangeLinePosition - (expandedHeight - 2 * gapSize) / 2}%`,
                                height: `${expandedHeight - 2 * gapSize}%`
                              }}
                            />
                            
                            {/* NSBa column: 14 units tall (16 minus 1 from top and 1 from bottom) */}
                            <div
                              className="absolute bg-green-200/20"
                              style={{
                                left: `${columnWidth * 2}%`,
                                width: `${columnWidth}%`,
                                top: `${orangeLinePosition - (expandedHeight - 2 * gapSize) / 2}%`,
                                height: `${expandedHeight - 2 * gapSize}%`
                              }}
                            />
                            
                            {/* ML-NSL column: 11.5 units tall (expanded minus 2 units from top and 2.5 from bottom) */}
                            <div
                              className="absolute bg-green-200/20"
                              style={{
                                left: `${columnWidth * 3}%`,
                                width: `${columnWidth}%`,
                                top: `${orangeLinePosition - (expandedHeight - 4.5 * gapSize) / 2}%`,
                                height: `${expandedHeight - 4.5 * gapSize}%`
                              }}
                            />
                            
                            {/* SNB column: 3.5 units tall (4 units minus 0.5 total from top and bottom) */}
                            <div
                              className="absolute bg-green-200/20"
                              style={{
                                left: `${columnWidth * 4}%`,
                                width: `${columnWidth}%`,
                                top: `${orangeLinePosition - (normalHeight - 0.5 * gapSize) / 2}%`,
                                height: `${normalHeight - 0.5 * gapSize}%`
                              }}
                            />
                          </div>
                          
                          {/* ML-NL column: no green polygon */}
                        </div>
                        
                        {/* Orange horizontal line */}
                        <div
                          className="absolute w-full h-0.5 bg-orange-500 z-10"
                          style={{
                            top: `${orangeLinePosition}%`,
                            left: '0',
                            right: '0'
                          }}
                        />
                      </>
                    )
                }
                return null
              })()}
            {harmonyBoxData.map((column, columnIndex) => {
              const currentMeasurement = calculateSpecificAngle(column.title, currentPoints)
              
              if (column.title === 'SNA') {
                console.log('🎨 HarmonyBox Column Rendering [SECOND SNA CALC]:', {
                  columnTitle: column.title,
                  measurement: currentMeasurement
                })
              }
              
              return (
                <div key={columnIndex} className="flex flex-col items-center min-w-0">
                  <div className="bg-gray-800 text-white px-4 py-2 rounded-t-lg border border-gray-700 text-sm font-semibold mb-2 whitespace-nowrap">
                    {column.title}
                  </div>
                  
                  <div className="relative h-full min-h-0 flex-1">
                    {column.values.map((value, valueIndex) => {
                      const totalGaps = column.values.length + 1
                      const gapSize = 100 / totalGaps
                      const position = gapSize * (valueIndex + 1)
                      
                      return (
                        <div
                          key={valueIndex}
                          className="absolute flex items-center justify-center text-center text-sm"
                          style={{
                            top: `${position}%`,
                            left: '50%',
                            transform: 'translate(-50%, -50%)',
                            width: 'auto'
                          }}
                        >
                          <div className="text-gray-200 bg-gray-800/30 rounded px-2 py-1">
                            {value}
                          </div>
                        </div>
                      )
                    })}
                    
                    {/* Square outline around current measurement value */}
                    {currentMeasurement !== null && (
                      <div
                        className="absolute border-2 border-blue-500 bg-blue-500/10 z-10"
                        style={{
                          top: `${findValuePosition(currentMeasurement, column.values)}%`,
                          left: '50%',
                          transform: 'translate(-50%, -50%)',
                          width: '40px',
                          height: '28px'
                        }}
                        title={`Current ${column.title}: ${currentMeasurement}°`}
                      />
                    )}
                    
                    {column.title === 'SNA' && (
                      <>
                        <div 
                          className="absolute w-1 bg-red-500"
                          style={{
                            left: '-30px',
                            top: `${(column.values.indexOf(62) + 1) * (100 / (column.values.length + 1))}%`,
                            height: `${(column.values.indexOf(78) - column.values.indexOf(62)) * (100 / (column.values.length + 1))}%`
                          }}
                        />
                        <div
                          className="absolute text-red-500 text-sm font-semibold"
                          style={{
                            left: '-110px',
                            top: `${((column.values.indexOf(62) + 1) + (column.values.indexOf(78) + 1)) / 2 * (100 / (column.values.length + 1))}%`,
                            transform: 'translateY(-50%)',
                            whiteSpace: 'nowrap'
                          }}
                        >
                          Retrognath
                        </div>
                        
                        <div 
                          className="absolute w-1 bg-yellow-500"
                          style={{
                            left: '-30px',
                            top: `${(column.values.indexOf(78) + 1) * (100 / (column.values.length + 1))}%`,
                            height: `${(column.values.indexOf(85) - column.values.indexOf(78)) * (100 / (column.values.length + 1))}%`
                          }}
                        />
                        <div
                          className="absolute text-yellow-500 text-sm font-semibold"
                          style={{
                            left: '-110px',
                            top: `${((column.values.indexOf(78) + 1) + (column.values.indexOf(85) + 1)) / 2 * (100 / (column.values.length + 1))}%`,
                            transform: 'translateY(-50%)',
                            whiteSpace: 'nowrap'
                          }}
                        >
                          Orthognath
                        </div>
                        
                        <div 
                          className="absolute w-1 bg-blue-500"
                          style={{
                            left: '-30px',
                            top: `${(column.values.indexOf(85) + 1) * (100 / (column.values.length + 1))}%`,
                            height: `${(column.values.length - column.values.indexOf(85) - 1) * (100 / (column.values.length + 1))}%`
                          }}
                        />
                        <div
                          className="absolute text-blue-500 text-sm font-semibold"
                          style={{
                            left: '-110px',
                            top: `${((column.values.indexOf(85) + 1) + column.values.length) / 2 * (100 / (column.values.length + 1))}%`,
                            transform: 'translateY(-50%)',
                            whiteSpace: 'nowrap'
                          }}
                        >
                          Prognath
                        </div>
                      </>
                    )}
                  </div>
                </div>
              )
            })}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}