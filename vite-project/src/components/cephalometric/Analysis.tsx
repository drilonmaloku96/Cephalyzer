import { useState, useEffect, useMemo, useCallback } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { 
  Calculator, 
  Edit3, 
  CheckCircle,
  AlertTriangle,
  Trash2
} from 'lucide-react'
import { useCephalometricStore } from '@/stores/cephalometric'
import { EditDescriptionDialog } from './EditDescriptionDialog'
import { DescriptionStatus } from './DescriptionStatus'

// Helper function to get a point by name
const getPoint = (name: string, points: any[]) => 
  points.find(p => p.name === name && p.x >= 0 && p.y >= 0)

// Calculate cephalometric-specific angles using the original clinical methods
const calculateCephalometricAngle = (angleName: string, points: any[]): number | null => {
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
        const snaVal = calculateCephalometricAngle('SNA', points)
        const snbVal = calculateCephalometricAngle('SNB', points)
        if (snaVal !== null && snbVal !== null) {
          return Math.round((snaVal - snbVal) * 10) / 10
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
      case 'NSBa': {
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
      case 'Interinzisalwinkel': {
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
      default:
        return null
    }
  } catch (error) {
    console.error(`Error calculating angle ${angleName}:`, error)
    return null
  }
  return null
}

interface AnalysisResult {
  name: string
  description: string
  currentValue: number | null
  standardValue: number
  standardDeviation: number
  difference: number | null
  unit: string
  type: 'angular' | 'linear'
  status: 'normal' | 'warning' | 'alert'
  customDescription: string
}

// Helper function to get template standards
const getTemplateStandards = (templates: any[], defaultTemplateId: string | null) => {
  if (!defaultTemplateId) return {}
  const template = templates.find(t => t.id === defaultTemplateId)
  return template?.analysisStandards || {}
}

export function Analysis() {
  const {
    angles,
    distances,
    lines,
    referenceScale,
    calculateAngle,
    updateAngle,
    updateDistance,
    removeAngle,
    removeDistance,
    getPointsForCurrentImage,
    templates,
    defaultTemplateId,
    updateTemplate,
    measurementVisibility,
    setMeasurementVisibility,
    getMeasurementDescription,
    initializeDefaultDescriptions,
    standards,
    setStandards
  } = useCephalometricStore()

  const [editingStandard, setEditingStandard] = useState<string | null>(null)
  const [editValue, setEditValue] = useState({ value: 0, deviation: 0 })
  const [refreshKey, setRefreshKey] = useState(0)

  // Initialize default descriptions on component mount
  useEffect(() => {
    initializeDefaultDescriptions()
  }, [initializeDefaultDescriptions])

  // Listen for template changes to force refresh
  useEffect(() => {
    const handleTemplateChange = () => {
      setRefreshKey(prev => prev + 1)
    }

    if (typeof window !== 'undefined') {
      window.addEventListener('templateChanged', handleTemplateChange)
      return () => window.removeEventListener('templateChanged', handleTemplateChange)
    }
  }, [])

  // Get description for measurement
  const getDescriptionForMeasurement = (measurementName: string): string => {
    const descriptions: Record<string, string> = {
      'SNA': 'Sella-Nasion-A point angle',
      'SNB': 'Sella-Nasion-B point angle',
      'ANB': 'A point-Nasion-B point angle',
      'SNPg': 'Sella-Nasion-Pogonion angle',
      'NSBa': 'Nasion-Sella-Basion angle',
      'Gn-Go-Ar': 'Angle of intersection between Gnathion-Gonion line and Gonion-Articulare line',
      'ML-NSL': 'Mandibular line to Nasion-Sella line',
      'NL-NSL': 'Nasal line to Nasion-Sella line',
      'ML-NL': 'Mandibular line to Nasal line',
      'Interinzisalwinkel': 'Interincisal angle',
      '1er-NA': 'Upper incisor to NA line angle',
      '1er-NB': 'Lower incisor to NB line angle',
      'Wits': 'Wits appraisal - anteroposterior jaw relationship',
      '1er-NA (mm)': 'Upper incisor to NA line distance',
      '1er-NB (mm)': 'Lower incisor to NB line distance',
      'Kinngrübchen-NB (mm)': 'Pogonion to NB line distance'
    }
    return descriptions[measurementName] || measurementName
  }

  // Calculate specific angle from points
  const calculateSpecificAngle = (measurementName: string, points: any[]): number | null => {
    const getPoint = (name: string) => points.find(p => p.name === name && p.x >= 0 && p.y >= 0)
    
    try {
      switch (measurementName) {
        case 'SNA': {
          const s = getPoint('S'), n = getPoint('N'), a = getPoint('A')
          if (s && n && a) {
            const angle1 = Math.atan2(s.y - n.y, s.x - n.x)
            const angle2 = Math.atan2(a.y - n.y, a.x - n.x)
            let result = Math.abs(angle2 - angle1) * (180 / Math.PI)
            if (result > 180) result = 360 - result
            return result
          }
          break
        }
        case 'SNB': {
          const s = getPoint('S'), n = getPoint('N'), b = getPoint('B')
          if (s && n && b) {
            const angle1 = Math.atan2(s.y - n.y, s.x - n.x)
            const angle2 = Math.atan2(b.y - n.y, b.x - n.x)
            let result = Math.abs(angle2 - angle1) * (180 / Math.PI)
            if (result > 180) result = 360 - result
            return result
          }
          break
        }
        case 'ANB': {
          // ANB = SNA - SNB (signed: negative = Class III)
          const sna = calculateSpecificAngle('SNA', points)
          const snb = calculateSpecificAngle('SNB', points)
          if (sna !== null && snb !== null) {
            return Math.round((sna - snb) * 10) / 10
          }
          break
        }
        case 'SNPg': {
          const s = getPoint('S'), n = getPoint('N'), pog = getPoint('Pog')
          if (s && n && pog) {
            const angle1 = Math.atan2(s.y - n.y, s.x - n.x)
            const angle2 = Math.atan2(pog.y - n.y, pog.x - n.x)
            let result = Math.abs(angle2 - angle1) * (180 / Math.PI)
            if (result > 180) result = 360 - result
            return result
          }
          break
        }
        case 'NSBa': {
          const n = getPoint('N'), s = getPoint('S'), ba = getPoint('Ba')
          if (n && s && ba) {
            const angle1 = Math.atan2(n.y - s.y, n.x - s.x)
            const angle2 = Math.atan2(ba.y - s.y, ba.x - s.x)
            let result = Math.abs(angle2 - angle1) * (180 / Math.PI)
            if (result > 180) result = 360 - result
            return result
          }
          break
        }
        case 'Gn-Go-Ar': {
          // Angle of intersection between Gn-Go line and Go-Ar line
          const gn = getPoint('Gn'), go = getPoint('Go'), ar = getPoint('Ar')
          if (gn && go && ar) {
            // Calculate vectors for both lines
            const gnGo_vector = { x: go.x - gn.x, y: go.y - gn.y }
            const goAr_vector = { x: ar.x - go.x, y: ar.y - go.y }
            
            // Calculate angle between vectors using dot product
            const dotProduct = gnGo_vector.x * goAr_vector.x + gnGo_vector.y * goAr_vector.y
            const magnitude1 = Math.sqrt(gnGo_vector.x * gnGo_vector.x + gnGo_vector.y * gnGo_vector.y)
            const magnitude2 = Math.sqrt(goAr_vector.x * goAr_vector.x + goAr_vector.y * goAr_vector.y)
            
            if (magnitude1 > 0 && magnitude2 > 0) {
              const cosAngle = dotProduct / (magnitude1 * magnitude2)
              const clampedCos = Math.max(-1, Math.min(1, cosAngle))
              let result = Math.acos(clampedCos) * (180 / Math.PI)
              // For Gn-Go-Ar, we want the obtuse angle (clinically relevant)
              if (result < 90) result = 180 - result
              return result
            }
          }
          break
        }
        case 'ML-NSL': {
          // Mandibular line (T2-Me) to Nasion-Sella line
          const me = getPoint('Me'), t2 = getPoint('T2'), n = getPoint('N'), s = getPoint('S')
          if (me && t2 && n && s) {
            // Calculate angle between two lines using dot product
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
              return result
            }
          }
          break
        }
        case 'NL-NSL': {
          // Nasal line (Spa-Spp) to Nasion-Sella line
          const spa = getPoint('Spa'), spp = getPoint('Spp'), n = getPoint('N'), s = getPoint('S')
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
              return result
            }
          }
          break
        }
        case 'ML-NL': {
          // Mandibular line (T2-Me) to Nasal line angle
          const me = getPoint('Me'), t2 = getPoint('T2'), spa = getPoint('Spa'), spp = getPoint('Spp')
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
              return result
            }
          }
          break
        }
        case 'Interinzisalwinkel': {
          // Interincisal angle between upper and lower incisors
          const okIs1 = getPoint('OK IS1'), okAp1 = getPoint('OK Ap1'), ukIs1 = getPoint('UK IS1'), ukAp1 = getPoint('UK AP1')
          if (okIs1 && okAp1 && ukIs1 && ukAp1) {
            const upper_vector = { x: okIs1.x - okAp1.x, y: okIs1.y - okAp1.y }
            const lower_vector = { x: ukIs1.x - ukAp1.x, y: ukIs1.y - ukAp1.y }
            const dotProduct = upper_vector.x * lower_vector.x + upper_vector.y * lower_vector.y
            const magnitude1 = Math.sqrt(upper_vector.x * upper_vector.x + upper_vector.y * upper_vector.y)
            const magnitude2 = Math.sqrt(lower_vector.x * lower_vector.x + lower_vector.y * lower_vector.y)
            if (magnitude1 > 0 && magnitude2 > 0) {
              const cosAngle = dotProduct / (magnitude1 * magnitude2)
              const clampedCos = Math.max(-1, Math.min(1, cosAngle))
              return Math.acos(clampedCos) * (180 / Math.PI)
            }
          }
          break
        }
        case '1er-NA': {
          // Upper incisor to NA line angle
          const okIs1 = getPoint('OK IS1'), okAp1 = getPoint('OK Ap1'), n = getPoint('N'), a = getPoint('A')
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
              return result
            }
          }
          break
        }
        case '1er-NB': {
          // Lower incisor to NB line angle
          const ukIs1 = getPoint('UK IS1'), ukAp1 = getPoint('UK AP1'), n = getPoint('N'), b = getPoint('B')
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
              return result
            }
          }
          break
        }
        default:
          return null
      }
    } catch (error) {
      console.error('Error calculating angle:', measurementName, error)
      return null
    }
    
    return null
  }

  // Signed perpendicular distance: positive = anterior, negative = posterior
  const calculatePerpendicularDistance = (point: any, linePoint1: any, linePoint2: any): number => {
    const A = linePoint2.y - linePoint1.y
    const B = linePoint1.x - linePoint2.x
    const C = linePoint2.x * linePoint1.y - linePoint1.x * linePoint2.y
    return (A * point.x + B * point.y + C) / Math.sqrt(A * A + B * B)
  }

  const currentImagePoints = getPointsForCurrentImage()
  const placedPoints = currentImagePoints.filter(p => p.x >= 0 && p.y >= 0)
  const totalPoints = currentImagePoints.length
  const completionPercentage = totalPoints > 0 ? (placedPoints.length / totalPoints) * 100 : 0

  // Load standards from current template
  useEffect(() => {
    if (defaultTemplateId) {
      const currentTemplate = templates.find(t => t.id === defaultTemplateId)
      if (currentTemplate?.analysisStandards) {
        setStandards({ ...standards, ...currentTemplate.analysisStandards })
      }
    }
  }, [defaultTemplateId, templates])

  // Calculate all angles when points change (but not when angles themselves change to prevent loops)
  useEffect(() => {
    try {
      angles.forEach(angle => {
        calculateAngle(angle.id)
      })
    } catch (error) {
      console.error('Error calculating angles:', error)
    }
  }, [placedPoints.length, calculateAngle]) // Removed 'angles' dependency to prevent infinite loop

  // Calculate custom angles when they're first added (only once per angle)
  useEffect(() => {
    const customAngles = angles.filter(angle => angle.isCustom && angle.value === 0)
    customAngles.forEach(angle => {
      // Only calculate if the angle has valid line IDs
      if (angle.lineIds && angle.lineIds[0] && angle.lineIds[1]) {
        setTimeout(() => calculateAngle(angle.id), 100) // Small delay to ensure lines are available
      }
    })
  }, [angles.length, calculateAngle]) // Only when new angles are added

  // Helper function to check if required points exist for a measurement
  const measurementPointsExist = (measurementName: string): boolean => {
    const getPoint = (name: string) => currentImagePoints.find(p => p.name === name)
    
    switch (measurementName) {
      case 'SNA':
        return !!(getPoint('S') && getPoint('N') && getPoint('A'))
      case 'SNB':
        return !!(getPoint('S') && getPoint('N') && getPoint('B'))
      case 'ANB':
        return !!(getPoint('S') && getPoint('N') && getPoint('A') && getPoint('B'))
      case 'SNPg':
        return !!(getPoint('S') && getPoint('N') && getPoint('Pog'))
      case 'NSBa':
        return !!(getPoint('N') && getPoint('S') && getPoint('Ba'))
      case 'Gn-Go-Ar':
        return !!(getPoint('Gn') && getPoint('Go') && getPoint('Ar'))
      case 'ML-NSL':
        return !!(getPoint('Me') && getPoint('T2') && getPoint('N') && getPoint('S'))
      case 'NL-NSL':
        return !!(getPoint('Spa') && getPoint('Spp') && getPoint('N') && getPoint('S'))
      case 'ML-NL':
        return !!(getPoint('Me') && getPoint('T2') && getPoint('Spa') && getPoint('Spp'))
      case 'Interinzisalwinkel':
        return !!(getPoint('OK IS1') && getPoint('OK Ap1') && getPoint('UK IS1') && getPoint('UK AP1'))
      case '1er-NA':
        return !!(getPoint('OK IS1') && getPoint('OK Ap1') && getPoint('N') && getPoint('A'))
      case '1er-NB':
        return !!(getPoint('UK IS1') && getPoint('UK AP1') && getPoint('N') && getPoint('B'))
      default:
        return true // For unknown measurements, show them
    }
  }

  const getAnalysisResults = useCallback((): AnalysisResult[] => {
    const results: AnalysisResult[] = []

    // Angular measurements - ONLY show measurements from angles tab
    const visibleAngles = angles.filter(angle => angle.visible && !angle.isCustom)
    visibleAngles.forEach(angle => {
      // Only show if required points exist
      if (!measurementPointsExist(angle.name)) {
        return
      }
      
      // Calculate the angle value
      let currentValue = angle.value || null
      
      // If no value is stored, calculate it using the specific cephalometric method
      if (currentValue === null && currentImagePoints.length > 0) {
        currentValue = calculateCephalometricAngle(angle.name, currentImagePoints)
      }
      
      // Use updated standards from state, fallback to angle's standard values, then hardcoded standards
      const standard = {
        value: standards[angle.name]?.value ?? angle.standardValue ?? 0,
        deviation: standards[angle.name]?.deviation ?? angle.standardDeviation ?? 0
      }
      
      const difference = currentValue !== null ? currentValue - standard.value : null
      
      let status: 'normal' | 'warning' | 'alert' = 'normal'
      if (difference !== null) {
        const absDeviation = Math.abs(difference)
        if (absDeviation > standard.deviation * 2) {
          status = 'alert'
        } else if (absDeviation > standard.deviation) {
          status = 'warning'
        }
      }

      // Calculate custom description based on standard deviation difference
      let customDescription = ''
      if (difference !== null && standard.deviation > 0) {
        customDescription = getMeasurementDescription(angle.name, difference / standard.deviation)
        
        // If no custom description, provide default clinical descriptions based on status
        if (!customDescription) {
          const absDeviation = Math.abs(difference / standard.deviation)
          if (absDeviation >= 2) {
            customDescription = difference > 0 ? 'Significantly increased' : 'Significantly decreased'
          } else if (absDeviation >= 1) {
            customDescription = difference > 0 ? 'Moderately increased' : 'Moderately decreased'
          }
          // No description for measurements within 1 SD (normal range) - left blank
        }
      }

      results.push({
        name: angle.name,
        description: getDescriptionForMeasurement(angle.name),
        currentValue,
        standardValue: standard.value,
        standardDeviation: standard.deviation,
        difference,
        unit: '°',
        type: 'angular',
        status,
        customDescription
      })
    })

    // Add custom angles (only if their lines exist)
    angles.filter(a => a.isCustom).forEach(angle => {
      // Check if required lines exist for this custom angle
      if (angle.lineIds) {
        const line1 = lines.find(l => l.id === angle.lineIds![0])
        const line2 = lines.find(l => l.id === angle.lineIds![1])
        if (!line1 || !line2) {
          return // Skip if lines don't exist
        }
      }
      
      // Use updated standards from state, fallback to angle's standard values, then hardcoded standards
      const standard = {
        value: standards[angle.name]?.value ?? angle.standardValue ?? 0,
        deviation: standards[angle.name]?.deviation ?? angle.standardDeviation ?? 0
      }
      const currentValue = angle.value || null
      const difference = currentValue !== null ? currentValue - standard.value : null
      
      let status: 'normal' | 'warning' | 'alert' = 'normal'
      if (difference !== null && standard.deviation > 0) {
        const absDeviation = Math.abs(difference)
        if (absDeviation > standard.deviation * 2) {
          status = 'alert'
        } else if (absDeviation > standard.deviation) {
          status = 'warning'
        }
      }

      // Calculate custom description based on standard deviation difference
      let customDescription = ''
      if (difference !== null && standard.deviation > 0) {
        customDescription = getMeasurementDescription(angle.name, difference / standard.deviation)
        
        // If no custom description, provide default clinical descriptions based on status
        if (!customDescription) {
          const absDeviation = Math.abs(difference / standard.deviation)
          if (absDeviation >= 2) {
            customDescription = difference > 0 ? 'Significantly increased' : 'Significantly decreased'
          } else if (absDeviation >= 1) {
            customDescription = difference > 0 ? 'Moderately increased' : 'Moderately decreased'
          }
          // No description for measurements within 1 SD (normal range) - left blank
        }
      }

      results.push({
        name: angle.name,
        description: angle.description || 'Custom angle measurement',
        currentValue,
        standardValue: standard.value,
        standardDeviation: standard.deviation,
        difference,
        unit: '°',
        type: 'angular',
        status,
        customDescription
      })
    })

    // Linear measurements - ONLY show measurements from distances tab
    const visibleDistances = distances.filter(distance => distance.visible && !distance.isCustom)
    visibleDistances.forEach(distance => {
      // Check measurement visibility for permanent presets
      if (measurementVisibility && Object.prototype.hasOwnProperty.call(measurementVisibility, distance.name) && !measurementVisibility[distance.name]) {
        return // Skip hidden measurements
      }
      
      let currentValue: number | null = null
      let status: 'normal' | 'warning' | 'alert' = 'normal'
      
      // Calculate specific measurements based on distance type
      if (currentImagePoints.length > 0 && referenceScale) {
        if (distance.type === 'specific') {
          // Calculate specific distances like Wits, 1er-NA (mm), etc.
          if (distance.name === 'Wits') {
            const oaPoint = currentImagePoints.find(p => p.name === 'OA' && p.x >= 0 && p.y >= 0)
            const obPoint = currentImagePoints.find(p => p.name === 'OB' && p.x >= 0 && p.y >= 0)
            if (oaPoint && obPoint) {
              const horizontalDistance = oaPoint.x - obPoint.x
              currentValue = Math.round((horizontalDistance / referenceScale.scaleFactor) * 100) / 100
            }
          } else if (distance.name === '1er-NA (mm)') {
            const nPoint = currentImagePoints.find(p => p.name === 'N' && p.x >= 0 && p.y >= 0)
            const aPoint = currentImagePoints.find(p => p.name === 'A' && p.x >= 0 && p.y >= 0)
            const incPoint = currentImagePoints.find(p => p.name === 'OK IS1' && p.x >= 0 && p.y >= 0)
            if (nPoint && aPoint && incPoint) {
              const pixelDistance = calculatePerpendicularDistance(incPoint, nPoint, aPoint)
              currentValue = Math.round((pixelDistance / referenceScale.scaleFactor) * 100) / 100
            }
          } else if (distance.name === '1er-NB (mm)') {
            const nPoint = currentImagePoints.find(p => p.name === 'N' && p.x >= 0 && p.y >= 0)
            const bPoint = currentImagePoints.find(p => p.name === 'B' && p.x >= 0 && p.y >= 0)
            const incPoint = currentImagePoints.find(p => p.name === 'UK IS1' && p.x >= 0 && p.y >= 0)
            if (nPoint && bPoint && incPoint) {
              const pixelDistance = calculatePerpendicularDistance(incPoint, nPoint, bPoint)
              currentValue = Math.round((pixelDistance / referenceScale.scaleFactor) * 100) / 100
            }
          } else if (distance.name === 'Kinngrübchen-NB (mm)') {
            const nPoint = currentImagePoints.find(p => p.name === 'N' && p.x >= 0 && p.y >= 0)
            const bPoint = currentImagePoints.find(p => p.name === 'B' && p.x >= 0 && p.y >= 0)
            const pogPoint = currentImagePoints.find(p => p.name === 'Pog' && p.x >= 0 && p.y >= 0)
            if (nPoint && bPoint && pogPoint) {
              const pixelDistance = calculatePerpendicularDistance(pogPoint, nPoint, bPoint)
              currentValue = Math.round((pixelDistance / referenceScale.scaleFactor) * 100) / 100
            }
          }
        } else if (distance.type === 'point_point' && distance.pointIds && distance.pointIds.length >= 2) {
          // Calculate distance between two points
          const point1 = currentImagePoints.find(p => p.id === distance.pointIds![0])
          const point2 = currentImagePoints.find(p => p.id === distance.pointIds![1])
          if (point1 && point2) {
            const pixelDistance = Math.sqrt(Math.pow(point2.x - point1.x, 2) + Math.pow(point2.y - point1.y, 2))
            currentValue = Math.round((pixelDistance / referenceScale.scaleFactor) * 100) / 100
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
              currentValue = Math.round((pixelDistance / referenceScale.scaleFactor) * 100) / 100
            }
          }
        }
      }
      
      // Use updated standards from state, fallback to distance's standard values, then hardcoded standards
      const standard = {
        value: standards[distance.name]?.value ?? distance.standardValue ?? 0,
        deviation: standards[distance.name]?.deviation ?? distance.standardDeviation ?? 0
      }
      
      const difference = currentValue !== null ? currentValue - standard.value : null
      
      if (difference !== null) {
        const absDeviation = Math.abs(difference)
        if (absDeviation > standard.deviation * 2) {
          status = 'alert'
        } else if (absDeviation > standard.deviation) {
          status = 'warning'
        }
      }

      // Calculate custom description based on standard deviation difference
      let customDescription = ''
      if (difference !== null && standard.deviation > 0) {
        customDescription = getMeasurementDescription(distance.name, difference / standard.deviation)
        
        // If no custom description, provide default clinical descriptions based on status
        if (!customDescription) {
          const absDeviation = Math.abs(difference / standard.deviation)
          if (absDeviation >= 2) {
            customDescription = difference > 0 ? 'Significantly increased' : 'Significantly decreased'
          } else if (absDeviation >= 1) {
            customDescription = difference > 0 ? 'Moderately increased' : 'Moderately decreased'
          }
          // No description for measurements within 1 SD (normal range) - left blank
        }
      }

      results.push({
        name: distance.name,
        description: getDescriptionForMeasurement(distance.name),
        currentValue,
        standardValue: standard.value,
        standardDeviation: standard.deviation,
        difference,
        unit: 'mm',
        type: 'linear',
        status,
        customDescription
      })
    })

    // Add custom distances (only if their points/lines exist)
    distances.filter(d => d.isCustom).forEach(distance => {
      // Check if required points/lines exist for this custom distance
      if (distance.type === 'point_point' && distance.pointIds) {
        const point1 = currentImagePoints.find(p => p.id === distance.pointIds![0])
        const point2 = currentImagePoints.find(p => p.id === distance.pointIds![1])
        if (!point1 || !point2) {
          return // Skip if points don't exist
        }
      } else if (distance.type === 'point_line' && distance.pointId && distance.lineId) {
        const point = currentImagePoints.find(p => p.id === distance.pointId!)
        const line = lines.find(l => l.id === distance.lineId!)
        if (!point || !line) {
          return // Skip if point or line don't exist
        }
      }
      
      // Use updated standards from state, fallback to distance's standard values, then hardcoded standards
      const standard = {
        value: standards[distance.name]?.value ?? distance.standardValue ?? 0,
        deviation: standards[distance.name]?.deviation ?? distance.standardDeviation ?? 0
      }
      const currentValue = distance.value || null
      const difference = currentValue !== null ? currentValue - standard.value : null
      
      let status: 'normal' | 'warning' | 'alert' = 'normal'
      if (difference !== null && standard.deviation > 0) {
        const absDeviation = Math.abs(difference)
        if (absDeviation > standard.deviation * 2) {
          status = 'alert'
        } else if (absDeviation > standard.deviation) {
          status = 'warning'
        }
      }

      // Calculate custom description based on standard deviation difference
      let customDescription = ''
      if (difference !== null && standard.deviation > 0) {
        customDescription = getMeasurementDescription(distance.name, difference / standard.deviation)
        
        // If no custom description, provide default clinical descriptions based on status
        if (!customDescription) {
          const absDeviation = Math.abs(difference / standard.deviation)
          if (absDeviation >= 2) {
            customDescription = difference > 0 ? 'Significantly increased' : 'Significantly decreased'
          } else if (absDeviation >= 1) {
            customDescription = difference > 0 ? 'Moderately increased' : 'Moderately decreased'
          }
          // No description for measurements within 1 SD (normal range) - left blank
        }
      }

      results.push({
        name: distance.name,
        description: distance.description || 'Custom distance measurement',
        currentValue,
        standardValue: standard.value,
        standardDeviation: standard.deviation,
        difference,
        unit: 'mm',
        type: 'linear',
        status,
        customDescription
      })
    })

    return results
  }, [angles, distances, placedPoints, referenceScale, standards, measurementVisibility, getMeasurementDescription, currentImagePoints])

  // Use refreshKey to force recalculation when needed
  const analysisResults = useMemo(() => getAnalysisResults(), [getAnalysisResults, refreshKey])
  const normalCount = analysisResults.filter(r => r.status === 'normal' && r.currentValue !== null).length
  const warningCount = analysisResults.filter(r => r.status === 'warning').length
  const alertCount = analysisResults.filter(r => r.status === 'alert').length

  const handleEditStandard = (measurementName: string) => {
    // First check if this is a custom angle or distance
    const customAngle = angles.find(angle => angle.isCustom && angle.name === measurementName)
    const customDistance = distances.find(distance => distance.isCustom && distance.name === measurementName)
    
    let standardValue = 0
    let standardDeviation = 0
    
    if (customAngle) {
      standardValue = customAngle.standardValue ?? 0
      standardDeviation = customAngle.standardDeviation ?? 0
    } else if (customDistance) {
      standardValue = customDistance.standardValue ?? 0
      standardDeviation = customDistance.standardDeviation ?? 0
    } else {
      // Fall back to standards state for built-in measurements
      const standard = standards[measurementName]
      if (standard) {
        standardValue = standard.value
        standardDeviation = standard.deviation
      } else {
        return // No standard found
      }
    }
    
    setEditValue({ value: standardValue, deviation: standardDeviation })
    setEditingStandard(measurementName)
  }

  const handleSaveStandard = () => {
    if (editingStandard) {
      const newStandards = {
        ...standards,
        [editingStandard]: {
          value: editValue.value,
          deviation: editValue.deviation
        }
      }
      setStandards(newStandards)
      
      // Update all matching angles and distances with the new standard values
      const matchingAngles = angles.filter(angle => angle.name === editingStandard)
      const matchingDistances = distances.filter(distance => distance.name === editingStandard)
      
      matchingAngles.forEach(angle => {
        updateAngle(angle.id, {
          standardValue: editValue.value,
          standardDeviation: editValue.deviation
        })
      })
      
      matchingDistances.forEach(distance => {
        updateDistance(distance.id, {
          standardValue: editValue.value,
          standardDeviation: editValue.deviation
        })
      })
      
      setEditingStandard(null)
      
      // Save to current template if available
      if (defaultTemplateId) {
        updateTemplate(defaultTemplateId, { analysisStandards: newStandards })
      }
    }
  }


  const handleDeleteMeasurement = (measurementName: string) => {
    // Check if this is a custom angle or distance
    const customAngle = angles.find(angle => angle.isCustom && angle.name === measurementName)
    const customDistance = distances.find(distance => distance.isCustom && distance.name === measurementName)
    
    if (customAngle) {
      if (confirm(`Are you sure you want to delete the custom angle "${measurementName}"?`)) {
        removeAngle(customAngle.id)
      }
    } else if (customDistance) {
      if (confirm(`Are you sure you want to delete the custom distance "${measurementName}"?`)) {
        removeDistance(customDistance.id)
      }
    } else {
      // For standard measurements, remove them from the standards state (hide them)
      if (confirm(`Are you sure you want to hide the measurement "${measurementName}"? You can reset to show it again.`)) {
        const newStandards = { ...standards }
        delete newStandards[measurementName]
        setStandards(newStandards)
      }
    }
  }

  const formatValue = (value: number | null, decimals: number = 1): string => {
    return value !== null ? value.toFixed(decimals) : '--'
  }

  const getStatusColor = (status: 'normal' | 'warning' | 'alert') => {
    switch (status) {
      case 'normal': return 'text-green-400'
      case 'warning': return 'text-yellow-400'
      case 'alert': return 'text-red-400'
    }
  }

  const getStatusDot = (status: 'normal' | 'warning' | 'alert') => {
    switch (status) {
      case 'normal': return 'bg-green-400'
      case 'warning': return 'bg-yellow-400'
      case 'alert': return 'bg-red-400'
    }
  }

  return (
    <Card className="bg-gray-800/60 border-gray-700/40">
      <CardHeader className="pb-2 px-3 pt-3">
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-sm font-medium text-white">
            <Calculator className="h-4 w-4 text-gray-400" />
            Analysis
          </CardTitle>
          <div className="flex items-center gap-2">
            <span className="text-xs text-gray-400">{placedPoints.length}/{totalPoints} pts</span>
            <DescriptionStatus />
          </div>
        </div>

        {/* Measurement Visibility Controls */}
        <div className="flex gap-2 items-center mt-1">
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-gray-500">Wits:</span>
            <button
              onClick={() => setMeasurementVisibility('Wits', !measurementVisibility?.['Wits'])}
              className={`h-5 w-5 flex items-center justify-center rounded transition-colors ${
                measurementVisibility?.['Wits'] !== false
                  ? 'bg-green-500/15 text-green-400 hover:bg-green-500/25'
                  : 'bg-gray-800 text-gray-500 hover:bg-gray-700'
              }`}
              title={`${measurementVisibility?.['Wits'] !== false ? 'Hide' : 'Show'} Wits measurement`}
            >
              {measurementVisibility?.['Wits'] !== false ? (
                <CheckCircle className="h-3 w-3" />
              ) : (
                <AlertTriangle className="h-3 w-3" />
              )}
            </button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-3 px-3 pb-3">
        {/* Progress and Status */}
        <div className="flex items-center gap-3 px-1">
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-gray-500">Progress</span>
            <span className="text-xs font-semibold text-white">{completionPercentage.toFixed(0)}%</span>
          </div>
          <div className="w-px h-3 bg-gray-700/50" />
          <div className="flex items-center gap-1">
            <div className="w-2 h-2 rounded-full bg-green-400" />
            <span className="text-xs text-gray-300">{normalCount}</span>
          </div>
          <div className="flex items-center gap-1">
            <div className="w-2 h-2 rounded-full bg-yellow-400" />
            <span className="text-xs text-gray-300">{warningCount}</span>
          </div>
          <div className="flex items-center gap-1">
            <div className="w-2 h-2 rounded-full bg-red-400" />
            <span className="text-xs text-gray-300">{alertCount}</span>
          </div>
        </div>

        {/* Analysis Results Table */}
        {analysisResults.length > 0 ? (
          <div className="rounded-md border border-gray-700/40 overflow-hidden">
            <table className="w-full text-xs" style={{ tableLayout: 'fixed' }}>
              <colgroup>
                <col style={{ width: '30%' }} />
                <col style={{ width: '18%' }} />
                <col style={{ width: '16%' }} />
                <col style={{ width: '16%' }} />
                <col style={{ width: '20%' }} />
              </colgroup>
              <thead>
                <tr className="text-gray-400 font-medium bg-gray-800/50">
                  <th className="text-left px-2 py-2">Measurement</th>
                  <th className="text-center px-1 py-2">Std</th>
                  <th className="text-center px-1 py-2">Cur</th>
                  <th className="text-center px-1 py-2">Diff</th>
                  <th className="text-right px-2 py-2">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-800/30">
                {analysisResults.map((result, idx) => (
                  <tr
                    key={result.name}
                    className={`hover:bg-gray-700/20 transition-colors ${
                      idx % 2 === 0 ? 'bg-transparent' : 'bg-gray-800/15'
                    }`}
                  >
                    {/* Measurement Name */}
                    <td className="text-left px-2 py-1.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <div className={`w-1.5 h-1.5 rounded-full shrink-0 ${result.currentValue !== null ? getStatusDot(result.status) : 'bg-gray-600'}`} />
                        <div className="min-w-0 overflow-hidden">
                          <div className="text-white font-medium truncate">{result.name}</div>
                        </div>
                      </div>
                    </td>

                    {/* Standard Value */}
                    <td className="text-center px-1 py-1.5">
                      {editingStandard === result.name ? (
                        <div className="space-y-1">
                          <Input
                            type="number"
                            value={editValue.value}
                            onChange={(e) => setEditValue(prev => ({ ...prev, value: Number(e.target.value) }))}
                            className="h-6 text-xs bg-gray-700 border-gray-600 text-white w-full"
                            step="0.1"
                          />
                          <Input
                            type="number"
                            value={editValue.deviation}
                            onChange={(e) => setEditValue(prev => ({ ...prev, deviation: Number(e.target.value) }))}
                            className="h-6 text-xs bg-gray-700 border-gray-600 text-white w-full"
                            step="0.1"
                            placeholder="±SD"
                          />
                          <Button
                            size="sm"
                            onClick={handleSaveStandard}
                            className="h-6 w-full text-xs bg-gray-600 hover:bg-gray-500 text-white"
                          >
                            Save
                          </Button>
                        </div>
                      ) : (
                        <div
                          className="cursor-pointer truncate"
                          onClick={() => handleEditStandard(result.name)}
                          title={`${result.standardValue}±${result.standardDeviation}${result.unit}`}
                        >
                          <span className="text-gray-300">{result.standardValue}</span>
                          <span className="text-gray-600">±{result.standardDeviation}</span>
                        </div>
                      )}
                    </td>

                    {/* Current Value */}
                    <td className="text-center px-1 py-1.5">
                      <span className="text-white font-medium truncate">
                        {formatValue(result.currentValue)}
                      </span>
                    </td>

                    {/* Difference */}
                    <td className="text-center px-1 py-1.5">
                      <span className={`font-medium truncate ${getStatusColor(result.status)}`}>
                        {result.difference !== null ?
                          `${result.difference > 0 ? '+' : ''}${formatValue(result.difference)}` :
                          '--'
                        }
                      </span>
                    </td>

                    {/* Actions */}
                    <td className="text-right px-2 py-1.5">
                      <div className="flex items-center justify-end gap-0.5">
                        <EditDescriptionDialog measurementName={result.name} />
                        <button
                          onClick={() => handleDeleteMeasurement(result.name)}
                          className="h-5 w-5 flex items-center justify-center rounded text-gray-600 hover:text-red-400 hover:bg-red-900/15 transition-colors shrink-0"
                          title="Delete measurement"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="text-center py-6">
            <Calculator className="h-8 w-8 text-gray-600 mx-auto mb-2" />
            <div className="text-sm text-gray-500">
              Place anatomical points to see analysis results
            </div>
          </div>
        )}

        {/* Analysis Legend */}
        <div className="flex items-center gap-3 px-1 pt-1">
          <div className="flex items-center gap-1">
            <div className="w-2 h-2 rounded-full bg-green-400" />
            <span className="text-xs text-gray-500">Normal</span>
          </div>
          <div className="flex items-center gap-1">
            <div className="w-2 h-2 rounded-full bg-yellow-400" />
            <span className="text-xs text-gray-500">Warning</span>
          </div>
          <div className="flex items-center gap-1">
            <div className="w-2 h-2 rounded-full bg-red-400" />
            <span className="text-xs text-gray-500">Alert</span>
          </div>
          <span className="text-xs text-gray-600 ml-auto">Click standard to edit</span>
        </div>
      </CardContent>
    </Card>
  )
}