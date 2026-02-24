import { useMemo, useEffect } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { getAllMeasurements } from '@/lib/measurement-calculations'
import { useCephalometricStore } from '@/stores/cephalometric'

interface CephFile {
  file: File
  data: any
  points: any[]
  anatomicalOverlays?: {
    svgContent: string
    sPoint: { x: number; y: number } | null
  }
}

interface ComparisonMeasurementsTableProps {
  ceph1File: CephFile | null
  ceph2File: CephFile | null
  onDataUpdate?: (data: ComparisonMeasurement[]) => void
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

export function ComparisonMeasurementsTable({ ceph1File, ceph2File, onDataUpdate }: ComparisonMeasurementsTableProps) {
  // Note: We should NOT use the main cephalometric store data for comparison mode
  // Instead, we'll use the angle/distance definitions from the .ceph files themselves
  
  const comparisonData = useMemo(() => {
    if (!ceph1File && !ceph2File) return []

    try {
      console.log('Starting comparison measurements calculation...')
      const measurements: ComparisonMeasurement[] = []

    // Helper function to calculate measurements for a ceph file
    const calculateMeasurements = (cephFile: CephFile) => {
      if (!cephFile) {
        console.log('No ceph file provided to calculateMeasurements')
        return { angularMeasurements: [], linearMeasurements: [], hasRefScale: false }
      }

      try {
        const { data, points } = cephFile
        
        if (!points || points.length === 0) {
          console.log('No points found in ceph file:', cephFile.file.name)
          return { angularMeasurements: [], linearMeasurements: [], hasRefScale: false }
        }

        const lines = data.lines || []
        const angles = data.angles || []
        const distances = data.distances || []
        const referenceScale = data.referenceScale

        console.log('Calculating measurements for:', cephFile.file.name, {
          pointsCount: points.length,
          linesCount: lines.length,
          anglesCount: angles.length,
          distancesCount: distances.length,
          hasReferenceScale: !!referenceScale
        })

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

        // Use angles, distances, and lines from the .ceph file itself, not from main app
        const measurements = getAllMeasurements(points, calculateRealWorldDistance, hasRefScale, angles, distances, lines, referenceScale)
        
        console.log('Measurements calculated:', {
          angularCount: measurements?.angularMeasurements?.length || 0,
          linearCount: measurements?.linearMeasurements?.length || 0
        })

        return measurements || { angularMeasurements: [], linearMeasurements: [], hasRefScale: false }
      } catch (error) {
        console.error('Error calculating measurements for', cephFile.file.name, ':', error)
        return { angularMeasurements: [], linearMeasurements: [], hasRefScale: false }
      }
    }

    // Calculate measurements for both files
    const ceph1Measurements = ceph1File ? calculateMeasurements(ceph1File) : { angularMeasurements: [] as any[], linearMeasurements: [] as any[], hasRefScale: false }
    const ceph2Measurements = ceph2File ? calculateMeasurements(ceph2File) : { angularMeasurements: [] as any[], linearMeasurements: [] as any[], hasRefScale: false }

    // Helper function to get status based on standard deviation
    const getStatus = (value: number | null, standard: any): 'normal' | 'warning' | 'alert' => {
      if (value === null || !standard) return 'normal'
      
      const deviation = Math.abs(value - standard.value)
      const stdDev = standard.deviation

      if (deviation <= stdDev) return 'normal'
      if (deviation <= 2 * stdDev) return 'warning'
      return 'alert'
    }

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

    // Use measurements that exist in either .ceph file, with their stored standard values
    // This ensures comparison mode is independent of main app state
    
    // Get all unique measurement names from both files
    const allMeasurementNamesArray = Array.from(allMeasurementNames)
    
    // Process each measurement found in either file
    allMeasurementNamesArray.forEach(name => {
      try {
        // Find measurement values in both files
        const ceph1AngularMeasurement = ceph1Angular.find((m: any) => m?.name === name)
        const ceph2AngularMeasurement = ceph2Angular.find((m: any) => m?.name === name)
        const ceph1LinearMeasurement = ceph1Linear.find((m: any) => m?.name === name)
        const ceph2LinearMeasurement = ceph2Linear.find((m: any) => m?.name === name)

        // Determine if this is angular or linear measurement
        const isAngular = !!(ceph1AngularMeasurement || ceph2AngularMeasurement)
        const unit = isAngular ? '°' : 'mm'
        
        const ceph1Value = isAngular 
          ? (ceph1AngularMeasurement?.current ?? null)
          : (ceph1LinearMeasurement?.current ?? null)
        const ceph2Value = isAngular 
          ? (ceph2AngularMeasurement?.current ?? null) 
          : (ceph2LinearMeasurement?.current ?? null)
        
        // Calculate difference (Ceph2 - Ceph1)
        const difference = (ceph1Value !== null && ceph2Value !== null) 
          ? ceph2Value - ceph1Value 
          : null

        // Get standard values from whichever file has the measurement definition
        // Prioritize ceph1 standards, fallback to ceph2
        const measurementSource = (isAngular ? ceph1AngularMeasurement : ceph1LinearMeasurement) ||
                                 (isAngular ? ceph2AngularMeasurement : ceph2LinearMeasurement)
        
        const standard = measurementSource?.standard ? {
          value: measurementSource.standard.value ?? 0,
          deviation: measurementSource.standard.deviation ?? 0
        } : {
          value: 0,
          deviation: 0
        }

        measurements.push({
          name,
          ceph1Value,
          ceph2Value,
          difference,
          standardMean: standard.value,
          standardDeviation: standard.deviation,
          unit,
          ceph1Status: getStatus(ceph1Value, standard),
          ceph2Status: getStatus(ceph2Value, standard)
        })
      } catch (error) {
        console.error('Error processing measurement:', name, error)
        // Continue processing other measurements even if one fails
      }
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

    console.log('Comparison measurements completed successfully:', measurements.length, 'measurements')
    return measurements

    } catch (error) {
      console.error('Error in comparison measurements calculation:', error)
      return []
    }
  }, [ceph1File, ceph2File])

  // Update parent component with comparison data
  useEffect(() => {
    if (onDataUpdate) {
      onDataUpdate(comparisonData)
    }
  }, [comparisonData, onDataUpdate])

  const formatValue = (value: number | null, unit: string) => {
    if (value === null) return '-'
    return `${value.toFixed(1)}${unit}`
  }

  const formatDifference = (difference: number | null, unit: string) => {
    if (difference === null) return '-'
    const sign = difference >= 0 ? '+' : ''
    return `${sign}${difference.toFixed(1)}${unit}`
  }

  const getStatusColor = (status: 'normal' | 'warning' | 'alert') => {
    switch (status) {
      case 'normal': return 'text-green-400'
      case 'warning': return 'text-yellow-400'  
      case 'alert': return 'text-red-400'
      default: return 'text-gray-400'
    }
  }

  const getStatusIcon = (status: 'normal' | 'warning' | 'alert') => {
    switch (status) {
      case 'normal': return '●'
      case 'warning': return '▲'
      case 'alert': return '⬥'
      default: return '○'
    }
  }

  return (
    <Card className="bg-gray-900 border-gray-700">
      <CardHeader>
        <CardTitle className="text-white">Measurements Comparison</CardTitle>
        <p className="text-sm text-gray-400">
          Comparing measurements between the two cephalometric analyses
        </p>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="border-gray-700">
                <TableHead className="text-gray-300">Measurement</TableHead>
                <TableHead className="text-gray-300 text-center">Standard</TableHead>
                <TableHead className="text-gray-300 text-center">Ceph 1</TableHead>
                <TableHead className="text-gray-300 text-center">Ceph 1 vs Std</TableHead>
                <TableHead className="text-gray-300 text-center">Ceph 2</TableHead>
                <TableHead className="text-gray-300 text-center">Ceph 2 vs Std</TableHead>
                <TableHead className="text-gray-300 text-center">Ceph 1&2 Diff.</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {comparisonData.map((measurement, index) => (
                <TableRow key={index} className="border-gray-700 hover:bg-gray-800/50">
                  <TableCell className="text-white font-medium">
                    {measurement.name}
                  </TableCell>
                  
                  {/* Standard */}
                  <TableCell className="text-center text-gray-400">
                    {measurement.standardMean !== null && measurement.standardDeviation !== null
                      ? `${measurement.standardMean.toFixed(1)} ± ${measurement.standardDeviation.toFixed(1)}${measurement.unit}`
                      : '-'
                    }
                  </TableCell>
                  
                  {/* Ceph 1 Value */}
                  <TableCell className="text-center">
                    <div className="flex items-center justify-center gap-2">
                      <span className={getStatusColor(measurement.ceph1Status)}>
                        {getStatusIcon(measurement.ceph1Status)}
                      </span>
                      <span className="text-gray-300">
                        {formatValue(measurement.ceph1Value, measurement.unit)}
                      </span>
                    </div>
                  </TableCell>
                  
                  {/* Ceph 1 vs Standard */}
                  <TableCell className="text-center">
                    <span className={getStatusColor(measurement.ceph1Status)}>
                      {measurement.ceph1Value !== null && measurement.standardMean !== null
                        ? formatDifference(measurement.ceph1Value - measurement.standardMean, measurement.unit)
                        : '-'
                      }
                    </span>
                  </TableCell>
                  
                  {/* Ceph 2 Value */}
                  <TableCell className="text-center">
                    <div className="flex items-center justify-center gap-2">
                      <span className={getStatusColor(measurement.ceph2Status)}>
                        {getStatusIcon(measurement.ceph2Status)}
                      </span>
                      <span className="text-gray-300">
                        {formatValue(measurement.ceph2Value, measurement.unit)}
                      </span>
                    </div>
                  </TableCell>
                  
                  {/* Ceph 2 vs Standard */}
                  <TableCell className="text-center">
                    <span className={getStatusColor(measurement.ceph2Status)}>
                      {measurement.ceph2Value !== null && measurement.standardMean !== null
                        ? formatDifference(measurement.ceph2Value - measurement.standardMean, measurement.unit)
                        : '-'
                      }
                    </span>
                  </TableCell>
                  
                  {/* Ceph 1&2 Diff. */}
                  <TableCell className="text-center">
                    <span className={measurement.difference !== null ? (
                      Math.abs(measurement.difference) > 2 ? 'text-yellow-400 font-semibold' : 'text-gray-300'
                    ) : 'text-gray-500'}>
                      {formatDifference(measurement.difference, measurement.unit)}
                    </span>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        
        {/* Legend */}
        <div className="mt-4 flex flex-wrap gap-6 text-sm">
          <div className="flex items-center gap-2">
            <span className="text-green-400">●</span>
            <span className="text-gray-400">Normal (≤1 SD)</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-yellow-400">▲</span>
            <span className="text-gray-400">Warning (1-2 SD)</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-red-400">⬥</span>
            <span className="text-gray-400">Alert ({'>'}2 SD)</span>
          </div>
        </div>

        {/* Status Summary */}
        <div className="mt-4">
          <h4 className="text-white font-medium text-sm mb-2">Status Summary</h4>
          <div className="flex gap-4 text-xs">
            {/* Normal */}
            <div className="bg-gray-800 rounded px-2 py-1">
              <div className="text-green-400 flex items-center gap-1 mb-1">
                <span>●</span>
                <span>Normal</span>
              </div>
              <div className="text-white text-center space-y-0.5">
                <div>C1: {comparisonData.filter(m => m.ceph1Status === 'normal').length}</div>
                <div>C2: {comparisonData.filter(m => m.ceph2Status === 'normal').length}</div>
                <div>
                  {(() => {
                    const ceph1Normal = comparisonData.filter(m => m.ceph1Status === 'normal').length
                    const ceph2Normal = comparisonData.filter(m => m.ceph2Status === 'normal').length
                    const change = ceph2Normal - ceph1Normal
                    if (change > 0) return <span className="text-green-400">+{change}</span>
                    if (change < 0) return <span className="text-red-400">{change}</span>
                    return <span className="text-gray-400">0</span>
                  })()}
                </div>
              </div>
            </div>
            
            {/* Warning */}
            <div className="bg-gray-800 rounded px-2 py-1">
              <div className="text-yellow-400 flex items-center gap-1 mb-1">
                <span>▲</span>
                <span>Warning</span>
              </div>
              <div className="text-white text-center space-y-0.5">
                <div>C1: {comparisonData.filter(m => m.ceph1Status === 'warning').length}</div>
                <div>C2: {comparisonData.filter(m => m.ceph2Status === 'warning').length}</div>
                <div>
                  {(() => {
                    const ceph1Warning = comparisonData.filter(m => m.ceph1Status === 'warning').length
                    const ceph2Warning = comparisonData.filter(m => m.ceph2Status === 'warning').length
                    const change = ceph2Warning - ceph1Warning
                    if (change > 0) return <span className="text-red-400">+{change}</span>
                    if (change < 0) return <span className="text-green-400">{change}</span>
                    return <span className="text-gray-400">0</span>
                  })()}
                </div>
              </div>
            </div>
            
            {/* Alert */}
            <div className="bg-gray-800 rounded px-2 py-1">
              <div className="text-red-400 flex items-center gap-1 mb-1">
                <span>⬥</span>
                <span>Alert</span>
              </div>
              <div className="text-white text-center space-y-0.5">
                <div>C1: {comparisonData.filter(m => m.ceph1Status === 'alert').length}</div>
                <div>C2: {comparisonData.filter(m => m.ceph2Status === 'alert').length}</div>
                <div>
                  {(() => {
                    const ceph1Alert = comparisonData.filter(m => m.ceph1Status === 'alert').length
                    const ceph2Alert = comparisonData.filter(m => m.ceph2Status === 'alert').length
                    const change = ceph2Alert - ceph1Alert
                    if (change > 0) return <span className="text-red-400">+{change}</span>
                    if (change < 0) return <span className="text-green-400">{change}</span>
                    return <span className="text-gray-400">0</span>
                  })()}
                </div>
              </div>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}