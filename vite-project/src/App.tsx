import { useEffect } from "react"
import { CephalometricAnalyzer } from "@/components/cephalometric/CephalometricAnalyzer"
import { Tutorial } from "@/components/Tutorial"
import { ErrorBoundary } from "@/components/ErrorBoundary"
import { Toaster } from "@/components/ui/sonner"
import { initAnalytics } from "@/lib/analytics"
import { Analytics } from "@vercel/analytics/react"
import { isPublicWeb } from "@/lib/embed"

function App() {
  const publicWeb = isPublicWeb()

  useEffect(() => {
    if (publicWeb) initAnalytics()
  }, [publicWeb])

  return (
    <ErrorBoundary>
      {publicWeb && <Tutorial />}

      <CephalometricAnalyzer />
      <Toaster />
      {publicWeb && <Analytics />}
    </ErrorBoundary>
  )
}

export default App
