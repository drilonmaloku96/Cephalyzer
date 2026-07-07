import { MeasurementDescription } from '../types/cephalometric'

// Comprehensive clinical descriptions for standard cephalometric measurements
// Based on established orthodontic and cephalometric analysis principles
export const defaultMeasurementDescriptions: Record<string, MeasurementDescription> = {
  'SNA': {
    negative2SD: 'Severe maxillary retrognathism indicating Class III skeletal pattern.',
    negative1SD: 'Moderate maxillary retrognathism, consider advancement procedures.',
    positive1SD: 'Mild maxillary prognathism within acceptable limits.',
    positive2SD: 'Significant maxillary prognathism indicating Class II skeletal pattern.'
  },

  'SNB': {
    negative2SD: 'Severe mandibular retrognathism with Class II skeletal pattern.',
    negative1SD: 'Moderate mandibular retrognathism, consider advancement treatment.',
    positive1SD: 'Mild mandibular prognathism, monitor growth pattern.',
    positive2SD: 'Significant mandibular prognathism with Class III pattern.'
  },

  'ANB': {
    negative2SD: 'Severe Class III skeletal pattern, surgical intervention often required.',
    negative1SD: 'Moderate Class III pattern, growth modification indicated.',
    positive1SD: 'Mild Class II pattern, functional appliances may help.',
    positive2SD: 'Severe Class II pattern with significant jaw discrepancy.'
  },

  'SNPg': {
    negative2SD: 'Severe chin retrusion with poor facial projection.',
    negative1SD: 'Moderate chin retrusion, consider advancement procedures.',
    positive1SD: 'Mild chin prominence with good facial balance.',
    positive2SD: 'Excessive chin prominence affecting facial harmony.'
  },

  'NSBa': {
    negative2SD: 'Acute cranial base angle predisposing to Class II pattern.',
    negative1SD: 'Moderately acute cranial base, monitor jaw relationships.',
    positive1SD: 'Mildly obtuse cranial base, favorable for development.',
    positive2SD: 'Significantly obtuse cranial base predisposing to Class III.'
  },

  'Gn-Go-Ar': {
    negative2SD: 'Severe horizontal growth pattern with deep bite tendency.',
    negative1SD: 'Moderate horizontal growth with good muscle function.',
    positive1SD: 'Mild vertical growth tendency, monitor for open bite.',
    positive2SD: 'Strong vertical growth pattern with open bite risk.'
  },

  'ML-NSL': {
    negative2SD: 'Low mandibular plane with deep bite tendency.',
    negative1SD: 'Moderate horizontal growth with efficient function.',
    positive1SD: 'Mild vertical tendency, monitor posterior bite.',
    positive2SD: 'High mandibular plane with open bite tendency.'
  },

  'NL-NSL': {
    negative2SD: 'Severely upward tilted maxillary plane, associated with deep bite tendency.',
    negative1SD: 'Moderately upward tilted maxillary plane, monitor vertical dimension.',
    positive1SD: 'Mildly downward tilted maxillary plane, acceptable variation.',
    positive2SD: 'Severely downward tilted maxillary plane with open bite tendency.'
  },

  'ML-NL': {
    negative2SD: 'Severely convergent jaw bases with deep bite pattern.',
    negative1SD: 'Moderately convergent jaw bases, deep bite tendency.',
    positive1SD: 'Mildly divergent jaw bases, open bite tendency.',
    positive2SD: 'Severely divergent jaw bases with open bite pattern.'
  },

  'H-Winkel': {
    negative2SD: 'Severely concave profile with Class III characteristics.',
    negative1SD: 'Moderately concave profile, slight Class III tendency.',
    positive1SD: 'Mildly convex profile with acceptable harmony.',
    positive2SD: 'Severely convex profile with Class II characteristics.'
  },

  'Nasolabialwinkel': {
    negative2SD: 'Acute nasolabial angle with lip protrusion.',
    negative1SD: 'Moderately acute angle, monitor lip competence.',
    positive1SD: 'Mildly obtuse angle with good facial harmony.',
    positive2SD: 'Severely obtuse angle indicating lip retrusion.'
  },

  'Interinzisalwinkel': {
    negative2SD: 'Severely proclined incisors with lip incompetence risk.',
    negative1SD: 'Moderately proclined incisors, monitor stability.',
    positive1SD: 'Mildly retroclined incisors, stable occlusion.',
    positive2SD: 'Severely retroclined incisors indicating over-retraction.'
  },

  '1er-NA': {
    negative2SD: 'Severely retroclined upper incisors affecting function.',
    negative1SD: 'Moderately retroclined upper incisors.',
    positive1SD: 'Mildly proclined upper incisors, acceptable range.',
    positive2SD: 'Severely proclined upper incisors with trauma risk.'
  },

  '1er-NB': {
    negative2SD: 'Severely retroclined lower incisors affecting support.',
    negative1SD: 'Moderately retroclined lower incisors.',
    positive1SD: 'Mildly proclined lower incisors, acceptable range.',
    positive2SD: 'Severely proclined lower incisors with periodontal risk.'
  },

  'Wits': {
    negative2SD: 'Severe Class III appraisal, surgical correction often needed.',
    negative1SD: 'Moderate Class III appraisal, functional treatment indicated.',
    positive1SD: 'Mild Class II appraisal, functional treatment may help.',
    positive2SD: 'Severe Class II appraisal requiring combined treatment.'
  },

  '1er-NA (mm)': {
    negative2SD: 'Upper incisor excessively retruded behind NA line.',
    negative1SD: 'Upper incisor moderately retruded, monitor function.',
    positive1SD: 'Upper incisor mildly protruded, acceptable range.',
    positive2SD: 'Upper incisor excessively protruded with trauma risk.'
  },

  '1er-NB (mm)': {
    negative2SD: 'Lower incisor excessively retruded affecting guidance.',
    negative1SD: 'Lower incisor moderately retruded, monitor function.',
    positive1SD: 'Lower incisor mildly protruded, maintain hygiene.',
    positive2SD: 'Lower incisor excessively protruded with periodontal risk.'
  },

  'Kinngrübchen-NB (mm)': {
    negative2SD: 'Severe chin retrusion affecting facial profile.',
    negative1SD: 'Moderate chin retrusion, consider advancement.',
    positive1SD: 'Mild chin prominence with good balance.',
    positive2SD: 'Excessive chin prominence requiring reduction.'
  }
}

// Function to populate default descriptions for all standard measurements
export const populateDefaultDescriptions = (setMeasurementDescription: (name: string, descriptions: MeasurementDescription) => void) => {
  console.log(`🔍 Populating default descriptions for ${Object.keys(defaultMeasurementDescriptions).length} measurements`)
  
  Object.entries(defaultMeasurementDescriptions).forEach(([measurementName, descriptions]) => {
    setMeasurementDescription(measurementName, descriptions)
    console.log(`✅ Populated descriptions for: ${measurementName}`)
  })
  
  console.log('🎉 All default measurement descriptions have been populated!')
}