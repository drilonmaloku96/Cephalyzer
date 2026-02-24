import { Template } from '../types/cephalometric'

// Standard cephalometric norms (adult averages)
const defaultStandards = {
  // Angular measurements (degrees)
  'SNA': { value: 82, deviation: 2 },
  'SNB': { value: 80, deviation: 2 },
  'ANB': { value: 2, deviation: 2 },
  'SNPg': { value: 81, deviation: 2 },
  'NSBa': { value: 130, deviation: 5 },
  'Gn-Go-Ar': { value: 121, deviation: 7 },
  'ML-NSL': { value: 32, deviation: 5 },
  'NL-NSL': { value: 8, deviation: 3 },
  'ML-NL': { value: 24, deviation: 4 },
  'H-Winkel': { value: 7, deviation: 4 },
  'Nasolabialwinkel': { value: 102, deviation: 8 },
  'Interinzisalwinkel': { value: 131, deviation: 6 },
  '1er-NA': { value: 22, deviation: 4 },
  '1er-NB': { value: 25, deviation: 4 },
  
  // Linear measurements (mm)
  'Wits': { value: 0, deviation: 2 },
  '1er-NA (mm)': { value: 4, deviation: 2 },
  '1er-NB (mm)': { value: 4, deviation: 2 },
  'Kinngrübchen-NB (mm)': { value: 4, deviation: 2 }
}

export const defaultTemplates: Template[] = [
  {
    id: 'standard-cephalometric',
    name: 'Standard Cephalometric Analysis',
    description: 'Complete cephalometric analysis with all primary landmarks, reference lines, and angular measurements',
    version: 2,
    createdAt: new Date('2024-01-01'),
    analysisStandards: defaultStandards,
    points: [
      // Reference Points
      { name: 'IP1', description: 'Initial reference point for measurement standardization', type: 'reference', visible: true },
      { name: 'IP2', description: 'Secondary reference point for angular and linear measurements', type: 'reference', visible: true },
      
      // Primary Skeletal Landmarks
      { name: 'N', description: 'Nasion - Most anterior point of frontonasal suture', type: 'standard', visible: true },
      { name: 'S', description: 'Sella - Center of sella turcica', type: 'standard', visible: true },
      { name: 'A', description: 'A Point (Subspinale) - Deepest point on anterior maxillary alveolar process', type: 'standard', visible: true },
      { name: 'B', description: 'B Point (Supramentale) - Deepest point on anterior mandibular symphysis', type: 'standard', visible: true },
      { name: 'Ba', description: 'Basion - Lowest point on anterior rim of foramen magnum', type: 'standard', visible: true },
      { name: 'Ar', description: 'Articulare - Intersection of posterior ramus and inferior cranial base', type: 'standard', visible: true },
      
      // Temporal Reference Points
      { name: 'T1', description: 'First temporal reference point', type: 'reference', visible: true },
      { name: 'T2', description: 'Second temporal reference point', type: 'reference', visible: true },
      
      // Mandibular Landmarks
      { name: 'Me', description: 'Menton - Most inferior point of mandibular symphysis', type: 'standard', visible: true },
      { name: 'Pog', description: 'Pogonion - Most anterior point of mandibular symphysis', type: 'standard', visible: true },
      { name: 'Gn', description: 'Gnathion - Most anterior-inferior point of mandibular symphysis', type: 'standard', visible: true },
      { name: 'Go', description: 'Gonion - Most posterior-inferior point of mandibular angle (calculated as intersection of T1-Ar and T2-Me lines)', type: 'intersection', visible: true },
      
      // Maxillary Reference Points
      { name: 'Spa', description: 'Spina Nasalis Anterior - Tip of anterior nasal spine', type: 'standard', visible: true },
      { name: 'Spp', description: 'Spina Nasalis Posterior - Tip of posterior nasal spine', type: 'standard', visible: true },
      
      // Dental Landmarks
      { name: 'OK IS1', description: 'Upper Central Incisor Edge - Incisal edge of maxillary central incisor', type: 'standard', visible: true },
      { name: 'OK Ap1', description: 'Upper Central Incisor Apex - Root apex of maxillary central incisor', type: 'standard', visible: true },
      { name: 'UK IS1', description: 'Lower Central Incisor Edge - Incisal edge of mandibular central incisor', type: 'standard', visible: true },
      { name: 'UK AP1', description: 'Lower Central Incisor Apex - Root apex of mandibular central incisor', type: 'standard', visible: true },
      { name: 'LM Cusp', description: 'Lower Molar Cusp - Mesial cusp tip of mandibular first molar (essential for occlusal plane and Wits calculations)', type: 'standard', visible: true },
      
      // Constructed Intersection Points  
      { name: 'OA', description: 'Intersection point with A Point line', type: 'intersection', visible: true },
      { name: 'OB', description: 'Intersection point with B Point line', type: 'intersection', visible: true },
      
      // Soft Tissue Landmarks (17 Essential Points)
      { name: 'G\'', description: 'Soft Tissue Glabella - Most prominent point of soft tissue forehead (Starting point)', type: 'soft_tissue', visible: true },
      { name: 'N\'', description: 'Soft Tissue Nasion - Deepest point of nasofrontal angle (Forehead-nose transition)', type: 'soft_tissue', visible: true },
      { name: 'NSp', description: 'Nasal Spine - Soft tissue nasal spine point', type: 'soft_tissue', visible: true },
      { name: 'Prn', description: 'Pronasale - Most protruded point of nose tip (Nasal apex)', type: 'soft_tissue', visible: true },
      { name: 'Columella', description: 'Base of nasal columella (Nose base transition point)', type: 'soft_tissue', visible: true },
      { name: 'Columella 2', description: 'Secondary columella reference point', type: 'soft_tissue', visible: true },
      { name: 'Sn', description: 'Subnasale - Junction between nose and upper lip (Nose-lip transition)', type: 'soft_tissue', visible: true },
      { name: 'Supralabiale', description: 'Upper lip curve point (Upper lip contour control)', type: 'soft_tissue', visible: true },
      { name: 'Ls', description: 'Labrale Superius - Most anterior point of upper lip (Upper lip prominence)', type: 'soft_tissue', visible: true },
      { name: 'Ls2', description: 'Secondary upper lip reference point', type: 'soft_tissue', visible: true },
      { name: 'Stomion', description: 'Junction point where lips meet (Lip separation point)', type: 'soft_tissue', visible: true },
      { name: 'Li', description: 'Labrale Inferius - Most anterior point of lower lip (Lower lip prominence)', type: 'soft_tissue', visible: true },
      { name: 'Li2', description: 'Secondary lower lip reference point', type: 'soft_tissue', visible: true },
      { name: 'Infralabiale', description: 'Lower lip curve point (Lower lip contour control)', type: 'soft_tissue', visible: true },
      { name: 'Pog\'', description: 'Pogonion Mollis - Most anterior point of soft tissue chin (Chin prominence)', type: 'soft_tissue', visible: true },
      { name: 'Gn\'', description: 'Soft Tissue Gnathion - Most anterior-inferior point of soft tissue chin', type: 'soft_tissue', visible: true },
      { name: 'Me\'', description: 'Menton Mollis - Most inferior point of soft tissue chin (Endpoint)', type: 'soft_tissue', visible: true }
    ],
    lines: [
      // Primary Reference Lines
      { name: 'S-N Line', pointNames: ['S', 'N'], visible: false },
      { name: 'N-A Line', pointNames: ['N', 'A'], visible: false },
      { name: 'N-B Line', pointNames: ['N', 'B'], visible: false },
      { name: 'N-Pg Line', pointNames: ['N', 'Pog'], visible: false },
      { name: 'S-Ba Line', pointNames: ['S', 'Ba'], visible: false },

      // Jaw Reference Lines
      { name: 'Spa-Spp Line', pointNames: ['Spa', 'Spp'], visible: false },
      { name: 'T1-Ar Line', pointNames: ['T1', 'Ar'], visible: false },
      { name: 'T2-Me Line', pointNames: ['T2', 'Me'], visible: false },
      { name: 'Go-Gn Line', pointNames: ['Go', 'Gn'], visible: false },
      { name: 'Gn-Ar Line', pointNames: ['Gn', 'Ar'], visible: false },

      // Dental Reference Lines
      { name: 'OK Incisor Long Axis', pointNames: ['OK IS1', 'OK Ap1'], visible: false },
      { name: 'UK Incisor Long Axis', pointNames: ['UK IS1', 'UK AP1'], visible: false },
      { name: 'Occlusal Plane', pointNames: ['LM Cusp', 'UK IS1'], visible: false },

      // Construction Lines for Intersections
      { name: 'IP1-IP2 Reference', pointNames: ['IP1', 'IP2'], visible: false },

      // Soft Tissue Reference Lines
      { name: 'N\'-Pog\' Line', pointNames: ['N\'', 'Pog\''], visible: false },

      // Aesthetic Lines
      { name: 'Prn-Pog\' Line', pointNames: ['Prn', 'Pog\''], visible: true, color: 'orange' }
    ],
    angles: [
      // Angular Measurements
      { name: 'SNA', description: 'Angle between Sella-Nasion line and Nasion-A point line (Maxillary prognathism)', type: 'line_line', visible: true },
      { name: 'SNB', description: 'Angle between Sella-Nasion line and Nasion-B point line (Mandibular prognathism)', type: 'line_line', visible: true },
      { name: 'ANB', description: 'Angle between Nasion-A point line and Nasion-B point line (Maxillomandibular relationship)', type: 'line_line', visible: true },
      { name: 'SNPg', description: 'Angle between Sella-Nasion line and Nasion-Pogonion line (Mandibular prognathism alternative)', type: 'line_line', visible: true },
      { name: 'NSBa', description: 'Angle between Nasion-Sella line and Sella-Basion line (Cranial base angle)', type: 'line_line', visible: true },
      { name: 'Gn-Go-Ar', description: 'Angle of intersection between Gnathion-Gonion line and Gonion-Articulare line (Mandibular plane angle)', type: 'line_line', visible: true },
      { name: 'ML-NSL', description: 'Angle between Mandibular line (T2-Menton) and Nasion-Sella line (Mandibular plane to cranial base)', type: 'line_line', visible: true },
      { name: 'NL-NSL', description: 'Angle between Maxillary line (Spa-Spp) and Nasion-Sella line (Maxillary plane to cranial base)', type: 'line_line', visible: true },
      { name: 'ML-NL', description: 'Angle between Mandibular line (T2-Menton) and Maxillary line (Intermaxillary angle)', type: 'line_line', visible: true },
      { name: 'H-Winkel', description: 'H-angle measuring facial convexity (Facial plane and H-line)', type: 'line_line', visible: true },
      { name: 'Nasolabialwinkel', description: 'Angle between nasal base and upper lip (Nasolabial angle)', type: 'three_point', visible: true },
      { name: 'Interinzisalwinkel', description: 'Angle between upper and lower incisor long axes (Interincisal angle)', type: 'line_line', visible: true },
      { name: '1er-NA', description: 'Angle between upper incisor long axis and Nasion-A point line (Upper incisor inclination)', type: 'line_line', visible: true },
      { name: '1er-NB', description: 'Angle between lower incisor long axis and Nasion-B point line (Lower incisor inclination)', type: 'line_line', visible: true },
      
      // Soft Tissue Angular Measurements
      { name: 'G\'-Sn-Pog\'', description: 'Facial convexity angle (Soft tissue facial angle)', type: 'three_point', visible: true },
      { name: 'N\'-Prn-Pog\'', description: 'Nasal prominence angle', type: 'three_point', visible: true },
      { name: 'Mentolabial Angle', description: 'Angle between lower lip and chin', type: 'three_point', visible: true }
    ]
  }
]