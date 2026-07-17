import { useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Textarea } from '@/components/ui/textarea'
import { 
  Save, 
  Trash2,
  Download,
  Upload,
  RefreshCw,
  Zap,
  Play
} from 'lucide-react'
import { useCephalometricStore } from '@/stores/cephalometric'
import { Template } from '@/types/cephalometric'
import { defaultTemplates } from '@/data/default-templates'

export function TemplateManager() {
  const {
    templates,
    saveTemplate,
    loadTemplate,
    removeTemplate,
    points,
    lines,
    angles,
    distances,
    currentImage,
    exportTemplate,
    importTemplate,
    standards,
    measurementDescriptions,
    setStandards,
    setMeasurementDescription,
    updateAngle,
    updateDistance,
    startFromScratch,
    lastUsedTemplateId,
    getCurrentMatchingTemplateId
  } = useCephalometricStore()

  // Get the current matching template ID (null if configuration has been modified)
  const currentMatchingTemplateId = getCurrentMatchingTemplateId()

  const [templateName, setTemplateName] = useState('')
  const [templateDescription, setTemplateDescription] = useState('')
  const [showSaveForm, setShowSaveForm] = useState(false)
  const [isSaving, setIsSaving] = useState(false)

  const handleSaveTemplate = async () => {
    if (!templateName.trim() || isSaving) return

    setIsSaving(true)
    console.log('🔵 handleSaveTemplate called with:', templateName.trim())
    console.log('🔵 Current points:', points.length)
    console.log('🔵 Current lines:', lines.length)
    console.log('🔵 Current angles:', angles.length)

    try {
      const template: Omit<Template, 'id' | 'createdAt'> = {
        name: templateName.trim(),
        description: templateDescription.trim(),
        version: 2, // Template version with point/line mappings
        // Freehand measurements are patient data — never saved into templates
        points: (points || []).filter(p => p && p.name && p.type !== 'freehand').map(p => ({
          name: p.name,
          description: p.description,
          type: p.type,
          visible: p.visible,
          intersectionData: p.intersectionData
        })),
        lines: (lines || []).filter(l => l && l.name).map(l => {
          // Find the two points this line connects
          const point1 = points.find(p => p.id === l.pointIds[0])
          const point2 = points.find(p => p.id === l.pointIds[1])

          if (!point1 || !point2) {
            console.warn(`⚠️ Line "${l.name}" has invalid point IDs [${l.pointIds[0]}, ${l.pointIds[1]}], skipping`)
            return null
          }

          return {
            name: l.name,
            pointNames: [point1.name, point2.name] as [string, string],
            visible: l.visible,
            color: l.color || 'white',
            extendedMode: l.extendedMode || false
          }
        }).filter((l): l is NonNullable<typeof l> => l !== null),
        angles: (angles || []).filter(a => a && a.name).map(a => {
          const baseAngle = {
            name: a.name,
            description: a.description,
            type: a.type,
            visible: a.visible,
            isCustom: a.isCustom,
            standardValue: a.standardValue,
            standardDeviation: a.standardDeviation
          }

          // Store point names for three_point angles
          if (a.type === 'three_point' && a.pointIds) {
            const p1 = points.find(p => p.id === a.pointIds![0])
            const p2 = points.find(p => p.id === a.pointIds![1])
            const p3 = points.find(p => p.id === a.pointIds![2])

            if (p1 && p2 && p3) {
              return {
                ...baseAngle,
                pointNames: [p1.name, p2.name, p3.name] as [string, string, string]
              }
            }
          }

          // Store line names for line_line angles
          if (a.type === 'line_line' && a.lineIds) {
            const line1 = lines.find(l => l.id === a.lineIds![0])
            const line2 = lines.find(l => l.id === a.lineIds![1])

            if (line1 && line2) {
              return {
                ...baseAngle,
                lineNames: [line1.name, line2.name] as [string, string]
              }
            }
          }

          return baseAngle
        }),
        distances: (distances || []).filter(d => d && d.name && !d.isFreehand).map(d => {
          const baseDistance = {
            name: d.name,
            description: d.description || '',
            type: d.type,
            visible: d.visible,
            isCustom: d.isCustom || false,
            standardValue: d.standardValue,
            standardDeviation: d.standardDeviation
          }

          // Store point names for point_point distances
          if (d.type === 'point_point' && d.pointIds) {
            const p1 = points.find(p => p.id === d.pointIds![0])
            const p2 = points.find(p => p.id === d.pointIds![1])

            if (p1 && p2) {
              return {
                ...baseDistance,
                pointNames: [p1.name, p2.name] as [string, string]
              }
            }
          }

          // Store point name and line name for point_line distances
          if (d.type === 'point_line' && d.pointId && d.lineId) {
            const point = points.find(p => p.id === d.pointId)
            const line = lines.find(l => l.id === d.lineId)

            if (point && line) {
              return {
                ...baseDistance,
                pointName: point.name,
                lineName: line.name
              }
            }
          }

          return baseDistance
        }),
        analysisStandards: standards || {},
        measurementDescriptions: measurementDescriptions || {}
      }

      console.log('🔵 Template object created:', template)
      
      saveTemplate(template)
      console.log('🔵 saveTemplate() called successfully')
      
      // Small delay to ensure state is updated
      setTimeout(() => {
        setTemplateName('')
        setTemplateDescription('')
        setShowSaveForm(false)
        setIsSaving(false)
      }, 100)
      
    } catch (error) {
      console.error('🔴 Error in handleSaveTemplate:', error)
      setIsSaving(false)
    }
  }

  const handleLoadTemplate = (templateId: string) => {
    loadTemplate(templateId)
    // Add small delay to ensure template is loaded before triggering any dependent calculations
    setTimeout(() => {
      // This will trigger any component that depends on template changes to refresh
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('templateChanged'))
      }
    }, 300)
  }

  const handleRemoveTemplate = (templateId: string) => {
    if (confirm('Are you sure you want to delete this template?')) {
      removeTemplate(templateId)
    }
  }

  const handleImportTemplate = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return

    const reader = new FileReader()
    reader.onload = (e) => {
      try {
        const templateData = JSON.parse(e.target?.result as string)
        importTemplate(templateData)
        // Reset the input
        event.target.value = ''
      } catch (error) {
        console.error('Error importing template:', error)
        alert('Error importing template. Please check the file format.')
      }
    }
    reader.readAsText(file)
  }

  const handleActivateTemplate = (templateId: string) => {
    handleLoadTemplate(templateId)
  }

  const handleExportTemplate = (template: Template) => {
    exportTemplate(template.id)
  }

  // More lenient configuration check - allow saving with minimal configuration
  // This prevents timing issues where state hasn't fully updated yet
  const hasConfiguration = currentImage !== null // Just need an image loaded

  // Check if current settings differ from default template
  const hasChangesFromDefault = () => {
    const defaultTemplate = defaultTemplates.find(t => t.id === 'standard-cephalometric')
    if (!defaultTemplate) return false
    
    // Check if standards are different from default
    const defaultStandards = defaultTemplate.analysisStandards
    for (const key in defaultStandards) {
      if (standards[key]) {
        const current = standards[key]
        const defaultStd = defaultStandards[key]
        if (current.value !== defaultStd.value || current.deviation !== defaultStd.deviation) {
          return true
        }
      }
    }
    
    // Check if any custom descriptions exist
    for (const key in measurementDescriptions) {
      const desc = measurementDescriptions[key]
      if (desc.negative2SD || desc.negative1SD || desc.positive1SD || desc.positive2SD) {
        return true
      }
    }
    
    return false
  }

  const resetToDefault = () => {
    if (confirm('Reset all measurements and descriptions to default cephalometric analysis standards? This will remove all custom descriptions and reset all measurement standards.')) {
      const defaultTemplate = defaultTemplates.find(t => t.id === 'standard-cephalometric')
      if (defaultTemplate) {
        // Reset standards
        setStandards(defaultTemplate.analysisStandards || {})
        
        // Clear all measurement descriptions
        for (const key in measurementDescriptions) {
          setMeasurementDescription(key, {
            negative2SD: '',
            negative1SD: '',
            positive1SD: '',
            positive2SD: ''
          })
        }
        
        // Update all matching angles and distances with the new standard values
        angles.forEach(angle => {
          const standard = defaultTemplate.analysisStandards?.[angle.name]
          if (standard) {
            updateAngle(angle.id, {
              standardValue: standard.value,
              standardDeviation: standard.deviation
            })
          }
        })
        
        distances.forEach(distance => {
          const standard = defaultTemplate.analysisStandards?.[distance.name]
          if (standard) {
            updateDistance(distance.id, {
              standardValue: standard.value,
              standardDeviation: standard.deviation
            })
          }
        })
        
        
        // Trigger refresh event
        setTimeout(() => {
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('templateChanged'))
          }
        }, 100)
      }
    }
  }

  const handleStartFromScratch = () => {
    if (confirm('Start a completely empty template from scratch? This will remove all current points, lines, angles, and measurements, keeping only the permanent IP1 and IP2 reference points.')) {
      startFromScratch()
    }
  }

  return (
    <div className="space-y-4 p-3">
        {/* Save Template Section - Only shows when current config doesn't match any template */}
        {currentMatchingTemplateId === null && (
        <div className="space-y-3 p-4 border border-green-500 bg-green-500/10 shadow-lg shadow-green-500/20 rounded-lg transition-all duration-200">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <Label className="text-sm font-medium text-green-200 whitespace-nowrap">
                Save Current Configuration
              </Label>
              <Badge variant="secondary" className="text-xs bg-green-600/20 text-green-300 border-green-600 whitespace-nowrap">
                Unsaved Changes
              </Badge>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setShowSaveForm(!showSaveForm)}
              disabled={!hasConfiguration}
              className="flex-shrink-0 border-green-500 bg-green-600/10 text-green-300 hover:bg-green-600/20 hover:text-green-200 hover:border-green-400"
            >
              <Save className="h-4 w-4 mr-2" />
              Save Template
            </Button>
          </div>
          
          {showSaveForm && (
            <div className="space-y-3">
              <div>
                <Label htmlFor="template-name" className="text-white">Template Name</Label>
                <Input
                  id="template-name"
                  value={templateName}
                  onChange={(e) => setTemplateName(e.target.value)}
                  placeholder="Enter template name..."
                />
              </div>
              <div>
                <Label htmlFor="template-description" className="text-white">Description (optional)</Label>
                <Textarea
                  id="template-description"
                  value={templateDescription}
                  onChange={(e) => setTemplateDescription(e.target.value)}
                  placeholder="Describe this template..."
                  rows={2}
                />
              </div>
              <div className="flex gap-2">
                <Button
                  onClick={handleSaveTemplate}
                  disabled={!templateName.trim() || isSaving}
                  size="sm"
                  className="flex-1 bg-blue-600 hover:bg-blue-700 text-white border-blue-600 hover:border-blue-700"
                >
                  {isSaving ? 'Saving...' : 'Save'}
                </Button>
                <Button
                  variant="outline"
                  onClick={() => setShowSaveForm(false)}
                  size="sm"
                  className="border-gray-500 bg-gray-800 text-gray-200 hover:bg-gray-600 hover:text-white hover:border-gray-400"
                >
                  Cancel
                </Button>
              </div>
            </div>
          )}
          
          {!hasConfiguration && (
            <p className="text-sm text-gray-300">
              Load an image to enable template saving
            </p>
          )}
        </div>
        )}

        {/* Import Template Section */}
        <div className="space-y-3 p-4 border border-gray-600 rounded-lg bg-gray-800/50">
          <div className="flex flex-wrap items-center gap-2">
            <Label className="text-sm font-medium text-white flex-1 min-w-0">Import Template</Label>
            <div className="flex items-center gap-2 flex-shrink-0">
              <input
                type="file"
                accept=".json,.ceph"
                onChange={handleImportTemplate}
                className="hidden"
                id="import-template"
              />
              <Button
                size="sm"
                variant="outline"
                onClick={() => document.getElementById('import-template')?.click()}
                className="border-gray-500 bg-gray-800 text-gray-200 hover:bg-gray-600 hover:text-white hover:border-gray-400"
              >
                <Upload className="h-4 w-4 mr-2" />
                Import Template
              </Button>
            </div>
          </div>
          <p className="text-xs text-gray-300">
            Import template files (.json) or extract templates from .ceph files
          </p>
        </div>

        {/* Start Template from Scratch Section */}
        <div className="space-y-3 p-4 border border-orange-600 rounded-lg bg-orange-600/10">
          <div className="flex flex-wrap items-start gap-2">
            <div className="flex-1 min-w-0">
              <Label className="text-sm font-medium text-orange-300">Start from Scratch</Label>
              <p className="text-xs text-orange-200">
                Create a completely empty template with only IP1 and IP2 points
              </p>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={handleStartFromScratch}
              disabled={!currentImage}
              className="flex-shrink-0 border-orange-500 bg-orange-600/20 text-orange-300 hover:bg-orange-600/30 hover:text-orange-200 hover:border-orange-400"
            >
              <Zap className="h-4 w-4 mr-2" />
              Start Fresh
            </Button>
          </div>
        </div>

        {/* Reset to Default Section */}
        {hasChangesFromDefault() && (
          <div className="space-y-3 p-4 border border-yellow-600 rounded-lg bg-yellow-600/10">
            <div className="flex flex-wrap items-start gap-2">
              <div className="flex-1 min-w-0">
                <Label className="text-sm font-medium text-yellow-300">Settings Modified</Label>
                <p className="text-xs text-yellow-200">
                  Your measurement standards or descriptions differ from the default cephalometric analysis template.
                </p>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={resetToDefault}
                className="flex-shrink-0 border-yellow-500 bg-yellow-600/20 text-yellow-300 hover:bg-yellow-600/30 hover:text-yellow-200 hover:border-yellow-400"
              >
                <RefreshCw className="h-4 w-4 mr-2" />
                Reset to Default
              </Button>
            </div>
          </div>
        )}

        {/* Templates List */}
        <div className="space-y-2">
          <Label className="text-sm font-medium text-white">
            Saved Templates ({templates.length})
          </Label>
          
          {templates.length === 0 ? (
            <p className="text-sm text-gray-300 text-center py-4">
              No templates saved yet
            </p>
          ) : (
            <div className="space-y-2">
              {templates.map((template) => {
                const isActive = currentMatchingTemplateId === template.id
                const isStandardTemplate = template.id === 'standard-cephalometric'
                return (
                <div
                  key={template.id}
                  className={`p-3 border rounded-lg transition-all duration-200 ${
                    isActive 
                      ? "border-green-500 bg-green-500/10 shadow-lg shadow-green-500/20" 
                      : "border-gray-600 bg-gray-800/30"
                  }`}
                >
                  <div className="flex flex-wrap items-start gap-2">
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span className={`text-sm font-medium ${
                          isActive ? "text-green-200" : "text-white"
                        }`}>{template.name}</span>
                        {isActive && (
                          <Badge variant="secondary" className="text-xs bg-green-600/20 text-green-300 border-green-600">
                            Active
                          </Badge>
                        )}
                        <Badge variant="outline" className="text-xs">
                          {new Date(template.createdAt).toLocaleDateString('en-GB')}
                        </Badge>
                      </div>
                      {template.description && (
                        <p className={`text-xs mb-2 ${
                          isActive ? "text-green-200" : "text-gray-300"
                        }`}>
                          {template.description}
                        </p>
                      )}
                      <div className={`flex items-center gap-4 text-xs ${
                        isActive ? "text-green-200" : "text-gray-300"
                      }`}>
                        <span>{template.points.length} points</span>
                        <span>{template.lines.length} lines</span>
                        <span>{template.angles.length} angles</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleLoadTemplate(template.id)}
                        disabled={!currentImage}
                        title="Load template"
                        className="border-gray-500 bg-gray-800 text-gray-200 hover:bg-gray-600 hover:text-white hover:border-gray-400 h-8 w-8 p-0"
                      >
                        <Upload className="h-4 w-4" />
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleActivateTemplate(template.id)}
                        disabled={!currentImage || isActive}
                        title={isActive ? "Template already active" : "Activate template - Load all points, lines, angles and settings"}
                        className={`h-8 w-8 p-0 ${
                          isActive 
                            ? "border-green-400 bg-green-400/20 text-green-200 cursor-not-allowed" 
                            : "border-green-500 bg-green-600/10 text-green-300 hover:bg-green-600/20 hover:text-green-200 hover:border-green-400"
                        }`}
                      >
                        <Play className="h-4 w-4" />
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleExportTemplate(template)}
                        title="Export template"
                        className="border-gray-500 bg-gray-800 text-gray-200 hover:bg-gray-600 hover:text-white hover:border-gray-400 h-8 w-8 p-0"
                      >
                        <Download className="h-4 w-4" />
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleRemoveTemplate(template.id)}
                        disabled={isStandardTemplate}
                        title={isStandardTemplate ? "Standard template cannot be deleted" : "Delete template"}
                        className={`h-8 w-8 p-0 ${
                          isStandardTemplate
                            ? "border-gray-700 bg-gray-900 text-gray-500 cursor-not-allowed"
                            : "border-gray-500 bg-gray-800 text-red-300 hover:bg-red-600 hover:text-white hover:border-red-400"
                        }`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Template Instructions */}
        <div className="p-3 bg-gray-700 rounded-lg">
          <div className="text-sm text-white">
            <strong>Templates:</strong> Save your current point, line, and angle configurations 
            to quickly set up similar analyses. Templates save the structure but not the 
            actual point coordinates.
          </div>
        </div>
    </div>
  )
}