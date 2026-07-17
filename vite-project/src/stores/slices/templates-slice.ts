import { StateCreator, TemplatesState, TemplatesActions } from './types'
import { Point, Line, Angle, Distance, ReferenceScale, AnalysisStandard, MeasurementDescription, Template } from '../../types/cephalometric'
import { generateId, saveTemplatesToStorage } from './utils'
import { defaultTemplates } from '../../data/default-templates'
import { createDefaultAngles, createDefaultDistances } from './defaults'

/**
 * Templates slice for managing template configurations
 */
export const createTemplatesSlice: StateCreator<TemplatesState & TemplatesActions> = (
  set,
  get
) => ({
  // State
  templates: (() => {
    // Load templates from localStorage, fallback to default templates
    if (typeof window !== 'undefined') {
      try {
        const storedTemplates = localStorage.getItem('cephalometric-templates')
        if (storedTemplates) {
          const parsedTemplates = JSON.parse(storedTemplates).map((t: Template) => ({
            ...t,
            createdAt: new Date(t.createdAt)
          }))
          // Ensure default templates are always present
          const defaultIds = new Set(defaultTemplates.map((t) => t.id))
          const userTemplates = parsedTemplates.filter((t: Template) => !defaultIds.has(t.id))
          return [...defaultTemplates, ...userTemplates]
        }
      } catch (error) {
        console.error('Error loading templates from localStorage:', error)
      }
    }
    return defaultTemplates
  })(),
  defaultTemplateId:
    typeof window !== 'undefined'
      ? localStorage.getItem('lastUsedTemplateId') || 'standard-cephalometric'
      : 'standard-cephalometric',
  lastUsedTemplateId:
    typeof window !== 'undefined'
      ? localStorage.getItem('lastUsedTemplateId') || 'standard-cephalometric'
      : 'standard-cephalometric',
  isConfigurationModified: false,

  // Actions
  saveTemplate: (template) => {
    console.log('🟡 Store saveTemplate called with:', template)

    const newTemplate = {
      ...template,
      id: generateId(),
      createdAt: new Date()
    }

    console.log('🟡 New template created with ID:', newTemplate.id)

    set((state) => {
      const updatedTemplates = [...state.templates, newTemplate]

      console.log('🟡 Templates before save:', state.templates.length)
      console.log('🟡 Templates after save:', updatedTemplates.length)

      // Save to localStorage
      try {
        saveTemplatesToStorage(updatedTemplates)
        console.log('🟡 Template saved to localStorage successfully')
      } catch (error) {
        console.error('🔴 Error saving to localStorage:', error)
      }

      // Set the new template as active and reset modification flag
      if (typeof window !== 'undefined') {
        localStorage.setItem('lastUsedTemplateId', newTemplate.id)
        console.log('🟡 Set lastUsedTemplateId:', newTemplate.id)
      }

      return {
        templates: updatedTemplates,
        lastUsedTemplateId: newTemplate.id,
        defaultTemplateId: newTemplate.id,
        isConfigurationModified: false // Reset since we just saved the current config
      }
    })
  },

  loadTemplate: (templateId) => {
    try {
      console.log('Step 1: Starting template load for:', templateId)
      const state = get()
      const template = state.templates.find((t) => t.id === templateId)
      if (!template) {
        console.log('Template not found')
        return
      }
      if (!state.currentImage) {
        console.log('No current image')
        return
      }

      console.log('Step 2: Creating basic points only...')

      // Ensure IP1 and IP2 are always included as permanent reference points
      const ensureReferencePoints = (points: Array<Omit<Point, 'id' | 'x' | 'y' | 'imageId'>>) => {
        const hasIP1 = points.some((p) => p.name === 'IP1')
        const hasIP2 = points.some((p) => p.name === 'IP2')

        const referencePoints: Array<Omit<Point, 'id' | 'x' | 'y' | 'imageId'>> = []
        if (!hasIP1) {
          referencePoints.push({
            name: 'IP1',
            description:
              'Initial reference point for measurement standardization (PERMANENT)',
            type: 'reference',
            visible: true
          })
        }
        if (!hasIP2) {
          referencePoints.push({
            name: 'IP2',
            description:
              'Secondary reference point for angular and linear measurements (PERMANENT)',
            type: 'reference',
            visible: true
          })
        }

        return [...referencePoints, ...points]
      }

      const templatePointsWithReference = ensureReferencePoints(template.points)

      // Create points with intersection data for specific points
      const templatePoints: Point[] = []
      for (let i = 0; i < templatePointsWithReference.length; i++) {
        try {
          const pointTemplate = templatePointsWithReference[i]
          const basePoint = {
            id: `point-${i}`,
            name: pointTemplate.name,
            description: pointTemplate.description || '',
            x: -1,
            y: -1,
            type: pointTemplate.type,
            visible: true,
            imageId: state.currentImage.id
          }

          // Add intersection data for specific points
          if (pointTemplate.type === 'intersection') {
            if (pointTemplate.name === 'Go') {
              templatePoints.push({
                ...basePoint,
                intersectionData: {
                  type: 'line-line' as const,
                  lineIds: ['T1-Ar Line', 'T2-Me Line'] as [string, string]
                }
              })
            } else if (pointTemplate.name === 'OA') {
              templatePoints.push({
                ...basePoint,
                intersectionData: {
                  type: 'point-line' as const,
                  pointId: 'A',
                  lineId: 'Occlusal Plane'
                }
              })
            } else if (pointTemplate.name === 'OB') {
              templatePoints.push({
                ...basePoint,
                intersectionData: {
                  type: 'point-line' as const,
                  pointId: 'B',
                  lineId: 'Occlusal Plane'
                }
              })
            } else {
              templatePoints.push(basePoint)
            }
          } else {
            templatePoints.push(basePoint)
          }
        } catch (pointError) {
          console.error('Error creating point:', i, pointError)
        }
      }

      console.log('Step 3: Created', templatePoints.length, 'points')

      console.log('Step 4: Creating basic lines...')

      // Create lines with point connections
      const templateLines: Line[] = []

      // Legacy line mappings for backward compatibility with old templates (v1)
      const legacyLinePointMappings: Record<string, [string, string]> = {
        // Primary Reference Lines
        'S-N Line': ['S', 'N'],
        'N-A Line': ['N', 'A'],
        'N-B Line': ['N', 'B'],
        'N-Pg Line': ['N', 'Pog'],
        'S-Ba Line': ['S', 'Ba'],

        // Jaw Reference Lines
        'Spa-Spp Line': ['Spa', 'Spp'],
        'T1-Ar Line': ['T1', 'Ar'],
        'T2-Me Line': ['T2', 'Me'],
        'Go-Gn Line': ['Go', 'Gn'],
        'Gn-Ar Line': ['Gn', 'Ar'],

        // Dental Reference Lines
        'OK Incisor Long Axis': ['OK IS1', 'OK Ap1'],
        'UK Incisor Long Axis': ['UK IS1', 'UK AP1'],
        'Occlusal Plane': ['LM Cusp', 'UK IS1'],

        // Construction Lines for Intersections
        'IP1-IP2 Reference': ['IP1', 'IP2'],

        // Soft Tissue Reference Lines
        "N'-Pog' Line": ["N'", "Pog'"],

        // Aesthetic Lines
        "Prn-Pog' Line": ['Prn', "Pog'"],

        // Additional line variations from other templates
        'OK IS1-OK Ap1': ['OK IS1', 'OK Ap1'],
        'UK IS1-UK AP1': ['UK IS1', 'UK AP1']
      }

      for (let i = 0; i < template.lines.length; i++) {
        try {
          const lineTemplate = template.lines[i]
          let pointIds: [string, string] = ['', '']
          let resolvedPointNames: [string, string] | null = null

          // NEW (v2): Check if template has stored pointNames (preferred method)
          if ('pointNames' in lineTemplate && lineTemplate.pointNames) {
            resolvedPointNames = lineTemplate.pointNames
            console.log(
              `✅ Line "${lineTemplate.name}": Using stored pointNames [${resolvedPointNames[0]}, ${resolvedPointNames[1]}]`
            )
          }
          // LEGACY (v1): Fall back to hardcoded mappings for old templates
          else {
            const legacyMapping = legacyLinePointMappings[lineTemplate.name]
            if (legacyMapping) {
              resolvedPointNames = legacyMapping
              console.log(
                `⚠️ Line "${lineTemplate.name}": Using legacy mapping [${resolvedPointNames[0]}, ${resolvedPointNames[1]}] (template should be re-saved)`
              )
            } else {
              console.warn(
                `❌ Line "${lineTemplate.name}": No pointNames in template and no legacy mapping found - line will be broken`
              )
            }
          }

          // Resolve point names to point IDs
          if (resolvedPointNames) {
            const [point1Name, point2Name] = resolvedPointNames
            const point1 = templatePoints.find((p) => p.name === point1Name)
            const point2 = templatePoints.find((p) => p.name === point2Name)

            if (point1 && point2) {
              pointIds = [point1.id, point2.id]
            } else {
              console.warn(
                `❌ Line "${lineTemplate.name}": Could not find points "${point1Name}" and/or "${point2Name}" in template points`
              )
            }
          }

          templateLines.push({
            id: `line-${i}`,
            name: lineTemplate.name,
            pointIds,
            visible: lineTemplate.visible ?? true,
            color: lineTemplate.color,
            extendedMode: lineTemplate.extendedMode ?? false
          })
        } catch (lineError) {
          console.error('❌ Error creating line:', i, lineError)
        }
      }

      console.log('Step 5: Created', templateLines.length, 'lines')

      // Restore the template's angles/distances: standard clinical measurements keep
      // the engine wiring from the defaults (name-based lookups) with the template's
      // standards/visibility applied; custom ones are reconstructed by resolving their
      // stored point/line names against the freshly created points/lines. Templates
      // without saved angles/distances (legacy v1) fall back to the full defaults.
      const defaultAngles = createDefaultAngles()
      const templateAngles: Angle[] =
        template.angles && template.angles.length > 0
          ? template.angles.flatMap((angleTemplate): Angle[] => {
              const defaultMatch = defaultAngles.find((d) => d.name === angleTemplate.name)
              if (!angleTemplate.isCustom && defaultMatch) {
                return [
                  {
                    ...defaultMatch,
                    visible: angleTemplate.visible ?? defaultMatch.visible,
                    standardValue: angleTemplate.standardValue ?? defaultMatch.standardValue,
                    standardDeviation:
                      angleTemplate.standardDeviation ?? defaultMatch.standardDeviation
                  }
                ]
              }
              if (angleTemplate.type === 'line_line' && angleTemplate.lineNames) {
                const line1 = templateLines.find((l) => l.name === angleTemplate.lineNames![0])
                const line2 = templateLines.find((l) => l.name === angleTemplate.lineNames![1])
                if (line1 && line2) {
                  return [
                    {
                      id: generateId(),
                      name: angleTemplate.name,
                      description: angleTemplate.description || '',
                      type: 'line_line',
                      lineIds: [line1.id, line2.id],
                      visible: angleTemplate.visible ?? true,
                      isCustom: true,
                      value: 0,
                      standardValue: angleTemplate.standardValue,
                      standardDeviation: angleTemplate.standardDeviation
                    }
                  ]
                }
              }
              if (angleTemplate.type === 'three_point' && angleTemplate.pointNames) {
                const [p1, p2, p3] = angleTemplate.pointNames.map((n) =>
                  templatePoints.find((p) => p.name === n)
                )
                if (p1 && p2 && p3) {
                  return [
                    {
                      id: generateId(),
                      name: angleTemplate.name,
                      description: angleTemplate.description || '',
                      type: 'three_point',
                      pointIds: [p1.id, p2.id, p3.id],
                      visible: angleTemplate.visible ?? true,
                      isCustom: true,
                      value: 0,
                      standardValue: angleTemplate.standardValue,
                      standardDeviation: angleTemplate.standardDeviation
                    }
                  ]
                }
              }
              // Legacy non-custom entries without stored names (e.g. the standard
              // template's vestigial soft-tissue angles) have nothing to reconstruct
              // — skipping them silently matches the pre-restore behavior.
              if (angleTemplate.isCustom || angleTemplate.pointNames || angleTemplate.lineNames) {
                console.warn(
                  `⚠️ Template angle "${angleTemplate.name}" could not be restored (missing points/lines)`
                )
              }
              return []
            })
          : defaultAngles

      const defaultDistances = createDefaultDistances()
      const templateDistances: Distance[] =
        template.distances && template.distances.length > 0
          ? template.distances.flatMap((distanceTemplate): Distance[] => {
              const defaultMatch = defaultDistances.find(
                (d) => d.name === distanceTemplate.name
              )
              if (!distanceTemplate.isCustom && defaultMatch) {
                return [
                  {
                    ...defaultMatch,
                    visible: distanceTemplate.visible ?? defaultMatch.visible,
                    standardValue:
                      distanceTemplate.standardValue ?? defaultMatch.standardValue,
                    standardDeviation:
                      distanceTemplate.standardDeviation ?? defaultMatch.standardDeviation
                  }
                ]
              }
              if (distanceTemplate.type === 'point_point' && distanceTemplate.pointNames) {
                const p1 = templatePoints.find(
                  (p) => p.name === distanceTemplate.pointNames![0]
                )
                const p2 = templatePoints.find(
                  (p) => p.name === distanceTemplate.pointNames![1]
                )
                if (p1 && p2) {
                  return [
                    {
                      id: generateId(),
                      name: distanceTemplate.name,
                      description: distanceTemplate.description || '',
                      type: 'point_point',
                      pointIds: [p1.id, p2.id],
                      visible: distanceTemplate.visible ?? true,
                      isCustom: true,
                      standardValue: distanceTemplate.standardValue,
                      standardDeviation: distanceTemplate.standardDeviation
                    }
                  ]
                }
              }
              if (
                distanceTemplate.type === 'point_line' &&
                distanceTemplate.pointName &&
                distanceTemplate.lineName
              ) {
                const point = templatePoints.find((p) => p.name === distanceTemplate.pointName)
                const line = templateLines.find((l) => l.name === distanceTemplate.lineName)
                if (point && line) {
                  return [
                    {
                      id: generateId(),
                      name: distanceTemplate.name,
                      description: distanceTemplate.description || '',
                      type: 'point_line',
                      pointId: point.id,
                      lineId: line.id,
                      visible: distanceTemplate.visible ?? true,
                      isCustom: true,
                      standardValue: distanceTemplate.standardValue,
                      standardDeviation: distanceTemplate.standardDeviation
                    }
                  ]
                }
              }
              // Same rule as angles: legacy entries without stored names are skipped silently
              if (
                distanceTemplate.isCustom ||
                distanceTemplate.pointNames ||
                distanceTemplate.pointName
              ) {
                console.warn(
                  `⚠️ Template distance "${distanceTemplate.name}" could not be restored (missing points/lines)`
                )
              }
              return []
            })
          : defaultDistances

      // Persist template choice to localStorage IMMEDIATELY (not inside setTimeout)
      if (typeof window !== 'undefined') {
        localStorage.setItem('lastUsedTemplateId', templateId)
      }

      // Freehand measurements are patient data, not template config — they survive template switches.
      set({
        points: [
          ...templatePoints,
          ...state.points.filter(
            (p) => p.imageId === state.currentImage?.id && p.type === 'freehand'
          )
        ],
        lines: templateLines,
        angles: templateAngles,
        distances: [
          ...templateDistances,
          ...state.distances.filter((d) => d.isFreehand)
        ],
        // Always replace standards/descriptions — keeping the previous template's
        // values around would silently apply them to measurements this template
        // never defined standards for.
        standards: template.analysisStandards || {},
        measurementDescriptions: template.measurementDescriptions || {},
        lastUsedTemplateId: templateId,
        defaultTemplateId: templateId,
        isConfigurationModified: false
      })

      console.log(
        'Step 6: Template loaded successfully with points and lines, defaultTemplateId persisted'
      )

      // Fix intersection point references and calculate intersections (synchronous - Zustand set() is sync)
      try {
        console.log('Step 7: Fixing intersection point references...')
        const currentState = get()
        const updatedPoints = currentState.points.map((point) => {
          if (point.intersectionData) {
            if (point.intersectionData.type === 'line-line') {
              // Find line IDs by name
              const line1 = currentState.lines.find(
                (l) => l.name === point.intersectionData!.lineIds![0]
              )
              const line2 = currentState.lines.find(
                (l) => l.name === point.intersectionData!.lineIds![1]
              )
              if (line1 && line2) {
                return {
                  ...point,
                  intersectionData: {
                    ...point.intersectionData,
                    lineIds: [line1.id, line2.id] as [string, string]
                  }
                }
              }
            } else if (point.intersectionData.type === 'point-line') {
              // Find point and line IDs by name
              const sourcePoint = currentState.points.find(
                (p) => p.name === point.intersectionData!.pointId!
              )
              const line = currentState.lines.find(
                (l) => l.name === point.intersectionData!.lineId!
              )
              if (sourcePoint && line) {
                return {
                  ...point,
                  intersectionData: {
                    ...point.intersectionData,
                    pointId: sourcePoint.id,
                    lineId: line.id
                  }
                }
              }
            }
          }
          return point
        })

        set({ points: updatedPoints })
        console.log('Step 8: Fixed intersection point references')

        // Recalculate intersection points
        get().recalculateIntersectionPoints()

        console.log('Step 9: Recalculated intersection points - Template fully loaded!')
      } catch (error) {
        console.error('Error fixing intersection references:', error)
      }
    } catch (error) {
      console.error('Error in loadTemplate:', error)
    }
  },

  removeTemplate: (id) =>
    set((state) => {
      // Prevent removal of default templates
      const updatedTemplates = state.templates.filter(
        (t) => t.id !== id || defaultTemplates.some((dt) => dt.id === id)
      )

      // Save to localStorage
      saveTemplatesToStorage(updatedTemplates)

      // If the removed template was the active one, its id must not stay behind
      // as the active/last-used pointer (it no longer exists).
      const wasRemoved = updatedTemplates.length !== state.templates.length
      const wasActive = wasRemoved && state.defaultTemplateId === id
      if (wasActive && typeof window !== 'undefined') {
        localStorage.removeItem('lastUsedTemplateId')
      }

      return {
        templates: updatedTemplates,
        ...(wasActive ? { defaultTemplateId: null, lastUsedTemplateId: null } : {})
      }
    }),

  setDefaultTemplate: (templateId) => {
    // Save last used template to localStorage
    if (typeof window !== 'undefined' && templateId) {
      localStorage.setItem('lastUsedTemplateId', templateId)
    }
    set({ defaultTemplateId: templateId, lastUsedTemplateId: templateId })
  },

  updateTemplate: (templateId, updates) =>
    set((state) => {
      const updatedTemplates = state.templates.map((template) =>
        template.id === templateId ? { ...template, ...updates } : template
      )

      // Save to localStorage
      saveTemplatesToStorage(updatedTemplates)

      return { templates: updatedTemplates }
    }),

  loadCephFile: async (cephData) => {
    // Save state snapshot for rollback on failure
    const prevState = get()
    const stateSnapshot = {
      points: prevState.points,
      lines: prevState.lines,
      angles: prevState.angles,
      distances: prevState.distances,
      referenceScale: prevState.referenceScale,
      clinicalNotes: prevState.clinicalNotes,
      patientName: prevState.patientName,
      measurementVisibility: prevState.measurementVisibility,
      standards: prevState.standards,
      measurementDescriptions: prevState.measurementDescriptions,
      currentImage: prevState.currentImage,
      images: prevState.images,
      isConfigurationModified: prevState.isConfigurationModified
    }

    try {
      set({ isLoadingCephFile: true })
      const data = cephData as Record<string, unknown>
      console.log(
        'Loading .ceph file:',
        (data.metadata as Record<string, unknown>)?.fileName
      )

      // Handle embedded image data
      const metadata = data.metadata as Record<string, unknown>
      const imageInfo = metadata?.imageInfo as Record<string, unknown>

      if (imageInfo?.data) {
        console.log('Loading embedded image data...')
        const imageUrl = imageInfo.data as string

        try {
          console.log('Base64 data size:', imageUrl.length, 'characters')

          // Create a blob from the base64 data using fetch API (more efficient)
          const mimeType = (imageInfo.mimeType as string) || 'image/jpeg'

          console.log('Converting base64 to blob using fetch...')
          const response = await fetch(imageUrl)
          const blob = await response.blob()
          const file = new File(
            [blob],
            (imageInfo.name as string) || 'image.jpg',
            { type: mimeType }
          )

          console.log('Creating image object...')
          const newImage = {
            id: generateId(),
            url: imageUrl,
            file: file,
            width: imageInfo.width as number,
            height: imageInfo.height as number,
            brightness: 100,
            contrast: 100,
            zoom: 1,
            panX: 0,
            panY: 0
          }

          console.log('Setting current image...')
          get().addImage(newImage)
          get().setCurrentImage(newImage)
        } catch (error) {
          console.error('Error processing embedded image:', error)
          throw new Error('Failed to process embedded image data')
        }
      }

      const state = get()
      if (!state.currentImage && !imageInfo?.data) {
        throw new Error(
          'No image data found in .ceph file and no current image available'
        )
      }

      console.log('Loading analysis data...')

      // Get the current state after image loading
      const updatedState = get()
      if (!updatedState.currentImage) {
        throw new Error('No current image available after loading')
      }

      // Load points
      const rawPoints = data.points as Point[]
      console.log('Raw points from .ceph file:', rawPoints?.length || 0, 'points')
      if (rawPoints?.length > 0) {
        console.log('First point sample:', rawPoints[0])
        console.log(
          'Raw point coordinates sample:',
          rawPoints
            .slice(0, 3)
            .map((p) => `${p.name}: (${p.x}, ${p.y})`)
            .join(', ')
        )
      }

      const points: Point[] =
        rawPoints?.map((point: Point) => ({
          ...point,
          imageId: updatedState.currentImage!.id
        })) || []

      console.log(
        'Loaded',
        points.length,
        'points with imageId:',
        updatedState.currentImage.id
      )
      if (points.length > 0) {
        console.log('First loaded point:', points[0])
        console.log(
          'Point coordinates sample:',
          points
            .slice(0, 3)
            .map((p) => `${p.name}: (${p.x}, ${p.y})`)
            .join(', ')
        )
      }

      // Load lines
      const rawLines = data.lines as Line[]
      console.log('Raw lines from .ceph file:', rawLines?.length || 0, 'lines')
      const lines: Line[] =
        rawLines?.map((line: Line) => ({
          ...line,
          // Ensure line has proper structure and visible property
          visible: line.visible !== false // Default to visible if not specified
        })) || []
      console.log(
        'Loaded lines with visibility:',
        lines.map((l) => `${l.name}: ${l.visible}`).join(', ')
      )

      // The file is authoritative for this viewing instance — load its angles and
      // distances exactly as saved, with NO merging of the app's current defaults.
      // Merging would show measurements that did not exist when the analysis was
      // made (and resurrect ones deliberately deleted). Defaults are only the
      // fallback for legacy files that lack the field entirely.
      const rawAngles = data.angles as Angle[] | undefined
      const angles: Angle[] = rawAngles ?? createDefaultAngles()
      console.log('Loaded angles from .ceph file:', angles.length)

      const rawDistances = data.distances as Distance[] | undefined
      const distances: Distance[] = rawDistances ?? createDefaultDistances()
      console.log('Loaded distances from .ceph file:', distances.length)

      // Load reference scale
      const referenceScale: ReferenceScale | null =
        (data.referenceScale as ReferenceScale) || null

      // Load clinical notes
      const clinicalNotes: string = (data.clinicalNotes as string) || ''

      // Load patient name
      const patientName: string | null = (data.patientName as string) || null

      // Load measurement visibility (if available)
      const measurementVisibility: Record<string, boolean> =
        (data.measurementVisibility as Record<string, boolean>) || { Wits: true }

      // Load analysis standards (if available)
      const analysisStandards: Record<string, AnalysisStandard> =
        (data.analysisStandards as Record<string, AnalysisStandard>) || {}

      // Load measurement descriptions (if available)
      const loadedMeasurementDescriptions =
        (data.measurementDescriptions as Record<string, MeasurementDescription>) || {}

      console.log('Updating store with loaded data...')
      console.log('About to set:', {
        pointsCount: points.length,
        linesCount: lines.length,
        anglesCount: angles.length,
        distancesCount: distances.length,
        hasReferenceScale: !!referenceScale,
        hasMeasurementDescriptions: Object.keys(loadedMeasurementDescriptions).length > 0
      })

      // Update the store with all the loaded data (including measurement descriptions).
      // The file's configuration applies to THIS viewing instance only — it is never
      // written back into the user's saved templates, and the normal default template
      // takes over again on the next image (setCurrentImage auto-loads it).
      // isConfigurationModified: no saved template should claim to be "Active" while
      // the file's own configuration is on screen (also enables saving it as a template).
      set({
        points,
        lines,
        angles,
        distances,
        referenceScale,
        clinicalNotes,
        patientName,
        measurementVisibility,
        standards: analysisStandards,
        isConfigurationModified: true,
        ...(Object.keys(loadedMeasurementDescriptions).length > 0
          ? { measurementDescriptions: loadedMeasurementDescriptions }
          : {})
      })

      // Verify the store was updated
      const finalState = get()
      console.log('Store updated - final point count:', finalState.points.length)
      const currentImagePoints = finalState.getPointsForCurrentImage()
      console.log('Current image points:', currentImagePoints.length)
      console.log('Store updated - final line count:', finalState.lines.length)
      console.log(
        'Lines with visibility:',
        finalState.lines.map((l) => `${l.name}: ${l.visible}`).join(', ')
      )

      // Check if points are considered "placed" or "not placed"
      const placedPoints = currentImagePoints.filter((p) => p.x >= 0 && p.y >= 0)
      const unplacedPoints = currentImagePoints.filter((p) => p.x < 0 || p.y < 0)
      console.log(
        'Placed points:',
        placedPoints.length,
        'Unplaced points:',
        unplacedPoints.length
      )
      if (unplacedPoints.length > 0) {
        console.log(
          'Unplaced points:',
          unplacedPoints
            .slice(0, 5)
            .map((p) => `${p.name}: (${p.x}, ${p.y})`)
            .join(', ')
        )
      }

      console.log('Recalculating intersection points...')

      // Recalculate intersection points after loading
      get().recalculateIntersectionPoints()

      console.log(
        'Successfully loaded .ceph file with',
        points.length,
        'points,',
        lines.length,
        'lines,',
        angles.length,
        'angles'
      )
    } catch (error) {
      console.error('Error loading .ceph file, rolling back state:', error)
      // Rollback to previous state
      set(stateSnapshot)
      throw error
    } finally {
      set({ isLoadingCephFile: false })
    }
  },

  exportTemplate: (templateId) => {
    const state = get()
    const template = state.templates.find((t) => t.id === templateId)
    if (!template) {
      console.error('Template not found for export:', templateId)
      return
    }

    // If this is the currently active template, include current line visibility state and measurement descriptions
    let exportTemplate = template
    if (templateId === state.defaultTemplateId) {
      // Update template lines with current visibility from active lines
      const updatedTemplateLines = template.lines.map((templateLine) => {
        const activeLine = state.lines.find((line) => line.name === templateLine.name)
        return activeLine
          ? { ...templateLine, visible: activeLine.visible }
          : templateLine
      })

      exportTemplate = {
        ...template,
        lines: updatedTemplateLines,
        measurementDescriptions: state.measurementDescriptions
      }
    }

    // Create export data with template and current standards
    const exportData = {
      version: '1.0',
      metadata: {
        exportDate: new Date().toISOString(),
        application: 'Cephalometric Analysis Tool',
        templateName: template.name
      },
      template: {
        ...exportTemplate,
        // Include current standards if this is the active template
        analysisStandards:
          templateId === state.defaultTemplateId
            ? { ...template.analysisStandards, ...state.standards }
            : template.analysisStandards
      }
    }

    // Create and download the template file
    const jsonString = JSON.stringify(exportData, null, 2)
    const blob = new Blob([jsonString], { type: 'application/json' })
    const url = URL.createObjectURL(blob)

    const link = document.createElement('a')
    link.href = url
    link.download = `${template.name.replace(/[^a-zA-Z0-9]/g, '_')}_template.json`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)

    URL.revokeObjectURL(url)
    console.log('Template exported successfully:', template.name)
  },

  importTemplate: (templateData) => {
    try {
      const data = templateData as Record<string, unknown>

      // Support both exported template JSON format ({ template: {...} })
      // and .ceph file format ({ metadata: {...}, points: [...], ... })
      let templateInfo: Template | null = null

      if (data.template) {
        // Standard template JSON export
        templateInfo = data.template as Template
      } else if (data.metadata && data.points) {
        // .ceph file — reconstruct a template from the analysis data
        const metadata = data.metadata as Record<string, unknown>
        const cephPoints = data.points as Record<string, unknown>[]
        const cephLines = data.lines as Record<string, unknown>[]
        const cephAngles = data.angles as Record<string, unknown>[]
        const cephDistances = data.distances as Record<string, unknown>[]

        templateInfo = {
          id: '',
          name:
            (data.templateName as string) ||
            (metadata?.fileName as string) ||
            'Imported from .ceph',
          description: `Imported from .ceph file (${new Date().toLocaleDateString()})`,
          version: 2,
          createdAt: new Date(),
          // Freehand measurements are patient data — never reconstructed into a template
          points: (cephPoints || [])
            .filter((p: Record<string, unknown>) => p.type !== 'freehand')
            .map((p: Record<string, unknown>) => ({
              name: p.name,
              type: p.type,
              visible: p.visible,
              description: p.description || '',
              intersectionData: p.intersectionData
            })) as Omit<Point, 'id' | 'x' | 'y' | 'imageId'>[],
          lines: (cephLines || []).map((l: Record<string, unknown>) => {
            // Reconstruct pointNames from pointIds using the ceph file's points
            let pointNames: [string, string] = ['', '']
            const linePointIds = l.pointIds as unknown[]
            if (linePointIds && Array.isArray(linePointIds) && linePointIds.length === 2) {
              const p1 = cephPoints.find(
                (p: Record<string, unknown>) => p.id === linePointIds[0]
              )
              const p2 = cephPoints.find(
                (p: Record<string, unknown>) => p.id === linePointIds[1]
              )
              if (p1 && p2) {
                pointNames = [p1.name as string, p2.name as string]
              }
            }
            return {
              name: l.name,
              pointNames,
              visible: l.visible,
              color: l.color || '',
              extendedMode: l.extendedMode || false
            }
          }) as Template['lines'],
          angles: (cephAngles || []).map((a: Record<string, unknown>) => {
            const baseAngle = {
              name: a.name,
              description: a.description,
              type: a.type,
              visible: a.visible,
              isCustom: a.isCustom,
              standardValue: a.standardValue,
              standardDeviation: a.standardDeviation
            }

            // Reconstruct pointNames for three_point angles
            const anglePointIds = a.pointIds as unknown[]
            if (
              a.type === 'three_point' &&
              anglePointIds &&
              Array.isArray(anglePointIds) &&
              anglePointIds.length === 3
            ) {
              const p1 = cephPoints.find(
                (p: Record<string, unknown>) => p.id === anglePointIds[0]
              )
              const p2 = cephPoints.find(
                (p: Record<string, unknown>) => p.id === anglePointIds[1]
              )
              const p3 = cephPoints.find(
                (p: Record<string, unknown>) => p.id === anglePointIds[2]
              )
              if (p1 && p2 && p3) {
                return {
                  ...baseAngle,
                  pointNames: [p1.name as string, p2.name as string, p3.name as string] as [
                    string,
                    string,
                    string
                  ]
                }
              }
            }

            // Reconstruct lineNames for line_line angles
            const angleLineIds = a.lineIds as unknown[]
            if (
              a.type === 'line_line' &&
              angleLineIds &&
              Array.isArray(angleLineIds) &&
              angleLineIds.length === 2
            ) {
              const l1 = cephLines.find(
                (l: Record<string, unknown>) => l.id === angleLineIds[0]
              )
              const l2 = cephLines.find(
                (l: Record<string, unknown>) => l.id === angleLineIds[1]
              )
              if (l1 && l2) {
                return {
                  ...baseAngle,
                  lineNames: [l1.name as string, l2.name as string] as [string, string]
                }
              }
            }

            return baseAngle
          }) as Template['angles'],
          distances: (cephDistances || [])
            .filter((d: Record<string, unknown>) => !d.isFreehand)
            .map((d: Record<string, unknown>) => {
            const baseDistance = {
              name: d.name,
              description: d.description || '',
              type: d.type,
              visible: d.visible,
              isCustom: d.isCustom || false,
              standardValue: d.standardValue,
              standardDeviation: d.standardDeviation
            }

            // Reconstruct pointNames for point_point distances
            const distancePointIds = d.pointIds as unknown[]
            if (
              d.type === 'point_point' &&
              distancePointIds &&
              Array.isArray(distancePointIds) &&
              distancePointIds.length === 2
            ) {
              const p1 = cephPoints.find(
                (p: Record<string, unknown>) => p.id === distancePointIds[0]
              )
              const p2 = cephPoints.find(
                (p: Record<string, unknown>) => p.id === distancePointIds[1]
              )
              if (p1 && p2) {
                return {
                  ...baseDistance,
                  pointNames: [p1.name as string, p2.name as string] as [string, string]
                }
              }
            }

            // Reconstruct point/line names for point_line distances
            if (d.type === 'point_line' && d.pointId && d.lineId) {
              const point = cephPoints.find(
                (p: Record<string, unknown>) => p.id === d.pointId
              )
              const line = cephLines.find(
                (l: Record<string, unknown>) => l.id === d.lineId
              )
              if (point && line) {
                return {
                  ...baseDistance,
                  pointName: point.name as string,
                  lineName: line.name as string
                }
              }
            }

            return baseDistance
          }) as Template['distances'],
          analysisStandards:
            (data.analysisStandards as Record<string, AnalysisStandard>) || {},
          measurementDescriptions:
            (data.measurementDescriptions as Record<string, MeasurementDescription>) ||
            {}
        }
      }

      if (!templateInfo || !templateInfo.name) {
        throw new Error('Invalid template data')
      }

      // Generate new ID and update creation date
      const newTemplate: Template = {
        ...templateInfo,
        id: generateId(),
        createdAt: new Date(),
        // Ensure analysisStandards is included
        analysisStandards: templateInfo.analysisStandards || {},
        // Ensure measurementDescriptions is included
        measurementDescriptions: templateInfo.measurementDescriptions || {}
      }

      const state = get()
      const updatedTemplates = [...state.templates, newTemplate]

      // Save to localStorage
      saveTemplatesToStorage(updatedTemplates)

      set({ templates: updatedTemplates })

      console.log('Template imported successfully:', newTemplate.name)

      // Automatically select the imported template
      get().setDefaultTemplate(newTemplate.id)
    } catch (error) {
      console.error('Error importing template:', error)
      throw new Error('Failed to import template. Please check the file format.')
    }
  },

  startFromScratch: () => {
    const state = get()
    if (!state.currentImage) {
      console.log('No current image - cannot start from scratch')
      return
    }

    console.log('Starting from scratch - clearing all template data...')

    // Clear all current template data in a single atomic operation
    set({
      points: [
        // Keep only IP1 and IP2 as they are permanent
        {
          id: generateId(),
          name: 'IP1',
          description:
            'Initial reference point for measurement standardization (PERMANENT)',
          type: 'reference',
          x: -1,
          y: -1,
          imageId: state.currentImage.id,
          visible: true
        },
        {
          id: generateId(),
          name: 'IP2',
          description:
            'Secondary reference point for angular and linear measurements (PERMANENT)',
          type: 'reference',
          x: -1,
          y: -1,
          imageId: state.currentImage.id,
          visible: true
        }
      ],
      lines: [],
      angles: [],
      distances: [],
      // Clear all UI state that might interfere with point placement
      selectedPointId: null,
      selectedLineId: null,
      selectedAngleId: null,
      selectedDistanceId: null,
      isPlacingPoint: false,
      isPlacingSequence: false,
      currentPlacementIndex: 0,
      // Clear template-related state
      defaultTemplateId: null,
      lastUsedTemplateId: null,
      standards: {},
      measurementDescriptions: {},
      measurementVisibility: {},
      // IP1/IP2 were just reset to unplaced — a scale derived from their old
      // positions is stale and would silently mis-scale every distance.
      referenceScale: null,
      // Reset any loading states
      isLoadingCephFile: false
    })

    // Clear localStorage template selection
    if (typeof window !== 'undefined') {
      localStorage.removeItem('lastUsedTemplateId')
    }

    // Trigger template change events to refresh dependent components
    setTimeout(() => {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('templateChanged'))
      }
    }, 100)

    console.log('✅ Started from scratch - empty template with only IP1 and IP2')
  }
})
