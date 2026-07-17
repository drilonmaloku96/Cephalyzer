import { useState, useEffect } from 'react'
import { DistanceManager } from './DistanceManager'
import { Analysis } from './Analysis'
import { ReferenceScale } from './ReferenceScale'
import { Button } from '@/components/ui/button'
import { ChevronRight, Calculator, Ruler, Move, SlidersHorizontal } from 'lucide-react'
import { useCephalometricStore } from '@/stores/cephalometric'

interface CollapsibleSectionProps {
  title: string
  icon: React.ReactNode
  isExpanded: boolean
  onToggle: () => void
  children: React.ReactNode
}

function CollapsibleSection({ title, icon, isExpanded, onToggle, children }: CollapsibleSectionProps) {
  return (
    <div>
      <button
        onClick={onToggle}
        className="w-full flex items-center gap-2 px-2 py-2 rounded-md hover:bg-gray-800/50 text-gray-400 hover:text-gray-200 transition-colors duration-150 group"
      >
        <ChevronRight className={`h-3.5 w-3.5 text-gray-600 transition-transform duration-150 ${isExpanded ? 'rotate-90' : ''}`} />
        <span className="text-gray-500 group-hover:text-gray-400">{icon}</span>
        <span className="text-sm font-medium">{title}</span>
      </button>
      {isExpanded && (
        <div className="mt-1.5 ml-1 pl-2 border-l border-gray-800/50">
          {children}
        </div>
      )}
    </div>
  )
}

interface ConfigurationTabsProps {
  allSectionsCollapsed?: boolean
  onToggleAllSections?: (collapsed: boolean) => void
  onOpenTemplateEditor?: () => void
}

export function ConfigurationTabs({ allSectionsCollapsed = false, onOpenTemplateEditor }: ConfigurationTabsProps) {
  const { currentImage } = useCephalometricStore()

  // State for each collapsible section - default expanded for Analysis
  const [expandedSections, setExpandedSections] = useState({
    analysis: true,
    referenceScale: false,
    distances: false
  })

  const toggleSection = (section: keyof typeof expandedSections) => {
    setExpandedSections(prev => ({
      ...prev,
      [section]: !prev[section]
    }))
  }

  // Handle collapse all sections from parent component
  useEffect(() => {
    if (allSectionsCollapsed) {
      setExpandedSections({
        analysis: false,
        referenceScale: false,
        distances: false
      })
    } else {
      // Reset to default expanded state when uncollapsing
      setExpandedSections({
        analysis: true,
        referenceScale: false,
        distances: false
      })
    }
  }, [allSectionsCollapsed])

  return (
    <div className="p-2.5 space-y-1">
      {/* Cephalometric Analysis Results */}
      {currentImage && (
        <>
          <CollapsibleSection
            title="Cephalometric Analysis"
            icon={<Calculator className="h-4 w-4" />}
            isExpanded={expandedSections.analysis}
            onToggle={() => toggleSection('analysis')}
          >
            <Analysis />
          </CollapsibleSection>
          <div className="h-px bg-gray-800/40 mx-1" />
        </>
      )}

      {/* Distances (list only — measurements are created via the canvas measure
          tool or the Template Editor) */}
      <CollapsibleSection
        title="Distances"
        icon={<Move className="h-4 w-4" />}
        isExpanded={expandedSections.distances}
        onToggle={() => toggleSection('distances')}
      >
        <DistanceManager showAddDialog={false} />
      </CollapsibleSection>
      <div className="h-px bg-gray-800/40 mx-1" />

      {/* Reference Scale */}
      <CollapsibleSection
        title="Reference Scale"
        icon={<Ruler className="h-4 w-4" />}
        isExpanded={expandedSections.referenceScale}
        onToggle={() => toggleSection('referenceScale')}
      >
        <ReferenceScale />
      </CollapsibleSection>
      <div className="h-px bg-gray-800/40 mx-1" />

      {/* Template Editor — points, lines, angles, distances and templates live
          in a dedicated full page (built once, reused across patients) */}
      <div className="px-1 pt-2">
        <Button
          variant="outline"
          size="sm"
          onClick={onOpenTemplateEditor}
          className="w-full border-gray-500 bg-gray-800 text-gray-200 hover:bg-gray-600 hover:text-white hover:border-gray-400"
        >
          <SlidersHorizontal className="h-4 w-4 mr-2" />
          Template Editor
        </Button>
        <p className="text-xs text-gray-500 mt-1.5 px-0.5">
          Define points, lines, angles and measurements once — reused for every patient.
        </p>
      </div>
    </div>
  )
}
