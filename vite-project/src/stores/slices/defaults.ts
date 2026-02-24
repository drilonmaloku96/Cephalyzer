import { Angle, Distance } from '../../types/cephalometric'

/**
 * Create default angle measurements from standard cephalometric analysis
 */
export const createDefaultAngles = (): Angle[] => {
  return [
    {
      id: 'sna-angle',
      name: 'SNA',
      description: 'Sella-Nasion-A point angle',
      type: 'three_point',
      pointIds: ['S', 'N', 'A'],
      visible: true,
      isCustom: false,
      standardValue: 82,
      standardDeviation: 2
    },
    {
      id: 'snb-angle',
      name: 'SNB',
      description: 'Sella-Nasion-B point angle',
      type: 'three_point',
      pointIds: ['S', 'N', 'B'],
      visible: true,
      isCustom: false,
      standardValue: 80,
      standardDeviation: 2
    },
    {
      id: 'anb-angle',
      name: 'ANB',
      description: 'A point-Nasion-B point angle',
      type: 'three_point',
      pointIds: ['A', 'N', 'B'],
      visible: true,
      isCustom: false,
      standardValue: 2,
      standardDeviation: 2
    },
    {
      id: 'snpg-angle',
      name: 'SNPg',
      description: 'Sella-Nasion-Pogonion angle',
      type: 'three_point',
      pointIds: ['S', 'N', 'Pog'],
      visible: true,
      isCustom: false,
      standardValue: 81,
      standardDeviation: 2
    },
    {
      id: 'ns-ba-angle',
      name: 'NSBa',
      description: 'Nasion-Sella-Basion angle',
      type: 'three_point',
      pointIds: ['N', 'S', 'Ba'],
      visible: true,
      isCustom: false,
      standardValue: 130,
      standardDeviation: 5
    },
    {
      id: 'gn-go-ar-angle',
      name: 'Gn-Go-Ar',
      description: 'Gnathion-Gonion-Articulare angle',
      type: 'three_point',
      pointIds: ['Gn', 'Go', 'Ar'],
      visible: true,
      isCustom: false,
      standardValue: 130,
      standardDeviation: 7
    },
    {
      id: 'ml-nsl-angle',
      name: 'ML-NSL',
      description: 'Mandibular line to Nasion-Sella line angle',
      type: 'line_line',
      lineIds: ['T2-Me Line', 'S-N Line'],
      visible: true,
      isCustom: false,
      standardValue: 32,
      standardDeviation: 5
    },
    {
      id: 'nl-nsl-angle',
      name: 'NL-NSL',
      description: 'Nasal line to Nasion-Sella line angle',
      type: 'line_line',
      lineIds: ['Spa-Spp Line', 'S-N Line'],
      visible: true,
      isCustom: false,
      standardValue: 8,
      standardDeviation: 3
    },
    {
      id: 'ml-nl-angle',
      name: 'ML-NL',
      description: 'Mandibular line to Nasal line angle',
      type: 'line_line',
      lineIds: ['T2-Me Line', 'Spa-Spp Line'],
      visible: true,
      isCustom: false,
      standardValue: 24,
      standardDeviation: 4
    },
    {
      id: 'interinzisalwinkel-angle',
      name: 'Interinzisalwinkel',
      description: 'Interincisal angle',
      type: 'line_line',
      lineIds: ['OK Incisor Long Axis', 'UK Incisor Long Axis'],
      visible: true,
      isCustom: false,
      standardValue: 131,
      standardDeviation: 6
    },
    {
      id: '1er-na-angle',
      name: '1er-NA',
      description: 'Upper incisor to NA line angle',
      type: 'line_line',
      lineIds: ['OK Incisor Long Axis', 'N-A Line'],
      visible: true,
      isCustom: false,
      standardValue: 22,
      standardDeviation: 4
    },
    {
      id: '1er-nb-angle',
      name: '1er-NB',
      description: 'Lower incisor to NB line angle',
      type: 'line_line',
      lineIds: ['UK Incisor Long Axis', 'N-B Line'],
      visible: true,
      isCustom: false,
      standardValue: 25,
      standardDeviation: 4
    }
  ]
}

/**
 * Create default distance measurements from standard cephalometric analysis
 */
export const createDefaultDistances = (): Distance[] => {
  return [
    {
      id: 'wits-distance',
      name: 'Wits',
      description: 'Wits appraisal - anteroposterior jaw relationship',
      type: 'specific',
      visible: true,
      isCustom: false,
      standardValue: 0,
      standardDeviation: 2
    },
    {
      id: '1er-na-distance',
      name: '1er-NA (mm)',
      description: 'Upper incisor to NA line distance',
      type: 'specific',
      visible: true,
      isCustom: false,
      standardValue: 4,
      standardDeviation: 2
    },
    {
      id: '1er-nb-distance',
      name: '1er-NB (mm)',
      description: 'Lower incisor to NB line distance',
      type: 'specific',
      visible: true,
      isCustom: false,
      standardValue: 4,
      standardDeviation: 2
    },
    {
      id: 'kinngruebchen-nb-distance',
      name: 'Kinngrübchen-NB (mm)',
      description: 'Pogonion to NB line distance',
      type: 'specific',
      visible: true,
      isCustom: false,
      standardValue: 4,
      standardDeviation: 2
    }
  ]
}
