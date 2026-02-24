import { StateCreator, ImageState, ImageActions } from './types'

/**
 * Image slice for managing image state and viewport
 */
export const createImageSlice: StateCreator<ImageState & ImageActions> = (set, get) => ({
  // State
  currentImage: null,
  currentImagePath: null,
  images: [],
  viewport: { scale: 1, translateX: 0, translateY: 0 },

  // Actions
  setCurrentImage: (image, imagePath) => {
    set({
      currentImage: image,
      currentImagePath: imagePath || null
    })

    // Auto-load standard template when image is set (but not when loading ceph file)
    if (image && !get().isLoadingCephFile) {
      try {
        const state = get()
        if (state.defaultTemplateId) {
          const defaultTemplate = state.templates.find(
            (t) => t.id === state.defaultTemplateId
          )
          if (defaultTemplate) {
            console.log('Auto-loading default template:', defaultTemplate.name)
            state.loadTemplate(defaultTemplate.id)
          }
        }
      } catch (error) {
        console.error('Error auto-loading default template:', error)
      }
    }
  },

  addImage: (image) =>
    set((state) => ({
      images: [...state.images, image]
    })),

  updateImageSettings: (id, settings) =>
    set((state) => ({
      images: state.images.map((img) => (img.id === id ? { ...img, ...settings } : img)),
      currentImage:
        state.currentImage?.id === id
          ? { ...state.currentImage, ...settings }
          : state.currentImage
    })),

  setViewport: (transform) => set({ viewport: transform })
})
