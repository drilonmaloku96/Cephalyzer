import { useCephalometricStore } from '@/stores/cephalometric'
import { useEffect, useState } from 'react'

interface AnatomicalOverlayProps {
  visible: boolean
  containerRef: React.RefObject<HTMLDivElement | null>
}

export function AnatomicalOverlay({ visible, containerRef }: AnatomicalOverlayProps) {
  const { getPointsForCurrentImage, currentImage, viewport, individualOverlayVisibility, referenceScale } = useCephalometricStore()
  const points = getPointsForCurrentImage()
  const [containerDimensions, setContainerDimensions] = useState({ width: 800, height: 800 })

  // Get actual container dimensions from passed ref
  useEffect(() => {
    const updateDimensions = () => {
      if (containerRef.current) {
        const rect = containerRef.current.getBoundingClientRect()
        setContainerDimensions({ width: rect.width, height: rect.height })
      }
    }

    updateDimensions()
    
    const resizeObserver = new ResizeObserver(updateDimensions)
    if (containerRef.current) {
      resizeObserver.observe(containerRef.current)
    }

    return () => resizeObserver.disconnect()
  }, [containerRef])

  if (!visible || !currentImage) return null

  const { width, height } = containerDimensions

  // Helper function to convert image coordinates to canvas coordinates
  // This EXACTLY matches the ImageCanvas coordinate transformation
  const imageToCanvas = (imageX: number, imageY: number) => {
    // Calculate image display dimensions (object-contain behavior)
    const imageAspect = currentImage.width / currentImage.height
    const containerAspect = width / height
    
    let imageDisplayWidth = width
    let imageDisplayHeight = height
    let offsetX = 0
    let offsetY = 0
    
    if (imageAspect > containerAspect) {
      // Image is wider than container - fit by width
      imageDisplayHeight = width / imageAspect
      offsetY = (height - imageDisplayHeight) / 2
    } else {
      // Image is taller than container - fit by height
      imageDisplayWidth = height * imageAspect
      offsetX = (width - imageDisplayWidth) / 2
    }
    
    // Account for pan translation then zoom scale (matching CSS transform order)
    const scaledWidth = imageDisplayWidth * viewport.scale
    const scaledHeight = imageDisplayHeight * viewport.scale
    const scaledOffsetX = (offsetX + viewport.translateX) + (imageDisplayWidth - scaledWidth) / 2
    const scaledOffsetY = (offsetY + viewport.translateY) + (imageDisplayHeight - scaledHeight) / 2
    
    const x = scaledOffsetX + (imageX / currentImage.width) * scaledWidth
    const y = scaledOffsetY + (imageY / currentImage.height) * scaledHeight
    return { x, y }
  }


  // Helper function to get point coordinates in canvas space
  const getPoint = (name: string) => {
    const point = points.find(p => p.name === name && p.x >= 0 && p.y >= 0)
    if (!point) return null
    
    const canvasPos = imageToCanvas(point.x, point.y)
    return { x: canvasPos.x, y: canvasPos.y }
  }

  // Nasal floor outline using your custom SVG with Spp, Spa, and A reference points
  const drawNasalFloorOutline = () => {
    // Get nasal floor points
    const spp = getPoint('Spp')   // Spina Nasalis Posterior - leftmost red dot
    const spa = getPoint('Spa')   // Spina Nasalis Anterior - rightmost and topmost red dot  
    const a = getPoint('A')       // A Point - red dot below Spa

    // Need all three reference points for proper transformation
    if (!spp || !spa || !a) {
      return null
    }

    // Reference points from your SVG (applying the transforms)
    // Leftmost red dot (Spp): transform="matrix(1.65788,0,0,1.65788,-173.811,-103.862)"
    const svgSpp = {
      x: 335.33 * 1.65788 - 173.811,
      y: 263.947 * 1.65788 - 103.862
    }
    
    // Rightmost/topmost red dot (Spa): transform="matrix(1.65788,0,0,1.65788,-78.1544,-111.687)"
    const svgSpa = {
      x: 335.33 * 1.65788 - 78.1544,
      y: 263.947 * 1.65788 - 111.687
    }
    
    // Red dot below Spa (A): transform="matrix(1.65788,0,0,1.65788,-88.0469,-94.3011)"
    const svgA = {
      x: 335.33 * 1.65788 - 88.0469,
      y: 263.947 * 1.65788 - 94.3011
    }

    // Your nasal floor path data
    const originalPathData = "M382.124,333.518C382.124,333.518 461.464,323.702 477.77,325.211C478.259,325.822 461.186,336.093 469.586,357.093C469.342,357.093 466.899,339.015 382.124,333.518Z"

    // Transform path coordinates using three-point mapping
    const transformPathCoordinates = (pathData: string) => {
      const coords = pathData.match(/(\d+\.?\d*),(\d+\.?\d*)/g)
      if (!coords) return pathData
      
      let transformedPath = pathData
      
      coords.forEach(coordPair => {
        const [xStr, yStr] = coordPair.split(',')
        const originalX = parseFloat(xStr)
        const originalY = parseFloat(yStr)
        
        // Use three-point transformation to map SVG coordinates to ceph coordinates
        // This is more accurate than two-point scaling
        
        // Calculate barycentric coordinates relative to SVG reference triangle
        const denominator = (svgSpp.x * (svgSpa.y - svgA.y) + svgSpa.x * (svgA.y - svgSpp.y) + svgA.x * (svgSpp.y - svgSpa.y))
        
        if (Math.abs(denominator) > 0.001) {
          const w1 = ((originalX * (svgSpa.y - svgA.y) + svgSpa.x * (svgA.y - originalY) + svgA.x * (originalY - svgSpa.y)) / denominator)
          const w2 = ((svgSpp.x * (originalY - svgA.y) + originalX * (svgA.y - svgSpp.y) + svgA.x * (svgSpp.y - originalY)) / denominator)
          const w3 = 1 - w1 - w2
          
          // Map to ceph coordinate system using the same barycentric coordinates
          const newX = w1 * spp.x + w2 * spa.x + w3 * a.x
          const newY = w1 * spp.y + w2 * spa.y + w3 * a.y
          
          transformedPath = transformedPath.replace(coordPair, `${newX.toFixed(3)},${newY.toFixed(3)}`)
        } else {
          // Fallback to simple scaling if triangle is degenerate
          const scaleX = (spa.x - spp.x) / (svgSpa.x - svgSpp.x)
          const scaleY = (spa.y - spp.y) / (svgSpa.y - svgSpp.y)
          
          const newX = spp.x + (originalX - svgSpp.x) * scaleX
          const newY = spp.y + (originalY - svgSpp.y) * scaleY
          
          transformedPath = transformedPath.replace(coordPair, `${newX.toFixed(3)},${newY.toFixed(3)}`)
        }
      })
      
      return transformedPath
    }

    const transformedPathData = transformPathCoordinates(originalPathData)


    return (
      <path
        d={transformedPathData}
        fill="rgba(59, 130, 246, 0.1)"  // Light blue fill
        stroke="rgba(59, 130, 246, 0.9)"  // Blue color - same as other overlays
        strokeWidth="3"  // Thicker line for better visibility
        strokeDasharray="4,2"  // Different dash pattern from other overlays
        opacity="0.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    )
  }

  // Cranial base outline using your custom SVG with Ba and S reference points
  const drawCranialBaseOutline = () => {
    // Get cranial base points
    const s = getPoint('S')        // Sella - center of sella turcica
    const ba = getPoint('Ba')      // Basion - anterior rim of foramen magnum

    // Need both S and Ba for transformation
    if (!s || !ba) {
      return null
    }

    // Let me try a completely different approach - direct coordinate transformation
    // Instead of using the complex transform matrices, let's directly map coordinates
    
    // Original SVG reference points (BEFORE any transforms)
    const originalRefS = { x: 335.33, y: 263.947 }  // Raw coordinates from your SVG
    const originalRefBa = { x: 335.33, y: 263.947 } // Same raw coordinates, different transforms
    
    // Apply the original SVG transforms to get actual positions
    const svgRefS = {
      x: originalRefS.x * 2.29502 - 374.019,
      y: originalRefS.y * 2.29502 - 317.357
    }
    
    const svgRefBa = {
      x: originalRefBa.x * 2.29502 - 476.296, 
      y: originalRefBa.y * 2.29502 - 138.234
    }

    // Parse and transform the path coordinates directly
    const transformPathCoordinates = (pathData: string) => {
      // Extract all coordinate pairs from the path
      const coords = pathData.match(/(\d+\.?\d*),(\d+\.?\d*)/g)
      if (!coords) return pathData
      
      let transformedPath = pathData
      
      coords.forEach(coordPair => {
        const [xStr, yStr] = coordPair.split(',')
        const originalX = parseFloat(xStr)
        const originalY = parseFloat(yStr)
        
        // Apply the original SVG transform to this coordinate
        const svgX = originalX * 2.29502 - 374.019
        const svgY = originalY * 2.29502 - 317.357
        
        // Calculate how to map from SVG coordinate system to ceph coordinate system
        // Create a simple linear transformation from SVG reference points to ceph points
        
        // Calculate ratios for mapping
        const svgRefDeltaX = svgRefBa.x - svgRefS.x
        const svgRefDeltaY = svgRefBa.y - svgRefS.y
        const cephRefDeltaX = ba.x - s.x
        const cephRefDeltaY = ba.y - s.y
        
        // Calculate scale factors
        const scaleX = svgRefDeltaX !== 0 ? cephRefDeltaX / svgRefDeltaX : 1
        const scaleY = svgRefDeltaY !== 0 ? cephRefDeltaY / svgRefDeltaY : 1
        
        // Transform the coordinate
        const relativeX = svgX - svgRefS.x
        const relativeY = svgY - svgRefS.y
        
        const newX = s.x + (relativeX * scaleX)
        const newY = s.y + (relativeY * scaleY)
        
        // Replace in the path
        transformedPath = transformedPath.replace(coordPair, `${newX.toFixed(3)},${newY.toFixed(3)}`)
      })
      
      return transformedPath
    }

    const originalPathData = "M360.474,245.059L341.107,253.755C341.107,253.755 347.784,264.151 342.662,268.79C337.54,273.429 328.939,273.235 325.846,269.37C322.753,265.504 327.682,259.222 328.745,255.936C329.808,252.65 324.88,249.365 322.56,255.356C320.241,261.348 292.504,333.251 292.504,333.251C292.504,333.251 290.281,338.373 290.861,341.079C291.441,343.785 296.950,340.016 300.429,336.053C303.908,332.091 328.745,308.016 346.528,300C364.31,291.984 363.344,290.148 363.344,290.148"
    
    const transformedPathData = transformPathCoordinates(originalPathData)


    return (
      <path
        d={transformedPathData}
        fill="none"
        stroke="rgba(59, 130, 246, 0.9)"  // Blue color - standardized
        strokeWidth="3"  // Thicker line for better visibility
        strokeDasharray="6,3"
        opacity="0.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    )
  }

  // Mandible outline using your custom SVG with Ar, Go, Me, Gn, Pog reference points
  const drawMandibleOutline = () => {
    // Get mandible points in order: Ar, Go, Me, Gn, Pog
    const ar = getPoint('Ar')      // Articulare - leftmost red dot
    const go = getPoint('Go')      // Gonion - second red dot
    const me = getPoint('Me')      // Menton - third red dot
    const gn = getPoint('Gn')      // Gnathion - fourth red dot  
    const pog = getPoint('Pog')    // Pogonion - rightmost red dot

    // Get the B point as well for extending the mandible outline
    const b = getPoint('B')        // B Point - deepest anterior curve

    // Need at least the key reference points for proper transformation
    if (!ar || !go || !me || !pog) {
      return null
    }

    // Reference points from your SVG (applying the transforms)
    // Based on your description: "Starting from the left and following the line in this SVG file the red dots are the following in this order: Ar, Go, Me, Gn, Pog"
    
    // Original SVG reference points (all use the same base coordinate)
    const originalRef = { x: 335.33, y: 263.947 }
    
    // Apply the SVG transforms to get actual positions for each reference point
    // Transform matrices from your SVG in order: Ar, Go, Me, Gn, Pog, (6th point we'll ignore)
    const svgRefAr = {
      x: originalRef.x * 1.65788 - 239.852,  // matrix(1.65788,0,0,1.65788,-239.852,-117.679)
      y: originalRef.y * 1.65788 - 117.679
    }
    
    const svgRefGo = {
      x: originalRef.x * 1.65788 - 222.922,  // matrix(1.65788,0,0,1.65788,-222.922,-46.1733)
      y: originalRef.y * 1.65788 - 46.1733
    }
    
    const svgRefMe = {
      x: originalRef.x * 1.65788 - 96.4814,  // matrix(1.65788,0,0,1.65788,-96.4814,16.1462)
      y: originalRef.y * 1.65788 + 16.1462
    }
    
    const svgRefGn = {
      x: originalRef.x * 1.65788 - 86.1687,  // matrix(1.65788,0,0,1.65788,-86.1687,9.67398)
      y: originalRef.y * 1.65788 + 9.67398
    }
    
    const svgRefPog = {
      x: originalRef.x * 1.65788 - 82.9325,  // matrix(1.65788,0,0,1.65788,-82.9325,-1.92501)
      y: originalRef.y * 1.65788 - 1.92501
    }

    // Your improved mandible path data from the new SVG
    const originalPathData = "M345.297,323.011C345.297,323.011 332.216,322.141 331.071,311.025C329.927,299.91 327.802,289.612 319.629,292.881C311.456,296.15 311.129,304.487 316.196,322.631C321.264,340.775 323.389,344.208 323.716,363.66C324.043,383.112 334.831,397.66 354.446,404.362C374.062,411.064 442.389,451.439 457.264,453.074C469.467,454.415 472.759,441.343 473.548,436.605C473.696,435.624 473.744,434.63 473.691,433.639C473.521,430.576 472.676,422.541 469.033,414.66"

    // Transform path coordinates using dual-triangle approach to preserve anatomical curves
    // Split mandible into two triangular regions: upper (Ar-Go-Pog) and lower (Go-Me-Pog)
    const transformPathCoordinates = (pathData: string) => {
      const coords = pathData.match(/(\d+\.?\d*),(\d+\.?\d*)/g)
      if (!coords) return pathData
      
      let transformedPath = pathData
      
      coords.forEach(coordPair => {
        const [xStr, yStr] = coordPair.split(',')
        const originalX = parseFloat(xStr)
        const originalY = parseFloat(yStr)
        
        // Determine which triangle the point belongs to based on its position
        // Check if point is closer to upper triangle (Ar-Go-Pog) or lower triangle (Go-Me-Pog)
        
        // Calculate barycentric coordinates for upper triangle (Ar-Go-Pog)
        const upperDenom = (svgRefAr.x * (svgRefGo.y - svgRefPog.y) + svgRefGo.x * (svgRefPog.y - svgRefAr.y) + svgRefPog.x * (svgRefAr.y - svgRefGo.y))
        
        let upperW1 = 0, upperW2 = 0, upperW3 = 0
        if (Math.abs(upperDenom) > 0.001) {
          upperW1 = ((originalX * (svgRefGo.y - svgRefPog.y) + svgRefGo.x * (svgRefPog.y - originalY) + svgRefPog.x * (originalY - svgRefGo.y)) / upperDenom)
          upperW2 = ((svgRefAr.x * (originalY - svgRefPog.y) + originalX * (svgRefPog.y - svgRefAr.y) + svgRefPog.x * (svgRefAr.y - originalY)) / upperDenom)
          upperW3 = 1 - upperW1 - upperW2
        }
        
        // Calculate barycentric coordinates for lower triangle (Go-Me-Pog)
        const lowerDenom = (svgRefGo.x * (svgRefMe.y - svgRefPog.y) + svgRefMe.x * (svgRefPog.y - svgRefGo.y) + svgRefPog.x * (svgRefGo.y - svgRefMe.y))
        
        let lowerW1 = 0, lowerW2 = 0, lowerW3 = 0
        if (Math.abs(lowerDenom) > 0.001) {
          lowerW1 = ((originalX * (svgRefMe.y - svgRefPog.y) + svgRefMe.x * (svgRefPog.y - originalY) + svgRefPog.x * (originalY - svgRefMe.y)) / lowerDenom)
          lowerW2 = ((svgRefGo.x * (originalY - svgRefPog.y) + originalX * (svgRefPog.y - svgRefGo.y) + svgRefPog.x * (svgRefGo.y - originalY)) / lowerDenom)
          lowerW3 = 1 - lowerW1 - lowerW2
        }
        
        // Check which triangle contains the point (all weights should be between 0 and 1)
        const upperContains = upperW1 >= -0.1 && upperW1 <= 1.1 && upperW2 >= -0.1 && upperW2 <= 1.1 && upperW3 >= -0.1 && upperW3 <= 1.1
        const lowerContains = lowerW1 >= -0.1 && lowerW1 <= 1.1 && lowerW2 >= -0.1 && lowerW2 <= 1.1 && lowerW3 >= -0.1 && lowerW3 <= 1.1
        
        let newX, newY
        
        if (upperContains && !lowerContains) {
          // Use upper triangle (Ar-Go-Pog) transformation
          newX = upperW1 * ar.x + upperW2 * go.x + upperW3 * pog.x
          newY = upperW1 * ar.y + upperW2 * go.y + upperW3 * pog.y
        } else if (lowerContains && !upperContains) {
          // Use lower triangle (Go-Me-Pog) transformation
          newX = lowerW1 * go.x + lowerW2 * me.x + lowerW3 * pog.x
          newY = lowerW1 * go.y + lowerW2 * me.y + lowerW3 * pog.y
        } else {
          // Point is in both triangles or neither - use distance-based selection
          const distToUpperCenter = Math.sqrt(Math.pow(originalX - (svgRefAr.x + svgRefGo.x + svgRefPog.x)/3, 2) + Math.pow(originalY - (svgRefAr.y + svgRefGo.y + svgRefPog.y)/3, 2))
          const distToLowerCenter = Math.sqrt(Math.pow(originalX - (svgRefGo.x + svgRefMe.x + svgRefPog.x)/3, 2) + Math.pow(originalY - (svgRefGo.y + svgRefMe.y + svgRefPog.y)/3, 2))
          
          if (distToUpperCenter < distToLowerCenter) {
            // Closer to upper triangle
            newX = upperW1 * ar.x + upperW2 * go.x + upperW3 * pog.x
            newY = upperW1 * ar.y + upperW2 * go.y + upperW3 * pog.y
          } else {
            // Closer to lower triangle
            newX = lowerW1 * go.x + lowerW2 * me.x + lowerW3 * pog.x
            newY = lowerW1 * go.y + lowerW2 * me.y + lowerW3 * pog.y
          }
        }
        
        // Post-processing: Make the connection between Pog and the end of mandible (B point area) completely straight
        // Find the end point of the SVG path (where B point would be)
        const svgEndX = 469.033 // Last X coordinate from the SVG path
        const svgEndY = 414.66  // Last Y coordinate from the SVG path
        
        // Check if this point is in the anterior region between Pog and the end of the path
        const isPogToEndRegion = (originalX >= svgRefPog.x && originalX <= svgEndX) || 
                                 (originalX >= svgEndX && originalX <= svgRefPog.x)
        
        if (isPogToEndRegion) {
          // Calculate the straight line between Pog and the end point in both coordinate systems
          
          // SVG coordinate system: straight line from Pog to end
          const svgLineLength = Math.sqrt(Math.pow(svgEndX - svgRefPog.x, 2) + Math.pow(svgEndY - svgRefPog.y, 2))
          const svgPointLength = Math.sqrt(Math.pow(originalX - svgRefPog.x, 2) + Math.pow(originalY - svgRefPog.y, 2))
          
          if (svgLineLength > 0) {
            // Calculate the ratio along the straight line (0 = at Pog, 1 = at end)
            const lineRatio = svgPointLength / svgLineLength
            
            // Ensure the point lies along the direction from Pog to end
            const svgDirectionX = (svgEndX - svgRefPog.x) / svgLineLength
            const svgDirectionY = (svgEndY - svgRefPog.y) / svgLineLength
            const pointDirectionX = (originalX - svgRefPog.x) / svgPointLength
            const pointDirectionY = (originalY - svgRefPog.y) / svgPointLength
            
            // Check if point is roughly in the same direction (dot product > 0.5)
            const dotProduct = svgDirectionX * pointDirectionX + svgDirectionY * pointDirectionY
            
            if (dotProduct > 0.5 && lineRatio <= 1.2) { // Allow slight overshoot
              // Transform the end point to ceph coordinates (estimate where B point would be)
              // Use simple scaling based on the Pog transformation
              const pogScaleX = pog.x / svgRefPog.x
              const pogScaleY = pog.y / svgRefPog.y
              const endX = svgEndX * pogScaleX
              const endY = svgEndY * pogScaleY
              
              // Place this point on the straight line between Pog and estimated B point
              newX = pog.x + (endX - pog.x) * lineRatio
              newY = pog.y + (endY - pog.y) * lineRatio
            }
          }
        }
        
        transformedPath = transformedPath.replace(coordPair, `${newX.toFixed(3)},${newY.toFixed(3)}`)
      })
      
      return transformedPath
    }

    // Use the improved SVG with proper transformation
    let transformedPathData = transformPathCoordinates(originalPathData)
    
    // Add direct straight line from the end of SVG to B point if placed
    if (b && b.x >= 0 && b.y >= 0) {
      transformedPathData += ` L ${b.x} ${b.y}`
    }
    
    const finalPathData = transformedPathData


    return (
      <path
        d={finalPathData}
        fill="none"
        stroke="rgba(59, 130, 246, 0.9)"  // Blue color - same as other overlays
        strokeWidth="3"  // Thicker line for better visibility
        strokeDasharray="8,4"  // Different dash pattern for mandible
        opacity="0.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    )
  }

  // Upper incisor outline using your custom SVG with OK Ap1 and OK IS1 reference points
  const drawUpperIncisorOutline = () => {
    // Get OK Ap1 and OK IS1 points in IMAGE coordinates
    const okAp1Point = points.find(p => p.name === 'OK Ap1' && p.x >= 0 && p.y >= 0)
    const okIs1Point = points.find(p => p.name === 'OK IS1' && p.x >= 0 && p.y >= 0)

    // Need both reference points for proper transformation
    if (!okAp1Point || !okIs1Point) {
      return null
    }
    
    // SVG reference points (red dots) coordinates from transforms
    // These need to be calculated with the main group transform applied first
    // Main group transform: matrix(1.14077,0,0,1.14077,-63.7009,-59.2097)
    
    // Upper red dot (OK Ap1): transform="matrix(1.298,0,0,1.298,19.7796,-4.61578)"
    let svgRefOkAp1X = 335.33 * 1.298 + 19.7796
    let svgRefOkAp1Y = 263.947 * 1.298 - 4.61578
    // Apply main group transform
    const svgRefOkAp1 = {
      x: svgRefOkAp1X * 1.14077 - 63.7009,
      y: svgRefOkAp1Y * 1.14077 - 59.2097
    }
    
    // Lower red dot (OK IS1): transform="matrix(1.298,0,0,1.298,41.811,38.4635)"
    let svgRefOkIs1X = 335.33 * 1.298 + 41.811
    let svgRefOkIs1Y = 263.947 * 1.298 + 38.4635
    // Apply main group transform
    const svgRefOkIs1 = {
      x: svgRefOkIs1X * 1.14077 - 63.7009,
      y: svgRefOkIs1Y * 1.14077 - 59.2097
    }
    
    // Original upper incisor path data from your SVG
    const incisorPathData = "M477.14,380.487C479.353,379.836 478.702,370.853 470.11,358.356C461.518,345.859 458.654,341.042 456.05,338.308C454.091,336.25 455.444,344.625 456.233,348.894C456.508,350.374 457.072,351.786 457.892,353.049C459.892,356.141 463.704,362.579 463.991,367.078C464.382,373.197 469.57,372.127 474.015,378.664C476.228,381.919 474.926,381.138 477.14,380.487Z"
    
    // Transform path coordinates using two-point mapping (OK Ap1 and OK IS1)
    const transformPathCoordinates = (pathData: string, mainTransform: { a: number, b: number, c: number, d: number, e: number, f: number }) => {
      // Extract all coordinate pairs from the path
      const coords = pathData.match(/([\d.]+),([\d.]+)/g)
      if (!coords) return pathData
      
      let transformedPath = pathData
      
      coords.forEach(coordPair => {
        const [xStr, yStr] = coordPair.split(',')
        const originalX = parseFloat(xStr)
        const originalY = parseFloat(yStr)
        
        // Apply the main SVG transform matrix to get the actual SVG position
        const svgX = mainTransform.a * originalX + mainTransform.c * originalY + mainTransform.e
        const svgY = mainTransform.b * originalX + mainTransform.d * originalY + mainTransform.f
        
        // Use two-point transformation to map SVG reference points exactly to ceph points
        // This ensures the apex aligns with OK Ap1 and incisal edge aligns with OK IS1
        
        // Calculate the transformation between SVG reference points and ceph points
        const svgRefDeltaX = svgRefOkIs1.x - svgRefOkAp1.x
        const svgRefDeltaY = svgRefOkIs1.y - svgRefOkAp1.y
        const cephRefDeltaX = okIs1Point.x - okAp1Point.x
        const cephRefDeltaY = okIs1Point.y - okAp1Point.y
        
        // Calculate scale factors to map between the two coordinate systems
        const scaleX = svgRefDeltaX !== 0 ? cephRefDeltaX / svgRefDeltaX : 1
        const scaleY = svgRefDeltaY !== 0 ? cephRefDeltaY / svgRefDeltaY : 1
        
        // Transform the coordinate to map from SVG space to ceph space
        const relativeX = (svgX - svgRefOkAp1.x) * scaleX
        const relativeY = (svgY - svgRefOkAp1.y) * scaleY
        
        // Calculate position in image coordinates (positioned relative to OK Ap1)
        const imageX = okAp1Point.x + relativeX
        const imageY = okAp1Point.y + relativeY
        
        // Then convert to canvas coordinates for display
        const canvasPos = imageToCanvas(imageX, imageY)
        const newX = canvasPos.x
        const newY = canvasPos.y
        
        transformedPath = transformedPath.replace(coordPair, `${newX.toFixed(3)},${newY.toFixed(3)}`)
      })
      
      return transformedPath
    }
    
    // Transform for upper incisor (matrix(1.14077,0,0,1.14077,-63.7009,-59.2097))
    const upperIncisorPath = transformPathCoordinates(incisorPathData, {
      a: 1.14077,
      b: 0,
      c: 0,
      d: 1.14077,
      e: -63.7009,
      f: -59.2097
    })
    
    
    
    return (
      <g>
        {/* Upper Incisor Shape */}
        <path
          d={upperIncisorPath}
          fill="rgba(59, 130, 246, 0.1)"
          stroke="rgba(59, 130, 246, 0.9)"
          strokeWidth="3"
          opacity="0.9"
        />
      </g>
    )
  }

  // Lower incisor outline using your custom SVG with UK IS1 and UK AP1 reference points
  const drawLowerIncisorOutline = () => {
    // Get UK IS1 and UK AP1 points in IMAGE coordinates
    const ukIs1Point = points.find(p => p.name === 'UK IS1' && p.x >= 0 && p.y >= 0)
    const ukAp1Point = points.find(p => p.name === 'UK AP1' && p.x >= 0 && p.y >= 0)

    // Need both reference points for proper transformation
    if (!ukIs1Point || !ukAp1Point) {
      return null
    }
    
    // SVG reference points (red dots) coordinates from transforms
    // These need to be calculated with the main group transform applied first
    // Main group transform: matrix(1.14077,0,0,1.14077,-63.7009,-59.2097)
    
    // Upper red dot (UK IS1): transform="matrix(1.298,0,0,1.298,41.8313,37.5341)"
    let svgRefUkIs1X = 335.33 * 1.298 + 41.8313
    let svgRefUkIs1Y = 263.947 * 1.298 + 37.5341
    // Apply main group transform
    const svgRefUkIs1 = {
      x: svgRefUkIs1X * 1.14077 - 63.7009,
      y: svgRefUkIs1Y * 1.14077 - 59.2097
    }
    
    // Lower red dot (UK AP1): transform="matrix(1.298,0,0,1.298,25.5476,75.4642)"
    let svgRefUkAp1X = 335.33 * 1.298 + 25.5476
    let svgRefUkAp1Y = 263.947 * 1.298 + 75.4642
    // Apply main group transform
    const svgRefUkAp1 = {
      x: svgRefUkAp1X * 1.14077 - 63.7009,
      y: svgRefUkAp1Y * 1.14077 - 59.2097
    }
    
    // Original lower incisor path data from your updated SVG
    const incisorPathData = "M477.104,380.783C477.124,380.501 476.975,380.233 476.725,380.102C476.474,379.971 476.17,380 475.949,380.177C474.255,381.521 471.31,384.05 470.11,386.329C469.092,388.264 467.78,390.408 466.871,391.847C466.157,392.979 465.639,394.222 465.339,395.526C464.283,400.085 461.745,411.104 460.927,414.658C460.762,415.376 460.904,416.13 461.318,416.738C461.319,416.739 461.319,416.739 461.319,416.739C461.474,416.966 461.725,417.109 462,417.125C462.274,417.14 462.541,417.028 462.721,416.82C462.861,416.659 463.009,416.488 463.156,416.318C463.86,415.506 464.414,414.577 464.793,413.572C465.371,412.044 466.246,409.726 466.757,408.375C467.024,407.666 467.359,406.983 467.757,406.338C469.146,404.118 471.959,399.575 472.855,396.062C473.08,395.033 473.441,394.039 473.93,393.106C474.316,392.18 474.926,391.014 475.455,390.004C476.215,388.552 476.667,386.958 476.783,385.323C476.887,383.858 477.015,382.049 477.104,380.783Z"
    
    // Transform path coordinates using two-point mapping (UK IS1 and UK AP1)
    const transformPathCoordinates = (pathData: string, mainTransform: { a: number, b: number, c: number, d: number, e: number, f: number }) => {
      // Extract all coordinate pairs from the path
      const coords = pathData.match(/([\d.]+),([\d.]+)/g)
      if (!coords) return pathData
      
      let transformedPath = pathData
      
      coords.forEach(coordPair => {
        const [xStr, yStr] = coordPair.split(',')
        const originalX = parseFloat(xStr)
        const originalY = parseFloat(yStr)
        
        // Apply the main SVG transform matrix to get the actual SVG position
        const svgX = mainTransform.a * originalX + mainTransform.c * originalY + mainTransform.e
        const svgY = mainTransform.b * originalX + mainTransform.d * originalY + mainTransform.f
        
        // Use two-point transformation to map SVG reference points exactly to ceph points
        // This ensures the incisal edge aligns with UK IS1 and apex aligns with UK AP1
        
        // Calculate the transformation between SVG reference points and ceph points
        const svgRefDeltaX = svgRefUkAp1.x - svgRefUkIs1.x
        const svgRefDeltaY = svgRefUkAp1.y - svgRefUkIs1.y
        const cephRefDeltaX = ukAp1Point.x - ukIs1Point.x
        const cephRefDeltaY = ukAp1Point.y - ukIs1Point.y
        
        // Calculate scale factors to map between the two coordinate systems
        const scaleX = svgRefDeltaX !== 0 ? cephRefDeltaX / svgRefDeltaX : 1
        const scaleY = svgRefDeltaY !== 0 ? cephRefDeltaY / svgRefDeltaY : 1
        
        // Transform the coordinate to map from SVG space to ceph space
        const relativeX = (svgX - svgRefUkIs1.x) * scaleX
        const relativeY = (svgY - svgRefUkIs1.y) * scaleY
        
        // Calculate position in image coordinates (positioned relative to UK IS1)
        const imageX = ukIs1Point.x + relativeX
        const imageY = ukIs1Point.y + relativeY
        
        // Then convert to canvas coordinates for display
        const canvasPos = imageToCanvas(imageX, imageY)
        const newX = canvasPos.x
        const newY = canvasPos.y
        
        transformedPath = transformedPath.replace(coordPair, `${newX.toFixed(3)},${newY.toFixed(3)}`)
      })
      
      return transformedPath
    }
    
    // Transform for lower incisor (matrix(1.14077,0,0,1.14077,-63.7009,-59.2097))
    const lowerIncisorPath = transformPathCoordinates(incisorPathData, {
      a: 1.14077,
      b: 0,
      c: 0,
      d: 1.14077,
      e: -63.7009,
      f: -59.2097
    })
    
    
    
    return (
      <g>
        {/* Lower Incisor Shape */}
        <path
          d={lowerIncisorPath}
          fill="rgba(59, 130, 246, 0.1)"
          stroke="rgba(59, 130, 246, 0.9)"
          strokeWidth="3"
          opacity="0.9"
        />
      </g>
    )
  }


  return (
    <svg
      width={width}
      height={height}
      className="absolute inset-0 pointer-events-none"
      style={{ zIndex: 10 }}
    >
      <g id="anatomical-overlays">
        {/* Nasal Floor Outline */}
        {individualOverlayVisibility.nasalFloor && (
          <g id="nasal-floor-outline">
            {drawNasalFloorOutline()}
          </g>
        )}
        
        {/* Cranial Base Outline */}
        {individualOverlayVisibility.cranialBase && (
          <g id="cranial-base-outline">
            {drawCranialBaseOutline()}
          </g>
        )}
        
        {/* Mandible Outline */}
        {individualOverlayVisibility.mandible && (
          <g id="mandible-outline">
            {drawMandibleOutline()}
          </g>
        )}
        
        
        {/* Upper Incisor Outline */}
        {individualOverlayVisibility.upperIncisor && (
          <g id="upper-incisor-outline">
            {drawUpperIncisorOutline()}
          </g>
        )}
        
        {/* Lower Incisor Outline */}
        {individualOverlayVisibility.lowerIncisor && (
          <g id="lower-incisor-outline">
            {drawLowerIncisorOutline()}
          </g>
        )}
      </g>
    </svg>
  )
}