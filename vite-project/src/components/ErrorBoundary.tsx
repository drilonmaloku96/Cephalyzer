import React, { Component, ErrorInfo, ReactNode } from 'react'
import { AlertTriangle, RefreshCw, Home } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card'

interface Props {
  children: ReactNode
}

interface State {
  hasError: boolean
  error: Error | null
  errorInfo: ErrorInfo | null
}

/**
 * Error Boundary component that catches JavaScript errors anywhere in the child component tree
 * Displays a fallback UI instead of crashing the entire application
 *
 * @example
 * <ErrorBoundary>
 *   <App />
 * </ErrorBoundary>
 */
export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props)
    this.state = {
      hasError: false,
      error: null,
      errorInfo: null
    }
  }

  static getDerivedStateFromError(error: Error): Partial<State> {
    // Update state so the next render will show the fallback UI
    return {
      hasError: true,
      error
    }
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    // Log error details for debugging
    console.error('Error Boundary caught an error:', error, errorInfo)

    this.setState({
      error,
      errorInfo
    })

    // Send error to analytics/monitoring service if configured
    if (window.electronAPI?.isElectron) {
      console.log('Electron app - error logged locally')
    } else {
      // Could send to external error tracking service here
      console.log('Web app - error logged to console')
    }
  }

  handleReset = () => {
    this.setState({
      hasError: false,
      error: null,
      errorInfo: null
    })
  }

  handleReload = () => {
    window.location.reload()
  }

  handleGoHome = () => {
    // Clear any potentially corrupted state
    try {
      localStorage.removeItem('cephalometric-autosave')
    } catch (e) {
      console.error('Failed to clear autosave:', e)
    }

    window.location.href = '/'
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-gray-950 flex items-center justify-center p-4">
          <Card className="max-w-2xl w-full bg-gray-900 border-gray-800">
            <CardHeader>
              <div className="flex items-center gap-3 text-red-500 mb-2">
                <AlertTriangle className="w-8 h-8" />
                <CardTitle className="text-2xl text-white">Application Error</CardTitle>
              </div>
              <CardDescription className="text-gray-400">
                The application encountered an unexpected error and couldn't continue.
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-4">
              <div className="bg-gray-950 border border-gray-800 rounded-lg p-4">
                <h3 className="text-sm font-semibold text-gray-300 mb-2">Error Details:</h3>
                <p className="text-red-400 text-sm font-mono break-all">
                  {this.state.error?.message || 'Unknown error occurred'}
                </p>

                {process.env.NODE_ENV === 'development' && this.state.error?.stack && (
                  <details className="mt-3">
                    <summary className="text-xs text-gray-500 cursor-pointer hover:text-gray-400">
                      Stack Trace (Development Only)
                    </summary>
                    <pre className="mt-2 text-xs text-gray-500 overflow-auto max-h-48 whitespace-pre-wrap">
                      {this.state.error.stack}
                    </pre>
                  </details>
                )}
              </div>

              <div className="bg-blue-950/30 border border-blue-900/50 rounded-lg p-4">
                <h3 className="text-sm font-semibold text-blue-300 mb-2">What you can do:</h3>
                <ul className="text-sm text-gray-300 space-y-1 list-disc list-inside">
                  <li>Try reloading the page - most errors are temporary</li>
                  <li>Check if you have unsaved work and try exporting it</li>
                  <li>Clear your browser cache if the problem persists</li>
                  <li>Contact support if this error continues to occur</li>
                </ul>
              </div>

              {process.env.NODE_ENV === 'development' && (
                <div className="bg-yellow-950/30 border border-yellow-900/50 rounded-lg p-3">
                  <p className="text-xs text-yellow-300">
                    <strong>Development Mode:</strong> Check the console for detailed error information.
                  </p>
                </div>
              )}
            </CardContent>

            <CardFooter className="flex gap-3">
              <Button
                onClick={this.handleReset}
                variant="outline"
                className="flex-1 border-gray-700 hover:bg-gray-800"
              >
                Try Again
              </Button>
              <Button
                onClick={this.handleReload}
                variant="outline"
                className="flex-1 border-gray-700 hover:bg-gray-800"
              >
                <RefreshCw className="w-4 h-4 mr-2" />
                Reload Page
              </Button>
              <Button
                onClick={this.handleGoHome}
                variant="default"
                className="flex-1"
              >
                <Home className="w-4 h-4 mr-2" />
                Start Fresh
              </Button>
            </CardFooter>
          </Card>
        </div>
      )
    }

    return this.props.children
  }
}
