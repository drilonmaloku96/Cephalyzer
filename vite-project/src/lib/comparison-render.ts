/**
 * Shared canvas renderer for comparison mode.
 *
 * Draws two cephalometric tracings (anatomical SVG overlays + soft-tissue
 * curve) superimposed on one canvas. Superimposition constraints:
 *  - translation: each tracing anchored at its own S point
 *  - rotation: tracings rotated about S so a reference line (palatal plane
 *    Spa–Spp, or S–N) is parallel across files — head tilt differs between
 *    exposures, so translation alone misaligns the tracings
 *  - scale: common mm scale when both files carry a reference scale; otherwise
 *    normalised on S–N length so uncalibrated files still compare at size
 * The default view is fit and centered on the union of the tracings.
 *
 * Used by both the on-screen ComparisonAnatomicalCanvas (dark background,
 * dashed overlays) and the PDF export (white background, solid lines).
 */

export interface ComparisonRenderFile {
  points: Array<{ name: string; type?: string; x: number; y: number }>
  overlays?: {
    svgContent: string
    sPoint: { x: number; y: number } | null
  } | null
  /** Pixel dimensions of the source radiograph the points refer to */
  imageSize: { width: number; height: number }
  /** Pixels per mm from the file's reference scale, if calibrated */
  scaleFactor?: number | null
}

export interface ComparisonViewport {
  scale: number
  translateX: number
  translateY: number
}

export interface ComparisonRenderLayer {
  file: ComparisonRenderFile
  color: string
  visible: boolean
}

/**
 * Rotational alignment mode:
 *  - 'NL': palatal planes (Spa–Spp) rotated parallel (falls back to S–N when
 *    a file lacks Spa/Spp)
 *  - 'SN': S–N lines rotated onto each other (anterior cranial base)
 *  - 'S':  translation only (legacy behavior)
 */
export type ComparisonAlignment = 'NL' | 'SN' | 'S'

interface RenderOptions {
  width: number
  height: number
  layers: ComparisonRenderLayer[]
  viewport: ComparisonViewport
  /** Dashed anatomical overlays (screen) vs continuous (print) */
  dashed: boolean
  /** Rotational alignment of the tracings (default 'NL') */
  alignment?: ComparisonAlignment
  /** Desired on-screen stroke width in canvas px (default 2.5) */
  lineWidth?: number
  /** Fill color; omit to leave the canvas untouched underneath */
  background?: string
}

/** Per-layer placement, computed once per scene from all layers together. */
interface LayerTransform {
  /** canvas px per image px (includes mm/S–N normalisation and content fit) */
  contentScale: number
  /** rotation about the anchor point, radians */
  rotation: number
  /** shift (canvas px, pre-viewport) centering the content union — same for all layers */
  offset: { x: number; y: number }
}

export const IDENTITY_VIEWPORT: ComparisonViewport = { scale: 1, translateX: 0, translateY: 0 }

/** Extracts width/height from an SVG viewBox, if present. */
export function getViewBoxSize(svgContent: string): { width: number; height: number } | null {
  const match = svgContent.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/)
  if (!match) return null
  const width = parseFloat(match[1])
  const height = parseFloat(match[2])
  if (!(width > 0) || !(height > 0)) return null
  return { width, height }
}

const getPlacedSoftTissuePoints = (file: ComparisonRenderFile) =>
  file.points.filter(p => p.type === 'soft_tissue' && p.x >= 0 && p.y >= 0)

/** Whether a file contributes anything visible to the comparison canvas. */
export function fileHasRenderableContent(file: ComparisonRenderFile | null | undefined): boolean {
  if (!file) return false
  if (file.overlays?.svgContent) return true
  return getPlacedSoftTissuePoints(file).length > 2
}

const getPlacedPoint = (file: ComparisonRenderFile, name: string) =>
  file.points.find(p => p.name === name && p.x >= 0 && p.y >= 0) ?? null

/** The image-space point each tracing is aligned on (S point, else image center). */
const getAnchorPoint = (file: ComparisonRenderFile): { x: number; y: number } => {
  if (file.overlays?.sPoint) return file.overlays.sPoint
  const sPoint = getPlacedPoint(file, 'S')
  if (sPoint) return { x: sPoint.x, y: sPoint.y }
  return { x: file.imageSize.width / 2, y: file.imageSize.height / 2 }
}

const fitScale = (imageSize: { width: number; height: number }, width: number, height: number) =>
  Math.min(width / imageSize.width, height / imageSize.height)

/**
 * Content scale (canvas px per image px) for each layer. Each file is fit to
 * the canvas by its own dimensions; files are additionally normalised so 1 mm
 * renders at the same canvas size in all of them (using the smallest fit so
 * nothing overflows). Without a common mm calibration, S–N length is used as
 * the common measure instead — uncalibrated pixel dimensions are arbitrary,
 * so matching an anatomical distance beats not normalising at all.
 */
const computeContentScales = (
  layers: ComparisonRenderLayer[],
  width: number,
  height: number
): number[] => {
  const fits = layers.map(layer => fitScale(layer.file.imageSize, width, height))
  if (layers.length < 2) return fits

  const calibrated = layers
    .map((layer, i) => ({ scaleFactor: layer.file.scaleFactor, i }))
    .filter(entry => typeof entry.scaleFactor === 'number' && entry.scaleFactor! > 0)

  if (calibrated.length >= 2) {
    // canvas px per mm = contentScale (canvas px / image px) × scaleFactor (image px / mm)
    const targetPxPerMm = Math.min(...calibrated.map(({ scaleFactor, i }) => fits[i] * scaleFactor!))
    const scales = [...fits]
    calibrated.forEach(({ scaleFactor, i }) => {
      scales[i] = targetPxPerMm / scaleFactor!
    })
    return scales
  }

  // S–N fallback: image px per S–N length plays the role of the scale factor
  const snLengths = layers.map(layer => {
    const s = getPlacedPoint(layer.file, 'S')
    const n = getPlacedPoint(layer.file, 'N')
    return s && n ? Math.hypot(n.x - s.x, n.y - s.y) : 0
  })
  if (snLengths.some(len => !(len > 0))) return fits

  const targetPxPerSn = Math.min(...snLengths.map((len, i) => fits[i] * len))
  return snLengths.map(len => targetPxPerSn / len)
}

/** Direction (radians) of the alignment reference line, or null if unavailable. */
const getAlignmentAngle = (
  file: ComparisonRenderFile,
  pair: [string, string]
): number | null => {
  const from = getPlacedPoint(file, pair[0])
  const to = getPlacedPoint(file, pair[1])
  if (!from || !to || (from.x === to.x && from.y === to.y)) return null
  return Math.atan2(to.y - from.y, to.x - from.x)
}

// Head-positioning differences between exposures are small; a larger computed
// rotation means missing/misplaced landmarks or opposite facing directions,
// where rotating would make the superimposition worse rather than better.
const MAX_ALIGNMENT_ROTATION = Math.PI / 4

/**
 * Rotation (about each layer's anchor) aligning the reference line of every
 * layer parallel to the first layer that has it. The same landmark pair is
 * used for all layers so only like lines are compared: Spa–Spp when every
 * layer has both points, else S–N, else no rotation.
 */
const computeRotations = (
  layers: ComparisonRenderLayer[],
  alignment: ComparisonAlignment
): number[] => {
  const noRotation = layers.map(() => 0)
  if (alignment === 'S' || layers.length < 2) return noRotation

  const candidatePairs: Array<[string, string]> =
    alignment === 'NL' ? [['Spa', 'Spp'], ['S', 'N']] : [['S', 'N']]
  const pair = candidatePairs.find(candidate =>
    layers.every(layer => getAlignmentAngle(layer.file, candidate) !== null)
  )
  if (!pair) return noRotation

  const angles = layers.map(layer => getAlignmentAngle(layer.file, pair)!)
  return angles.map(angle => {
    let rotation = angles[0] - angle
    if (rotation > Math.PI) rotation -= 2 * Math.PI
    if (rotation <= -Math.PI) rotation += 2 * Math.PI
    return Math.abs(rotation) <= MAX_ALIGNMENT_ROTATION ? rotation : 0
  })
}

/**
 * Per-layer transforms plus a shared offset/fit that centers the union of the
 * placed landmark points (a close proxy for the drawn content) in the canvas.
 * Without this the view centers on S itself, leaving the tracings — which
 * extend antero-inferiorly from S — hanging off toward one corner.
 */
const computeLayerTransforms = (opts: RenderOptions): LayerTransform[] => {
  const { layers, width, height } = opts
  const contentScales = computeContentScales(layers, width, height)
  const rotations = computeRotations(layers, opts.alignment ?? 'NL')

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  layers.forEach((layer, i) => {
    if (!layer.visible || !fileHasRenderableContent(layer.file)) return
    const anchor = getAnchorPoint(layer.file)
    const cos = Math.cos(rotations[i])
    const sin = Math.sin(rotations[i])
    layer.file.points.forEach(p => {
      if (p.x < 0 || p.y < 0) return
      const dx = p.x - anchor.x
      const dy = p.y - anchor.y
      const x = contentScales[i] * (cos * dx - sin * dy)
      const y = contentScales[i] * (sin * dx + cos * dy)
      if (x < minX) minX = x
      if (x > maxX) maxX = x
      if (y < minY) minY = y
      if (y > maxY) maxY = y
    })
  })

  let offset = { x: 0, y: 0 }
  let fit = 1
  const bboxWidth = maxX - minX
  const bboxHeight = maxY - minY
  if (bboxWidth > 1 && bboxHeight > 1) {
    // 0.85 leaves margin for overlay curves that bulge past the landmark bbox
    fit = Math.min((width * 0.85) / bboxWidth, (height * 0.85) / bboxHeight)
    offset = { x: -fit * (minX + maxX) / 2, y: -fit * (minY + maxY) / 2 }
  }

  return layers.map((_, i) => ({
    contentScale: contentScales[i] * fit,
    rotation: rotations[i],
    offset
  }))
}

const applyLayerTransform = (
  ctx: CanvasRenderingContext2D,
  file: ComparisonRenderFile,
  transform: LayerTransform,
  width: number,
  height: number,
  viewport: ComparisonViewport
) => {
  const anchor = getAnchorPoint(file)

  // User pan/zoom around the canvas center (where the anchors are aligned)
  ctx.translate(width / 2 + viewport.translateX, height / 2 + viewport.translateY)
  ctx.scale(viewport.scale, viewport.scale)
  // Center the union of the tracings (shared shift, superimposition preserved)
  ctx.translate(transform.offset.x, transform.offset.y)
  ctx.scale(transform.contentScale, transform.contentScale)
  // Rotate about the anchor, then put the anchor at the (pre-offset) center
  ctx.rotate(transform.rotation)
  ctx.translate(-anchor.x, -anchor.y)
}

const renderOverlays = (
  ctx: CanvasRenderingContext2D,
  layer: ComparisonRenderLayer,
  transform: LayerTransform,
  opts: RenderOptions
) => {
  const svgContent = layer.file.overlays?.svgContent
  if (!svgContent) return

  let paths: NodeListOf<SVGPathElement>
  try {
    const svgDoc = new DOMParser().parseFromString(svgContent, 'image/svg+xml')
    paths = svgDoc.querySelectorAll('path')
  } catch (error) {
    console.error('Error parsing comparison overlay SVG:', error)
    return
  }

  ctx.save()
  applyLayerTransform(ctx, layer.file, transform, opts.width, opts.height, opts.viewport)

  // Stroke widths/dashes are specified in canvas px; divide by the full
  // transform scale so they stay constant regardless of zoom or image size
  const pixelScale = opts.viewport.scale * transform.contentScale
  const lineWidth = (opts.lineWidth ?? 2.5) / pixelScale

  ctx.strokeStyle = layer.color
  ctx.lineWidth = lineWidth
  ctx.setLineDash(opts.dashed ? [8 / pixelScale, 4 / pixelScale] : [])
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  paths.forEach(pathElement => {
    const pathData = pathElement.getAttribute('d')
    if (!pathData) return
    try {
      ctx.stroke(new Path2D(pathData))
    } catch (error) {
      console.error('Error rendering comparison overlay path:', error)
    }
  })

  ctx.restore()
}

const renderSoftTissue = (
  ctx: CanvasRenderingContext2D,
  layer: ComparisonRenderLayer,
  transform: LayerTransform,
  opts: RenderOptions
) => {
  // Same filtering and bezier construction as the main ImageCanvas
  const softTissuePoints = getPlacedSoftTissuePoints(layer.file)
  if (softTissuePoints.length <= 2) return

  ctx.save()
  applyLayerTransform(ctx, layer.file, transform, opts.width, opts.height, opts.viewport)

  const pixelScale = opts.viewport.scale * transform.contentScale
  ctx.strokeStyle = layer.color
  ctx.lineWidth = (opts.lineWidth ?? 2.5) / pixelScale
  ctx.setLineDash([])
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  ctx.beginPath()
  ctx.moveTo(softTissuePoints[0].x, softTissuePoints[0].y)
  for (let i = 1; i < softTissuePoints.length - 1; i++) {
    const current = softTissuePoints[i]
    const next = softTissuePoints[i + 1]
    ctx.quadraticCurveTo(current.x, current.y, (current.x + next.x) / 2, (current.y + next.y) / 2)
  }
  const last = softTissuePoints[softTissuePoints.length - 1]
  ctx.lineTo(last.x, last.y)
  ctx.stroke()

  ctx.restore()
}

export function renderComparisonScene(ctx: CanvasRenderingContext2D, opts: RenderOptions) {
  if (opts.background) {
    ctx.fillStyle = opts.background
    ctx.fillRect(0, 0, opts.width, opts.height)
  }

  const transforms = computeLayerTransforms(opts)

  opts.layers.forEach((layer, i) => {
    if (!layer.visible || !fileHasRenderableContent(layer.file)) return
    renderOverlays(ctx, layer, transforms[i], opts)
    renderSoftTissue(ctx, layer, transforms[i], opts)
  })
}

/**
 * Renders the comparison to an offscreen canvas and returns a PNG data URL.
 * Used by the PDF export (white background, continuous lines, default view).
 */
export function renderComparisonToDataUrl(
  layers: ComparisonRenderLayer[],
  width: number,
  height: number,
  alignment: ComparisonAlignment = 'NL'
): string | null {
  try {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) return null

    renderComparisonScene(ctx, {
      width,
      height,
      layers,
      viewport: IDENTITY_VIEWPORT,
      dashed: false,
      alignment,
      // Keep stroke weight visually similar across export resolutions
      lineWidth: Math.max(3, width / 400),
      background: '#ffffff'
    })

    return canvas.toDataURL('image/png', 1.0)
  } catch (error) {
    console.error('Error rendering comparison export image:', error)
    return null
  }
}
