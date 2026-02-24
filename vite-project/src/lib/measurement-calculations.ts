// Shared measurement calculation functions for both Analysis component and exports
import { calculateCephalometricAngle } from './pdf-measurements'

interface Point {
  id?: string
  name: string
  x: number
  y: number
}

// Standard cephalometric norms (adult averages)
export const defaultStandards: Record<string, { value: number; deviation: number; unit: string }> = {
  // Angular measurements (degrees)
  'SNA': { value: 82, deviation: 2, unit: '°' },
  'SNB': { value: 80, deviation: 2, unit: '°' },
  'ANB': { value: 2, deviation: 2, unit: '°' }, // SNA - SNB, can be negative (Class III)
  'SNPg': { value: 81, deviation: 2, unit: '°' },
  'NSBa': { value: 130, deviation: 5, unit: '°' },
  'Gn-Go-Ar': { value: 130, deviation: 7, unit: '°' },
  'ML-NSL': { value: 32, deviation: 5, unit: '°' },
  'NL-NSL': { value: 8, deviation: 3, unit: '°' },
  'ML-NL': { value: 24, deviation: 4, unit: '°' },
  'Interinzisalwinkel': { value: 131, deviation: 6, unit: '°' },
  '1er-NA': { value: 22, deviation: 4, unit: '°' },
  '1er-NB': { value: 25, deviation: 4, unit: '°' },
  
  // Linear measurements (mm)
  'Wits': { value: 0, deviation: 2, unit: 'mm' },
  '1er-NA (mm)': { value: 4, deviation: 2, unit: 'mm' },
  '1er-NB (mm)': { value: 4, deviation: 2, unit: 'mm' },
  'Kinngrübchen-NB (mm)': { value: 4, deviation: 2, unit: 'mm' }
}

// Permanent measurement presets configuration
export const measurementPresets = {
  'Wits': {
    name: 'Wits',
    type: 'linear' as const,
    description: 'Wits appraisal - anteroposterior jaw relationship (supports +/- values)',
    isPermanent: true,
    defaultEnabled: true,
    allowNegative: true,
    pointRequirements: ['OA', 'OB']
  }
}

// Helper function to get a point by name
const getPoint = (name: string, points: Point[]) => 
  points.find(p => p.name === name && p.x >= 0 && p.y >= 0)

// Helper function to calculate angle between three points (A-O-B)
const calculateThreePointAngle = (point1: Point, point2: Point, point3: Point): number => {
  const dx1 = point1.x - point2.x
  const dy1 = point1.y - point2.y
  const dx2 = point3.x - point2.x
  const dy2 = point3.y - point2.y
  
  const angle1 = Math.atan2(dy1, dx1)
  const angle2 = Math.atan2(dy2, dx2)
  
  let angleDiff = angle2 - angle1
  if (angleDiff < 0) angleDiff += 2 * Math.PI
  
  return (angleDiff * 180) / Math.PI
}

// Helper function to calculate angle between two lines
const calculateLineLineAngle = (line1: any, line2: any, points: Point[]): number => {
  const line1Point1 = points.find(p => p.id === line1.pointIds[0])
  const line1Point2 = points.find(p => p.id === line1.pointIds[1])
  const line2Point1 = points.find(p => p.id === line2.pointIds[0])
  const line2Point2 = points.find(p => p.id === line2.pointIds[1])
  
  if (!line1Point1 || !line1Point2 || !line2Point1 || !line2Point2) {
    return 0
  }
  
  const dx1 = line1Point2.x - line1Point1.x
  const dy1 = line1Point2.y - line1Point1.y
  const dx2 = line2Point2.x - line2Point1.x
  const dy2 = line2Point2.y - line2Point1.y
  
  const angle1 = Math.atan2(dy1, dx1)
  const angle2 = Math.atan2(dy2, dx2)
  
  let angleDiff = Math.abs(angle2 - angle1)
  if (angleDiff > Math.PI) angleDiff = 2 * Math.PI - angleDiff
  
  return (angleDiff * 180) / Math.PI
}

// Calculate signed perpendicular distance from a point to a line defined by two points
// Positive = point is anterior (right of line direction), Negative = posterior
const calculatePerpendicularDistance = (point: Point, linePoint1: Point, linePoint2: Point): number => {
  const A = linePoint2.y - linePoint1.y
  const B = linePoint1.x - linePoint2.x
  const C = linePoint2.x * linePoint1.y - linePoint1.x * linePoint2.y

  return (A * point.x + B * point.y + C) / Math.sqrt(A * A + B * B)
}

// Helper function to check if required points exist for a measurement
const measurementPointsExist = (measurementName: string, points: Point[]): boolean => {
  switch (measurementName) {
    case 'SNA':
      return !!(getPoint('S', points) && getPoint('N', points) && getPoint('A', points))
    case 'SNB':
      return !!(getPoint('S', points) && getPoint('N', points) && getPoint('B', points))
    case 'ANB':
      return !!(getPoint('S', points) && getPoint('N', points) && getPoint('A', points) && getPoint('B', points))
    case 'SNPg':
      return !!(getPoint('S', points) && getPoint('N', points) && getPoint('Pog', points))
    case 'NSBa':
      return !!(getPoint('N', points) && getPoint('S', points) && getPoint('Ba', points))
    case 'Gn-Go-Ar':
      return !!(getPoint('Gn', points) && getPoint('Go', points) && getPoint('Ar', points))
    case 'ML-NSL':
      return !!(getPoint('Me', points) && getPoint('T2', points) && getPoint('N', points) && getPoint('S', points))
    case 'NL-NSL':
      return !!(getPoint('Spa', points) && getPoint('Spp', points) && getPoint('N', points) && getPoint('S', points))
    case 'ML-NL':
      return !!(getPoint('Me', points) && getPoint('T2', points) && getPoint('Spa', points) && getPoint('Spp', points))
    case 'Interinzisalwinkel':
      return !!(getPoint('OK IS1', points) && getPoint('OK Ap1', points) && getPoint('UK IS1', points) && getPoint('UK AP1', points))
    case '1er-NA':
      return !!(getPoint('OK IS1', points) && getPoint('OK Ap1', points) && getPoint('N', points) && getPoint('A', points))
    case '1er-NB':
      return !!(getPoint('UK IS1', points) && getPoint('UK AP1', points) && getPoint('N', points) && getPoint('B', points))
    case 'Wits':
      return !!(getPoint('OA', points) && getPoint('OB', points))
    case '1er-NA (mm)':
      return !!(getPoint('OK IS1', points) && getPoint('N', points) && getPoint('A', points))
    case '1er-NB (mm)':
      return !!(getPoint('UK IS1', points) && getPoint('N', points) && getPoint('B', points))
    case 'Kinngrübchen-NB (mm)':
      return !!(getPoint('Pog', points) && getPoint('N', points) && getPoint('B', points))
    default:
      return true // For unknown measurements, show them
  }
}

// Calculate specific angle from points (wrapper around the main calculation function)
export const calculateSpecificAngle = (measurementName: string, points: Point[]): number | null => {
  return calculateCephalometricAngle(measurementName, points)
}

// Calculate specific linear distance
export const calculateSpecificDistance = (measurementName: string, points: Point[], calculateRealWorldDistance: (id1: string, id2: string) => number | null, referenceScale?: any): number | null => {
  try {
    switch (measurementName) {
      case 'Wits': {
        const oa = getPoint('OA', points), ob = getPoint('OB', points)
        if (oa && ob && oa.id && ob.id) {
          // Calculate horizontal distance with sign based on relative position  
          // Positive when OB-OA order (left to right), negative when OA-OB order
          const horizontalDistance = oa.x - ob.x
          
          // Convert pixel distance to real-world distance
          const realWorldDistance = referenceScale ? horizontalDistance / referenceScale.scaleFactor : horizontalDistance
          return Math.round(realWorldDistance * 10) / 10
        }
        break
      }
      case '1er-NA (mm)': {
        const n = getPoint('N', points), a = getPoint('A', points), okIs1 = getPoint('OK IS1', points)
        if (n && a && okIs1) {
          // Calculate perpendicular distance from OK IS1 to N-A line
          const pixelDistance = calculatePerpendicularDistance(okIs1, n, a)
          const realWorldDistance = referenceScale ? pixelDistance / referenceScale.scaleFactor : pixelDistance
          return Math.round(realWorldDistance * 10) / 10
        }
        break
      }
      case '1er-NB (mm)': {
        const n = getPoint('N', points), b = getPoint('B', points), ukIs1 = getPoint('UK IS1', points)
        if (n && b && ukIs1) {
          // Calculate perpendicular distance from UK IS1 to N-B line
          const pixelDistance = calculatePerpendicularDistance(ukIs1, n, b)
          const realWorldDistance = referenceScale ? pixelDistance / referenceScale.scaleFactor : pixelDistance
          return Math.round(realWorldDistance * 10) / 10
        }
        break
      }
      case 'Kinngrübchen-NB (mm)': {
        const n = getPoint('N', points), b = getPoint('B', points), pog = getPoint('Pog', points)
        if (n && b && pog) {
          // Calculate perpendicular distance from Pog to N-B line
          const pixelDistance = calculatePerpendicularDistance(pog, n, b)
          const realWorldDistance = referenceScale ? pixelDistance / referenceScale.scaleFactor : pixelDistance
          return Math.round(realWorldDistance * 10) / 10
        }
        break
      }
    }
  } catch (error) {
    console.error(`Error calculating ${measurementName}:`, error)
  }
  return null
}

// Get all measurements with their current values
export const getAllMeasurements = (
  points: Point[], 
  calculateRealWorldDistance: (id1: string, id2: string) => number | null, 
  hasRefScale: boolean,
  customAngles: any[] = [],
  customDistances: any[] = [],
  lines: any[] = [],
  referenceScale?: any,
  measurementVisibility?: Record<string, boolean>
) => {
  // Filter angular measurements from store angles to only include those with existing points
  const angularMeasurements = customAngles.filter(angle => {
    // Only include visible, non-custom angles (standard measurements)
    if (!angle.visible || angle.isCustom) return false
    
    // Check if required points/lines exist for this angle
    if (angle.type === 'three_point' && angle.pointIds) {
      // For standard angles, pointIds contain point names, not IDs
      const point1 = points.find(p => p.name === angle.pointIds[0] || p.id === angle.pointIds[0])
      const point2 = points.find(p => p.name === angle.pointIds[1] || p.id === angle.pointIds[1])
      const point3 = points.find(p => p.name === angle.pointIds[2] || p.id === angle.pointIds[2])
      return !!(point1 && point2 && point3)
    } else if (angle.type === 'line_line' && angle.lineIds) {
      const line1 = lines.find(l => l.name === angle.lineIds[0] || l.id === angle.lineIds[0])
      const line2 = lines.find(l => l.name === angle.lineIds[1] || l.id === angle.lineIds[1])
      return !!(line1 && line2)
    }
    return false
  }).map(angle => {
    let currentValue: number | null = null
    
    // Calculate current value based on angle type
    if (angle.type === 'three_point' && angle.pointIds) {
      // For standard cephalometric angles, use the clinical-specific calculation
      if (!angle.isCustom) {
        currentValue = calculateSpecificAngle(angle.name, points)
      } else {
        // For custom angles, use the generic three-point calculation
        const point1 = points.find(p => p.name === angle.pointIds[0] || p.id === angle.pointIds[0])
        const point2 = points.find(p => p.name === angle.pointIds[1] || p.id === angle.pointIds[1])
        const point3 = points.find(p => p.name === angle.pointIds[2] || p.id === angle.pointIds[2])
        if (point1 && point2 && point3) {
          currentValue = calculateThreePointAngle(point1, point2, point3)
        }
      }
    } else if (angle.type === 'line_line' && angle.lineIds) {
      const line1 = lines.find(l => l.name === angle.lineIds[0] || l.id === angle.lineIds[0])
      const line2 = lines.find(l => l.name === angle.lineIds[1] || l.id === angle.lineIds[1])
      if (line1 && line2) {
        currentValue = calculateLineLineAngle(line1, line2, points)
      }
    }
    
    return {
      name: angle.name,
      current: currentValue,
      standard: angle.standardValue ? { 
        value: angle.standardValue, 
        deviation: angle.standardDeviation || 0, 
        unit: '°' 
      } : defaultStandards[angle.name],
      type: 'angular' as const,
      isCustom: false
    }
  })

  // Filter linear measurements from store distances to only include those with existing points
  const linearMeasurements = hasRefScale ? customDistances.filter(distance => {
    // Only include visible, non-custom distances (standard measurements)
    if (!distance.visible || distance.isCustom) return false
    
    // Check measurement visibility for permanent presets
    if (measurementVisibility && Object.prototype.hasOwnProperty.call(measurementVisibility, distance.name) && !measurementVisibility[distance.name]) {
      return false // Skip hidden measurements
    }
    
    // Check if required points exist for this distance
    if (distance.type === 'specific') {
      return measurementPointsExist(distance.name, points)
    } else if (distance.type === 'point_point' && distance.pointIds) {
      const point1 = points.find(p => p.id === distance.pointIds[0])
      const point2 = points.find(p => p.id === distance.pointIds[1])
      return !!(point1 && point2)
    } else if (distance.type === 'point_line' && distance.pointId && distance.lineId) {
      const point = points.find(p => p.id === distance.pointId)
      const line = lines.find(l => l.id === distance.lineId)
      return !!(point && line)
    }
    return false
  }).map(distance => ({
    name: distance.name,
    current: distance.type === 'specific' 
      ? calculateSpecificDistance(distance.name, points, calculateRealWorldDistance, referenceScale)
      : distance.value || null,
    standard: distance.standardValue ? { 
      value: distance.standardValue, 
      deviation: distance.standardDeviation || 0, 
      unit: 'mm' 
    } : defaultStandards[distance.name],
    type: 'linear' as const,
    isCustom: false
  })) : []

  // Add custom angles (only if their lines exist)
  const customAngularMeasurements = customAngles.filter(angle => {
    if (!angle.isCustom) return false
    
    // Check if required lines exist for this custom angle
    if (angle.lineIds) {
      const line1 = lines.find(l => l.id === angle.lineIds[0])
      const line2 = lines.find(l => l.id === angle.lineIds[1])
      return !!(line1 && line2)
    }
    return true
  }).map(angle => ({
    name: angle.name,
    current: angle.value || null,
    standard: angle.standardValue ? { value: angle.standardValue, deviation: 0, unit: '°' } : null,
    type: 'angular' as const,
    isCustom: true
  }))

  // Add custom distances (only if their points/lines exist)
  const customLinearMeasurements = customDistances.filter(distance => {
    if (!distance.isCustom) return false
    
    // Check if required points/lines exist for this custom distance
    if (distance.type === 'point_point' && distance.pointIds) {
      const point1 = points.find(p => p.id === distance.pointIds[0])
      const point2 = points.find(p => p.id === distance.pointIds[1])
      return !!(point1 && point2)
    } else if (distance.type === 'point_line' && distance.pointId && distance.lineId) {
      const point = points.find(p => p.id === distance.pointId)
      const line = lines.find(l => l.id === distance.lineId)
      return !!(point && line)
    }
    return true
  }).map(distance => ({
    name: distance.name,
    current: distance.value || null,
    standard: distance.standardValue ? { value: distance.standardValue, deviation: 0, unit: 'mm' } : null,
    type: 'linear' as const,
    isCustom: true
  }))

  return { 
    angularMeasurements: [...angularMeasurements, ...customAngularMeasurements],
    linearMeasurements: [...linearMeasurements, ...customLinearMeasurements],
    hasRefScale 
  }
}