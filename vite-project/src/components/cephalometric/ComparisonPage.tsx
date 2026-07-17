import { useState, useRef, useMemo } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Slider } from '@/components/ui/slider'
import { ArrowLeft, Upload, FileText, Play } from 'lucide-react'
import { ComparisonAnatomicalCanvas } from './ComparisonAnatomicalCanvas'
import { ComparisonMeasurementsTable } from './ComparisonMeasurementsTable'
import { SimpleComparisonExport } from './SimpleComparisonExport'
import { generateAnatomicalOverlaysFromPoints } from '@/lib/overlay-generator'
import { computeComparisonData, type ComparisonCephFile } from '@/lib/comparison-data'
import { getViewBoxSize, type ComparisonAlignment, type ComparisonRenderFile } from '@/lib/comparison-render'

interface ComparisonPageProps {
  onBack: () => void
}

const toRenderFile = (cephFile: ComparisonCephFile | null): ComparisonRenderFile | undefined => {
  if (!cephFile) return undefined

  const imageInfo = cephFile.data?.metadata?.imageInfo
  const imageWidth = imageInfo?.width ?? 0
  const imageHeight = imageInfo?.height ?? 0
  const imageSize =
    (imageWidth > 0 && imageHeight > 0)
      ? { width: imageWidth, height: imageHeight }
      : (cephFile.anatomicalOverlays?.svgContent && getViewBoxSize(cephFile.anatomicalOverlays.svgContent)) ||
        { width: 800, height: 600 }

  return {
    points: cephFile.points,
    overlays: cephFile.anatomicalOverlays ?? null,
    imageSize,
    scaleFactor: cephFile.data?.referenceScale?.scaleFactor ?? null
  }
}

export function ComparisonPage({ onBack }: ComparisonPageProps) {
  const [ceph1File, setCeph1File] = useState<ComparisonCephFile | null>(null)
  const [ceph2File, setCeph2File] = useState<ComparisonCephFile | null>(null)
  const [showComparison, setShowComparison] = useState(false)
  const [ceph1Visible, setCeph1Visible] = useState(true)
  const [ceph2Visible, setCeph2Visible] = useState(true)
  const [alignment, setAlignment] = useState<ComparisonAlignment>('NL')
  const [zoomLevel, setZoomLevel] = useState(100)
  const ceph1InputRef = useRef<HTMLInputElement>(null)
  const ceph2InputRef = useRef<HTMLInputElement>(null)

  const comparisonData = useMemo(
    () => computeComparisonData(ceph1File, ceph2File),
    [ceph1File, ceph2File]
  )
  const renderFile1 = useMemo(() => toRenderFile(ceph1File), [ceph1File])
  const renderFile2 = useMemo(() => toRenderFile(ceph2File), [ceph2File])

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>, fileNumber: 1 | 2) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    if (!file.name.toLowerCase().endsWith('.ceph')) {
      toast.error('Please select a .ceph analysis file. Comparison mode works with saved analyses, not raw images.')
      return
    }

    try {
      const text = await file.text()
      const data = JSON.parse(text)

      const points = Array.isArray(data.points) ? data.points : []
      if (points.length === 0) {
        toast.error(`"${file.name}" contains no landmark points — nothing to compare.`)
        return
      }

      // Generate anatomical overlays from the stored points if the file
      // was exported without pre-rendered overlays
      let anatomicalOverlays = data.anatomicalOverlays
      if (!anatomicalOverlays?.svgContent) {
        const imageWidth = data.metadata?.imageInfo?.width || 800
        const imageHeight = data.metadata?.imageInfo?.height || 600
        anatomicalOverlays = generateAnatomicalOverlaysFromPoints(
          points,
          imageWidth,
          imageHeight,
          data.referenceScale || null
        ) || undefined
      }

      const cephFile: ComparisonCephFile = {
        file,
        data,
        points,
        anatomicalOverlays
      }

      if (fileNumber === 1) {
        setCeph1File(cephFile)
      } else {
        setCeph2File(cephFile)
      }
    } catch (error) {
      console.error('Error loading .ceph file:', error)
      toast.error(`Could not read "${file.name}". Please ensure it is a valid .ceph file.`)
    }
  }

  const getStatusText = () => {
    if (!ceph1File && !ceph2File) {
      return 'Upload both .ceph analysis files to begin comparison'
    } else if (ceph1File && !ceph2File) {
      return 'File 1 loaded. Please upload File 2.'
    } else if (!ceph1File && ceph2File) {
      return 'File 2 loaded. Please upload File 1.'
    }
    return 'Both files loaded. Ready for comparison!'
  }

  if (showComparison && ceph1File && ceph2File) {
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
                Comparing {ceph1File.file.name} vs {ceph2File.file.name}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <SimpleComparisonExport
              ceph1File={ceph1File}
              ceph2File={ceph2File}
              comparisonData={comparisonData}
              renderFile1={renderFile1}
              renderFile2={renderFile2}
              ceph1Visible={ceph1Visible}
              ceph2Visible={ceph2Visible}
              alignment={alignment}
            />
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowComparison(false)}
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
                      file1={renderFile1}
                      file2={renderFile2}
                      file1Label={ceph1File.file.name}
                      file2Label={ceph2File.file.name}
                      width={650}
                      height={600}
                      file1Visible={ceph1Visible}
                      file2Visible={ceph2Visible}
                      alignment={alignment}
                      zoomLevel={zoomLevel}
                      onZoomChange={setZoomLevel}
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

                    {/* Alignment Mode */}
                    <Card className="bg-gray-800 border-gray-600 p-4">
                      <h3 className="text-white text-sm font-medium mb-1">Superimposition</h3>
                      <p className="text-xs text-gray-400 mb-4">
                        Both tracings are registered at the S point
                      </p>
                      <RadioGroup
                        value={alignment}
                        onValueChange={(value) => setAlignment(value as ComparisonAlignment)}
                        className="space-y-3"
                      >
                        <div className="flex items-center space-x-3">
                          <RadioGroupItem value="NL" id="align-nl" className="border-gray-500 text-white" />
                          <Label htmlFor="align-nl" className="text-sm text-gray-300">
                            Palatal planes (Spa–Spp) parallel
                          </Label>
                        </div>
                        <div className="flex items-center space-x-3">
                          <RadioGroupItem value="SN" id="align-sn" className="border-gray-500 text-white" />
                          <Label htmlFor="align-sn" className="text-sm text-gray-300">
                            S–N lines aligned (cranial base)
                          </Label>
                        </div>
                        <div className="flex items-center space-x-3">
                          <RadioGroupItem value="S" id="align-s" className="border-gray-500 text-white" />
                          <Label htmlFor="align-s" className="text-sm text-gray-300">
                            S point only (no rotation)
                          </Label>
                        </div>
                      </RadioGroup>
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
            <ComparisonMeasurementsTable data={comparisonData} />
          </div>
        </div>
      </div>
    )
  }

  const uploadCard = (fileNumber: 1 | 2) => {
    const cephFile = fileNumber === 1 ? ceph1File : ceph2File
    const setCephFile = fileNumber === 1 ? setCeph1File : setCeph2File
    const inputRef = fileNumber === 1 ? ceph1InputRef : ceph2InputRef
    const accent = fileNumber === 1
      ? {
          loadedBg: 'bg-red-600',
          dashedBox: 'bg-red-600/20 border-red-500',
          icon: 'text-red-400',
          button: 'border-red-500 bg-red-900/20 text-red-400 hover:bg-red-800/30 hover:text-red-300 hover:border-red-400'
        }
      : {
          loadedBg: 'bg-blue-600',
          dashedBox: 'bg-blue-600/20 border-blue-500',
          icon: 'text-blue-400',
          button: 'border-blue-500 bg-blue-900/20 text-blue-400 hover:bg-blue-800/30 hover:text-blue-300 hover:border-blue-400'
        }

    return (
      <Card className="bg-gray-900 border-gray-700">
        <CardContent className="flex flex-col items-center justify-center p-8 text-center space-y-4">
          {cephFile ? (
            <>
              <div className={`w-16 h-16 ${accent.loadedBg} rounded-lg flex items-center justify-center`}>
                <FileText className="h-8 w-8 text-white" />
              </div>
              <div>
                <h3 className="text-lg font-medium text-white mb-1">File {fileNumber} Loaded</h3>
                <p className="text-sm text-gray-400">{cephFile.file.name}</p>
                <p className="text-xs text-gray-500 mt-1">
                  {cephFile.points.length} points
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCephFile(null)}
                className="border-gray-600 bg-gray-800 text-gray-200 hover:bg-red-600 hover:text-white hover:border-red-500"
              >
                Remove File
              </Button>
            </>
          ) : (
            <>
              <div className={`w-16 h-16 ${accent.dashedBox} border-2 border-dashed rounded-lg flex items-center justify-center`}>
                <Upload className={`h-8 w-8 ${accent.icon}`} />
              </div>
              <div>
                <h3 className="text-lg font-medium text-white mb-1">File {fileNumber}</h3>
                <p className="text-sm text-gray-400">
                  Upload {fileNumber === 1 ? 'first' : 'second'} .ceph file
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                className={accent.button}
                onClick={() => inputRef.current?.click()}
              >
                <Upload className="h-4 w-4 mr-2" />
                Choose File
              </Button>
              <input
                ref={inputRef}
                type="file"
                accept=".ceph"
                onChange={(e) => handleFileUpload(e, fileNumber)}
                className="hidden"
              />
            </>
          )}
        </CardContent>
      </Card>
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
            Upload two .ceph analyses (e.g. pre/post treatment) to compare overlays and measurements
          </p>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-2xl space-y-8">

          {/* Upload Cards */}
          <div className="grid grid-cols-2 gap-6">
            {uploadCard(1)}
            {uploadCard(2)}
          </div>

          {/* Status Text */}
          <div className="text-center">
            <p className={`text-sm ${ceph1File && ceph2File ? 'text-green-400' : 'text-gray-400'}`}>
              {getStatusText()}
            </p>
          </div>

          {/* Start Comparison Button */}
          {ceph1File && ceph2File && (
            <div className="text-center">
              <Button
                onClick={() => setShowComparison(true)}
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
