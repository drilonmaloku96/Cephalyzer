import { StateCreator, PatientState, PatientActions } from './types'

/**
 * Patient slice for managing patient data
 */
export const createPatientSlice: StateCreator<PatientState & PatientActions> = (
  set
) => ({
  // State
  patientName: null,
  clinicalNotes: '',

  // Actions
  setPatientName: (name) => {
    set({ patientName: name })
  },

  setClinicalNotes: (notes) => {
    set({ clinicalNotes: notes })
  }
})
