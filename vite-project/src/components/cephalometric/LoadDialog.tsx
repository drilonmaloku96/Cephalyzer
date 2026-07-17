import { useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { FolderOpen, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { useCephalometricStore } from '@/stores/cephalometric'
import { safeValidateCephFile } from '@/lib/ceph-validation'

export function LoadCephButton() {
  const [isLoading, setIsLoading] = useState(false)
  const cephFileInputRef = useRef<HTMLInputElement>(null)

  const { loadCephFile } = useCephalometricStore()

  const handleCephFileSelect = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    // Allow re-selecting the same file next time
    event.target.value = ''
    if (!file) return

    setIsLoading(true)
    try {
      const text = await file.text()

      let parsedData: unknown
      try {
        parsedData = JSON.parse(text)
      } catch {
        toast.error(`"${file.name}" is not valid JSON. The file may be corrupted.`)
        return
      }

      const validation = safeValidateCephFile(parsedData)
      if (!validation.success || !validation.data) {
        const details = validation.details?.slice(0, 3)
        toast.error(validation.error || 'Invalid .ceph file format', {
          description: details?.length ? details.join('\n') : undefined,
        })
        return
      }

      await loadCephFile(validation.data)
      toast.success(`Loaded "${file.name}"`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load .ceph file')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <>
      <input
        ref={cephFileInputRef}
        type="file"
        accept=".ceph"
        onChange={handleCephFileSelect}
        className="hidden"
      />
      <Button
        variant="outline"
        size="sm"
        disabled={isLoading}
        onClick={() => cephFileInputRef.current?.click()}
        className="border-gray-600 bg-gray-800 text-gray-200 hover:bg-gray-700 hover:text-white hover:border-gray-500"
      >
        {isLoading ? (
          <Loader2 className="h-4 w-4 mr-2 animate-spin" />
        ) : (
          <FolderOpen className="h-4 w-4 mr-2 text-gray-200" />
        )}
        Load .ceph
      </Button>
    </>
  )
}
