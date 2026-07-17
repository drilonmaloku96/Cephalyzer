export interface Point {
  id: string
  name: string
  description?: string
  x: number
  y: number
  type: 'standard' | 'intersection' | 'reference' | 'soft_tissue' | 'freehand'
  visible: boolean
  imageId: string
  // Intersection metadata
  intersectionData?: {
    type: 'line-line' | 'point-line'
    lineIds?: [string, string] // For line-line intersection
    pointId?: string // For point-line intersection
    lineId?: string // For point-line intersection
  }
}

export interface Line {
  id: string
  name: string
  pointIds: [string, string]
  visible: boolean
  color?: string // Color for the line (default: white/current theme color)
  extendedMode?: boolean // Whether line extends beyond points (default: false for point-to-point)
}

export interface Angle {
  id: string
  name: string
  description?: string
  type: 'three_point' | 'line_line'
  pointIds?: [string, string, string] // For three-point angles (A-O-B)
  lineIds?: [string, string] // For line-line angles
  value?: number // Calculated angle in degrees
  visible: boolean
  isCustom?: boolean // For custom analysis measurements
  standardValue?: number // Standard/expected value for custom measurements
  standardDeviation?: number // Standard deviation for custom measurements
}

export interface Distance {
  id: string
  name: string
  description?: string
  type: 'point_point' | 'point_line' | 'specific'
  pointIds?: [string, string] // For point-to-point distances
  pointId?: string // For point-to-line distances
  lineId?: string // For point-to-line distances
  value?: number // Calculated distance in mm
  visible: boolean
  isCustom?: boolean // For custom analysis measurements
  isFreehand?: boolean // Patient data: measured via the canvas measure tool, never part of a template
  standardValue?: number // Standard/expected value for custom measurements
  standardDeviation?: number // Standard deviation for custom measurements
}

export interface CephalometricImage {
  id: string
  file: File
  url: string
  width: number
  height: number
  brightness: number
  contrast: number
  zoom: number
  panX: number
  panY: number
}

export interface ReferenceScale {
  pointIds: [string, string]
  realWorldDistance: number // in mm
  pixelDistance: number
  scaleFactor: number // pixels per mm
}

export interface AnalysisStandard {
  value: number
  deviation: number
}

export interface MeasurementDescription {
  negative2SD?: string // -2 SD or more
  negative1SD?: string // -1 to -2 SD
  positive1SD?: string // +1 to +2 SD
  positive2SD?: string // +2 SD or more
}

export interface Template {
  id: string
  name: string
  description: string
  version?: number // Template version for future migrations
  points: Omit<Point, 'id' | 'x' | 'y' | 'imageId'>[]
  lines: Array<Omit<Line, 'id' | 'pointIds'> & {
    pointNames: [string, string] // Store point names for connection mapping
  }>
  angles: Array<Omit<Angle, 'id' | 'pointIds' | 'lineIds' | 'value'> & {
    pointNames?: [string, string, string] // For three_point angles
    lineNames?: [string, string] // For line_line angles
  }>
  distances?: Array<Omit<Distance, 'id' | 'pointIds' | 'pointId' | 'lineId' | 'value'> & {
    pointNames?: [string, string] // For point_point distances
    pointName?: string // For point_line distances
    lineName?: string // For point_line distances
  }>
  analysisStandards?: Record<string, AnalysisStandard>
  measurementDescriptions?: Record<string, MeasurementDescription>
  createdAt: Date
}

export interface ViewportTransform {
  scale: number
  translateX: number
  translateY: number
}

export interface CanvasPoint {
  x: number
  y: number
}

export interface BezierCurvePoint {
  x: number
  y: number
  controlPoint1?: CanvasPoint
  controlPoint2?: CanvasPoint
}