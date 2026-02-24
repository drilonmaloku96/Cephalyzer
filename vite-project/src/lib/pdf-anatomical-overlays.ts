// Helper function to draw anatomical overlays on canvas for PDF export
// This replicates the exact same logic from AnatomicalOverlay.tsx but for canvas rendering
export function drawAnatomicalOverlaysOnCanvas(
  ctx: CanvasRenderingContext2D,
  points: any[],
  canvas: HTMLCanvasElement,
  currentImage: any,
  individualOverlayVisibility: any,
  imageToCanvas: (imageX: number, imageY: number) => { x: number; y: number }
) {
  // Helper function to get point coordinates in IMAGE space (not canvas space yet)
  const getPointInImageSpace = (name: string) => {
    const point = points.find(p => p.name === name && p.x >= 0 && p.y >= 0)
    if (!point) return null
    return { x: point.x, y: point.y }
  }

  // Helper function to transform SVG path coordinates to canvas coordinates
  const transformSVGPathToCanvas = (pathData: string, transformFunction: (x: number, y: number) => { x: number, y: number }) => {
    const coords = pathData.match(/(\d+\.?\d*),(\d+\.?\d*)/g)
    if (!coords) return pathData
    
    let transformedPath = pathData
    
    coords.forEach(coordPair => {
      const [xStr, yStr] = coordPair.split(',')
      const originalX = parseFloat(xStr)
      const originalY = parseFloat(yStr)
      
      const transformed = transformFunction(originalX, originalY)
      transformedPath = transformedPath.replace(coordPair, `${transformed.x.toFixed(3)},${transformed.y.toFixed(3)}`)
    })
    
    return transformedPath
  }

  // Helper function to draw SVG path on canvas
  const drawSVGPath = (pathData: string, strokeStyle: string, fillStyle: string, lineWidth: number, lineDash: number[] = []) => {
    const path = new Path2D(pathData)
    
    ctx.save()
    ctx.strokeStyle = strokeStyle
    ctx.fillStyle = fillStyle
    ctx.lineWidth = lineWidth
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.setLineDash(lineDash)
    
    if (fillStyle !== 'none') {
      ctx.fill(path)
    }
    ctx.stroke(path)
    
    ctx.restore()
  }

  // Nasal floor outline (exact same logic as AnatomicalOverlay.tsx)
  if (individualOverlayVisibility.nasalFloor) {
    const spp = getPointInImageSpace('Spp')
    const spa = getPointInImageSpace('Spa') 
    const a = getPointInImageSpace('A')

    if (spp && spa && a) {
      // SVG reference points from AnatomicalOverlay.tsx
      const svgSpp = {
        x: 335.33 * 1.65788 - 173.811,
        y: 263.947 * 1.65788 - 103.862
      }
      const svgSpa = {
        x: 335.33 * 1.65788 - 78.1544,
        y: 263.947 * 1.65788 - 111.687
      }
      const svgA = {
        x: 335.33 * 1.65788 - 88.0469,
        y: 263.947 * 1.65788 - 94.3011
      }

      const originalPathData = "M382.124,333.518C382.124,333.518 461.464,323.702 477.77,325.211C478.259,325.822 461.186,336.093 469.586,357.093C469.342,357.093 466.899,339.015 382.124,333.518Z"
      
      // Convert points to canvas coordinates
      const sppCanvas = imageToCanvas(spp.x, spp.y)
      const spaCanvas = imageToCanvas(spa.x, spa.y)
      const aCanvas = imageToCanvas(a.x, a.y)

      const transformCoordinate = (originalX: number, originalY: number) => {
        // Use three-point transformation (barycentric coordinates)
        const denominator = (svgSpp.x * (svgSpa.y - svgA.y) + svgSpa.x * (svgA.y - svgSpp.y) + svgA.x * (svgSpp.y - svgSpa.y))
        
        if (Math.abs(denominator) > 0.001) {
          const w1 = ((originalX * (svgSpa.y - svgA.y) + svgSpa.x * (svgA.y - originalY) + svgA.x * (originalY - svgSpa.y)) / denominator)
          const w2 = ((svgSpp.x * (originalY - svgA.y) + originalX * (svgA.y - svgSpp.y) + svgA.x * (svgSpp.y - originalY)) / denominator)
          const w3 = 1 - w1 - w2
          
          const imageX = w1 * spp.x + w2 * spa.x + w3 * a.x
          const imageY = w1 * spp.y + w2 * spa.y + w3 * a.y
          
          return imageToCanvas(imageX, imageY)
        } else {
          // Fallback to simple scaling
          const scaleX = (spaCanvas.x - sppCanvas.x) / (svgSpa.x - svgSpp.x)
          const scaleY = (spaCanvas.y - sppCanvas.y) / (svgSpa.y - svgSpp.y)
          
          // Validate scale values
          if (!isFinite(scaleX) || !isFinite(scaleY)) {
            console.warn('Invalid scale values in nasal floor overlay:', { scaleX, scaleY })
            return { x: 0, y: 0 }
          }
          
          const canvasX = sppCanvas.x + (originalX - svgSpp.x) * scaleX
          const canvasY = sppCanvas.y + (originalY - svgSpp.y) * scaleY
          
          return { x: canvasX, y: canvasY }
        }
      }

      const transformedPath = transformSVGPathToCanvas(originalPathData, transformCoordinate)
      drawSVGPath(transformedPath, 'rgba(59, 130, 246, 0.9)', 'rgba(59, 130, 246, 0.1)', 3, [4, 2])
    }
  }

  // Cranial base outline (exact same logic as AnatomicalOverlay.tsx)
  if (individualOverlayVisibility.cranialBase) {
    const s = getPointInImageSpace('S')
    const ba = getPointInImageSpace('Ba')

    if (s && ba) {
      // SVG reference points from AnatomicalOverlay.tsx
      const svgRefS = {
        x: 335.33 * 2.29502 - 374.019,
        y: 263.947 * 2.29502 - 317.357
      }
      const svgRefBa = {
        x: 335.33 * 2.29502 - 476.296, 
        y: 263.947 * 2.29502 - 138.234
      }

      const originalPathData = "M360.474,245.059L341.107,253.755C341.107,253.755 347.784,264.151 342.662,268.79C337.54,273.429 328.939,273.235 325.846,269.37C322.753,265.504 327.682,259.222 328.745,255.936C329.808,252.65 324.88,249.365 322.56,255.356C320.241,261.348 292.504,333.251 292.504,333.251C292.504,333.251 290.281,338.373 290.861,341.079C291.441,343.785 296.950,340.016 300.429,336.053C303.908,332.091 328.745,308.016 346.528,300C364.31,291.984 363.344,290.148 363.344,290.148"
      
      const sCanvas = imageToCanvas(s.x, s.y)
      const baCanvas = imageToCanvas(ba.x, ba.y)

      const transformCoordinate = (originalX: number, originalY: number) => {
        // Apply the original SVG transform
        const svgX = originalX * 2.29502 - 374.019
        const svgY = originalY * 2.29502 - 317.357
        
        // Calculate scale factors
        const svgRefDeltaX = svgRefBa.x - svgRefS.x
        const svgRefDeltaY = svgRefBa.y - svgRefS.y
        const cephRefDeltaX = baCanvas.x - sCanvas.x
        const cephRefDeltaY = baCanvas.y - sCanvas.y
        
        const scaleX = svgRefDeltaX !== 0 ? cephRefDeltaX / svgRefDeltaX : 1
        const scaleY = svgRefDeltaY !== 0 ? cephRefDeltaY / svgRefDeltaY : 1
        
        const relativeX = svgX - svgRefS.x
        const relativeY = svgY - svgRefS.y
        
        const canvasX = sCanvas.x + (relativeX * scaleX)
        const canvasY = sCanvas.y + (relativeY * scaleY)
        
        return { x: canvasX, y: canvasY }
      }

      const transformedPath = transformSVGPathToCanvas(originalPathData, transformCoordinate)
      drawSVGPath(transformedPath, 'rgba(59, 130, 246, 0.9)', 'none', 3, [6, 3])
    }
  }

  // Mandible outline (exact same logic as AnatomicalOverlay.tsx)
  if (individualOverlayVisibility.mandible) {
    const ar = getPointInImageSpace('Ar')
    const go = getPointInImageSpace('Go')
    const me = getPointInImageSpace('Me')
    const gn = getPointInImageSpace('Gn')
    const pog = getPointInImageSpace('Pog')
    const b = getPointInImageSpace('B')

    if (ar && go && me && pog) {
      // SVG reference points from AnatomicalOverlay.tsx
      const originalRef = { x: 335.33, y: 263.947 }
      
      const svgRefAr = {
        x: originalRef.x * 1.65788 - 239.852,
        y: originalRef.y * 1.65788 - 117.679
      }
      const svgRefGo = {
        x: originalRef.x * 1.65788 - 222.922,
        y: originalRef.y * 1.65788 - 46.1733
      }
      const svgRefMe = {
        x: originalRef.x * 1.65788 - 96.4814,
        y: originalRef.y * 1.65788 + 16.1462
      }
      const svgRefPog = {
        x: originalRef.x * 1.65788 - 82.9325,
        y: originalRef.y * 1.65788 - 1.92501
      }

      const originalPathData = "M345.297,323.011C345.297,323.011 332.216,322.141 331.071,311.025C329.927,299.91 327.802,289.612 319.629,292.881C311.456,296.15 311.129,304.487 316.196,322.631C321.264,340.775 323.389,344.208 323.716,363.66C324.043,383.112 334.831,397.66 354.446,404.362C374.062,411.064 442.389,451.439 457.264,453.074C469.467,454.415 472.759,441.343 473.548,436.605C473.696,435.624 473.744,434.63 473.691,433.639C473.521,430.576 472.676,422.541 469.033,414.66"
      
      const arCanvas = imageToCanvas(ar.x, ar.y)
      const goCanvas = imageToCanvas(go.x, go.y)
      const meCanvas = imageToCanvas(me.x, me.y)
      const pogCanvas = imageToCanvas(pog.x, pog.y)

      const transformCoordinate = (originalX: number, originalY: number) => {
        // Dual-triangle approach from AnatomicalOverlay.tsx
        
        // Upper triangle (Ar-Go-Pog) barycentric coordinates
        const upperDenom = (svgRefAr.x * (svgRefGo.y - svgRefPog.y) + svgRefGo.x * (svgRefPog.y - svgRefAr.y) + svgRefPog.x * (svgRefAr.y - svgRefGo.y))
        
        let upperW1 = 0, upperW2 = 0, upperW3 = 0
        if (Math.abs(upperDenom) > 0.001) {
          upperW1 = ((originalX * (svgRefGo.y - svgRefPog.y) + svgRefGo.x * (svgRefPog.y - originalY) + svgRefPog.x * (originalY - svgRefGo.y)) / upperDenom)
          upperW2 = ((svgRefAr.x * (originalY - svgRefPog.y) + originalX * (svgRefPog.y - svgRefAr.y) + svgRefPog.x * (svgRefAr.y - originalY)) / upperDenom)
          upperW3 = 1 - upperW1 - upperW2
        }
        
        // Lower triangle (Go-Me-Pog) barycentric coordinates
        const lowerDenom = (svgRefGo.x * (svgRefMe.y - svgRefPog.y) + svgRefMe.x * (svgRefPog.y - svgRefGo.y) + svgRefPog.x * (svgRefGo.y - svgRefMe.y))
        
        let lowerW1 = 0, lowerW2 = 0, lowerW3 = 0
        if (Math.abs(lowerDenom) > 0.001) {
          lowerW1 = ((originalX * (svgRefMe.y - svgRefPog.y) + svgRefMe.x * (svgRefPog.y - originalY) + svgRefPog.x * (originalY - svgRefMe.y)) / lowerDenom)
          lowerW2 = ((svgRefGo.x * (originalY - svgRefPog.y) + originalX * (svgRefPog.y - svgRefGo.y) + svgRefPog.x * (svgRefGo.y - originalY)) / lowerDenom)
          lowerW3 = 1 - lowerW1 - lowerW2
        }
        
        const upperContains = upperW1 >= -0.1 && upperW1 <= 1.1 && upperW2 >= -0.1 && upperW2 <= 1.1 && upperW3 >= -0.1 && upperW3 <= 1.1
        const lowerContains = lowerW1 >= -0.1 && lowerW1 <= 1.1 && lowerW2 >= -0.1 && lowerW2 <= 1.1 && lowerW3 >= -0.1 && lowerW3 <= 1.1
        
        let canvasX, canvasY
        
        if (upperContains && !lowerContains) {
          canvasX = upperW1 * arCanvas.x + upperW2 * goCanvas.x + upperW3 * pogCanvas.x
          canvasY = upperW1 * arCanvas.y + upperW2 * goCanvas.y + upperW3 * pogCanvas.y
        } else if (lowerContains && !upperContains) {
          canvasX = lowerW1 * goCanvas.x + lowerW2 * meCanvas.x + lowerW3 * pogCanvas.x
          canvasY = lowerW1 * goCanvas.y + lowerW2 * meCanvas.y + lowerW3 * pogCanvas.y
        } else {
          // Distance-based selection
          const distToUpperCenter = Math.sqrt(Math.pow(originalX - (svgRefAr.x + svgRefGo.x + svgRefPog.x)/3, 2) + Math.pow(originalY - (svgRefAr.y + svgRefGo.y + svgRefPog.y)/3, 2))
          const distToLowerCenter = Math.sqrt(Math.pow(originalX - (svgRefGo.x + svgRefMe.x + svgRefPog.x)/3, 2) + Math.pow(originalY - (svgRefGo.y + svgRefMe.y + svgRefPog.y)/3, 2))
          
          if (distToUpperCenter < distToLowerCenter) {
            canvasX = upperW1 * arCanvas.x + upperW2 * goCanvas.x + upperW3 * pogCanvas.x
            canvasY = upperW1 * arCanvas.y + upperW2 * goCanvas.y + upperW3 * pogCanvas.y
          } else {
            canvasX = lowerW1 * goCanvas.x + lowerW2 * meCanvas.x + lowerW3 * pogCanvas.x
            canvasY = lowerW1 * goCanvas.y + lowerW2 * meCanvas.y + lowerW3 * pogCanvas.y
          }
        }
        
        return { x: canvasX, y: canvasY }
      }

      let transformedPath = transformSVGPathToCanvas(originalPathData, transformCoordinate)
      
      // Add extension to B point if it exists
      if (b) {
        const bCanvas = imageToCanvas(b.x, b.y)
        transformedPath += ` L ${bCanvas.x} ${bCanvas.y}`
      }
      
      drawSVGPath(transformedPath, 'rgba(59, 130, 246, 0.9)', 'none', 3, [8, 4])
    }
  }

  // Molar outline with reference scale-based scaling (exact same logic as AnatomicalOverlay.tsx)
  if (individualOverlayVisibility.molars) {
    const lmCusp = getPointInImageSpace('LM Cusp')
    
    if (lmCusp) {
      // Get reference scale for proper sizing
      const state = (globalThis as any).cephalometricStore?.getState?.() || {}
      const referenceScale = state.referenceScale
      
      if (referenceScale && referenceScale.pixelsPerMm) {
        // Calculate scale factor: 16mm tooth height in pixels
        const toothHeightInPixels = 16 * referenceScale.pixelsPerMm
        
        // Base molar path from AnatomicalOverlay.tsx (single tooth outline)
        const molarPathData = "M445.5,381C446.5,379.5 447.5,377 449,374.5C450.5,372 452,369 453.5,366.5C454.5,364.5 455.5,362 456.5,360C457.2,358.5 458,357 459,355.5C460,354 461,352.5 462,351C463,349.5 464,348 465,346.5C466,345 467,343.5 468,342C468.8,340.8 469.5,339.5 470.2,338.2C470.9,336.9 471.5,335.5 472,334C472.5,332.5 473,331 473.5,329.5C474,328 474.5,326.5 475,325C475.3,324 475.5,323 475.7,322C475.9,321 476,320 476,319C476,318 475.9,317 475.7,316C475.5,315 475.2,314 474.8,313C474.4,312 473.9,311 473.3,310.2C472.7,309.4 472,308.7 471.2,308.1C470.4,307.5 469.5,307 468.5,306.6C467.5,306.2 466.4,305.9 465.3,305.7C464.2,305.5 463,305.4 461.8,305.4C460.6,305.4 459.4,305.5 458.2,305.7L445.5,381Z"
        
        // Base dimensions of the SVG molar (approximate bounding box)
        const baseMolarHeight = 76  // Approximate height of the molar in SVG units
        
        // Calculate scale factor to make the molar 16mm tall
        const scaleFactor = toothHeightInPixels / baseMolarHeight
        
        const lmCuspCanvas = imageToCanvas(lmCusp.x, lmCusp.y)
        
        const transformCoordinate = (originalX: number, originalY: number) => {
          // Center the molar on the LM Cusp point
          const centerX = 460  // Approximate center X of the molar path
          const centerY = 343  // Approximate center Y of the molar path
          
          // Scale and translate to position at LM Cusp
          const scaledX = (originalX - centerX) * scaleFactor
          const scaledY = (originalY - centerY) * scaleFactor
          
          const canvasX = lmCuspCanvas.x + scaledX
          const canvasY = lmCuspCanvas.y + scaledY
          
          return { x: canvasX, y: canvasY }
        }
        
        const transformedPath = transformSVGPathToCanvas(molarPathData, transformCoordinate)
        drawSVGPath(transformedPath, 'rgba(59, 130, 246, 0.9)', 'rgba(59, 130, 246, 0.1)', 3)
      }
    }
  }

  // Upper incisor outline (exact same logic as AnatomicalOverlay.tsx)
  if (individualOverlayVisibility.upperIncisor) {
    const okAp1Point = getPointInImageSpace('OK Ap1')
    const okIs1Point = getPointInImageSpace('OK IS1')
    
    if (okAp1Point && okIs1Point) {
      // SVG reference points from AnatomicalOverlay.tsx
      const svgRefOkAp1X = 335.33 * 1.298 + 19.7796
      const svgRefOkAp1Y = 263.947 * 1.298 - 4.61578
      const svgRefOkAp1 = {
        x: svgRefOkAp1X * 1.14077 - 63.7009,
        y: svgRefOkAp1Y * 1.14077 - 59.2097
      }
      
      const svgRefOkIs1X = 335.33 * 1.298 + 41.811
      const svgRefOkIs1Y = 263.947 * 1.298 + 38.4635
      const svgRefOkIs1 = {
        x: svgRefOkIs1X * 1.14077 - 63.7009,
        y: svgRefOkIs1Y * 1.14077 - 59.2097
      }
      
      const incisorPathData = "M477.14,380.487C479.353,379.836 478.702,370.853 470.11,358.356C461.518,345.859 458.654,341.042 456.05,338.308C454.091,336.25 455.444,344.625 456.233,348.894C456.508,350.374 457.072,351.786 457.892,353.049C459.892,356.141 463.704,362.579 463.991,367.078C464.382,373.197 469.57,372.127 474.015,378.664C476.228,381.919 474.926,381.138 477.14,380.487Z"
      
      const okAp1Canvas = imageToCanvas(okAp1Point.x, okAp1Point.y)
      const okIs1Canvas = imageToCanvas(okIs1Point.x, okIs1Point.y)

      const transformCoordinate = (originalX: number, originalY: number) => {
        // Apply main SVG transform
        const svgX = 1.14077 * originalX - 63.7009
        const svgY = 1.14077 * originalY - 59.2097
        
        // Two-point transformation
        const svgRefDeltaX = svgRefOkIs1.x - svgRefOkAp1.x
        const svgRefDeltaY = svgRefOkIs1.y - svgRefOkAp1.y
        const cephRefDeltaX = okIs1Canvas.x - okAp1Canvas.x
        const cephRefDeltaY = okIs1Canvas.y - okAp1Canvas.y
        
        const scaleX = svgRefDeltaX !== 0 ? cephRefDeltaX / svgRefDeltaX : 1
        const scaleY = svgRefDeltaY !== 0 ? cephRefDeltaY / svgRefDeltaY : 1
        
        const relativeX = (svgX - svgRefOkAp1.x) * scaleX
        const relativeY = (svgY - svgRefOkAp1.y) * scaleY
        
        const canvasX = okAp1Canvas.x + relativeX
        const canvasY = okAp1Canvas.y + relativeY
        
        return { x: canvasX, y: canvasY }
      }
      
      const transformedPath = transformSVGPathToCanvas(incisorPathData, transformCoordinate)
      drawSVGPath(transformedPath, 'rgba(59, 130, 246, 0.9)', 'rgba(59, 130, 246, 0.1)', 3)
    }
  }

  // Lower incisor outline (exact same logic as AnatomicalOverlay.tsx)
  if (individualOverlayVisibility.lowerIncisor) {
    const ukIs1Point = getPointInImageSpace('UK IS1')
    const ukAp1Point = getPointInImageSpace('UK AP1')
    
    if (ukIs1Point && ukAp1Point) {
      // SVG reference points from AnatomicalOverlay.tsx
      const svgRefUkIs1X = 335.33 * 1.298 + 41.8313
      const svgRefUkIs1Y = 263.947 * 1.298 + 37.5341
      const svgRefUkIs1 = {
        x: svgRefUkIs1X * 1.14077 - 63.7009,
        y: svgRefUkIs1Y * 1.14077 - 59.2097
      }
      
      const svgRefUkAp1X = 335.33 * 1.298 + 25.5476
      const svgRefUkAp1Y = 263.947 * 1.298 + 75.4642
      const svgRefUkAp1 = {
        x: svgRefUkAp1X * 1.14077 - 63.7009,
        y: svgRefUkAp1Y * 1.14077 - 59.2097
      }
      
      const incisorPathData = "M477.104,380.783C477.124,380.501 476.975,380.233 476.725,380.102C476.474,379.971 476.17,380 475.949,380.177C474.255,381.521 471.31,384.05 470.11,386.329C469.092,388.264 467.78,390.408 466.871,391.847C466.157,392.979 465.639,394.222 465.339,395.526C464.283,400.085 461.745,411.104 460.927,414.658C460.762,415.376 460.904,416.13 461.318,416.738C461.319,416.739 461.319,416.739 461.319,416.739C461.474,416.966 461.725,417.109 462,417.125C462.274,417.14 462.541,417.028 462.721,416.82C462.861,416.659 463.009,416.488 463.156,416.318C463.86,415.506 464.414,414.577 464.793,413.572C465.371,412.044 466.246,409.726 466.757,408.375C467.024,407.666 467.359,406.983 467.757,406.338C469.146,404.118 471.959,399.575 472.855,396.062C473.08,395.033 473.441,394.039 473.93,393.106C474.316,392.18 474.926,391.014 475.455,390.004C476.215,388.552 476.667,386.958 476.783,385.323C476.887,383.858 477.015,382.049 477.104,380.783Z"
      
      const ukIs1Canvas = imageToCanvas(ukIs1Point.x, ukIs1Point.y)
      const ukAp1Canvas = imageToCanvas(ukAp1Point.x, ukAp1Point.y)

      const transformCoordinate = (originalX: number, originalY: number) => {
        // Apply main SVG transform
        const svgX = 1.14077 * originalX - 63.7009
        const svgY = 1.14077 * originalY - 59.2097
        
        // Two-point transformation
        const svgRefDeltaX = svgRefUkAp1.x - svgRefUkIs1.x
        const svgRefDeltaY = svgRefUkAp1.y - svgRefUkIs1.y
        const cephRefDeltaX = ukAp1Canvas.x - ukIs1Canvas.x
        const cephRefDeltaY = ukAp1Canvas.y - ukIs1Canvas.y
        
        const scaleX = svgRefDeltaX !== 0 ? cephRefDeltaX / svgRefDeltaX : 1
        const scaleY = svgRefDeltaY !== 0 ? cephRefDeltaY / svgRefDeltaY : 1
        
        const relativeX = (svgX - svgRefUkIs1.x) * scaleX
        const relativeY = (svgY - svgRefUkIs1.y) * scaleY
        
        const canvasX = ukIs1Canvas.x + relativeX
        const canvasY = ukIs1Canvas.y + relativeY
        
        return { x: canvasX, y: canvasY }
      }
      
      const transformedPath = transformSVGPathToCanvas(incisorPathData, transformCoordinate)
      drawSVGPath(transformedPath, 'rgba(59, 130, 246, 0.9)', 'rgba(59, 130, 246, 0.1)', 3)
    }
  }
}