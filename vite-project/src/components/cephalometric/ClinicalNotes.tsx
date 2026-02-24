import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { FileText } from 'lucide-react'
import { useCephalometricStore } from '@/stores/cephalometric'

export function ClinicalNotes() {
  const { clinicalNotes, setClinicalNotes } = useCephalometricStore()

  return (
    <Card className="bg-gray-800 border-gray-700">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-medium text-white flex items-center gap-2">
          <FileText className="h-4 w-4" />
          Clinical Notes
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="space-y-2">
          <Label htmlFor="clinical-notes" className="text-xs text-gray-300">
            Add observations, findings, and clinical assessments
          </Label>
          <Textarea
            id="clinical-notes"
            value={clinicalNotes}
            onChange={(e) => setClinicalNotes(e.target.value)}
            placeholder="Enter clinical observations, treatment planning notes, diagnostic findings, or any relevant comments about this cephalometric analysis..."
            className="bg-gray-700 border-gray-600 text-white text-sm min-h-[100px] resize-none"
            rows={4}
          />
        </div>
        
        {clinicalNotes && (
          <div className="text-xs text-gray-400">
            {clinicalNotes.length} characters
          </div>
        )}
      </CardContent>
    </Card>
  )
}