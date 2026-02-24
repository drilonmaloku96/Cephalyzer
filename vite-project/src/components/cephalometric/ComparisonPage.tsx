import { useState, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { Slider } from '@/components/ui/slider'
import { ArrowLeft, Upload, FileText, Play } from 'lucide-react'
import { ComparisonAnatomicalCanvas } from './ComparisonAnatomicalCanvas'
import { ComparisonMeasurementsTable } from './ComparisonMeasurementsTable'
import { SimpleComparisonExport } from './SimpleComparisonExport'
import { generateAnatomicalOverlaysFromPoints } from '@/lib/overlay-generator'
import { convertTiffToPng, isTiffFile, getTiffDimensions } from '@/lib/tiff-converter'

interface ComparisonPageProps {
  onBack: () => void
}

interface CephFile {
  file: File
  data: any
  points: any[]
  anatomicalOverlays?: {
    svgContent: string
    sPoint: { x: number; y: number } | null
  }
  isImageFile?: boolean
}

export function ComparisonPage({ onBack }: ComparisonPageProps) {
  const [ceph1File, setCeph1File] = useState<CephFile | null>(null)
  const [ceph2File, setCeph2File] = useState<CephFile | null>(null)
  const [showComparison, setShowComparison] = useState(false)
  const [ceph1Visible, setCeph1Visible] = useState(true)
  const [ceph2Visible, setCeph2Visible] = useState(true)
  const [zoomLevel, setZoomLevel] = useState(100)
  const [comparisonData, setComparisonData] = useState<any[]>([])
  const ceph1InputRef = useRef<HTMLInputElement>(null)
  const ceph2InputRef = useRef<HTMLInputElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>, fileNumber: 1 | 2) => {
    const file = event.target.files?.[0]
    
    if (!file) return
    
    try {
      if (file.name.endsWith('.ceph')) {
        // Handle .ceph file
        const text = await file.text()
        const data = JSON.parse(text)
        
        console.log('Loading .ceph file:', file.name)
        console.log('Ceph file data:', {
          hasAnatomicalOverlays: !!data.anatomicalOverlays,
          overlaysSVGLength: data.anatomicalOverlays?.svgContent?.length || 0,
          sPoint: data.anatomicalOverlays?.sPoint,
          pointsCount: (data.points || []).length
        })

        // Generate anatomical overlays from stored points if no pre-rendered overlays exist
        let anatomicalOverlays = data.anatomicalOverlays
        
        if (!anatomicalOverlays && data.points && data.points.length > 0) {
          console.log('No pre-rendered overlays found, generating from points...')
          const imageWidth = data.metadata?.imageInfo?.width || 800
          const imageHeight = data.metadata?.imageInfo?.height || 600
          
          // Pass the reference scale from the ceph data to ensure proper molar scaling
          const referenceScale = data.referenceScale || null
          console.log('Using reference scale for overlay generation:', referenceScale)
          
          const generatedOverlays = generateAnatomicalOverlaysFromPoints(data.points, imageWidth, imageHeight, referenceScale)
          
          if (generatedOverlays) {
            anatomicalOverlays = generatedOverlays
            console.log('Successfully generated anatomical overlays from points:', {
              svgContentLength: generatedOverlays.svgContent.length,
              sPoint: generatedOverlays.sPoint
            })
          } else {
            console.log('Could not generate anatomical overlays - insufficient points')
          }
        }

        const cephFile: CephFile = {
          file,
          data,
          points: data.points || [],
          anatomicalOverlays: anatomicalOverlays || undefined,
          isImageFile: false
        }
        
        console.log('Created ceph file object:', {
          hasOverlays: !!cephFile.anatomicalOverlays,
          overlayData: cephFile.anatomicalOverlays,
          wasGenerated: !data.anatomicalOverlays && !!anatomicalOverlays
        })
        
        if (fileNumber === 1) {
          setCeph1File(cephFile)
        } else {
          setCeph2File(cephFile)
        }
      } else {
        // Handle image file (TIF, TIFF, PNG, JPG, etc.)
        const fileName = file.name.toLowerCase()
        const isValidImage = file.type.startsWith('image/') || 
                            fileName.endsWith('.tif') || 
                            fileName.endsWith('.tiff') ||
                            fileName.endsWith('.jpg') ||
                            fileName.endsWith('.jpeg') ||
                            fileName.endsWith('.png') ||
                            fileName.endsWith('.gif')
        
        if (!isValidImage) {
          alert('Please select a valid image file (PNG, JPG, JPEG, GIF, TIF, TIFF) or .ceph file')
          event.target.value = ''
          return
        }
        
        console.log('Loading image file:', file.name)
        
        // Handle TIF/TIFF conversion if needed
        let imageWidth = 800
        let imageHeight = 600
        
        if (isTiffFile(file)) {
          try {
            console.log('Converting TIF/TIFF file for comparison mode:', file.name)
            const dimensions = await getTiffDimensions(file)
            imageWidth = dimensions.width
            imageHeight = dimensions.height
            
            // Convert TIF/TIFF to PNG data URL for display
            const pngDataUrl = await convertTiffToPng(file)
            console.log('TIF/TIFF converted successfully for comparison:', {
              width: imageWidth,
              height: imageHeight,
              dataUrlLength: pngDataUrl.length
            })
          } catch (error) {
            console.error('Error converting TIF/TIFF for comparison:', error)
            alert('Failed to convert TIF/TIFF file. Please try a different file.')
            event.target.value = ''
            return
          }
        }
        
        // Create a simple data structure for image files
        const imageData = {
          metadata: {
            fileName: file.name,
            exportDate: new Date().toISOString(),
            imageInfo: {
              name: file.name,
              width: imageWidth,
              height: imageHeight
            }
          },
          points: [],
          lines: [],
          angles: [],
          distances: []
        }
        
        const cephFile: CephFile = {
          file,
          data: imageData,
          points: [],
          anatomicalOverlays: undefined,
          isImageFile: true
        }
        
        if (fileNumber === 1) {
          setCeph1File(cephFile)
        } else {
          setCeph2File(cephFile)
        }
      }
      
      // Reset the file input
      event.target.value = ''
    } catch (error) {
      console.error('Error loading file:', error)
      alert('Error loading file. Please ensure it is a valid .ceph file or image file.')
      event.target.value = ''
    }
  }

  const getStatusText = () => {
    if (!ceph1File && !ceph2File) {
      return "Please upload both files (.ceph or images) to begin comparison"
    } else if (ceph1File && !ceph2File) {
      return "File 1 loaded. Please upload File 2."
    } else if (!ceph1File && ceph2File) {
      return "File 2 loaded. Please upload File 1."
    } else {
      return "Both files loaded. Ready for comparison!"
    }
  }

  const getStatusColor = () => {
    if (ceph1File && ceph2File) {
      return "text-green-400"
    } else {
      return "text-gray-400"
    }
  }

  const startComparison = () => {
    if (ceph1File && ceph2File) {
      setShowComparison(true)
    }
  }

  const resetComparison = () => {
    setShowComparison(false)
  }

  if (showComparison) {
    return (
      <div className="fixed inset-0 bg-gray-950 z-50 flex flex-col">
        {/* Header */}
        <header className="bg-gray-900 border-b border-gray-800 px-6 py-3 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Button
              variant="outline"
              size="sm"
              onClick={onBack}
              className="border-gray-600 bg-gray-800 text-gray-200 hover:bg-gray-700 hover:text-white hover:border-gray-500"
            >
              <ArrowLeft className="h-4 w-4 mr-2" />
              Back to Analysis
            </Button>
            <div>
              <h1 className="text-xl font-bold text-white">Anatomical Overlay Comparison</h1>
              <p className="text-xs text-gray-400">
                Comparing {ceph1File?.file.name} vs {ceph2File?.file.name}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <SimpleComparisonExport
              ceph1File={ceph1File}
              ceph2File={ceph2File}
            />
            <Button
              variant="outline"
              size="sm"
              onClick={resetComparison}
              className="border-gray-600 bg-gray-800 text-gray-200 hover:bg-gray-700 hover:text-white hover:border-gray-500"
            >
              Back to Upload
            </Button>
          </div>
        </header>

        {/* Main Content Area */}
        <div className="flex-1 overflow-auto">
          <div className="p-6 space-y-6">
            {/* Canvas Section */}
            <Card className="bg-gray-900 border-gray-700">
              <CardContent className="p-6">
                <div className="flex gap-6">
                  {/* Canvas */}
                  <div style={{ width: '650px', height: '600px' }}>
                    <ComparisonAnatomicalCanvas
                      ceph1Points={ceph1File?.points || []}
                      ceph2Points={ceph2File?.points || []}
                      ceph1Overlays={ceph1File?.anatomicalOverlays}
                      ceph2Overlays={ceph2File?.anatomicalOverlays}
                      width={650}
                      height={600}
                      ceph1Visible={ceph1Visible}
                      ceph2Visible={ceph2Visible}
                      zoomLevel={zoomLevel}
                    />
                  </div>
                  
                  {/* Visibility Controls */}
                  <div className="flex flex-col justify-center space-y-6">
                    <Card className="bg-gray-800 border-gray-600 p-4">
                      <h3 className="text-white text-sm font-medium mb-4">Overlay Visibility</h3>
                      <div className="space-y-4">
                        <div className="flex items-center space-x-3">
                          <Checkbox
                            id="ceph1-visible"
                            checked={ceph1Visible}
                            onCheckedChange={(checked) => setCeph1Visible(checked === true)}
                          />
                          <Label htmlFor="ceph1-visible" className="text-sm text-gray-300 flex items-center">
                            <div className="w-4 h-2 bg-red-500 rounded mr-2"></div>
                            Ceph File 1
                          </Label>
                        </div>
                        
                        <div className="flex items-center space-x-3">
                          <Checkbox
                            id="ceph2-visible"
                            checked={ceph2Visible}
                            onCheckedChange={(checked) => setCeph2Visible(checked === true)}
                          />
                          <Label htmlFor="ceph2-visible" className="text-sm text-gray-300 flex items-center">
                            <div className="w-4 h-2 bg-blue-500 rounded mr-2"></div>
                            Ceph File 2
                          </Label>
                        </div>
                      </div>
                    </Card>
                    
                    {/* Zoom Control */}
                    <Card className="bg-gray-800 border-gray-600 p-4">
                      <h3 className="text-white text-sm font-medium mb-4">Zoom Level</h3>
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <Label className="text-sm text-gray-300">
                            {zoomLevel}%
                          </Label>
                        </div>
                        <Slider
                          value={[zoomLevel]}
                          onValueChange={(value) => setZoomLevel(value[0])}
                          min={25}
                          max={300}
                          step={5}
                          className="w-full"
                        />
                        <div className="flex justify-between text-xs text-gray-400">
                          <span>25%</span>
                          <span>300%</span>
                        </div>
                      </div>
                    </Card>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Measurements Table Section */}
            <ComparisonMeasurementsTable 
              ceph1File={ceph1File}
              ceph2File={ceph2File}
            />
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="fixed inset-0 bg-gray-950 z-50 flex flex-col">
      {/* Header */}
      <header className="bg-gray-900 border-b border-gray-800 px-6 py-3 flex items-center">
        <Button
          variant="outline"
          size="sm"
          onClick={onBack}
          className="border-gray-600 bg-gray-800 text-gray-200 hover:bg-gray-700 hover:text-white hover:border-gray-500"
        >
          <ArrowLeft className="h-4 w-4 mr-2" />
          Back to Analysis
        </Button>
        <div className="ml-4">
          <h1 className="text-xl font-bold text-white">Comparison Mode</h1>
          <p className="text-xs text-gray-400">
            Upload two files (.ceph or images) to compare anatomical overlays
          </p>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-2xl space-y-8">
          
          {/* Upload Buttons */}
          <div className="grid grid-cols-2 gap-6">
            
            {/* Ceph File 1 Upload */}
            <Card className="bg-gray-900 border-gray-700">
              <CardContent className="flex flex-col items-center justify-center p-8 text-center space-y-4">
                {ceph1File ? (
                  <>
                    <div className="w-16 h-16 bg-red-600 rounded-lg flex items-center justify-center">
                      <FileText className="h-8 w-8 text-white" />
                    </div>
                    <div>
                      <h3 className="text-lg font-medium text-white mb-1">File 1 Loaded</h3>
                      <p className="text-sm text-gray-400">{ceph1File.file.name}</p>
                      <p className="text-xs text-gray-500 mt-1">
                        {ceph1File.isImageFile ? 'Image file' : `${ceph1File.points.length} points`}
                      </p>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setCeph1File(null)}
                      className="border-gray-600 bg-gray-800 text-gray-200 hover:bg-red-600 hover:text-white hover:border-red-500"
                    >
                      Remove File
                    </Button>
                  </>
                ) : (
                  <>
                    <div className="w-16 h-16 bg-red-600/20 border-2 border-red-500 border-dashed rounded-lg flex items-center justify-center">
                      <Upload className="h-8 w-8 text-red-400" />
                    </div>
                    <div>
                      <h3 className="text-lg font-medium text-white mb-1">File 1</h3>
                      <p className="text-sm text-gray-400">Upload first file (.ceph or image)</p>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      className="border-red-500 bg-red-900/20 text-red-400 hover:bg-red-800/30 hover:text-red-300 hover:border-red-400"
                      onClick={() => ceph1InputRef.current?.click()}
                    >
                      <Upload className="h-4 w-4 mr-2" />
                      Choose File
                    </Button>
                    <input
                      ref={ceph1InputRef}
                      type="file"
                      accept=".ceph,image/*,.tif,.tiff,.jpg,.jpeg"
                      onChange={(e) => handleFileUpload(e, 1)}
                      className="hidden"
                    />
                  </>
                )}
              </CardContent>
            </Card>

            {/* Ceph File 2 Upload */}
            <Card className="bg-gray-900 border-gray-700">
              <CardContent className="flex flex-col items-center justify-center p-8 text-center space-y-4">
                {ceph2File ? (
                  <>
                    <div className="w-16 h-16 bg-blue-600 rounded-lg flex items-center justify-center">
                      <FileText className="h-8 w-8 text-white" />
                    </div>
                    <div>
                      <h3 className="text-lg font-medium text-white mb-1">File 2 Loaded</h3>
                      <p className="text-sm text-gray-400">{ceph2File.file.name}</p>
                      <p className="text-xs text-gray-500 mt-1">
                        {ceph2File.isImageFile ? 'Image file' : `${ceph2File.points.length} points`}
                      </p>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setCeph2File(null)}
                      className="border-gray-600 bg-gray-800 text-gray-200 hover:bg-red-600 hover:text-white hover:border-red-500"
                    >
                      Remove File
                    </Button>
                  </>
                ) : (
                  <>
                    <div className="w-16 h-16 bg-blue-600/20 border-2 border-blue-500 border-dashed rounded-lg flex items-center justify-center">
                      <Upload className="h-8 w-8 text-blue-400" />
                    </div>
                    <div>
                      <h3 className="text-lg font-medium text-white mb-1">File 2</h3>
                      <p className="text-sm text-gray-400">Upload second file (.ceph or image)</p>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      className="border-blue-500 bg-blue-900/20 text-blue-400 hover:bg-blue-800/30 hover:text-blue-300 hover:border-blue-400"
                      onClick={() => ceph2InputRef.current?.click()}
                    >
                      <Upload className="h-4 w-4 mr-2" />
                      Choose File
                    </Button>
                    <input
                      ref={ceph2InputRef}
                      type="file"
                      accept=".ceph,image/*,.tif,.tiff,.jpg,.jpeg"
                      onChange={(e) => handleFileUpload(e, 2)}
                      className="hidden"
                    />
                  </>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Status Text */}
          <div className="text-center">
            <p className={`text-sm ${getStatusColor()}`}>
              {getStatusText()}
            </p>
          </div>

          {/* Start Comparison Button */}
          {ceph1File && ceph2File && (
            <div className="text-center">
              <Button
                onClick={startComparison}
                size="lg"
                className="bg-green-600 hover:bg-green-700 text-white border-green-600 px-8 py-3"
              >
                <Play className="h-5 w-5 mr-2" />
                Start Comparison
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}