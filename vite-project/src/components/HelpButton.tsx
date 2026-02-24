import { Button } from '@/components/ui/button'
import { HelpCircle } from 'lucide-react'

interface HelpButtonProps {
  onClick: () => void
}

export function HelpButton({ onClick }: HelpButtonProps) {
  return (
    <Button
      onClick={onClick}
      className="fixed bottom-4 right-4 z-50 bg-blue-600 hover:bg-blue-700 text-white rounded-full p-3 shadow-lg"
      size="icon"
      title="Quick Start Guide"
    >
      <HelpCircle className="h-5 w-5" />
    </Button>
  )
}