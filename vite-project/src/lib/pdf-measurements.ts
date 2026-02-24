import { useCephalometricStore } from '@/stores/cephalometric'

// Helper function to get a point by name (matching Analysis component)
const getPoint = (name: string, points: any[]) => 
  points.find(p => p.name === name && p.x >= 0 && p.y >= 0)

// Calculate cephalometric-specific angles using the original clinical methods (copied from Analysis component)
export const calculateCephalometricAngle = (angleName: string, points: any[]): number | null => {
  try {
    switch (angleName) {
      case 'SNA': {
        const s = getPoint('S', points), n = getPoint('N', points), a = getPoint('A', points)
        if (s && n && a) {
          const angle1 = Math.atan2(s.y - n.y, s.x - n.x)
          const angle2 = Math.atan2(a.y - n.y, a.x - n.x)
          let result = Math.abs(angle2 - angle1) * (180 / Math.PI)
          if (result > 180) result = 360 - result
          return Math.round(result * 10) / 10
        }
        break
      }
      case 'SNB': {
        const s = getPoint('S', points), n = getPoint('N', points), b = getPoint('B', points)
        if (s && n && b) {
          const angle1 = Math.atan2(s.y - n.y, s.x - n.x)
          const angle2 = Math.atan2(b.y - n.y, b.x - n.x)
          let result = Math.abs(angle2 - angle1) * (180 / Math.PI)
          if (result > 180) result = 360 - result
          return Math.round(result * 10) / 10
        }
        break
      }
      case 'ANB': {
        // ANB = SNA - SNB (signed: negative = Class III)
        const sna = calculateCephalometricAngle('SNA', points)
        const snb = calculateCephalometricAngle('SNB', points)
        if (sna !== null && snb !== null) {
          return Math.round((sna - snb) * 10) / 10
        }
        break
      }
      case 'SNPg': {
        const s = getPoint('S', points), n = getPoint('N', points), pog = getPoint('Pog', points)
        if (s && n && pog) {
          const angle1 = Math.atan2(s.y - n.y, s.x - n.x)
          const angle2 = Math.atan2(pog.y - n.y, pog.x - n.x)
          let result = Math.abs(angle2 - angle1) * (180 / Math.PI)
          if (result > 180) result = 360 - result
          return Math.round(result * 10) / 10
        }
        break
      }
      case 'NS-Ba': {
        const n = getPoint('N', points), s = getPoint('S', points), ba = getPoint('Ba', points)
        if (n && s && ba) {
          const angle1 = Math.atan2(n.y - s.y, n.x - s.x)
          const angle2 = Math.atan2(ba.y - s.y, ba.x - s.x)
          let result = Math.abs(angle2 - angle1) * (180 / Math.PI)
          if (result > 180) result = 360 - result
          return Math.round(result * 10) / 10
        }
        break
      }
      case 'NSBa': { // Alternative name
        const n = getPoint('N', points), s = getPoint('S', points), ba = getPoint('Ba', points)
        if (n && s && ba) {
          const angle1 = Math.atan2(n.y - s.y, n.x - s.x)
          const angle2 = Math.atan2(ba.y - s.y, ba.x - s.x)
          let result = Math.abs(angle2 - angle1) * (180 / Math.PI)
          if (result > 180) result = 360 - result
          return Math.round(result * 10) / 10
        }
        break
      }
      case 'Gn-Go-Ar': {
        const gn = getPoint('Gn', points), go = getPoint('Go', points), ar = getPoint('Ar', points)
        if (gn && go && ar) {
          const gnGo_vector = { x: go.x - gn.x, y: go.y - gn.y }
          const goAr_vector = { x: ar.x - go.x, y: ar.y - go.y }
          const dotProduct = gnGo_vector.x * goAr_vector.x + gnGo_vector.y * goAr_vector.y
          const magnitude1 = Math.sqrt(gnGo_vector.x * gnGo_vector.x + gnGo_vector.y * gnGo_vector.y)
          const magnitude2 = Math.sqrt(goAr_vector.x * goAr_vector.x + goAr_vector.y * goAr_vector.y)
          if (magnitude1 > 0 && magnitude2 > 0) {
            const cosAngle = dotProduct / (magnitude1 * magnitude2)
            const clampedCos = Math.max(-1, Math.min(1, cosAngle))
            let result = Math.acos(clampedCos) * (180 / Math.PI)
            if (result < 90) result = 180 - result
            return Math.round(result * 10) / 10
          }
        }
        break
      }
      case 'ML-NSL': {
        const me = getPoint('Me', points), t2 = getPoint('T2', points), n = getPoint('N', points), s = getPoint('S', points)
        if (me && t2 && n && s) {
          const ml_vector = { x: me.x - t2.x, y: me.y - t2.y }
          const nsl_vector = { x: s.x - n.x, y: s.y - n.y }
          const dotProduct = ml_vector.x * nsl_vector.x + ml_vector.y * nsl_vector.y
          const magnitude1 = Math.sqrt(ml_vector.x * ml_vector.x + ml_vector.y * ml_vector.y)
          const magnitude2 = Math.sqrt(nsl_vector.x * nsl_vector.x + nsl_vector.y * nsl_vector.y)
          if (magnitude1 > 0 && magnitude2 > 0) {
            const cosAngle = dotProduct / (magnitude1 * magnitude2)
            const clampedCos = Math.max(-1, Math.min(1, cosAngle))
            let result = Math.acos(clampedCos) * (180 / Math.PI)
            if (result > 90) result = 180 - result
            return Math.round(result * 10) / 10
          }
        }
        break
      }
      case 'NL-NSL': {
        const spa = getPoint('Spa', points), spp = getPoint('Spp', points), n = getPoint('N', points), s = getPoint('S', points)
        if (spa && spp && n && s) {
          const nl_vector = { x: spp.x - spa.x, y: spp.y - spa.y }
          const nsl_vector = { x: s.x - n.x, y: s.y - n.y }
          const dotProduct = nl_vector.x * nsl_vector.x + nl_vector.y * nsl_vector.y
          const magnitude1 = Math.sqrt(nl_vector.x * nl_vector.x + nl_vector.y * nl_vector.y)
          const magnitude2 = Math.sqrt(nsl_vector.x * nsl_vector.x + nsl_vector.y * nsl_vector.y)
          if (magnitude1 > 0 && magnitude2 > 0) {
            const cosAngle = dotProduct / (magnitude1 * magnitude2)
            const clampedCos = Math.max(-1, Math.min(1, cosAngle))
            let result = Math.acos(clampedCos) * (180 / Math.PI)
            if (result > 90) result = 180 - result
            return Math.round(result * 10) / 10
          }
        }
        break
      }
      case 'ML-NL': {
        const me = getPoint('Me', points), t2 = getPoint('T2', points), spa = getPoint('Spa', points), spp = getPoint('Spp', points)
        if (me && t2 && spa && spp) {
          const ml_vector = { x: me.x - t2.x, y: me.y - t2.y }
          const nl_vector = { x: spp.x - spa.x, y: spp.y - spa.y }
          const dotProduct = ml_vector.x * nl_vector.x + ml_vector.y * nl_vector.y
          const magnitude1 = Math.sqrt(ml_vector.x * ml_vector.x + ml_vector.y * ml_vector.y)
          const magnitude2 = Math.sqrt(nl_vector.x * nl_vector.x + nl_vector.y * nl_vector.y)
          if (magnitude1 > 0 && magnitude2 > 0) {
            const cosAngle = dotProduct / (magnitude1 * magnitude2)
            const clampedCos = Math.max(-1, Math.min(1, cosAngle))
            let result = Math.acos(clampedCos) * (180 / Math.PI)
            if (result > 90) result = 180 - result
            return Math.round(result * 10) / 10
          }
        }
        break
      }
      case 'H-Winkel': {
        // H-angle calculation - Nasolabial angle between nose and upper lip
        const prn = getPoint('Prn', points), sn = getPoint('Sn', points), ls = getPoint('Ls', points)
        if (prn && sn && ls) {
          const nose_vector = { x: prn.x - sn.x, y: prn.y - sn.y }
          const lip_vector = { x: ls.x - sn.x, y: ls.y - sn.y }
          const dotProduct = nose_vector.x * lip_vector.x + nose_vector.y * lip_vector.y
          const magnitude1 = Math.sqrt(nose_vector.x * nose_vector.x + nose_vector.y * nose_vector.y)
          const magnitude2 = Math.sqrt(lip_vector.x * lip_vector.x + lip_vector.y * lip_vector.y)
          if (magnitude1 > 0 && magnitude2 > 0) {
            const cosAngle = dotProduct / (magnitude1 * magnitude2)
            const clampedCos = Math.max(-1, Math.min(1, cosAngle))
            return Math.round(Math.acos(clampedCos) * (180 / Math.PI) * 10) / 10
          }
        }
        break
      }
      case 'Nasolabialwinkel': { // Alternative name for H-Winkel
        const prn = getPoint('Prn', points), sn = getPoint('Sn', points), ls = getPoint('Ls', points)
        if (prn && sn && ls) {
          const nose_vector = { x: prn.x - sn.x, y: prn.y - sn.y }
          const lip_vector = { x: ls.x - sn.x, y: ls.y - sn.y }
          const dotProduct = nose_vector.x * lip_vector.x + nose_vector.y * lip_vector.y
          const magnitude1 = Math.sqrt(nose_vector.x * nose_vector.x + nose_vector.y * nose_vector.y)
          const magnitude2 = Math.sqrt(lip_vector.x * lip_vector.x + lip_vector.y * lip_vector.y)
          if (magnitude1 > 0 && magnitude2 > 0) {
            const cosAngle = dotProduct / (magnitude1 * magnitude2)
            const clampedCos = Math.max(-1, Math.min(1, cosAngle))
            return Math.round(Math.acos(clampedCos) * (180 / Math.PI) * 10) / 10
          }
        }
        break
      }
      case 'Interinzisalwinkel': {
        // Interincisal angle between upper and lower incisors
        const okIs1 = getPoint('OK IS1', points), okAp1 = getPoint('OK Ap1', points), ukIs1 = getPoint('UK IS1', points), ukAp1 = getPoint('UK AP1', points)
        if (okIs1 && okAp1 && ukIs1 && ukAp1) {
          const upper_vector = { x: okIs1.x - okAp1.x, y: okIs1.y - okAp1.y }
          const lower_vector = { x: ukIs1.x - ukAp1.x, y: ukIs1.y - ukAp1.y }
          const dotProduct = upper_vector.x * lower_vector.x + upper_vector.y * lower_vector.y
          const magnitude1 = Math.sqrt(upper_vector.x * upper_vector.x + upper_vector.y * upper_vector.y)
          const magnitude2 = Math.sqrt(lower_vector.x * lower_vector.x + lower_vector.y * lower_vector.y)
          if (magnitude1 > 0 && magnitude2 > 0) {
            const cosAngle = dotProduct / (magnitude1 * magnitude2)
            const clampedCos = Math.max(-1, Math.min(1, cosAngle))
            return Math.round(Math.acos(clampedCos) * (180 / Math.PI) * 10) / 10
          }
        }
        break
      }
      case '1er-NA': {
        // Upper incisor to NA line angle
        const okIs1 = getPoint('OK IS1', points), okAp1 = getPoint('OK Ap1', points), n = getPoint('N', points), a = getPoint('A', points)
        if (okIs1 && okAp1 && n && a) {
          const incisor_vector = { x: okIs1.x - okAp1.x, y: okIs1.y - okAp1.y }
          const na_vector = { x: a.x - n.x, y: a.y - n.y }
          const dotProduct = incisor_vector.x * na_vector.x + incisor_vector.y * na_vector.y
          const magnitude1 = Math.sqrt(incisor_vector.x * incisor_vector.x + incisor_vector.y * incisor_vector.y)
          const magnitude2 = Math.sqrt(na_vector.x * na_vector.x + na_vector.y * na_vector.y)
          if (magnitude1 > 0 && magnitude2 > 0) {
            const cosAngle = dotProduct / (magnitude1 * magnitude2)
            const clampedCos = Math.max(-1, Math.min(1, cosAngle))
            let result = Math.acos(clampedCos) * (180 / Math.PI)
            if (result > 90) result = 180 - result
            return Math.round(result * 10) / 10
          }
        }
        break
      }
      case '1er-NB': {
        // Lower incisor to NB line angle
        const ukIs1 = getPoint('UK IS1', points), ukAp1 = getPoint('UK AP1', points), n = getPoint('N', points), b = getPoint('B', points)
        if (ukIs1 && ukAp1 && n && b) {
          const incisor_vector = { x: ukIs1.x - ukAp1.x, y: ukIs1.y - ukAp1.y }
          const nb_vector = { x: b.x - n.x, y: b.y - n.y }
          const dotProduct = incisor_vector.x * nb_vector.x + incisor_vector.y * nb_vector.y
          const magnitude1 = Math.sqrt(incisor_vector.x * incisor_vector.x + incisor_vector.y * incisor_vector.y)
          const magnitude2 = Math.sqrt(nb_vector.x * nb_vector.x + nb_vector.y * nb_vector.y)
          if (magnitude1 > 0 && magnitude2 > 0) {
            const cosAngle = dotProduct / (magnitude1 * magnitude2)
            const clampedCos = Math.max(-1, Math.min(1, cosAngle))
            let result = Math.acos(clampedCos) * (180 / Math.PI)
            if (result > 90) result = 180 - result
            return Math.round(result * 10) / 10
          }
        }
        break
      }
    }
  } catch (error) {
    console.error(`Error calculating ${angleName}:`, error)
  }
  return null
}

// Check if measurement points exist
const measurementPointsExist = (measurementName: string, points: any[]): boolean => {
  switch (measurementName) {
    case 'SNA':
      return !!(getPoint('S', points) && getPoint('N', points) && getPoint('A', points))
    case 'SNB':
      return !!(getPoint('S', points) && getPoint('N', points) && getPoint('B', points))
    case 'ANB':
      return !!(getPoint('S', points) && getPoint('N', points) && getPoint('A', points) && getPoint('B', points))
    case 'SNPg':
      return !!(getPoint('S', points) && getPoint('N', points) && getPoint('Pog', points))
    case 'NS-Ba':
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
    case 'H-Winkel':
    case 'Nasolabialwinkel':
      return !!(getPoint('Prn', points) && getPoint('Sn', points) && getPoint('Ls', points))
    case 'Interinzisalwinkel':
      return !!(getPoint('OK IS1', points) && getPoint('OK Ap1', points) && getPoint('UK IS1', points) && getPoint('UK AP1', points))
    case '1er-NA':
      return !!(getPoint('OK IS1', points) && getPoint('OK Ap1', points) && getPoint('N', points) && getPoint('A', points))
    case '1er-NB':
      return !!(getPoint('UK IS1', points) && getPoint('UK AP1', points) && getPoint('N', points) && getPoint('B', points))
    default:
      return true
  }
}

export function getMeasurementsData() {
  const state = useCephalometricStore.getState()
  const { 
    getPointsForCurrentImage, 
    angles, 
    distances, 
    lines, 
    referenceScale,
    measurementVisibility
  } = state
  
  const currentImagePoints = getPointsForCurrentImage()
  const angularMeasurements: any[] = []
  const linearMeasurements: any[] = []
  
  // Angular measurements - use the same logic as Analysis component
  const visibleAngles = angles.filter(angle => angle.visible && !angle.isCustom)
  visibleAngles.forEach(angle => {
    // Only show if required points exist
    if (!measurementPointsExist(angle.name, currentImagePoints)) {
      return
    }
    
    // Calculate the angle value using the same function as Analysis component
    let currentValue = angle.value || null
    
    // If no value is stored, calculate it using the specific cephalometric method
    if (currentValue === null && currentImagePoints.length > 0) {
      currentValue = calculateCephalometricAngle(angle.name, currentImagePoints)
    }
    
    // Use angle's standard values
    const standard = {
      value: angle.standardValue ?? 0,
      deviation: angle.standardDeviation ?? 0
    }
    
    angularMeasurements.push({
      name: angle.name,
      current: currentValue,
      standard: standard,
      type: 'angular',
      isCustom: false
    })
  })
  
  // Signed perpendicular distance: positive = anterior, negative = posterior
  const calculatePerpendicularDistance = (point: any, linePoint1: any, linePoint2: any): number => {
    const A = linePoint2.y - linePoint1.y
    const B = linePoint1.x - linePoint2.x
    const C = linePoint2.x * linePoint1.y - linePoint1.x * linePoint2.y
    return (A * point.x + B * point.y + C) / Math.sqrt(A * A + B * B)
  }
  
  // Linear measurements - use the same logic as Analysis component
  const visibleDistances = distances.filter(distance => distance.visible && !distance.isCustom)
  visibleDistances.forEach(distance => {
    // Check measurement visibility for permanent presets
    if (measurementVisibility && Object.prototype.hasOwnProperty.call(measurementVisibility, distance.name) && !measurementVisibility[distance.name]) {
      return // Skip hidden measurements
    }
    
    let currentValue: number | null = null
    
    // Calculate specific measurements based on distance type
    if (currentImagePoints.length > 0 && referenceScale) {
      if (distance.type === 'specific') {
        // Calculate specific distances like Wits, 1er-NA (mm), etc.
        if (distance.name === 'Wits') {
          const oaPoint = currentImagePoints.find(p => p.name === 'OA' && p.x >= 0 && p.y >= 0)
          const obPoint = currentImagePoints.find(p => p.name === 'OB' && p.x >= 0 && p.y >= 0)
          if (oaPoint && obPoint) {
            const horizontalDistance = oaPoint.x - obPoint.x
            currentValue = referenceScale.scaleFactor !== 0 ? Math.round((horizontalDistance / referenceScale.scaleFactor) * 100) / 100 : 0
          }
        } else if (distance.name === '1er-NA (mm)') {
          const nPoint = currentImagePoints.find(p => p.name === 'N' && p.x >= 0 && p.y >= 0)
          const aPoint = currentImagePoints.find(p => p.name === 'A' && p.x >= 0 && p.y >= 0)
          const incPoint = currentImagePoints.find(p => p.name === 'OK IS1' && p.x >= 0 && p.y >= 0)
          if (nPoint && aPoint && incPoint) {
            const pixelDistance = calculatePerpendicularDistance(incPoint, nPoint, aPoint)
            currentValue = referenceScale.scaleFactor !== 0 ? Math.round((pixelDistance / referenceScale.scaleFactor) * 100) / 100 : 0
          }
        } else if (distance.name === '1er-NB (mm)') {
          const nPoint = currentImagePoints.find(p => p.name === 'N' && p.x >= 0 && p.y >= 0)
          const bPoint = currentImagePoints.find(p => p.name === 'B' && p.x >= 0 && p.y >= 0)
          const incPoint = currentImagePoints.find(p => p.name === 'UK IS1' && p.x >= 0 && p.y >= 0)
          if (nPoint && bPoint && incPoint) {
            const pixelDistance = calculatePerpendicularDistance(incPoint, nPoint, bPoint)
            currentValue = referenceScale.scaleFactor !== 0 ? Math.round((pixelDistance / referenceScale.scaleFactor) * 100) / 100 : 0
          }
        } else if (distance.name === 'Kinngrübchen-NB (mm)') {
          const nPoint = currentImagePoints.find(p => p.name === 'N' && p.x >= 0 && p.y >= 0)
          const bPoint = currentImagePoints.find(p => p.name === 'B' && p.x >= 0 && p.y >= 0)
          const pogPoint = currentImagePoints.find(p => p.name === 'Pog' && p.x >= 0 && p.y >= 0)
          if (nPoint && bPoint && pogPoint) {
            const pixelDistance = calculatePerpendicularDistance(pogPoint, nPoint, bPoint)
            currentValue = referenceScale.scaleFactor !== 0 ? Math.round((pixelDistance / referenceScale.scaleFactor) * 100) / 100 : 0
          }
        }
      } else if (distance.type === 'point_point' && distance.pointIds && distance.pointIds.length >= 2) {
        // Calculate distance between two points
        const point1 = currentImagePoints.find(p => p.id === distance.pointIds![0])
        const point2 = currentImagePoints.find(p => p.id === distance.pointIds![1])
        if (point1 && point2) {
          const pixelDistance = Math.sqrt(Math.pow(point2.x - point1.x, 2) + Math.pow(point2.y - point1.y, 2))
          currentValue = referenceScale.scaleFactor !== 0 ? Math.round((pixelDistance / referenceScale.scaleFactor) * 100) / 100 : 0
        }
      } else if (distance.type === 'point_line' && distance.pointId && distance.lineId) {
        // Calculate distance from point to line (custom distances use absolute value)
        const point = currentImagePoints.find(p => p.id === distance.pointId)
        const line = lines.find(l => l.id === distance.lineId)
        if (point && line) {
          const linePoint1 = currentImagePoints.find(p => p.id === line.pointIds[0])
          const linePoint2 = currentImagePoints.find(p => p.id === line.pointIds[1])
          if (linePoint1 && linePoint2) {
            const pixelDistance = Math.abs(calculatePerpendicularDistance(point, linePoint1, linePoint2))
            currentValue = referenceScale.scaleFactor !== 0 ? Math.round((pixelDistance / referenceScale.scaleFactor) * 100) / 100 : 0
          }
        }
      }
    }
    
    // Use distance's standard values
    const standard = {
      value: distance.standardValue ?? 0,
      deviation: distance.standardDeviation ?? 0
    }
    
    linearMeasurements.push({
      name: distance.name,
      current: currentValue,
      standard: standard,
      type: 'linear',
      isCustom: false
    })
  })
  
  return {
    angularMeasurements,
    linearMeasurements,
    hasRefScale: !!referenceScale
  }
}