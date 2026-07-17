import { useState, useEffect, useMemo, useCallback } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { 
  Calculator, 
  Edit3, 
  CheckCircle,
  AlertTriangle,
  Trash2
} from 'lucide-react'
import { useCephalometricStore } from '@/stores/cephalometric'
import { EditDescriptionDialog } from './EditDescriptionDialog'
import { DescriptionStatus } from './DescriptionStatus'
import {
  calculateCephalometricAngle,
  calculateSpecificDistance,
  calculatePointPointDistanceMm,
  calculatePointLineDistanceMm,
  measurementPointsExist as engineMeasurementPointsExist,
} from '@/lib/measurement-calculations'


interface AnalysisResult {
  name: string
  description: string
  currentValue: number | null
  standardValue: number
  standardDeviation: number
  difference: number | null
  unit: string
  type: 'angular' | 'linear'
  status: 'normal' | 'warning' | 'alert'
  customDescription: string
}

// Helper function to get template standards
const getTemplateStandards = (templates: any[], defaultTemplateId: string | null) => {
  if (!defaultTemplateId) return {}
  const template = templates.find(t => t.id === defaultTemplateId)
  return template?.analysisStandards || {}
}

export function Analysis() {
  const {
    angles,
    distances,
    lines,
    referenceScale,
    calculateRealWorldDistance,
    calculateAngle,
    updateAngle,
    updateDistance,
    removeAngle,
    removeDistance,
    getPointsForCurrentImage,
    templates,
    defaultTemplateId,
    updateTemplate,
    measurementVisibility,
    setMeasurementVisibility,
    getMeasurementDescription,
    initializeDefaultDescriptions,
    standards,
    setStandards,
    highlightedMeasurement,
    setHighlightedMeasurement
  } = useCephalometricStore()

  const [editingStandard, setEditingStandard] = useState<string | null>(null)
  const [editValue, setEditValue] = useState({ value: 0, deviation: 0 })
  const [refreshKey, setRefreshKey] = useState(0)

  // Initialize default descriptions on component mount
  useEffect(() => {
    initializeDefaultDescriptions()
  }, [initializeDefaultDescriptions])

  // Listen for template changes to force refresh
  useEffect(() => {
    const handleTemplateChange = () => {
      setRefreshKey(prev => prev + 1)
    }

    if (typeof window !== 'undefined') {
      window.addEventListener('templateChanged', handleTemplateChange)
      return () => window.removeEventListener('templateChanged', handleTemplateChange)
    }
  }, [])

  // Get description for measurement
  const getDescriptionForMeasurement = (measurementName: string): string => {
    const descriptions: Record<string, string> = {
      'SNA': 'Sella-Nasion-A point angle',
      'SNB': 'Sella-Nasion-B point angle',
      'ANB': 'A point-Nasion-B point angle',
      'SNPg': 'Sella-Nasion-Pogonion angle',
      'NSBa': 'Nasion-Sella-Basion angle',
      'Gn-Go-Ar': 'Angle of intersection between Gnathion-Gonion line and Gonion-Articulare line',
      'ML-NSL': 'Mandibular line to Nasion-Sella line',
      'NL-NSL': 'Nasal line to Nasion-Sella line',
      'ML-NL': 'Mandibular line to Nasal line',
      'Interinzisalwinkel': 'Interincisal angle',
      '1er-NA': 'Upper incisor to NA line angle',
      '1er-NB': 'Lower incisor to NB line angle',
      'Wits': 'Wits appraisal - anteroposterior jaw relationship',
      '1er-NA (mm)': 'Upper incisor to NA line distance',
      '1er-NB (mm)': 'Lower incisor to NB line distance',
      'Kinngrübchen-NB (mm)': 'Pogonion to NB line distance'
    }
    return descriptions[measurementName] || measurementName
  }


  const currentImagePoints = getPointsForCurrentImage()
  const placedPoints = currentImagePoints.filter(p => p.x >= 0 && p.y >= 0)
  const totalPoints = currentImagePoints.length
  const completionPercentage = totalPoints > 0 ? (placedPoints.length / totalPoints) * 100 : 0

  // Load standards from current template
  useEffect(() => {
    if (defaultTemplateId) {
      const currentTemplate = templates.find(t => t.id === defaultTemplateId)
      if (currentTemplate?.analysisStandards) {
        setStandards({ ...standards, ...currentTemplate.analysisStandards })
      }
    }
  }, [defaultTemplateId, templates])

  // Calculate all angles when points change (but not when angles themselves change to prevent loops)
  useEffect(() => {
    try {
      angles.forEach(angle => {
        calculateAngle(angle.id)
      })
    } catch (error) {
      console.error('Error calculating angles:', error)
    }
  }, [placedPoints.length, calculateAngle]) // Removed 'angles' dependency to prevent infinite loop

  // Calculate custom angles when they're first added (only once per angle)
  useEffect(() => {
    const customAngles = angles.filter(angle => angle.isCustom && angle.value === 0)
    customAngles.forEach(angle => {
      // Only calculate if the angle has valid line IDs
      if (angle.lineIds && angle.lineIds[0] && angle.lineIds[1]) {
        setTimeout(() => calculateAngle(angle.id), 100) // Small delay to ensure lines are available
      }
    })
  }, [angles.length, calculateAngle]) // Only when new angles are added

  // Single source of truth for point requirements (engine copy)
  const measurementPointsExist = (measurementName: string): boolean =>
    engineMeasurementPointsExist(measurementName, currentImagePoints)

  const getAnalysisResults = useCallback((): AnalysisResult[] => {
    const results: AnalysisResult[] = []

    // Angular measurements - ONLY show measurements from angles tab
    const visibleAngles = angles.filter(angle => angle.visible && !angle.isCustom)
    visibleAngles.forEach(angle => {
      // Only show if required points exist
      if (!measurementPointsExist(angle.name)) {
        return
      }
      
      // Standard angles are always computed fresh from the shared engine —
      // the stored value can be stale from a previous image or point layout.
      let currentValue = calculateCephalometricAngle(angle.name, currentImagePoints)
      if (currentValue === null) currentValue = angle.value ?? null
      
      // Use updated standards from state, fallback to angle's standard values, then hardcoded standards
      const standard = {
        value: standards[angle.name]?.value ?? angle.standardValue ?? 0,
        deviation: standards[angle.name]?.deviation ?? angle.standardDeviation ?? 0
      }
      
      const difference = currentValue !== null ? currentValue - standard.value : null
      
      let status: 'normal' | 'warning' | 'alert' = 'normal'
      if (difference !== null) {
        const absDeviation = Math.abs(difference)
        if (absDeviation > standard.deviation * 2) {
          status = 'alert'
        } else if (absDeviation > standard.deviation) {
          status = 'warning'
        }
      }

      // Calculate custom description based on standard deviation difference
      let customDescription = ''
      if (difference !== null && standard.deviation > 0) {
        customDescription = getMeasurementDescription(angle.name, difference / standard.deviation)
        
        // If no custom description, provide default clinical descriptions based on status
        if (!customDescription) {
          const absDeviation = Math.abs(difference / standard.deviation)
          if (absDeviation >= 2) {
            customDescription = difference > 0 ? 'Significantly increased' : 'Significantly decreased'
          } else if (absDeviation >= 1) {
            customDescription = difference > 0 ? 'Moderately increased' : 'Moderately decreased'
          }
          // No description for measurements within 1 SD (normal range) - left blank
        }
      }

      results.push({
        name: angle.name,
        description: getDescriptionForMeasurement(angle.name),
        currentValue,
        standardValue: standard.value,
        standardDeviation: standard.deviation,
        difference,
        unit: '°',
        type: 'angular',
        status,
        customDescription
      })
    })

    // Add custom angles (only if their lines exist)
    angles.filter(a => a.isCustom).forEach(angle => {
      // Check if required lines exist for this custom angle
      if (angle.lineIds) {
        const line1 = lines.find(l => l.id === angle.lineIds![0])
        const line2 = lines.find(l => l.id === angle.lineIds![1])
        if (!line1 || !line2) {
          return // Skip if lines don't exist
        }
      }
      
      // Use updated standards from state, fallback to angle's standard values, then hardcoded standards
      const standard = {
        value: standards[angle.name]?.value ?? angle.standardValue ?? 0,
        deviation: standards[angle.name]?.deviation ?? angle.standardDeviation ?? 0
      }
      const currentValue = angle.value ?? null
      const difference = currentValue !== null ? currentValue - standard.value : null

      let status: 'normal' | 'warning' | 'alert' = 'normal'
      if (difference !== null && standard.deviation > 0) {
        const absDeviation = Math.abs(difference)
        if (absDeviation > standard.deviation * 2) {
          status = 'alert'
        } else if (absDeviation > standard.deviation) {
          status = 'warning'
        }
      }

      // Calculate custom description based on standard deviation difference
      let customDescription = ''
      if (difference !== null && standard.deviation > 0) {
        customDescription = getMeasurementDescription(angle.name, difference / standard.deviation)
        
        // If no custom description, provide default clinical descriptions based on status
        if (!customDescription) {
          const absDeviation = Math.abs(difference / standard.deviation)
          if (absDeviation >= 2) {
            customDescription = difference > 0 ? 'Significantly increased' : 'Significantly decreased'
          } else if (absDeviation >= 1) {
            customDescription = difference > 0 ? 'Moderately increased' : 'Moderately decreased'
          }
          // No description for measurements within 1 SD (normal range) - left blank
        }
      }

      results.push({
        name: angle.name,
        description: angle.description || 'Custom angle measurement',
        currentValue,
        standardValue: standard.value,
        standardDeviation: standard.deviation,
        difference,
        unit: '°',
        type: 'angular',
        status,
        customDescription
      })
    })

    // Linear measurements - ONLY show measurements from distances tab
    const visibleDistances = distances.filter(distance => distance.visible && !distance.isCustom)
    visibleDistances.forEach(distance => {
      // Check measurement visibility for permanent presets
      if (measurementVisibility && Object.prototype.hasOwnProperty.call(measurementVisibility, distance.name) && !measurementVisibility[distance.name]) {
        return // Skip hidden measurements
      }
      
      let currentValue: number | null = null
      let status: 'normal' | 'warning' | 'alert' = 'normal'
      
      // Calculate specific measurements based on distance type — all via the engine
      if (currentImagePoints.length > 0 && referenceScale) {
        if (distance.type === 'specific') {
          currentValue = calculateSpecificDistance(distance.name, currentImagePoints, calculateRealWorldDistance, referenceScale)
        } else if (distance.type === 'point_point' && distance.pointIds && distance.pointIds.length >= 2) {
          const point1 = currentImagePoints.find(p => p.id === distance.pointIds![0])
          const point2 = currentImagePoints.find(p => p.id === distance.pointIds![1])
          if (point1 && point2) {
            currentValue = calculatePointPointDistanceMm(point1, point2, referenceScale)
          }
        } else if (distance.type === 'point_line' && distance.pointId && distance.lineId) {
          const point = currentImagePoints.find(p => p.id === distance.pointId)
          const line = lines.find(l => l.id === distance.lineId)
          if (point && line) {
            const linePoint1 = currentImagePoints.find(p => p.id === line.pointIds[0])
            const linePoint2 = currentImagePoints.find(p => p.id === line.pointIds[1])
            if (linePoint1 && linePoint2) {
              currentValue = calculatePointLineDistanceMm(point, linePoint1, linePoint2, referenceScale)
            }
          }
        }
      }
      
      // Use updated standards from state, fallback to distance's standard values, then hardcoded standards
      const standard = {
        value: standards[distance.name]?.value ?? distance.standardValue ?? 0,
        deviation: standards[distance.name]?.deviation ?? distance.standardDeviation ?? 0
      }
      
      const difference = currentValue !== null ? currentValue - standard.value : null
      
      if (difference !== null) {
        const absDeviation = Math.abs(difference)
        if (absDeviation > standard.deviation * 2) {
          status = 'alert'
        } else if (absDeviation > standard.deviation) {
          status = 'warning'
        }
      }

      // Calculate custom description based on standard deviation difference
      let customDescription = ''
      if (difference !== null && standard.deviation > 0) {
        customDescription = getMeasurementDescription(distance.name, difference / standard.deviation)
        
        // If no custom description, provide default clinical descriptions based on status
        if (!customDescription) {
          const absDeviation = Math.abs(difference / standard.deviation)
          if (absDeviation >= 2) {
            customDescription = difference > 0 ? 'Significantly increased' : 'Significantly decreased'
          } else if (absDeviation >= 1) {
            customDescription = difference > 0 ? 'Moderately increased' : 'Moderately decreased'
          }
          // No description for measurements within 1 SD (normal range) - left blank
        }
      }

      results.push({
        name: distance.name,
        description: getDescriptionForMeasurement(distance.name),
        currentValue,
        standardValue: standard.value,
        standardDeviation: standard.deviation,
        difference,
        unit: 'mm',
        type: 'linear',
        status,
        customDescription
      })
    })

    // Add custom distances (only if their points/lines exist)
    distances.filter(d => d.isCustom).forEach(distance => {
      // Check if required points/lines exist for this custom distance
      if (distance.type === 'point_point' && distance.pointIds) {
        const point1 = currentImagePoints.find(p => p.id === distance.pointIds![0])
        const point2 = currentImagePoints.find(p => p.id === distance.pointIds![1])
        if (!point1 || !point2) {
          return // Skip if points don't exist
        }
      } else if (distance.type === 'point_line' && distance.pointId && distance.lineId) {
        const point = currentImagePoints.find(p => p.id === distance.pointId!)
        const line = lines.find(l => l.id === distance.lineId!)
        if (!point || !line) {
          return // Skip if point or line don't exist
        }
      }
      
      // Use updated standards from state, fallback to distance's standard values, then hardcoded standards
      const standard = {
        value: standards[distance.name]?.value ?? distance.standardValue ?? 0,
        deviation: standards[distance.name]?.deviation ?? distance.standardDeviation ?? 0
      }
      const currentValue = distance.value ?? null
      const difference = currentValue !== null ? currentValue - standard.value : null
      
      let status: 'normal' | 'warning' | 'alert' = 'normal'
      if (difference !== null && standard.deviation > 0) {
        const absDeviation = Math.abs(difference)
        if (absDeviation > standard.deviation * 2) {
          status = 'alert'
        } else if (absDeviation > standard.deviation) {
          status = 'warning'
        }
      }

      // Calculate custom description based on standard deviation difference
      let customDescription = ''
      if (difference !== null && standard.deviation > 0) {
        customDescription = getMeasurementDescription(distance.name, difference / standard.deviation)
        
        // If no custom description, provide default clinical descriptions based on status
        if (!customDescription) {
          const absDeviation = Math.abs(difference / standard.deviation)
          if (absDeviation >= 2) {
            customDescription = difference > 0 ? 'Significantly increased' : 'Significantly decreased'
          } else if (absDeviation >= 1) {
            customDescription = difference > 0 ? 'Moderately increased' : 'Moderately decreased'
          }
          // No description for measurements within 1 SD (normal range) - left blank
        }
      }

      results.push({
        name: distance.name,
        description: distance.description || 'Custom distance measurement',
        currentValue,
        standardValue: standard.value,
        standardDeviation: standard.deviation,
        difference,
        unit: 'mm',
        type: 'linear',
        status,
        customDescription
      })
    })

    return results
  }, [angles, distances, placedPoints, referenceScale, standards, measurementVisibility, getMeasurementDescription, currentImagePoints])

  // Use refreshKey to force recalculation when needed
  const analysisResults = useMemo(() => getAnalysisResults(), [getAnalysisResults, refreshKey])
  const normalCount = analysisResults.filter(r => r.status === 'normal' && r.currentValue !== null).length
  const warningCount = analysisResults.filter(r => r.status === 'warning').length
  const alertCount = analysisResults.filter(r => r.status === 'alert').length

  const handleEditStandard = (measurementName: string) => {
    // First check if this is a custom angle or distance
    const customAngle = angles.find(angle => angle.isCustom && angle.name === measurementName)
    const customDistance = distances.find(distance => distance.isCustom && distance.name === measurementName)
    
    let standardValue = 0
    let standardDeviation = 0
    
    if (customAngle) {
      standardValue = customAngle.standardValue ?? 0
      standardDeviation = customAngle.standardDeviation ?? 0
    } else if (customDistance) {
      standardValue = customDistance.standardValue ?? 0
      standardDeviation = customDistance.standardDeviation ?? 0
    } else {
      // Fall back to standards state for built-in measurements
      const standard = standards[measurementName]
      if (standard) {
        standardValue = standard.value
        standardDeviation = standard.deviation
      } else {
        return // No standard found
      }
    }
    
    setEditValue({ value: standardValue, deviation: standardDeviation })
    setEditingStandard(measurementName)
  }

  const handleSaveStandard = () => {
    if (editingStandard) {
      const newStandards = {
        ...standards,
        [editingStandard]: {
          value: editValue.value,
          deviation: editValue.deviation
        }
      }
      setStandards(newStandards)
      
      // Update all matching angles and distances with the new standard values
      const matchingAngles = angles.filter(angle => angle.name === editingStandard)
      const matchingDistances = distances.filter(distance => distance.name === editingStandard)
      
      matchingAngles.forEach(angle => {
        updateAngle(angle.id, {
          standardValue: editValue.value,
          standardDeviation: editValue.deviation
        })
      })
      
      matchingDistances.forEach(distance => {
        updateDistance(distance.id, {
          standardValue: editValue.value,
          standardDeviation: editValue.deviation
        })
      })
      
      setEditingStandard(null)
      
      // Save to current template if available
      if (defaultTemplateId) {
        updateTemplate(defaultTemplateId, { analysisStandards: newStandards })
      }
    }
  }


  const handleDeleteMeasurement = (measurementName: string) => {
    // Check if this is a custom angle or distance
    const customAngle = angles.find(angle => angle.isCustom && angle.name === measurementName)
    const customDistance = distances.find(distance => distance.isCustom && distance.name === measurementName)
    
    if (customAngle) {
      if (confirm(`Are you sure you want to delete the custom angle "${measurementName}"?`)) {
        removeAngle(customAngle.id)
      }
    } else if (customDistance) {
      if (confirm(`Are you sure you want to delete the custom distance "${measurementName}"?`)) {
        removeDistance(customDistance.id)
      }
    } else {
      // For standard measurements, remove them from the standards state (hide them)
      if (confirm(`Are you sure you want to hide the measurement "${measurementName}"? You can reset to show it again.`)) {
        const newStandards = { ...standards }
        delete newStandards[measurementName]
        setStandards(newStandards)
      }
    }
  }

  const formatValue = (value: number | null, decimals: number = 1): string => {
    return value !== null ? value.toFixed(decimals) : '--'
  }

  const getStatusColor = (status: 'normal' | 'warning' | 'alert') => {
    switch (status) {
      case 'normal': return 'text-green-400'
      case 'warning': return 'text-yellow-400'
      case 'alert': return 'text-red-400'
    }
  }

  const getStatusDot = (status: 'normal' | 'warning' | 'alert') => {
    switch (status) {
      case 'normal': return 'bg-green-400'
      case 'warning': return 'bg-yellow-400'
      case 'alert': return 'bg-red-400'
    }
  }

  return (
    <Card className="bg-gray-800/60 border-gray-700/40">
      <CardHeader className="pb-2 px-3 pt-3">
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-sm font-medium text-white">
            <Calculator className="h-4 w-4 text-gray-400" />
            Analysis
          </CardTitle>
          <div className="flex items-center gap-2">
            <span className="text-xs text-gray-400">{placedPoints.length}/{totalPoints} pts</span>
            <DescriptionStatus />
          </div>
        </div>

        {/* Measurement Visibility Controls */}
        <div className="flex gap-2 items-center mt-1">
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-gray-500">Wits:</span>
            <button
              onClick={() => setMeasurementVisibility('Wits', !measurementVisibility?.['Wits'])}
              className={`h-5 w-5 flex items-center justify-center rounded transition-colors ${
                measurementVisibility?.['Wits'] !== false
                  ? 'bg-green-500/15 text-green-400 hover:bg-green-500/25'
                  : 'bg-gray-800 text-gray-500 hover:bg-gray-700'
              }`}
              title={`${measurementVisibility?.['Wits'] !== false ? 'Hide' : 'Show'} Wits measurement`}
            >
              {measurementVisibility?.['Wits'] !== false ? (
                <CheckCircle className="h-3 w-3" />
              ) : (
                <AlertTriangle className="h-3 w-3" />
              )}
            </button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-3 px-3 pb-3">
        {/* Progress and Status */}
        <div className="flex items-center gap-3 px-1">
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-gray-500">Progress</span>
            <span className="text-xs font-semibold text-white">{completionPercentage.toFixed(0)}%</span>
          </div>
          <div className="w-px h-3 bg-gray-700/50" />
          <div className="flex items-center gap-1">
            <div className="w-2 h-2 rounded-full bg-green-400" />
            <span className="text-xs text-gray-300">{normalCount}</span>
          </div>
          <div className="flex items-center gap-1">
            <div className="w-2 h-2 rounded-full bg-yellow-400" />
            <span className="text-xs text-gray-300">{warningCount}</span>
          </div>
          <div className="flex items-center gap-1">
            <div className="w-2 h-2 rounded-full bg-red-400" />
            <span className="text-xs text-gray-300">{alertCount}</span>
          </div>
        </div>

        {/* Analysis Results Table */}
        {analysisResults.length > 0 ? (
          <div className="rounded-md border border-gray-700/40 overflow-hidden">
            <table className="w-full text-xs" style={{ tableLayout: 'fixed' }}>
              <colgroup>
                <col style={{ width: '30%' }} />
                <col style={{ width: '18%' }} />
                <col style={{ width: '16%' }} />
                <col style={{ width: '16%' }} />
                <col style={{ width: '20%' }} />
              </colgroup>
              <thead>
                <tr className="text-gray-400 font-medium bg-gray-800/50">
                  <th className="text-left px-2 py-2">Measurement</th>
                  <th className="text-center px-1 py-2">Std</th>
                  <th className="text-center px-1 py-2">Cur</th>
                  <th className="text-center px-1 py-2">Diff</th>
                  <th className="text-right px-2 py-2">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-800/30">
                {analysisResults.map((result, idx) => {
                  const isHighlighted = highlightedMeasurement === result.name
                  return (
                  <tr
                    key={result.name}
                    onClick={() => setHighlightedMeasurement(isHighlighted ? null : result.name)}
                    title={isHighlighted ? 'Click to clear the highlight' : 'Click to highlight this measurement on the image'}
                    className={`cursor-pointer transition-colors ${
                      isHighlighted
                        ? 'bg-cyan-500/15 hover:bg-cyan-500/20'
                        : `hover:bg-gray-700/20 ${idx % 2 === 0 ? 'bg-transparent' : 'bg-gray-800/15'}`
                    }`}
                  >
                    {/* Measurement Name */}
                    <td className={`text-left px-2 py-1.5 border-l-2 ${isHighlighted ? 'border-cyan-400' : 'border-transparent'}`}>
                      <div className="flex items-center gap-1.5 min-w-0">
                        <div className={`w-1.5 h-1.5 rounded-full shrink-0 ${result.currentValue !== null ? getStatusDot(result.status) : 'bg-gray-600'}`} />
                        <div className="min-w-0 overflow-hidden">
                          <div className={`font-medium truncate ${isHighlighted ? 'text-cyan-300' : 'text-white'}`}>{result.name}</div>
                        </div>
                      </div>
                    </td>

                    {/* Standard Value */}
                    <td className="text-center px-1 py-1.5" onClick={(e) => e.stopPropagation()}>
                      {editingStandard === result.name ? (
                        <div className="space-y-1">
                          <Input
                            type="number"
                            value={editValue.value}
                            onChange={(e) => setEditValue(prev => ({ ...prev, value: Number(e.target.value) }))}
                            className="h-6 text-xs bg-gray-700 border-gray-600 text-white w-full"
                            step="0.1"
                          />
                          <Input
                            type="number"
                            value={editValue.deviation}
                            onChange={(e) => setEditValue(prev => ({ ...prev, deviation: Number(e.target.value) }))}
                            className="h-6 text-xs bg-gray-700 border-gray-600 text-white w-full"
                            step="0.1"
                            placeholder="±SD"
                          />
                          <Button
                            size="sm"
                            onClick={handleSaveStandard}
                            className="h-6 w-full text-xs bg-gray-600 hover:bg-gray-500 text-white"
                          >
                            Save
                          </Button>
                        </div>
                      ) : (
                        <div
                          className="cursor-pointer truncate"
                          onClick={() => handleEditStandard(result.name)}
                          title={`${result.standardValue}±${result.standardDeviation}${result.unit}`}
                        >
                          <span className="text-gray-300">{result.standardValue}</span>
                          <span className="text-gray-600">±{result.standardDeviation}</span>
                        </div>
                      )}
                    </td>

                    {/* Current Value */}
                    <td className="text-center px-1 py-1.5">
                      <span className="text-white font-medium truncate">
                        {formatValue(result.currentValue)}
                      </span>
                    </td>

                    {/* Difference */}
                    <td className="text-center px-1 py-1.5">
                      <span className={`font-medium truncate ${getStatusColor(result.status)}`}>
                        {result.difference !== null ?
                          `${result.difference > 0 ? '+' : ''}${formatValue(result.difference)}` :
                          '--'
                        }
                      </span>
                    </td>

                    {/* Actions */}
                    <td className="text-right px-2 py-1.5" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-end gap-0.5">
                        <EditDescriptionDialog measurementName={result.name} />
                        <button
                          onClick={() => handleDeleteMeasurement(result.name)}
                          className="h-5 w-5 flex items-center justify-center rounded text-gray-600 hover:text-red-400 hover:bg-red-900/15 transition-colors shrink-0"
                          title="Delete measurement"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </td>
                  </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="text-center py-6">
            <Calculator className="h-8 w-8 text-gray-600 mx-auto mb-2" />
            <div className="text-sm text-gray-500">
              Place anatomical points to see analysis results
            </div>
          </div>
        )}

        {/* Analysis Legend */}
        <div className="flex items-center gap-3 px-1 pt-1">
          <div className="flex items-center gap-1">
            <div className="w-2 h-2 rounded-full bg-green-400" />
            <span className="text-xs text-gray-500">Normal</span>
          </div>
          <div className="flex items-center gap-1">
            <div className="w-2 h-2 rounded-full bg-yellow-400" />
            <span className="text-xs text-gray-500">Warning</span>
          </div>
          <div className="flex items-center gap-1">
            <div className="w-2 h-2 rounded-full bg-red-400" />
            <span className="text-xs text-gray-500">Alert</span>
          </div>
          <span className="text-xs text-gray-600 ml-auto">Click row to highlight · standard to edit</span>
        </div>
      </CardContent>
    </Card>
  )
}