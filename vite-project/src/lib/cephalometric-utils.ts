import { Point, Line, Angle } from '../types/cephalometric'

export function calculateDistance(p1: Point, p2: Point): number {
  return Math.sqrt(Math.pow(p2.x - p1.x, 2) + Math.pow(p2.y - p1.y, 2))
}

export function calculateAngleBetweenPoints(p1: Point, center: Point, p3: Point): number {
  const angle1 = Math.atan2(p1.y - center.y, p1.x - center.x)
  const angle2 = Math.atan2(p3.y - center.y, p3.x - center.x)
  let angle = Math.abs(angle2 - angle1) * (180 / Math.PI)
  
  // Ensure angle is between 0 and 180 degrees
  if (angle > 180) {
    angle = 360 - angle
  }
  
  return angle
}

export function calculateAngleBetweenLines(line1: Line, line2: Line, points: Point[]): number {
  // Find the points for each line
  const line1Point1 = points.find(p => p.id === line1.pointIds[0])
  const line1Point2 = points.find(p => p.id === line1.pointIds[1])
  const line2Point1 = points.find(p => p.id === line2.pointIds[0])
  const line2Point2 = points.find(p => p.id === line2.pointIds[1])
  
  if (!line1Point1 || !line1Point2 || !line2Point1 || !line2Point2) {
    return 0
  }
  
  // Calculate direction vectors
  const line1Vector = {
    x: line1Point2.x - line1Point1.x,
    y: line1Point2.y - line1Point1.y
  }
  
  const line2Vector = {
    x: line2Point2.x - line2Point1.x,
    y: line2Point2.y - line2Point1.y
  }
  
  // Calculate angle between vectors
  const dot = line1Vector.x * line2Vector.x + line1Vector.y * line2Vector.y
  const mag1 = Math.sqrt(line1Vector.x * line1Vector.x + line1Vector.y * line1Vector.y)
  const mag2 = Math.sqrt(line2Vector.x * line2Vector.x + line2Vector.y * line2Vector.y)
  
  const cosAngle = dot / (mag1 * mag2)
  const angle = Math.acos(Math.max(-1, Math.min(1, cosAngle))) * (180 / Math.PI)
  
  return angle
}

export function findLineIntersection(line1: Line, line2: Line, points: Point[]): Point | null {
  // Find the points for each line
  const line1Point1 = points.find(p => p.id === line1.pointIds[0])
  const line1Point2 = points.find(p => p.id === line1.pointIds[1])
  const line2Point1 = points.find(p => p.id === line2.pointIds[0])
  const line2Point2 = points.find(p => p.id === line2.pointIds[1])
  
  if (!line1Point1 || !line1Point2 || !line2Point1 || !line2Point2) {
    return null
  }
  
  // Handle vertical lines
  const isLine1Vertical = Math.abs(line1Point2.x - line1Point1.x) < 1e-10
  const isLine2Vertical = Math.abs(line2Point2.x - line2Point1.x) < 1e-10
  
  if (isLine1Vertical && isLine2Vertical) {
    // Both lines are vertical and parallel
    return null
  }
  
  if (isLine1Vertical) {
    // Line 1 is vertical
    const x = line1Point1.x
    const m2 = (line2Point2.y - line2Point1.y) / (line2Point2.x - line2Point1.x)
    const b2 = line2Point1.y - m2 * line2Point1.x
    const y = m2 * x + b2
    return createIntersectionPoint(x, y)
  }
  
  if (isLine2Vertical) {
    // Line 2 is vertical
    const x = line2Point1.x
    const m1 = (line1Point2.y - line1Point1.y) / (line1Point2.x - line1Point1.x)
    const b1 = line1Point1.y - m1 * line1Point1.x
    const y = m1 * x + b1
    return createIntersectionPoint(x, y)
  }
  
  // Calculate line equations: y = mx + b
  const m1 = (line1Point2.y - line1Point1.y) / (line1Point2.x - line1Point1.x)
  const b1 = line1Point1.y - m1 * line1Point1.x
  
  const m2 = (line2Point2.y - line2Point1.y) / (line2Point2.x - line2Point1.x)
  const b2 = line2Point1.y - m2 * line2Point1.x
  
  // Handle parallel lines
  if (Math.abs(m1 - m2) < 1e-10) {
    return null
  }
  
  // Calculate intersection point
  const x = (b2 - b1) / (m1 - m2)
  const y = m1 * x + b1
  
  return createIntersectionPoint(x, y)
}

export function findPerpendicularIntersection(point: Point, line: Line, points: Point[]): Point | null {
  // Find the points for the line
  const linePoint1 = points.find(p => p.id === line.pointIds[0])
  const linePoint2 = points.find(p => p.id === line.pointIds[1])
  
  if (!linePoint1 || !linePoint2) {
    return null
  }
  
  // Handle vertical line
  const isLineVertical = Math.abs(linePoint2.x - linePoint1.x) < 1e-10
  
  if (isLineVertical) {
    // Line is vertical, perpendicular intersection is horizontal
    const x = linePoint1.x
    const y = point.y
    return createIntersectionPoint(x, y)
  }
  
  // Calculate line slope
  const lineSlope = (linePoint2.y - linePoint1.y) / (linePoint2.x - linePoint1.x)
  
  // Handle horizontal line
  if (Math.abs(lineSlope) < 1e-10) {
    // Line is horizontal, perpendicular intersection is vertical
    const x = point.x
    const y = linePoint1.y
    return createIntersectionPoint(x, y)
  }
  
  // Calculate perpendicular slope
  const perpSlope = -1 / lineSlope
  
  // Line equation: y = mx + b
  const lineB = linePoint1.y - lineSlope * linePoint1.x
  
  // Perpendicular line equation through the point: y = perpSlope * x + perpB
  const perpB = point.y - perpSlope * point.x
  
  // Find intersection: lineSlope * x + lineB = perpSlope * x + perpB
  const x = (perpB - lineB) / (lineSlope - perpSlope)
  const y = lineSlope * x + lineB
  
  return createIntersectionPoint(x, y)
}

function createIntersectionPoint(x: number, y: number): Point {
  return {
    id: '',
    name: 'Intersection',
    x,
    y,
    type: 'intersection',
    visible: true,
    imageId: ''
  }
}

export function calculateBezierCurve(points: Point[]): string {
  if (points.length < 2) return ''
  
  let path = `M ${points[0].x} ${points[0].y}`
  
  for (let i = 1; i < points.length; i++) {
    const current = points[i]
    
    if (i === 1) {
      // First curve point
      path += ` Q ${current.x} ${current.y}`
    } else if (i === points.length - 1) {
      // Last point
      path += ` ${current.x} ${current.y}`
    } else {
      // Control point for smooth curve
      const next = points[i + 1]
      const controlX = (current.x + next.x) / 2
      const controlY = (current.y + next.y) / 2
      path += ` ${controlX} ${controlY} Q ${current.x} ${current.y}`
    }
  }
  
  return path
}

export function validateReferenceScale(points: Point[]): boolean {
  const referencePoints = points.filter(p => p.type === 'reference')
  return referencePoints.length >= 2
}

export function calculateScaleFactor(referencePoints: Point[], realWorldDistance: number): number {
  if (referencePoints.length < 2) return 1
  
  const pixelDistance = calculateDistance(referencePoints[0], referencePoints[1])
  return pixelDistance / realWorldDistance // pixels per mm
}

export function convertToRealWorld(pixelDistance: number, scaleFactor: number): number {
  return pixelDistance / scaleFactor
}

export function formatAngle(angle: number): string {
  return `${angle.toFixed(1)}°`
}

export function formatDistance(distance: number, unit: string = 'px'): string {
  return `${distance.toFixed(1)}${unit}`
}