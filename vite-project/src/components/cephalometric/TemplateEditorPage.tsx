import { useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { ArrowLeft, MousePointer, Minus, Compass, Move, FolderOpen } from 'lucide-react'
import { PointManager } from './PointManager'
import { LineManager } from './LineManager'
import { AngleManager } from './AngleManager'
import { DistanceManager } from './DistanceManager'
import { TemplateManager } from './TemplateManager'
import { useCephalometricStore } from '@/stores/cephalometric'

interface TemplateEditorPageProps {
  onBack: () => void
}

function EditorSection({ title, icon, children }: { title: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="bg-gray-900/60 border border-gray-800/60 rounded-lg p-4 min-w-0">
      <h2 className="flex items-center gap-2 text-sm font-medium text-gray-300 mb-3">
        <span className="text-gray-500">{icon}</span>
        {title}
      </h2>
      {children}
    </section>
  )
}

/**
 * Full-page editor for the reusable analysis template — points, lines, angles
 * and custom measurements are defined here once and reused across patients.
 * Follows the ComparisonPage pattern: rendered via early return in
 * CephalometricAnalyzer, closed with the onBack prop or Escape.
 */
export function TemplateEditorPage({ onBack }: TemplateEditorPageProps) {
  const { templates, defaultTemplateId } = useCephalometricStore()

  const activeTemplate = defaultTemplateId
    ? templates.find(t => t.id === defaultTemplateId)
    : undefined

  // Escape closes the editor — unless a dialog is open (Radix owns it then).
  // preventDefault keeps the embedded NAVIGATE_BACK handler from also firing.
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      const tag = (e.target as HTMLElement)?.tagName?.toLowerCase()
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return
      if (document.querySelector('[role="dialog"]')) return
      e.preventDefault()
      onBack()
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [onBack])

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
            <h1 className="text-xl font-bold text-white">Template Editor</h1>
            <p className="text-xs text-gray-400">
              {activeTemplate ? `Active template: ${activeTemplate.name} — ` : ''}
              Define points, lines, angles and measurements once; they are reused for every patient.
            </p>
          </div>
        </div>
      </header>

      {/* Body */}
      <div className="flex-1 overflow-auto">
        <div className="grid gap-4 p-4 lg:grid-cols-2 xl:grid-cols-3 items-start">
          <EditorSection title="Templates" icon={<FolderOpen className="h-4 w-4" />}>
            <TemplateManager />
          </EditorSection>
          <EditorSection title="Points" icon={<MousePointer className="h-4 w-4" />}>
            <PointManager />
          </EditorSection>
          <EditorSection title="Lines" icon={<Minus className="h-4 w-4" />}>
            <LineManager />
          </EditorSection>
          <EditorSection title="Angles" icon={<Compass className="h-4 w-4" />}>
            <AngleManager />
          </EditorSection>
          <EditorSection title="Distances" icon={<Move className="h-4 w-4" />}>
            <DistanceManager />
          </EditorSection>
        </div>
      </div>
    </div>
  )
}
