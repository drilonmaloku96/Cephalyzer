import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { X, ChevronUp, ChevronDown, RotateCcw } from 'lucide-react'
import { useCephalometricStore } from '@/stores/cephalometric'
import { calculateSpecificAngle } from '@/lib/measurement-calculations'
import { harmonyBoxData } from '@/lib/harmony-data'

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
                  const totalGaps = snaColumn.values.length + 1
                  const gapSize = 100 / totalGaps
                  
                  let orangeLinePosition
                  if (currentSNAMeasurement !== null) {
                    // Auto-align with current SNA measurement, but position 1.5 units upward
                    const snaPosition = findValuePosition(currentSNAMeasurement, snaColumn.values)
                    const oneAndHalfUnitsUp = 1.5 * gapSize // 1.5 vertical units upward
                    orangeLinePosition = snaPosition - oneAndHalfUnitsUp
                  } else {
                    // Fallback to default position between 81 and 82
                    const index81 = snaColumn.values.indexOf(81) // index 19
                    const index82 = snaColumn.values.indexOf(82) // index 20
                    if (index81 !== -1 && index82 !== -1) {
                      orangeLinePosition = gapSize * (index81 + 1.5)
                    } else {
                      orangeLinePosition = 50 // Default middle position
                    }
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