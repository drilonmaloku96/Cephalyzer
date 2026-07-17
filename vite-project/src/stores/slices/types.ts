import {
  Point,
  Line,
  Angle,
  Distance,
  CephalometricImage,
  ReferenceScale,
  Template,
  ViewportTransform,
  MeasurementDescription,
  AnalysisStandard
} from '../../types/cephalometric'

/**
 * Settings state slice
 */
export interface SettingsState {
  settings: {
    defaultUploadPath: string | null
    normalExportTemplate: string
    comparisonExportTemplate: string
  }
}

export interface SettingsActions {
  setDefaultUploadPath: (path: string | null) => void
  getDefaultUploadPath: () => string | null
  setNormalExportTemplate: (template: string) => void
  getNormalExportTemplate: () => string
  setComparisonExportTemplate: (template: string) => void
  getComparisonExportTemplate: () => string
}

/**
 * Patient data state slice
 */
export interface PatientState {
  patientName: string | null
  clinicalNotes: string
}

export interface PatientActions {
  setPatientName: (name: string | null) => void
  setClinicalNotes: (notes: string) => void
}

/**
 * Image management state slice
 */
export interface ImageState {
  currentImage: CephalometricImage | null
  currentImagePath: string | null
  images: CephalometricImage[]
  viewport: ViewportTransform
}

export interface ImageActions {
  setCurrentImage: (image: CephalometricImage | null, imagePath?: string) => void
  addImage: (image: CephalometricImage) => void
  updateImageSettings: (id: string, settings: Partial<CephalometricImage>) => void
  setViewport: (transform: ViewportTransform) => void
}

/**
 * Point management state slice
 */
export interface PointsState {
  points: Point[]
  selectedPointId: string | null
  pointsVisible: boolean
  softTissueVisible: boolean
  lastPlacedPointId: string | null
  undoHistory: Array<{ type: 'point'; id: string; data: Point }>
}

export interface PointsActions {
  addPoint: (point: Omit<Point, 'id'>) => void
  updatePoint: (id: string, updates: Partial<Point>) => void
  removePoint: (id: string) => void
  clearAllPoints: () => void
  setSelectedPoint: (id: string | null) => void
  togglePointsVisibility: () => void
  toggleSoftTissueVisibility: () => void
  undoLastPoint: () => void
  reorderPoints: (imageId: string, fromIndex: number, toIndex: number) => void
}

/**
 * Line management state slice
 */
export interface LinesState {
  lines: Line[]
  selectedLineId: string | null
  linesVisible: boolean
}

export interface LinesActions {
  addLine: (line: Omit<Line, 'id'>) => void
  updateLine: (id: string, updates: Partial<Line>) => void
  removeLine: (id: string) => void
  setSelectedLine: (id: string | null) => void
  toggleLinesVisibility: () => void
}

/**
 * Angle management state slice
 */
export interface AnglesState {
  angles: Angle[]
  selectedAngleId: string | null
}

export interface AnglesActions {
  addAngle: (angle: Omit<Angle, 'id'>) => void
  updateAngle: (id: string, updates: Partial<Angle>) => void
  removeAngle: (id: string) => void
  setSelectedAngle: (id: string | null) => void
  calculateAngle: (id: string) => void
}

/**
 * Distance management state slice
 */
export interface DistancesState {
  distances: Distance[]
  selectedDistanceId: string | null
}

export interface DistancesActions {
  addDistance: (distance: Omit<Distance, 'id'>) => string
  addFreehandMeasurement: (
    p1: { x: number; y: number },
    p2: { x: number; y: number }
  ) => string | null
  updateDistance: (id: string, updates: Partial<Distance>) => void
  removeDistance: (id: string) => void
  setSelectedDistance: (id: string | null) => void
  calculateDistanceMeasurement: (id: string) => void
}

/**
 * Template management state slice
 */
export interface TemplatesState {
  templates: Template[]
  defaultTemplateId: string | null
  lastUsedTemplateId: string | null
  isConfigurationModified: boolean
}

export interface TemplatesActions {
  saveTemplate: (template: Omit<Template, 'id' | 'createdAt'>) => void
  loadTemplate: (templateId: string) => void
  removeTemplate: (id: string) => void
  setDefaultTemplate: (templateId: string | null) => void
  updateTemplate: (templateId: string, updates: Partial<Template>) => void
  loadCephFile: (cephData: unknown) => Promise<void>
  exportTemplate: (templateId: string) => void
  importTemplate: (templateData: unknown) => void
  startFromScratch: () => void
}

/**
 * UI state slice
 */
export interface UIState {
  activeTab: 'points' | 'lines' | 'angles'
  isPlacingPoint: boolean
  isPlacingSequence: boolean
  currentPlacementIndex: number
  isLoadingCephFile: boolean
  autoSaveStatus: 'idle' | 'saving' | 'saved' | 'error'
  lastAutoSaveTime: Date | null
  showHarmonyBox: boolean
  harmonyBoxOrangeLineOffset: number
  anatomicalOverlayVisible: boolean
  scrollWheelZoom: boolean
  /** Measurement name whose defining geometry is highlighted on the canvas */
  highlightedMeasurement: string | null
  /** Freehand measure-distance tool: active toggle, first-click coords, distance awaiting a name */
  measureToolActive: boolean
  pendingFreehandStart: { x: number; y: number } | null
  namingFreehandDistanceId: string | null
  individualOverlayVisibility: {
    nasalFloor: boolean
    cranialBase: boolean
    mandible: boolean
    upperIncisor: boolean
    lowerIncisor: boolean
  }
}

export interface UIActions {
  setActiveTab: (tab: 'points' | 'lines' | 'angles') => void
  setIsPlacingPoint: (placing: boolean) => void
  startPlacementSequence: () => void
  stopPlacementSequence: () => void
  nextPointInSequence: () => void
  setAutoSaveStatus: (status: 'idle' | 'saving' | 'saved' | 'error') => void
  setLastAutoSaveTime: (time: Date | null) => void
  setShowHarmonyBox: (show: boolean) => void
  setHarmonyBoxOrangeLineOffset: (offset: number) => void
  toggleAnatomicalOverlay: () => void
  toggleScrollWheelZoom: () => void
  setHighlightedMeasurement: (name: string | null) => void
  setMeasureToolActive: (active: boolean) => void
  setPendingFreehandStart: (start: { x: number; y: number } | null) => void
  setNamingFreehandDistanceId: (id: string | null) => void
  setIndividualOverlayVisibility: (
    overlay: keyof UIState['individualOverlayVisibility'],
    visible: boolean
  ) => void
}

/**
 * Calculations and utilities state slice
 */
export interface CalculationsState {
  referenceScale: ReferenceScale | null
  measurementVisibility: Record<string, boolean>
  measurementDescriptions: Record<string, MeasurementDescription>
  standards: Record<string, AnalysisStandard>
}

export interface CalculationsActions {
  setReferenceScale: (scale: ReferenceScale) => void
  clearReferenceScale: () => void
  setMeasurementVisibility: (measurementName: string, visible: boolean) => void
  resetMeasurementVisibility: () => void
  setMeasurementDescription: (
    measurementName: string,
    descriptions: MeasurementDescription
  ) => void
  getMeasurementDescription: (
    measurementName: string,
    standardDeviationDifference: number
  ) => string
  initializeDefaultDescriptions: () => void
  setStandards: (standards: Record<string, AnalysisStandard>) => void
  resetToTemplateStandards: () => void
  getPointById: (id: string) => Point | undefined
  getLineById: (id: string) => Line | undefined
  getAngleById: (id: string) => Angle | undefined
  getDistanceById: (id: string) => Distance | undefined
  getPointsForCurrentImage: () => Point[]
  calculatePixelDistance: (pointId1: string, pointId2: string) => number | null
  calculateRealWorldDistance: (pointId1: string, pointId2: string) => number | null
  createLineIntersectionPoint: (
    line1Id: string,
    line2Id: string,
    name: string,
    imageId: string
  ) => void
  createPerpendicularIntersectionPoint: (
    pointId: string,
    lineId: string,
    name: string,
    imageId: string
  ) => void
  recalculateIntersectionPoints: () => void
  getCurrentMatchingTemplateId: () => string | null
}

/**
 * Combined store state
 */
export type CephalometricState = SettingsState &
  PatientState &
  ImageState &
  PointsState &
  LinesState &
  AnglesState &
  DistancesState &
  TemplatesState &
  UIState &
  CalculationsState &
  SettingsActions &
  PatientActions &
  ImageActions &
  PointsActions &
  LinesActions &
  AnglesActions &
  DistancesActions &
  TemplatesActions &
  UIActions &
  CalculationsActions

/**
 * Utility type for Zustand setter
 */
export type StateCreator<T> = (
  set: (partial: Partial<CephalometricState> | ((state: CephalometricState) => Partial<CephalometricState>)) => void,
  get: () => CephalometricState
) => T
