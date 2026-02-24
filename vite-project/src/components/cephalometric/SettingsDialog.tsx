import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Settings, FolderOpen } from 'lucide-react'
import { useCephalometricStore } from '@/stores/cephalometric'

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

export function SettingsDialog() {
  const { 
    getDefaultUploadPath, 
    setDefaultUploadPath,
    getNormalExportTemplate,
    setNormalExportTemplate,
    getComparisonExportTemplate,
    setComparisonExportTemplate
  } = useCephalometricStore()
  
  const [currentPath, setCurrentPath] = useState(getDefaultUploadPath() || '')
  const [normalTemplate, setNormalTemplate] = useState(getNormalExportTemplate())
  const [comparisonTemplate, setComparisonTemplate] = useState(getComparisonExportTemplate())
  const [isOpen, setIsOpen] = useState(false)

  const handleBrowseFolder = async () => {
    // Check if we're in Electron environment
    if (window.electronAPI?.isElectron) {
      try {
        const result = await window.electronAPI.showOpenDialog({
          title: 'Select Default Upload Directory',
          defaultPath: currentPath || undefined,
          filters: [],
          properties: ['openDirectory']
        })
        
        if (!result.canceled && result.filePaths.length > 0) {
          setCurrentPath(result.filePaths[0])
        }
      } catch (error) {
        console.error('Error opening directory dialog:', error)
        alert('Error opening directory dialog. Please enter the path manually.')
      }
    } else {
      // Fallback for web environment
      alert('Directory selection is only available in the desktop version. Please enter the path manually.')
    }
  }

  const handleSave = () => {
    setDefaultUploadPath(currentPath || null)
    setNormalExportTemplate(normalTemplate)
    setComparisonExportTemplate(comparisonTemplate)
    setIsOpen(false)
  }

  const handleClear = () => {
    setCurrentPath('')
    setNormalTemplate('cephalometric-analysis')
    setComparisonTemplate('cephalometric-comparison')
    setDefaultUploadPath(null)
    setNormalExportTemplate('cephalometric-analysis')
    setComparisonExportTemplate('cephalometric-comparison')
  }

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button 
          variant="outline" 
          size="sm"
          className="border-gray-600 bg-gray-800 text-gray-200 hover:bg-gray-700 hover:text-white hover:border-gray-500"
          title="Open Settings"
        >
          <Settings className="h-4 w-4" />
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[600px] bg-gray-900 border-gray-700">
        <DialogHeader>
          <DialogTitle className="text-white">Application Settings</DialogTitle>
          <DialogDescription className="text-gray-400">
            Configure default paths and application preferences.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-6 py-4">
          <div className="space-y-3">
            <Label htmlFor="default-path" className="text-sm font-medium text-gray-300">
              Default Upload Directory
            </Label>
            <div className="flex gap-2">
              <Input
                id="default-path"
                value={currentPath}
                onChange={(e) => setCurrentPath(e.target.value)}
                placeholder="Select or enter a default directory for uploading images..."
                className="flex-1 bg-gray-800 border-gray-600 text-white placeholder:text-gray-500"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleBrowseFolder}
                className="border-gray-600 bg-gray-800 text-gray-200 hover:bg-gray-700 hover:text-white hover:border-gray-500"
                title="Browse for folder"
              >
                <FolderOpen className="h-4 w-4" />
              </Button>
            </div>
            <p className="text-xs text-gray-500">
              When set, the file dialog will start in this directory. Images are uploaded from subfolders within this path.
            </p>
          </div>
          
          <div className="space-y-4">
            <h3 className="text-sm font-medium text-gray-300 border-b border-gray-600 pb-2">
              Export File Name Templates
            </h3>
            
            <div className="space-y-3">
              <Label htmlFor="normal-template" className="text-sm font-medium text-gray-300">
                Normal Analysis Export Template
              </Label>
              <Input
                id="normal-template"
                value={normalTemplate}
                onChange={(e) => setNormalTemplate(e.target.value)}
                placeholder="e.g., cephalometric-analysis"
                className="bg-gray-800 border-gray-600 text-white placeholder:text-gray-500"
              />
              <p className="text-xs text-gray-500">
                Template for normal analysis exports. Patient name will be prepended (e.g., "John_Doe_cephalometric-analysis.pdf")
              </p>
            </div>
            
            <div className="space-y-3">
              <Label htmlFor="comparison-template" className="text-sm font-medium text-gray-300">
                Comparison Analysis Export Template
              </Label>
              <Input
                id="comparison-template"
                value={comparisonTemplate}
                onChange={(e) => setComparisonTemplate(e.target.value)}
                placeholder="e.g., cephalometric-comparison"
                className="bg-gray-800 border-gray-600 text-white placeholder:text-gray-500"
              />
              <p className="text-xs text-gray-500">
                Template for comparison exports. Patient name will be prepended (e.g., "John_Doe_cephalometric-comparison.pdf")
              </p>
            </div>
          </div>
        </div>
        <DialogFooter className="gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={handleClear}
            className="border-gray-600 bg-gray-800 text-gray-200 hover:bg-gray-700 hover:text-white hover:border-gray-500"
          >
            Clear
          </Button>
          <Button
            type="button"
            onClick={handleSave}
            className="bg-blue-600 hover:bg-blue-700 text-white"
          >
            Save Settings
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}