import { useCallback, useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Progress } from '@/components/ui/progress'
import { Upload, X, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { useCephalometricStore } from '@/stores/cephalometric'
import { CephalometricImage } from '@/types/cephalometric'
import { convertTiffToPng, isTiffFile } from '@/lib/tiff-converter'
import { safeValidateCephFile } from '@/lib/ceph-validation'
import { isEmbedded } from '@/lib/embed'
import { trackImageUpload } from '@/lib/analytics'
import { FILE_SIZE_LIMITS, ERROR_MESSAGES, FILE_SIGNATURES } from '@/lib/constants'

declare global {
  interface Window {
    electronAPI?: {
      showOpenDialog: (options: {
        title: string
        defaultPath?: string
        filters: { name: string; extensions: string[] }[]
        properties: string[]
      }) => Promise<{ canceled: boolean; filePaths: string[] }>
      isElectron: boolean
    }
  }
}

/**
 * Validates file signature (magic bytes) to ensure file is actually the claimed type
 */
async function validateFileSignature(file: File): Promise<{ valid: boolean; detectedType?: string }> {
  return new Promise((resolve) => {
    const reader = new FileReader()

    reader.onload = (event) => {
      const arrayBuffer = event.target?.result as ArrayBuffer
      const bytes = new Uint8Array(arrayBuffer)

      // Check PNG signature
      if (bytes.length >= 4 &&
          bytes[0] === FILE_SIGNATURES.PNG[0] &&
          bytes[1] === FILE_SIGNATURES.PNG[1] &&
          bytes[2] === FILE_SIGNATURES.PNG[2] &&
          bytes[3] === FILE_SIGNATURES.PNG[3]) {
        resolve({ valid: true, detectedType: 'PNG' })
        return
      }

      // Check JPEG signature
      if (bytes.length >= 3 &&
          bytes[0] === FILE_SIGNATURES.JPEG[0] &&
          bytes[1] === FILE_SIGNATURES.JPEG[1] &&
          bytes[2] === FILE_SIGNATURES.JPEG[2]) {
        resolve({ valid: true, detectedType: 'JPEG' })
        return
      }

      // Check GIF 87a signature
      if (bytes.length >= 6 &&
          bytes[0] === FILE_SIGNATURES.GIF_87a[0] &&
          bytes[1] === FILE_SIGNATURES.GIF_87a[1] &&
          bytes[2] === FILE_SIGNATURES.GIF_87a[2] &&
          bytes[3] === FILE_SIGNATURES.GIF_87a[3] &&
          bytes[4] === FILE_SIGNATURES.GIF_87a[4] &&
          bytes[5] === FILE_SIGNATURES.GIF_87a[5]) {
        resolve({ valid: true, detectedType: 'GIF' })
        return
      }

      // Check GIF 89a signature
      if (bytes.length >= 6 &&
          bytes[0] === FILE_SIGNATURES.GIF_89a[0] &&
          bytes[1] === FILE_SIGNATURES.GIF_89a[1] &&
          bytes[2] === FILE_SIGNATURES.GIF_89a[2] &&
          bytes[3] === FILE_SIGNATURES.GIF_89a[3] &&
          bytes[4] === FILE_SIGNATURES.GIF_89a[4] &&
          bytes[5] === FILE_SIGNATURES.GIF_89a[5]) {
        resolve({ valid: true, detectedType: 'GIF' })
        return
      }

      // Check TIFF Little Endian signature
      if (bytes.length >= 4 &&
          bytes[0] === FILE_SIGNATURES.TIFF_LE[0] &&
          bytes[1] === FILE_SIGNATURES.TIFF_LE[1] &&
          bytes[2] === FILE_SIGNATURES.TIFF_LE[2] &&
          bytes[3] === FILE_SIGNATURES.TIFF_LE[3]) {
        resolve({ valid: true, detectedType: 'TIFF' })
        return
      }

      // Check TIFF Big Endian signature
      if (bytes.length >= 4 &&
          bytes[0] === FILE_SIGNATURES.TIFF_BE[0] &&
          bytes[1] === FILE_SIGNATURES.TIFF_BE[1] &&
          bytes[2] === FILE_SIGNATURES.TIFF_BE[2] &&
          bytes[3] === FILE_SIGNATURES.TIFF_BE[3]) {
        resolve({ valid: true, detectedType: 'TIFF' })
        return
      }

      // No known signature found
      resolve({ valid: false })
    }

    reader.onerror = () => {
      resolve({ valid: false })
    }

    // Read first 8 bytes for signature checking
    reader.readAsArrayBuffer(file.slice(0, 8))
  })
}

export function ImageUpload() {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [showPatientDialog, setShowPatientDialog] = useState(false)
  const [pendingFile, setPendingFile] = useState<{ file: File; originalPath?: string } | null>(null)
  const [patientNameInput, setPatientNameInput] = useState('')
  const [isProcessing, setIsProcessing] = useState(false)
  const [conversionProgress, setConversionProgress] = useState(0)
  const { currentImage, setCurrentImage, addImage, getDefaultUploadPath, setPatientName, patientName, loadCephFile } = useCephalometricStore()

  // Stable refs so the once-registered parent-message listener always calls the
  // latest handlers without re-subscribing (the effect below runs once, [])
  const processFileRef = useRef<((file: File, originalPath?: string) => Promise<void>) | null>(null)
  const setPatientNameRef = useRef(setPatientName)
  const loadCephFileRef = useRef(loadCephFile)
  setPatientNameRef.current = setPatientName
  loadCephFileRef.current = loadCephFile

  // Bridge: DentVault (parent window) pushes images and saved analyses into the iframe
  useEffect(() => {
    const handleMessage = async (event: MessageEvent) => {
      const data = event.data
      if (!data || typeof data !== 'object') return

      if (data.type === 'LOAD_IMAGE') {
        try {
          if (data.patientName) setPatientNameRef.current(data.patientName)
          const name = data.name || 'cephalometric-image'
          let file: File
          if (typeof data.url === 'string' && data.url.startsWith('data:')) {
            // Decode data: URLs directly — WKWebView's fetch() chokes on them
            const commaIdx = data.url.indexOf(',')
            const mime = data.url.slice(5, commaIdx).split(';')[0] || 'application/octet-stream'
            const binary = atob(data.url.slice(commaIdx + 1))
            const bytes = new Uint8Array(binary.length)
            for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
            file = new File([bytes], name, { type: mime })
          } else {
            const response = await fetch(data.url)
            const blob = await response.blob()
            file = new File([blob], name, { type: blob.type })
          }
          await processFileRef.current?.(file)
        } catch (error) {
          console.error('Failed to load image from parent:', error)
          toast.error('Failed to load the image from the vault')
        }
      } else if (data.type === 'LOAD_CEPH') {
        try {
          if (data.patientName) setPatientNameRef.current(data.patientName)
          const parsed = JSON.parse(data.content)
          const validation = safeValidateCephFile(parsed)
          if (!validation.success || !validation.data) {
            toast.error(validation.error || 'Invalid .ceph file', {
              description: validation.details?.join('\n')
            })
            return
          }
          await loadCephFileRef.current(validation.data)
        } catch (error) {
          console.error('Failed to load .ceph from parent:', error)
          toast.error('Failed to load the analysis from the vault')
        }
      }
    }

    window.addEventListener('message', handleMessage)
    // Tell the parent the bridge is listening — it must not post LOAD_* before this
    if (isEmbedded()) {
      window.parent.postMessage({ type: 'CEPH_READY' }, '*')
    }
    return () => window.removeEventListener('message', handleMessage)
  }, [])

  // Extracted file processing logic to be reused
  const processFile = useCallback(async (file: File, originalPath?: string) => {
    setIsProcessing(true)
    setConversionProgress(0)

    try {
      // Clean up previous image URL if it exists
      if (currentImage?.url) {
        try {
          URL.revokeObjectURL(currentImage.url)
        } catch {
          // Ignore errors when revoking data URLs
          console.log('Could not revoke previous image URL (might be data URL)')
        }
      }

      // 1. File size validation (before any processing)
      const fileSizeMB = file.size / (1024 * 1024)
      if (fileSizeMB > FILE_SIZE_LIMITS.MAX_IMAGE_SIZE_MB) {
        toast.error(
          `Image file is too large (${fileSizeMB.toFixed(1)} MB). Maximum size is ${FILE_SIZE_LIMITS.MAX_IMAGE_SIZE_MB} MB.`
        )
        setIsProcessing(false)
        return
      }
      setConversionProgress(10)

      // 2. Basic file type validation
      const fileName = file.name.toLowerCase()
      const isValidExtension =
        fileName.endsWith('.tif') ||
        fileName.endsWith('.tiff') ||
        fileName.endsWith('.jpg') ||
        fileName.endsWith('.jpeg') ||
        fileName.endsWith('.png') ||
        fileName.endsWith('.gif')

      if (!isValidExtension && !file.type.startsWith('image/')) {
        toast.error(ERROR_MESSAGES.INVALID_FILE_TYPE + ' Supported formats: PNG, JPG, JPEG, GIF, TIF, TIFF')
        setIsProcessing(false)
        return
      }
      setConversionProgress(20)

      // 3. Validate file signature (magic bytes) for security
      const signatureValidation = await validateFileSignature(file)
      if (!signatureValidation.valid) {
        toast.error(
          `File appears to be invalid or corrupted. Please select a valid image file.`
        )
        setIsProcessing(false)
        return
      }
      setConversionProgress(30)

      console.log('File validation passed:', {
        filename: file.name,
        mimeType: file.type,
        size: file.size,
        detectedType: signatureValidation.detectedType,
        originalPath
      })

      // Handle TIF/TIFF files with async processing
      if (isTiffFile(file)) {
        try {
          console.log('Processing TIF/TIFF file:', file.name)
          setConversionProgress(40)

          // Show progress toast for TIFF conversion
          const toastId = toast.loading('Converting TIFF image...', {
            description: 'This may take 5-10 seconds for large files'
          })

          // Convert TIF/TIFF to PNG data URL
          setConversionProgress(50)
          const imageUrl = await convertTiffToPng(file)
          setConversionProgress(80)

          // Load the converted image to get actual dimensions
          const img = new Image()
          img.onload = () => {
            const actualWidth = img.naturalWidth || img.width
            const actualHeight = img.naturalHeight || img.height

            console.log('TIF/TIFF converted successfully:', {
              actualWidth,
              actualHeight,
              dataUrlLength: imageUrl.length
            })

            // Create cephalometric image object with actual converted dimensions
            const cephalometricImage: CephalometricImage = {
              id: crypto.randomUUID(),
              file,
              url: imageUrl,
              width: actualWidth,
              height: actualHeight,
              brightness: 100,
              contrast: 100,
              zoom: 1,
              panX: 0,
              panY: 0
            }

            addImage(cephalometricImage)
            setCurrentImage(cephalometricImage, originalPath)
            trackImageUpload()

            setConversionProgress(100)
            toast.dismiss(toastId)
            toast.success('TIFF image converted and loaded successfully')
            setIsProcessing(false)
          }

          img.onerror = () => {
            console.error('Failed to load converted TIF/TIFF image')
            toast.dismiss(toastId)
            toast.error(ERROR_MESSAGES.IMAGE_LOAD_FAILED + ' The converted TIFF file could not be displayed.')
            setIsProcessing(false)
          }

          img.src = imageUrl

        } catch (error) {
          console.error('Error processing TIF/TIFF:', error)
          const errorMessage = error instanceof Error ? error.message : ERROR_MESSAGES.TIFF_CONVERSION_FAILED
          toast.error(errorMessage)
          setIsProcessing(false)
        }
        return
      }

      // Handle regular image files (PNG, JPG, GIF, etc.) - use traditional approach
      console.log('Processing regular image file:', file.name)
      setConversionProgress(50)
      const imageUrl = URL.createObjectURL(file)

      // Create image element to get dimensions
      const img = new Image()
      img.onload = () => {
        try {
          setConversionProgress(80)
          console.log('Image loaded successfully:', {
            filename: file.name,
            width: img.width,
            height: img.height,
            naturalWidth: img.naturalWidth,
            naturalHeight: img.naturalHeight
          })

          const cephalometricImage: CephalometricImage = {
            id: crypto.randomUUID(),
            file,
            url: imageUrl,
            width: img.width,
            height: img.height,
            brightness: 100,
            contrast: 100,
            zoom: 1,
            panX: 0,
            panY: 0
          }

          addImage(cephalometricImage)
          setCurrentImage(cephalometricImage, originalPath)
          trackImageUpload()

          setConversionProgress(100)
          toast.success('Image loaded successfully')
          setIsProcessing(false)

          console.log('Image successfully added to store')

        } catch (error) {
          console.error('Error processing image:', error)
          URL.revokeObjectURL(imageUrl)
          toast.error('Error processing image. Please try a different file.')
          setIsProcessing(false)
        }
      }

      img.onerror = (error) => {
        console.error('Failed to load image:', error)
        URL.revokeObjectURL(imageUrl)
        toast.error(
          `${ERROR_MESSAGES.IMAGE_LOAD_FAILED} File: ${file.name}. Please check the file format and try again.`
        )
        setIsProcessing(false)
      }

      img.src = imageUrl

    } catch (error) {
      // Catch any unexpected errors in the entire process
      console.error('Unexpected error during file processing:', error)
      if (error instanceof Error && error.message.includes('network')) {
        toast.error(ERROR_MESSAGES.NETWORK_ERROR)
      } else {
        toast.error('An unexpected error occurred. Please try again.')
      }
      setIsProcessing(false)
    }
  }, [addImage, setCurrentImage, currentImage])

  // Keep the parent-message listener pointed at the latest processFile
  processFileRef.current = processFile

  const handlePatientNameSubmit = useCallback(async () => {
    if (pendingFile) {
      setPatientName(patientNameInput.trim() || null)
      setShowPatientDialog(false)
      await processFile(pendingFile.file, pendingFile.originalPath)
      setPendingFile(null)
      setPatientNameInput('')
    }
  }, [pendingFile, patientNameInput, setPatientName, processFile])

  const handlePatientNameCancel = useCallback(() => {
    setShowPatientDialog(false)
    setPendingFile(null)
    setPatientNameInput('')
  }, [])

  const initiateFileUpload = useCallback((file: File, originalPath?: string) => {
    setPendingFile({ file, originalPath })
    setPatientNameInput(patientName || '')
    setShowPatientDialog(true)
  }, [patientName])

  const handleFileSelect = useCallback(async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    
    initiateFileUpload(file)
  }, [initiateFileUpload])

  const handleElectronFileSelect = async () => {
    if (!window.electronAPI?.isElectron) {
      handleUploadClick() // Fallback to regular file input
      return
    }

    if (isProcessing) {
      toast.warning('Please wait for the current file to finish processing')
      return
    }

    try {
      const defaultPath = getDefaultUploadPath()
      const result = await window.electronAPI.showOpenDialog({
        title: 'Select Cephalometric Image',
        defaultPath: defaultPath || undefined,
        filters: [
          { name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'gif', 'tif', 'tiff'] },
          { name: 'All Files', extensions: ['*'] }
        ],
        properties: ['openFile']
      })

      if (!result.canceled && result.filePaths.length > 0) {
        const filePath = result.filePaths[0]

        // Create a file object from the selected path
        try {
          const response = await fetch(`file://${filePath}`)
          const blob = await response.blob()
          const fileName = filePath.split(/[/\\]/).pop() || 'image'
          const file = new File([blob], fileName, { type: blob.type })

          // Process the file and store the original path
          initiateFileUpload(file, filePath)
        } catch (error) {
          console.error('Error loading file from path:', error)
          if (error instanceof Error && error.message.includes('network')) {
            toast.error(ERROR_MESSAGES.NETWORK_ERROR)
          } else {
            toast.error('Error loading the selected file. Please try again.')
          }
        }
      }
    } catch (error) {
      console.error('Error opening file dialog:', error)
      toast.error('Error opening file selection dialog. Please try again.')
      handleUploadClick() // Fallback to regular file input
    }
  }

  const handleUploadClick = () => {
    fileInputRef.current?.click()
  }

  const handleRemoveImage = () => {
    if (currentImage) {
      URL.revokeObjectURL(currentImage.url)
    }
    setCurrentImage(null)
    setPatientName(null) // Clear patient name when clearing image
  }

  return (
    <Card className="w-full bg-gray-800/60 border-gray-700/40">
      <CardHeader className="pb-2 px-3 pt-3">
        <CardTitle className="flex items-center gap-2 text-sm font-medium text-white">
          <Upload className="h-4 w-4 text-gray-400" />
          Image Upload
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2.5 px-3 pb-3">
        {isProcessing && (
          <div className="space-y-2 p-4 bg-gray-900/50 rounded-md border border-gray-700/50">
            <div className="flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin text-blue-400" />
              <span className="text-sm text-gray-300">
                {conversionProgress < 40 ? 'Validating file...' :
                 conversionProgress < 80 ? 'Converting image...' :
                 'Loading image...'}
              </span>
            </div>
            <Progress value={conversionProgress} className="h-2" />
            <p className="text-xs text-gray-500">
              {conversionProgress}% complete
            </p>
          </div>
        )}
        {!currentImage ? (
          <div className="space-y-2.5">
            <div className="border border-dashed border-gray-600/50 rounded-md p-4 text-center">
              <Upload className="mx-auto h-6 w-6 text-gray-600 mb-2" />
              <Label htmlFor="file-upload" className="cursor-pointer">
                <span className="text-sm text-gray-400 hover:text-gray-300 transition-colors">
                  Click to upload an image
                </span>
                <Input
                  id="file-upload"
                  ref={fileInputRef}
                  type="file"
                  className="hidden"
                  accept="image/*,.tif,.tiff,.jpg,.jpeg"
                  onChange={handleFileSelect}
                  disabled={isProcessing}
                />
              </Label>
              <p className="text-xs text-gray-600 mt-1">
                PNG, JPG, GIF, TIF, TIFF (max {FILE_SIZE_LIMITS.MAX_IMAGE_SIZE_MB}MB)
              </p>
            </div>
            <Button
              onClick={handleElectronFileSelect}
              className="w-full bg-gray-700 hover:bg-gray-600 text-white text-sm h-9"
              disabled={isProcessing}
            >
              {isProcessing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  Processing...
                </>
              ) : (
                'Select Image'
              )}
            </Button>
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="min-w-0">
                <p className="text-sm font-medium text-gray-200 truncate">{currentImage.file.name}</p>
                <p className="text-xs text-gray-500">
                  {currentImage.width} x {currentImage.height}
                </p>
              </div>
              <button
                onClick={handleRemoveImage}
                className="h-6 w-6 flex items-center justify-center rounded text-gray-500 hover:text-red-400 hover:bg-red-900/15 transition-colors shrink-0"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="aspect-video bg-gray-900 rounded-md overflow-hidden border border-gray-700/40">
              <img
                src={currentImage.url}
                alt="Uploaded cephalometric image"
                className="w-full h-full object-contain"
              />
            </div>
            <Button
              variant="outline"
              onClick={handleElectronFileSelect}
              className="w-full border-gray-700/50 text-gray-400 hover:text-gray-200 hover:bg-gray-800/60 text-sm h-8"
              disabled={isProcessing}
            >
              {isProcessing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  Processing...
                </>
              ) : (
                'Change Image'
              )}
            </Button>
          </div>
        )}
      </CardContent>

      <Dialog open={showPatientDialog} onOpenChange={(open) => !open && handlePatientNameCancel()}>
        <DialogContent className="sm:max-w-sm bg-gray-900 border-gray-700/50 text-white">
          <DialogHeader>
            <DialogTitle className="text-base font-medium text-white">Patient Information</DialogTitle>
            <DialogDescription className="text-sm text-gray-400">
              Enter the patient's name for this analysis (optional).
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label htmlFor="patient-name" className="text-sm text-gray-400 mb-1.5 block">
                Patient Name
              </Label>
              <Input
                id="patient-name"
                type="text"
                placeholder="Enter patient name"
                value={patientNameInput}
                onChange={(e) => setPatientNameInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    handlePatientNameSubmit()
                  } else if (e.key === 'Escape') {
                    handlePatientNameCancel()
                  }
                }}
                className="bg-gray-800 border-gray-700/50 text-white placeholder-gray-600 h-9 text-sm"
                autoFocus
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                variant="ghost"
                onClick={handlePatientNameCancel}
                className="text-gray-400 hover:text-gray-200 h-8 px-4 text-sm"
              >
                Cancel
              </Button>
              <Button
                onClick={handlePatientNameSubmit}
                className="bg-gray-700 hover:bg-gray-600 text-white h-8 px-4 text-sm"
              >
                Continue
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </Card>
  )
}