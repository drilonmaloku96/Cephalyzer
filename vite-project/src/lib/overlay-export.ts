import { useCephalometricStore } from '@/stores/cephalometric'

export interface AnatomicalOverlaysExport {
  svgContent: string
  sPoint: { x: number; y: number } | null
}

/**
 * Exports all currently visible anatomical overlays as a single SVG
 * with the S point preserved as a reference for comparison mode alignment
 */
export async function exportAnatomicalOverlaysAsSVG(): Promise<AnatomicalOverlaysExport | null> {
  const state = useCephalometricStore.getState()
  const { 
    anatomicalOverlayVisible, 
    individualOverlayVisibility, 
    getPointsForCurrentImage, 
    currentImage 
  } = state

  // Check if we have an image
  if (!currentImage) {
    console.log('No image available for export')
    return null
  }

  const points = getPointsForCurrentImage()

  console.log('Export conditions:', {
    anatomicalOverlayVisible,
    individualOverlayVisibility,
    pointsCount: points.length,
    imageAvailable: !!currentImage
  })
  
  // Find the S point for reference alignment
  const sPoint = points.find(p => p.name === 'S' && p.x >= 0 && p.y >= 0)
  const sPointData = sPoint ? { x: sPoint.x, y: sPoint.y } : null

  console.log('Exporting anatomical overlays with S point:', sPointData)

  // Create SVG content combining all visible overlays
  let svgContent = ''

  // Helper function to check if required points exist for each overlay
  const hasRequiredPoints = (pointNames: string[]) => {
    return pointNames.every(name => 
      points.find(p => p.name === name && p.x >= 0 && p.y >= 0)
    )
  }

  // Export each overlay if visible and has required points
  if (individualOverlayVisibility.nasalFloor && hasRequiredPoints(['Spp', 'Spa', 'A'])) {
    console.log('Exporting nasal floor overlay')
    svgContent += exportNasalFloorOverlay(points)
  }

  if (individualOverlayVisibility.cranialBase && hasRequiredPoints(['S', 'Ba'])) {
    console.log('Exporting cranial base overlay')
    svgContent += exportCranialBaseOverlay(points)
  }

  if (individualOverlayVisibility.mandible && hasRequiredPoints(['Ar', 'Go', 'Me', 'Pog'])) {
    console.log('Exporting mandible overlay')
    svgContent += exportMandibleOverlay(points)
  }


  if (individualOverlayVisibility.upperIncisor && hasRequiredPoints(['OK Ap1', 'OK IS1'])) {
    console.log('Exporting upper incisor overlay')
    svgContent += exportUpperIncisorOverlay(points)
  }

  if (individualOverlayVisibility.lowerIncisor && hasRequiredPoints(['UK IS1', 'UK AP1'])) {
    console.log('Exporting lower incisor overlay')  
    svgContent += exportLowerIncisorOverlay(points)
  }

  // Also try to export overlays even if they're not "visible" in the UI
  // This ensures that any placed points get exported as overlays
  if (!anatomicalOverlayVisible) {
    console.log('Overlays not visible in UI, but checking for points to export anyway...')
    
    if (hasRequiredPoints(['Spp', 'Spa', 'A'])) {
      console.log('Found nasal floor points, exporting overlay')
      svgContent += exportNasalFloorOverlay(points)
    }
    
    if (hasRequiredPoints(['S', 'Ba'])) {
      console.log('Found cranial base points, exporting overlay')
      svgContent += exportCranialBaseOverlay(points)
    }
    
    if (hasRequiredPoints(['Ar', 'Go', 'Me', 'Pog'])) {
      console.log('Found mandible points, exporting overlay')
      svgContent += exportMandibleOverlay(points)
    }
    
    
    if (hasRequiredPoints(['OK Ap1', 'OK IS1'])) {
      console.log('Found upper incisor points, exporting overlay')
      svgContent += exportUpperIncisorOverlay(points)
    }
    
    if (hasRequiredPoints(['UK IS1', 'UK AP1'])) {
      console.log('Found lower incisor points, exporting overlay')
      svgContent += exportLowerIncisorOverlay(points)
    }
  }

  // If no overlays were generated, return null
  if (!svgContent.trim()) {
    console.log('No overlay content generated')
    return null
  }

  // Wrap in SVG container with proper dimensions based on current image
  const fullSvgContent = `
    <svg width="${currentImage.width}" height="${currentImage.height}" viewBox="0 0 ${currentImage.width} ${currentImage.height}" xmlns="http://www.w3.org/2000/svg">
      <g id="anatomical-overlays">
        ${svgContent}
      </g>
    </svg>
  `.trim()

  console.log('Generated SVG overlay export with', svgContent.split('<path').length - 1, 'paths')

  return {
    svgContent: fullSvgContent,
    sPoint: sPointData
  }
}

// Individual overlay export functions using image coordinates (not canvas coordinates)

function exportNasalFloorOverlay(points: any[]): string {
  const spp = points.find(p => p.name === 'Spp')
  const spa = points.find(p => p.name === 'Spa')  
  const a = points.find(p => p.name === 'A')

  if (!spp || !spa || !a) return ''

  // SVG reference points from the original SVG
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

  const transformedPath = transformPathWithThreePoints(
    originalPathData, 
    svgSpp, svgSpa, svgA,
    spp, spa, a
  )

  return `<path d="${transformedPath}" fill="rgba(59, 130, 246, 0.1)" stroke="rgba(59, 130, 246, 0.9)" stroke-width="3" stroke-dasharray="4,2" opacity="0.9" stroke-linecap="round" stroke-linejoin="round" />\n`
}

function exportCranialBaseOverlay(points: any[]): string {
  const s = points.find(p => p.name === 'S')
  const ba = points.find(p => p.name === 'Ba')

  if (!s || !ba) return ''

  // SVG reference points
  const svgRefS = {
    x: 335.33 * 2.29502 - 374.019,
    y: 263.947 * 2.29502 - 317.357
  }
  const svgRefBa = {
    x: 335.33 * 2.29502 - 476.296, 
    y: 263.947 * 2.29502 - 138.234
  }

  const originalPathData = "M360.474,245.059L341.107,253.755C341.107,253.755 347.784,264.151 342.662,268.79C337.54,273.429 328.939,273.235 325.846,269.37C322.753,265.504 327.682,259.222 328.745,255.936C329.808,252.65 324.88,249.365 322.56,255.356C320.241,261.348 292.504,333.251 292.504,333.251C292.504,333.251 290.281,338.373 290.861,341.079C291.441,343.785 296.950,340.016 300.429,336.053C303.908,332.091 328.745,308.016 346.528,300C364.31,291.984 363.344,290.148 363.344,290.148"

  const transformedPath = transformPathWithTwoPoints(
    originalPathData,
    svgRefS, svgRefBa,
    s, ba
  )

  return `<path d="${transformedPath}" fill="none" stroke="rgba(59, 130, 246, 0.9)" stroke-width="3" stroke-dasharray="6,3" opacity="0.9" stroke-linecap="round" stroke-linejoin="round" />\n`
}

function exportMandibleOverlay(points: any[]): string {
  const ar = points.find(p => p.name === 'Ar')
  const go = points.find(p => p.name === 'Go') 
  const me = points.find(p => p.name === 'Me')
  const gn = points.find(p => p.name === 'Gn')
  const pog = points.find(p => p.name === 'Pog')
  const b = points.find(p => p.name === 'B')

  if (!ar || !go || !me || !pog) return ''

  // SVG reference points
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

  let transformedPath = transformPathWithMultipleTriangles(
    originalPathData,
    svgRefAr, svgRefGo, svgRefMe, svgRefPog,
    ar, go, me, pog
  )

  // Add B point extension if available
  if (b && b.x >= 0 && b.y >= 0) {
    transformedPath += ` L ${b.x} ${b.y}`
  }

  return `<path d="${transformedPath}" fill="none" stroke="rgba(59, 130, 246, 0.9)" stroke-width="3" stroke-dasharray="8,4" opacity="0.9" stroke-linecap="round" stroke-linejoin="round" />\n`
}

function exportUpperIncisorOverlay(points: any[]): string {
  const okAp1Point = points.find(p => p.name === 'OK Ap1')
  const okIs1Point = points.find(p => p.name === 'OK IS1')

  if (!okAp1Point || !okIs1Point) return ''

  // SVG reference points with main group transform applied
  let svgRefOkAp1X = 335.33 * 1.298 + 19.7796
  let svgRefOkAp1Y = 263.947 * 1.298 - 4.61578
  const svgRefOkAp1 = {
    x: svgRefOkAp1X * 1.14077 - 63.7009,
    y: svgRefOkAp1Y * 1.14077 - 59.2097
  }

  let svgRefOkIs1X = 335.33 * 1.298 + 41.811
  let svgRefOkIs1Y = 263.947 * 1.298 + 38.4635
  const svgRefOkIs1 = {
    x: svgRefOkIs1X * 1.14077 - 63.7009,
    y: svgRefOkIs1Y * 1.14077 - 59.2097
  }

  const incisorPathData = "M477.14,380.487C479.353,379.836 478.702,370.853 470.11,358.356C461.518,345.859 458.654,341.042 456.05,338.308C454.091,336.25 455.444,344.625 456.233,348.894C456.508,350.374 457.072,351.786 457.892,353.049C459.892,356.141 463.704,362.579 463.991,367.078C464.382,373.197 469.57,372.127 474.015,378.664C476.228,381.919 474.926,381.138 477.14,380.487Z"

  const transformedPath = transformPathWithMainGroupTransform(
    incisorPathData,
    { a: 1.14077, b: 0, c: 0, d: 1.14077, e: -63.7009, f: -59.2097 },
    svgRefOkAp1, svgRefOkIs1,
    okAp1Point, okIs1Point
  )

  return `<path d="${transformedPath}" fill="rgba(59, 130, 246, 0.1)" stroke="rgba(59, 130, 246, 0.9)" stroke-width="3" opacity="0.9" />\n`
}

function exportLowerIncisorOverlay(points: any[]): string {
  const ukIs1Point = points.find(p => p.name === 'UK IS1')
  const ukAp1Point = points.find(p => p.name === 'UK AP1')

  if (!ukIs1Point || !ukAp1Point) return ''

  // SVG reference points with main group transform applied
  let svgRefUkIs1X = 335.33 * 1.298 + 41.8313
  let svgRefUkIs1Y = 263.947 * 1.298 + 37.5341
  const svgRefUkIs1 = {
    x: svgRefUkIs1X * 1.14077 - 63.7009,
    y: svgRefUkIs1Y * 1.14077 - 59.2097
  }

  let svgRefUkAp1X = 335.33 * 1.298 + 25.5476
  let svgRefUkAp1Y = 263.947 * 1.298 + 75.4642
  const svgRefUkAp1 = {
    x: svgRefUkAp1X * 1.14077 - 63.7009,
    y: svgRefUkAp1Y * 1.14077 - 59.2097
  }

  const incisorPathData = "M477.104,380.783C477.124,380.501 476.975,380.233 476.725,380.102C476.474,379.971 476.17,380 475.949,380.177C474.255,381.521 471.31,384.05 470.11,386.329C469.092,388.264 467.78,390.408 466.871,391.847C466.157,392.979 465.639,394.222 465.339,395.526C464.283,400.085 461.745,411.104 460.927,414.658C460.762,415.376 460.904,416.13 461.318,416.738C461.319,416.739 461.319,416.739 461.319,416.739C461.474,416.966 461.725,417.109 462,417.125C462.274,417.14 462.541,417.028 462.721,416.82C462.861,416.659 463.009,416.488 463.156,416.318C463.86,415.506 464.414,414.577 464.793,413.572C465.371,412.044 466.246,409.726 466.757,408.375C467.024,407.666 467.359,406.983 467.757,406.338C469.146,404.118 471.959,399.575 472.855,396.062C473.08,395.033 473.441,394.039 473.93,393.106C474.316,392.18 474.926,391.014 475.455,390.004C476.215,388.552 476.667,386.958 476.783,385.323C476.887,383.858 477.015,382.049 477.104,380.783Z"

  const transformedPath = transformPathWithMainGroupTransform(
    incisorPathData,
    { a: 1.14077, b: 0, c: 0, d: 1.14077, e: -63.7009, f: -59.2097 },
    svgRefUkIs1, svgRefUkAp1,
    ukIs1Point, ukAp1Point
  )

  return `<path d="${transformedPath}" fill="rgba(59, 130, 246, 0.1)" stroke="rgba(59, 130, 246, 0.9)" stroke-width="3" opacity="0.9" />\n`
}

// Helper transformation functions

function transformPathWithThreePoints(
  pathData: string,
  svgP1: { x: number; y: number },
  svgP2: { x: number; y: number },
  svgP3: { x: number; y: number },
  cephP1: { x: number; y: number },
  cephP2: { x: number; y: number },
  cephP3: { x: number; y: number }
): string {
  const coords = pathData.match(/(\d+\.?\d*),(\d+\.?\d*)/g)
  if (!coords) return pathData

  let transformedPath = pathData

  coords.forEach(coordPair => {
    const [xStr, yStr] = coordPair.split(',')
    const originalX = parseFloat(xStr)
    const originalY = parseFloat(yStr)

    // Barycentric coordinate transformation
    const denominator = (svgP1.x * (svgP2.y - svgP3.y) + svgP2.x * (svgP3.y - svgP1.y) + svgP3.x * (svgP1.y - svgP2.y))

    if (Math.abs(denominator) > 0.001) {
      const w1 = ((originalX * (svgP2.y - svgP3.y) + svgP2.x * (svgP3.y - originalY) + svgP3.x * (originalY - svgP2.y)) / denominator)
      const w2 = ((svgP1.x * (originalY - svgP3.y) + originalX * (svgP3.y - svgP1.y) + svgP3.x * (svgP1.y - originalY)) / denominator)
      const w3 = 1 - w1 - w2

      const newX = w1 * cephP1.x + w2 * cephP2.x + w3 * cephP3.x
      const newY = w1 * cephP1.y + w2 * cephP2.y + w3 * cephP3.y

      transformedPath = transformedPath.replace(coordPair, `${newX.toFixed(3)},${newY.toFixed(3)}`)
    }
  })

  return transformedPath
}

function transformPathWithTwoPoints(
  pathData: string,
  svgP1: { x: number; y: number },
  svgP2: { x: number; y: number },
  cephP1: { x: number; y: number },
  cephP2: { x: number; y: number }
): string {
  const coords = pathData.match(/(\d+\.?\d*),(\d+\.?\d*)/g)
  if (!coords) return pathData

  let transformedPath = pathData

  coords.forEach(coordPair => {
    const [xStr, yStr] = coordPair.split(',')
    const originalX = parseFloat(xStr)
    const originalY = parseFloat(yStr)

    // Apply SVG transform
    const svgX = originalX * 2.29502 - 374.019
    const svgY = originalY * 2.29502 - 317.357

    // Calculate scale factors
    const svgRefDeltaX = svgP2.x - svgP1.x
    const svgRefDeltaY = svgP2.y - svgP1.y
    const cephRefDeltaX = cephP2.x - cephP1.x
    const cephRefDeltaY = cephP2.y - cephP1.y

    const scaleX = svgRefDeltaX !== 0 ? cephRefDeltaX / svgRefDeltaX : 1
    const scaleY = svgRefDeltaY !== 0 ? cephRefDeltaY / svgRefDeltaY : 1

    const relativeX = svgX - svgP1.x
    const relativeY = svgY - svgP1.y

    const newX = cephP1.x + (relativeX * scaleX)
    const newY = cephP1.y + (relativeY * scaleY)

    transformedPath = transformedPath.replace(coordPair, `${newX.toFixed(3)},${newY.toFixed(3)}`)
  })

  return transformedPath
}

function transformPathWithMultipleTriangles(
  pathData: string,
  svgAr: { x: number; y: number },
  svgGo: { x: number; y: number },
  svgMe: { x: number; y: number },
  svgPog: { x: number; y: number },
  cephAr: { x: number; y: number },
  cephGo: { x: number; y: number },
  cephMe: { x: number; y: number },
  cephPog: { x: number; y: number }
): string {
  const coords = pathData.match(/(\d+\.?\d*),(\d+\.?\d*)/g)
  if (!coords) return pathData

  let transformedPath = pathData

  coords.forEach(coordPair => {
    const [xStr, yStr] = coordPair.split(',')
    const originalX = parseFloat(xStr)
    const originalY = parseFloat(yStr)

    // Use dual-triangle approach similar to the original implementation
    // Upper triangle (Ar-Go-Pog) and lower triangle (Go-Me-Pog)
    
    const upperDenom = (svgAr.x * (svgGo.y - svgPog.y) + svgGo.x * (svgPog.y - svgAr.y) + svgPog.x * (svgAr.y - svgGo.y))
    
    let upperW1 = 0, upperW2 = 0, upperW3 = 0
    if (Math.abs(upperDenom) > 0.001) {
      upperW1 = ((originalX * (svgGo.y - svgPog.y) + svgGo.x * (svgPog.y - originalY) + svgPog.x * (originalY - svgGo.y)) / upperDenom)
      upperW2 = ((svgAr.x * (originalY - svgPog.y) + originalX * (svgPog.y - svgAr.y) + svgPog.x * (svgAr.y - originalY)) / upperDenom)
      upperW3 = 1 - upperW1 - upperW2
    }
    
    const lowerDenom = (svgGo.x * (svgMe.y - svgPog.y) + svgMe.x * (svgPog.y - svgGo.y) + svgPog.x * (svgGo.y - svgMe.y))
    
    let lowerW1 = 0, lowerW2 = 0, lowerW3 = 0
    if (Math.abs(lowerDenom) > 0.001) {
      lowerW1 = ((originalX * (svgMe.y - svgPog.y) + svgMe.x * (svgPog.y - originalY) + svgPog.x * (originalY - svgMe.y)) / lowerDenom)
      lowerW2 = ((svgGo.x * (originalY - svgPog.y) + originalX * (svgPog.y - svgGo.y) + svgPog.x * (svgGo.y - originalY)) / lowerDenom)
      lowerW3 = 1 - lowerW1 - lowerW2
    }
    
    const upperContains = upperW1 >= -0.1 && upperW1 <= 1.1 && upperW2 >= -0.1 && upperW2 <= 1.1 && upperW3 >= -0.1 && upperW3 <= 1.1
    const lowerContains = lowerW1 >= -0.1 && lowerW1 <= 1.1 && lowerW2 >= -0.1 && lowerW2 <= 1.1 && lowerW3 >= -0.1 && lowerW3 <= 1.1
    
    let newX, newY
    
    if (upperContains && !lowerContains) {
      newX = upperW1 * cephAr.x + upperW2 * cephGo.x + upperW3 * cephPog.x
      newY = upperW1 * cephAr.y + upperW2 * cephGo.y + upperW3 * cephPog.y
    } else if (lowerContains && !upperContains) {
      newX = lowerW1 * cephGo.x + lowerW2 * cephMe.x + lowerW3 * cephPog.x
      newY = lowerW1 * cephGo.y + lowerW2 * cephMe.y + lowerW3 * cephPog.y
    } else {
      // Use distance-based selection
      const distToUpperCenter = Math.sqrt(Math.pow(originalX - (svgAr.x + svgGo.x + svgPog.x)/3, 2) + Math.pow(originalY - (svgAr.y + svgGo.y + svgPog.y)/3, 2))
      const distToLowerCenter = Math.sqrt(Math.pow(originalX - (svgGo.x + svgMe.x + svgPog.x)/3, 2) + Math.pow(originalY - (svgGo.y + svgMe.y + svgPog.y)/3, 2))
      
      if (distToUpperCenter < distToLowerCenter) {
        newX = upperW1 * cephAr.x + upperW2 * cephGo.x + upperW3 * cephPog.x
        newY = upperW1 * cephAr.y + upperW2 * cephGo.y + upperW3 * cephPog.y
      } else {
        newX = lowerW1 * cephGo.x + lowerW2 * cephMe.x + lowerW3 * cephPog.x
        newY = lowerW1 * cephGo.y + lowerW2 * cephMe.y + lowerW3 * cephPog.y
      }
    }
    
    transformedPath = transformedPath.replace(coordPair, `${newX.toFixed(3)},${newY.toFixed(3)}`)
  })

  return transformedPath
}

function transformPathWithMatrix(
  pathData: string,
  transform: { a: number; b: number; c: number; d: number; e: number; f: number },
  svgRefPoint: { x: number; y: number },
  cephPoint: { x: number; y: number },
  scaleFactor: number
): string {
  const coords = pathData.match(/([\d.]+),([\d.]+)/g)
  if (!coords) return pathData

  let transformedPath = pathData

  coords.forEach(coordPair => {
    const [xStr, yStr] = coordPair.split(',')
    const originalX = parseFloat(xStr)
    const originalY = parseFloat(yStr)

    // Apply SVG transform matrix
    const svgX = transform.a * originalX + transform.c * originalY + transform.e
    const svgY = transform.b * originalX + transform.d * originalY + transform.f

    // Scale and position relative to ceph point
    const relativeX = (svgX - svgRefPoint.x) * scaleFactor
    const relativeY = (svgY - svgRefPoint.y) * scaleFactor

    const newX = cephPoint.x + relativeX
    const newY = cephPoint.y + relativeY

    transformedPath = transformedPath.replace(coordPair, `${newX.toFixed(3)},${newY.toFixed(3)}`)
  })

  return transformedPath
}

function transformPathWithMainGroupTransform(
  pathData: string,
  mainTransform: { a: number; b: number; c: number; d: number; e: number; f: number },
  svgRefP1: { x: number; y: number },
  svgRefP2: { x: number; y: number },
  cephP1: { x: number; y: number },
  cephP2: { x: number; y: number }
): string {
  const coords = pathData.match(/([\d.]+),([\d.]+)/g)
  if (!coords) return pathData

  let transformedPath = pathData

  coords.forEach(coordPair => {
    const [xStr, yStr] = coordPair.split(',')
    const originalX = parseFloat(xStr)
    const originalY = parseFloat(yStr)

    // Apply main SVG transform
    const svgX = mainTransform.a * originalX + mainTransform.c * originalY + mainTransform.e
    const svgY = mainTransform.b * originalX + mainTransform.d * originalY + mainTransform.f

    // Two-point transformation
    const svgRefDeltaX = svgRefP2.x - svgRefP1.x
    const svgRefDeltaY = svgRefP2.y - svgRefP1.y
    const cephRefDeltaX = cephP2.x - cephP1.x
    const cephRefDeltaY = cephP2.y - cephP1.y

    const scaleX = svgRefDeltaX !== 0 ? cephRefDeltaX / svgRefDeltaX : 1
    const scaleY = svgRefDeltaY !== 0 ? cephRefDeltaY / svgRefDeltaY : 1

    const relativeX = (svgX - svgRefP1.x) * scaleX
    const relativeY = (svgY - svgRefP1.y) * scaleY

    const newX = cephP1.x + relativeX
    const newY = cephP1.y + relativeY

    transformedPath = transformedPath.replace(coordPair, `${newX.toFixed(3)},${newY.toFixed(3)}`)
  })

  return transformedPath
}