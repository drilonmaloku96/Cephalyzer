import { StateCreator, LinesState, LinesActions } from './types'
import { generateId, saveTemplatesToStorage } from './utils'

/**
 * Lines slice for managing line connections between points
 */
export const createLinesSlice: StateCreator<LinesState & LinesActions> = (set, get) => ({
  // State
  lines: [],
  selectedLineId: null,
  linesVisible: true,

  // Actions
  addLine: (line) =>
    set((state) => ({
      lines: [...state.lines, { ...line, id: generateId() }],
      isConfigurationModified: true
    })),

  updateLine: (id, updates) =>
    set((state) => {
      const updatedLines = state.lines.map((line) =>
        line.id === id ? { ...line, ...updates } : line
      )

      // Sync linesVisible when individual line visibility changes
      const linesVisible =
        'visible' in updates ? updatedLines.some((l) => l.visible) : state.linesVisible

      // Also update the template if this is the default template
      if (state.defaultTemplateId) {
        const currentTemplate = state.templates.find(
          (t) => t.id === state.defaultTemplateId
        )
        if (currentTemplate) {
          const updatedLine = updatedLines.find((l) => l.id === id)
          if (updatedLine) {
            // Update the template's line visibility
            const updatedTemplateLines = currentTemplate.lines.map((templateLine) =>
              templateLine.name === updatedLine.name
                ? { ...templateLine, visible: updatedLine.visible }
                : templateLine
            )

            // Update the template in the templates array
            const updatedTemplates = state.templates.map((template) =>
              template.id === state.defaultTemplateId
                ? { ...template, lines: updatedTemplateLines }
                : template
            )

            // Save to localStorage
            saveTemplatesToStorage(updatedTemplates)

            return {
              lines: updatedLines,
              templates: updatedTemplates,
              linesVisible
            }
          }
        }
      }

      return {
        lines: updatedLines,
        isConfigurationModified: true,
        linesVisible
      }
    }),

  removeLine: (id) =>
    set((state) => ({
      lines: state.lines.filter((line) => line.id !== id),
      isConfigurationModified: true,
      selectedLineId: state.selectedLineId === id ? null : state.selectedLineId
    })),

  setSelectedLine: (id) => set({ selectedLineId: id }),

  toggleLinesVisibility: () =>
    set((state) => {
      const newVisible = !state.linesVisible
      return {
        linesVisible: newVisible,
        lines: state.lines.map((l) => ({ ...l, visible: newVisible }))
      }
    })
})
