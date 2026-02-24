import { useEffect } from "react"
import { CephalometricAnalyzer } from "@/components/cephalometric/CephalometricAnalyzer"
import { Tutorial } from "@/components/Tutorial"
import { AuthGate } from "@/components/AuthGate"
import { ErrorBoundary } from "@/components/ErrorBoundary"
import { Toaster } from "@/components/ui/sonner"
import { initAnalytics } from "@/lib/analytics"
import { Analytics } from "@vercel/analytics/react"

function App() {
  useEffect(() => {
    initAnalytics()
  }, [])

  return (
    <ErrorBoundary>
      <AuthGate>
        {/* First-run tutorial */}
        <Tutorial />

        <CephalometricAnalyzer />
        <Toaster />
        <Analytics />
      </AuthGate>
    </ErrorBoundary>
  )
}

export default App
