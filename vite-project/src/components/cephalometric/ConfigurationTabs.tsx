import { useState, useEffect } from 'react'
import { PointManager } from './PointManager'
import { LineManager } from './LineManager'
import { AngleManager } from './AngleManager'
import { DistanceManager } from './DistanceManager'
import { Analysis } from './Analysis'
import { ReferenceScale } from './ReferenceScale'
import { TemplateManager } from './TemplateManager'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { ChevronDown, ChevronRight, Calculator, MousePointer, Minus, Compass, Ruler, FolderOpen, Move } from 'lucide-react'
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
}

export function ConfigurationTabs({ allSectionsCollapsed = false, onToggleAllSections }: ConfigurationTabsProps) {
  const { currentImage } = useCephalometricStore()
  
  // State for each collapsible section - default expanded for Analysis and Points
  const [expandedSections, setExpandedSections] = useState({
    analysis: true,
    referenceScale: false,
    points: true,
    lines: false,
    angles: false,
    distances: false,
    templates: false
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
        points: false,
        lines: false,
        angles: false,
        distances: false,
        templates: false
      })
    } else {
      // Reset to default expanded state when uncollapsing
      setExpandedSections({
        analysis: true,
        referenceScale: false,
        points: true,
        lines: false,
        angles: false,
        distances: false,
        templates: false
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
      
      {/* Point Management */}
      <CollapsibleSection
        title="Point Management"
        icon={<MousePointer className="h-4 w-4" />}
        isExpanded={expandedSections.points}
        onToggle={() => toggleSection('points')}
      >
        <PointManager />
      </CollapsibleSection>
      <div className="h-px bg-gray-800/40 mx-1" />
      
      {/* Line Management */}
      <CollapsibleSection
        title="Line Management"
        icon={<Minus className="h-4 w-4" />}
        isExpanded={expandedSections.lines}
        onToggle={() => toggleSection('lines')}
      >
        <LineManager />
      </CollapsibleSection>
      <div className="h-px bg-gray-800/40 mx-1" />
      
      {/* Angle Management */}
      <CollapsibleSection
        title="Angle Management"
        icon={<Compass className="h-4 w-4" />}
        isExpanded={expandedSections.angles}
        onToggle={() => toggleSection('angles')}
      >
        <AngleManager />
      </CollapsibleSection>
      <div className="h-px bg-gray-800/40 mx-1" />
      
      {/* Distance Management */}
      <CollapsibleSection
        title="Distance Management"
        icon={<Move className="h-4 w-4" />}
        isExpanded={expandedSections.distances}
        onToggle={() => toggleSection('distances')}
      >
        <DistanceManager />
      </CollapsibleSection>
      <div className="h-px bg-gray-800/40 mx-1" />
      
      {/* Template Manager */}
      <CollapsibleSection
        title="Template Manager"
        icon={<FolderOpen className="h-4 w-4" />}
        isExpanded={expandedSections.templates}
        onToggle={() => toggleSection('templates')}
      >
        <TemplateManager />
      </CollapsibleSection>
    </div>
  )
}