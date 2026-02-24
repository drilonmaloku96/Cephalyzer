import { useState, useRef } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { FolderOpen, FileText, AlertCircle, CheckCircle2, XCircle } from 'lucide-react'
import { useCephalometricStore } from '@/stores/cephalometric'
import { safeValidateCephFile, type CephFileData } from '@/lib/ceph-validation'

export function LoadDialog() {
  const [isOpen, setIsOpen] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [validationDetails, setValidationDetails] = useState<string[]>([])
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [cephData, setCephData] = useState<CephFileData | null>(null)
  const [validationStatus, setValidationStatus] = useState<'validating' | 'valid' | 'invalid' | null>(null)

  const cephFileInputRef = useRef<HTMLInputElement>(null)

  const { loadCephFile } = useCephalometricStore()

  const handleCephFileSelect = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return

    setError(null)
    setValidationDetails([])
    setSelectedFile(file)
    setValidationStatus('validating')

    try {
      // Step 1: Parse JSON
      const text = await file.text()
      let parsedData: unknown

      try {
        parsedData = JSON.parse(text)
      } catch (parseError) {
        setError('File is not valid JSON. The file may be corrupted.')
        setSelectedFile(null)
        setCephData(null)
        setValidationStatus('invalid')
        return
      }

      // Step 2: Validate against schema
      const validation = safeValidateCephFile(parsedData)

      if (validation.success && validation.data) {
        // File is valid
        setCephData(validation.data)
        setValidationStatus('valid')
      } else {
        // File is invalid
        setError(validation.error || 'Invalid .ceph file format')
        setValidationDetails(validation.details || [])
        setSelectedFile(null)
        setCephData(null)
        setValidationStatus('invalid')
      }
    } catch (unexpectedError) {
      setError('Unexpected error reading file: ' + String(unexpectedError))
      setSelectedFile(null)
      setCephData(null)
      setValidationStatus('invalid')
    }
  }
  
  
  const handleLoad = async () => {
    if (!cephData || validationStatus !== 'valid') return

    setIsLoading(true)
    setError(null)

    try {
      await loadCephFile(cephData)

      // Reset state and close dialog on success
      setIsOpen(false)
      setSelectedFile(null)
      setCephData(null)
      setValidationStatus(null)
      setValidationDetails([])
      if (cephFileInputRef.current) cephFileInputRef.current.value = ''
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load .ceph file')
    } finally {
      setIsLoading(false)
    }
  }

  // Reset state when dialog opens/closes
  const handleOpenChange = (open: boolean) => {
    setIsOpen(open)
    if (!open) {
      // Reset all state when closing
      setError(null)
      setValidationDetails([])
      setSelectedFile(null)
      setCephData(null)
      setValidationStatus(null)
      setIsLoading(false)
      if (cephFileInputRef.current) cephFileInputRef.current.value = ''
    }
  }

  const canLoad = cephData && !isLoading && validationStatus === 'valid'
  
  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="border-gray-600 bg-gray-800 text-gray-200 hover:bg-gray-700 hover:text-white hover:border-gray-500"
        >
          <FolderOpen className="h-4 w-4 mr-2 text-gray-200" />
          Load .ceph
        </Button>
      </DialogTrigger>
      <DialogContent className="bg-gray-800 border-gray-700">
        <DialogHeader>
          <DialogTitle className="text-white">Load Analysis from .ceph File</DialogTitle>
          <DialogDescription className="text-sm text-gray-400">
            The .ceph file now includes both the analysis data and the image in a single file.
          </DialogDescription>
        </DialogHeader>
        
        <div className="space-y-4">
          {/* .ceph File Input */}
          <div className="space-y-2">
            <Label htmlFor="ceph-file" className="text-gray-300">
              Select .ceph File
            </Label>
            <div className="space-y-2">
              <input
                ref={cephFileInputRef}
                id="ceph-file"
                type="file"
                accept=".ceph"
                onChange={handleCephFileSelect}
                className="hidden"
              />
              <Button
                variant="outline"
                onClick={() => cephFileInputRef.current?.click()}
                className="w-full justify-start border-gray-600 bg-gray-700 text-gray-200 hover:bg-gray-600"
              >
                <FileText className="h-4 w-4 mr-2" />
                {selectedFile ? selectedFile.name : 'Choose .ceph file...'}
              </Button>
            </div>
          </div>
          
          
          {/* Validation Status */}
          {validationStatus === 'validating' && (
            <Alert className="bg-blue-900/20 border-blue-600">
              <AlertCircle className="h-4 w-4 text-blue-400" />
              <AlertDescription className="text-blue-200">
                Validating file...
              </AlertDescription>
            </Alert>
          )}

          {validationStatus === 'valid' && (
            <Alert className="bg-green-900/20 border-green-600">
              <CheckCircle2 className="h-4 w-4 text-green-400" />
              <AlertDescription className="text-green-200">
                File validation successful
              </AlertDescription>
            </Alert>
          )}

          {/* File Info */}
          {cephData && validationStatus === 'valid' && (
            <div className="bg-gray-700 p-3 rounded-lg border border-green-600/30">
              <h4 className="text-sm font-medium text-gray-300 mb-2 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-green-400" />
                File Information
              </h4>
              <div className="text-xs text-gray-400 space-y-1">
                <div>Original filename: {cephData.metadata?.fileName || 'Unknown'}</div>
                <div>Export date: {cephData.metadata?.exportDate ? new Date(cephData.metadata.exportDate).toLocaleDateString('en-GB') : 'Unknown'}</div>
                {cephData.metadata?.imageInfo && (
                  <div>Image: {cephData.metadata.imageInfo.name} ({cephData.metadata.imageInfo.width}×{cephData.metadata.imageInfo.height})</div>
                )}
                <div>Points: {cephData.points?.length || 0}</div>
                <div>Lines: {cephData.lines?.length || 0}</div>
                <div>Angles: {cephData.angles?.length || 0}</div>
                <div>Distances: {cephData.distances?.length || 0}</div>
                {!!cephData.referenceScale && <div>Reference scale: ✓</div>}
                {!!cephData.clinicalNotes && <div>Clinical notes: ✓</div>}
                {cephData.metadata?.imageInfo?.data && <div>✓ Image data included</div>}
              </div>
            </div>
          )}
          
          {/* Error Message */}
          {error && (
            <Alert className="bg-red-900/20 border-red-600">
              <XCircle className="h-4 w-4 text-red-400" />
              <AlertDescription className="text-red-200">
                <div className="font-medium mb-1">{error}</div>
                {validationDetails.length > 0 && (
                  <div className="mt-2 text-xs text-red-300 space-y-1">
                    <div className="font-medium">Validation errors:</div>
                    <ul className="list-disc list-inside space-y-0.5 pl-2">
                      {validationDetails.map((detail, i) => (
                        <li key={i}>{detail}</li>
                      ))}
                    </ul>
                    {validationDetails.length >= 5 && (
                      <div className="text-red-400 italic">... and possibly more errors</div>
                    )}
                  </div>
                )}
              </AlertDescription>
            </Alert>
          )}
          
          {/* Action Buttons */}
          <div className="flex justify-end space-x-2 pt-4">
            <Button
              variant="outline"
              onClick={() => setIsOpen(false)}
              className="border-gray-600 text-gray-300 hover:bg-gray-700"
            >
              Cancel
            </Button>
            <Button
              onClick={handleLoad}
              disabled={!canLoad}
              className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50"
            >
              {isLoading ? 'Loading...' : 'Load'}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}