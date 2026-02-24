import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Upload,
  MousePointer,
  Sun,
  Settings2,
  BarChart3,
  FileDown,
  FileType,
  CheckCircle2,
  Lock,
  Zap,
  Palette,
  FileText,
  Undo2
} from 'lucide-react'

const TUTORIAL_STORAGE_KEY = 'cephalyzer-tutorial-completed'

interface TutorialStep {
  title: string
  description: string
  icon: React.ReactNode
  tips?: string[]
}

const tutorialSteps: TutorialStep[] = [
  {
    title: 'Welcome to Cephalyzer',
    description: 'Your cephalometric analysis runs 100% locally in your browser. Your images never leave your computer.',
    icon: <Lock className="h-12 w-12 text-green-500" />,
    tips: [
      'All processing happens in your browser',
      'We never receive or store your images',
      'Complete privacy by design'
    ]
  },
  {
    title: 'Upload Your Image',
    description: 'Start by uploading your cephalometric X-ray from the left sidebar.',
    icon: <Upload className="h-12 w-12 text-blue-500" />,
    tips: [
      'Supported formats: PNG, JPG, JPEG, GIF, TIF, TIFF',
      'All processing happens locally',
      'Your images are never uploaded to any server'
    ]
  },
  {
    title: 'Place Reference Points',
    description: 'Place anatomical landmarks by clicking on the X-ray. The floating indicator shows which point you\'re placing.',
    icon: <MousePointer className="h-12 w-12 text-purple-500" />,
    tips: [
      'Start with IP1 and IP2 for 25mm scale calibration',
      'Press Ctrl+Z to undo the last placement',
      'Points auto-save every 30 seconds'
    ]
  },
  {
    title: 'Adjust Image Settings',
    description: 'Fine-tune image visibility with brightness, contrast, and zoom controls in the left sidebar.',
    icon: <Sun className="h-12 w-12 text-yellow-500" />,
    tips: [
      'Press B for brightness drag mode',
      'Press C for contrast drag mode',
      'Press Z for zoom drag mode',
      'Click "Reset View" to restore defaults'
    ]
  },
  {
    title: 'Customize Everything',
    description: 'Use the right sidebar to manage points, lines, angles, and measurements. Create custom configurations that match your workflow.',
    icon: <Settings2 className="h-12 w-12 text-orange-500" />,
    tips: [
      'Add/remove points as needed',
      'Create custom lines with color coding',
      'Define your own angular and linear measurements',
      'Customize line rendering modes'
    ]
  },
  {
    title: 'View Analysis Results',
    description: 'See real-time measurements in the Analysis tab with color-coded status indicators.',
    icon: <BarChart3 className="h-12 w-12 text-cyan-500" />,
    tips: [
      'Green = normal (±1 SD)',
      'Yellow = warning (±1-2 SD)',
      'Red = alert (>±2 SD)',
      'Measurements update automatically'
    ]
  },
  {
    title: 'Save & Export',
    description: 'Export professional PDF reports or save your work as a .ceph file with intelligent compression.',
    icon: <FileDown className="h-12 w-12 text-indigo-500" />,
    tips: [
      'PDF exports include clinical notes',
      '.ceph files are 50-70% smaller',
      'Auto-save runs every 30 seconds',
      'Never lose your work'
    ]
  },
  {
    title: 'Use Templates',
    description: 'Create reusable templates with your preferred points, lines, and measurement standards for consistent analysis.',
    icon: <FileType className="h-12 w-12 text-pink-500" />,
    tips: [
      'Save custom configurations',
      'Maintain consistency across patients',
      'Export/import templates',
      'Define your own clinical standards'
    ]
  },
  {
    title: 'You\'re All Set!',
    description: 'Start analyzing with complete control and privacy.',
    icon: <CheckCircle2 className="h-12 w-12 text-green-500" />,
    tips: [
      '🔒 Privacy First: Everything runs in your browser',
      '⚡ Auto-Save: Work saved every 30 seconds',
      '🎨 Fully Customizable: Create templates for your workflow',
      '📊 Professional Reports: Export PDFs with clinical notes',
      '↩️ Undo Support: Ctrl+Z to fix mistakes instantly'
    ]
  }
]

export function Tutorial() {
  const [isOpen, setIsOpen] = useState(false)
  const [currentStep, setCurrentStep] = useState(0)

  useEffect(() => {
    // Check if user has completed tutorial
    const hasCompleted = localStorage.getItem(TUTORIAL_STORAGE_KEY)
    if (!hasCompleted) {
      // Small delay to let the app load first
      setTimeout(() => setIsOpen(true), 500)
    }
  }, [])

  const handleNext = () => {
    if (currentStep < tutorialSteps.length - 1) {
      setCurrentStep(currentStep + 1)
    } else {
      handleComplete()
    }
  }

  const handlePrevious = () => {
    if (currentStep > 0) {
      setCurrentStep(currentStep - 1)
    }
  }

  const handleSkip = () => {
    handleComplete()
  }

  const handleComplete = () => {
    localStorage.setItem(TUTORIAL_STORAGE_KEY, 'true')
    setIsOpen(false)
  }

  const step = tutorialSteps[currentStep]
  const isFirstStep = currentStep === 0
  const isLastStep = currentStep === tutorialSteps.length - 1

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogContent className="sm:max-w-[600px] bg-gray-900 border-gray-700">
        <DialogHeader>
          <div className="flex items-center justify-center mb-4">
            {step.icon}
          </div>
          <DialogTitle className="text-2xl text-center text-white">
            {step.title}
          </DialogTitle>
          <DialogDescription className="text-center text-gray-300 text-base pt-2">
            {step.description}
          </DialogDescription>
        </DialogHeader>

        {step.tips && (
          <div className="space-y-2 py-4">
            {step.tips.map((tip, index) => (
              <div key={index} className="flex items-start gap-3 text-sm text-gray-400">
                <div className="h-1.5 w-1.5 rounded-full bg-blue-500 mt-2 flex-shrink-0" />
                <span>{tip}</span>
              </div>
            ))}
          </div>
        )}

        <DialogFooter className="flex items-center justify-between sm:justify-between pt-4">
          <div className="flex items-center gap-2">
            <span className="text-sm text-gray-500">
              {currentStep + 1} / {tutorialSteps.length}
            </span>
            <div className="flex gap-1">
              {tutorialSteps.map((_, index) => (
                <div
                  key={index}
                  className={`h-1.5 w-1.5 rounded-full transition-colors ${
                    index === currentStep
                      ? 'bg-blue-500'
                      : index < currentStep
                      ? 'bg-blue-500/50'
                      : 'bg-gray-700'
                  }`}
                />
              ))}
            </div>
          </div>

          <div className="flex gap-2">
            {!isLastStep && (
              <Button
                variant="ghost"
                onClick={handleSkip}
                className="text-gray-400 hover:text-white"
              >
                Skip Tutorial
              </Button>
            )}
            {!isFirstStep && (
              <Button
                variant="outline"
                onClick={handlePrevious}
                className="border-gray-600 bg-gray-800 text-gray-200 hover:bg-gray-700"
              >
                Previous
              </Button>
            )}
            <Button
              onClick={handleNext}
              className="bg-blue-600 hover:bg-blue-700 text-white"
            >
              {isLastStep ? 'Start Analyzing' : 'Next'}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
