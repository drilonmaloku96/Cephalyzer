import {
  Brain,
  Save,
  BarChart3,
  FileText,
  CheckCircle2,
  Ruler,
  Undo2,
  Shield,
  Zap,
  Cloud,
  ArrowRight,
  AlertTriangle,
  Lock
} from "lucide-react";

export default function Home() {
  return (
    <div className="min-h-screen bg-gray-950">
      {/* Navigation */}
      <nav className="bg-gray-900/95 backdrop-blur-xl border-b border-gray-800/60 px-6 py-4 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img
              src="/cephalyzer-logo.jpg"
              alt="Cephalyzer Logo"
              className="h-10 w-auto object-contain rounded-md"
            />
            <span className="text-xl font-semibold text-white">Cephalyzer</span>
          </div>
          <div className="flex items-center gap-4">
            <a href="#features" className="text-gray-400 hover:text-gray-200 text-sm transition-colors">
              Features
            </a>
            <a href="/app" className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-md text-sm font-medium transition-colors">
              Launch App
            </a>
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-blue-600/10 via-transparent to-purple-600/10" />
        <div className="max-w-7xl mx-auto px-6 py-24 md:py-32 relative">
          <div className="text-center max-w-4xl mx-auto">
            <h1 className="text-5xl md:text-7xl font-bold text-white mb-6 leading-tight">
              Professional Cephalometric Analysis
              <span className="text-blue-500"> Made Simple</span>
            </h1>
            <p className="text-xl text-gray-400 mb-10 max-w-2xl mx-auto leading-relaxed">
              Advanced orthodontic X-ray analysis that runs 100% in your browser.
              <span className="text-blue-400 font-semibold"> Your images never leave your computer.</span> Fully customizable to match your practice needs with complete privacy.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center items-center">
              <a
                href="/app"
                className="bg-blue-600 hover:bg-blue-700 text-white px-8 py-4 rounded-lg text-lg font-semibold transition-all hover:scale-105 flex items-center gap-2 shadow-lg shadow-blue-600/30"
              >
                Launch Web App
                <ArrowRight className="h-5 w-5" />
              </a>
            </div>
            <p className="text-gray-500 text-sm mt-6">
              Free to use • 100% Private & Local • No data ever leaves your device
            </p>
          </div>
        </div>
      </section>

      {/* Features Grid */}
      <section id="features" className="py-24 bg-gray-900/50">
        <div className="max-w-7xl mx-auto px-6">
          <div className="text-center mb-16">
            <h2 className="text-4xl font-bold text-white mb-4">
              Everything You Need for Accurate Analysis
            </h2>
            <p className="text-gray-400 text-lg max-w-2xl mx-auto">
              Comprehensive tools designed for modern orthodontic practice
            </p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
            {/* Feature 1 - Privacy (Highlighted) */}
            <div className="bg-gradient-to-br from-green-900/30 to-gray-800/50 border-2 border-green-600/50 rounded-xl p-6 hover:border-green-500 transition-all ring-2 ring-green-600/20">
              <div className="bg-green-600/20 w-12 h-12 rounded-lg flex items-center justify-center mb-4">
                <Lock className="h-6 w-6 text-green-400" />
              </div>
              <h3 className="text-xl font-semibold text-white mb-2 flex items-center gap-2">
                100% Private & Local
                <span className="text-xs bg-green-600/20 text-green-400 px-2 py-1 rounded-full font-medium">NEW</span>
              </h3>
              <p className="text-gray-300 font-medium">
                Built as a client-side web application using modern browser technologies. All image processing, analysis, and calculations run entirely in your browser's JavaScript engine. We, as the developers, never receive, store, or have access to any of your images or patient data.
              </p>
            </div>

            {/* Feature 2 */}
            <div className="bg-gray-800/50 border border-gray-700/50 rounded-xl p-6 hover:border-blue-500/50 transition-all">
              <div className="bg-blue-600/10 w-12 h-12 rounded-lg flex items-center justify-center mb-4">
                <Brain className="h-6 w-6 text-blue-500" />
              </div>
              <h3 className="text-xl font-semibold text-white mb-2">Customizable Landmark System</h3>
              <p className="text-gray-400">
                Fully customizable anatomical landmark placement with automatic intersection calculations and reference scaling. Add, remove, or modify points to match your specific needs.
              </p>
            </div>

            {/* Feature 3 */}
            <div className="bg-gray-800/50 border border-gray-700/50 rounded-xl p-6 hover:border-blue-500/50 transition-all">
              <div className="bg-green-600/10 w-12 h-12 rounded-lg flex items-center justify-center mb-4">
                <Save className="h-6 w-6 text-green-500" />
              </div>
              <h3 className="text-xl font-semibold text-white mb-2">Auto-Save Protection</h3>
              <p className="text-gray-400">
                Never lose work with automatic 30-second saves and instant recovery from crashes.
              </p>
            </div>

            {/* Feature 4 */}
            <div className="bg-gray-800/50 border border-gray-700/50 rounded-xl p-6 hover:border-blue-500/50 transition-all">
              <div className="bg-purple-600/10 w-12 h-12 rounded-lg flex items-center justify-center mb-4">
                <BarChart3 className="h-6 w-6 text-purple-500" />
              </div>
              <h3 className="text-xl font-semibold text-white mb-2">Comparison Mode</h3>
              <p className="text-gray-400">
                Side-by-side pre/post analysis with color-coded overlays and comprehensive measurement tables.
              </p>
            </div>

            {/* Feature 5 */}
            <div className="bg-gray-800/50 border border-gray-700/50 rounded-xl p-6 hover:border-blue-500/50 transition-all">
              <div className="bg-orange-600/10 w-12 h-12 rounded-lg flex items-center justify-center mb-4">
                <FileText className="h-6 w-6 text-orange-500" />
              </div>
              <h3 className="text-xl font-semibold text-white mb-2">Professional PDF Reports</h3>
              <p className="text-gray-400">
                Export polished PDF reports with measurements, analysis, and customizable templates.
              </p>
            </div>

            {/* Feature 6 - Customization (Highlighted) */}
            <div className="bg-gradient-to-br from-blue-900/30 to-gray-800/50 border-2 border-blue-600/50 rounded-xl p-6 hover:border-blue-500 transition-all ring-2 ring-blue-600/20">
              <div className="bg-blue-600/20 w-12 h-12 rounded-lg flex items-center justify-center mb-4">
                <Ruler className="h-6 w-6 text-blue-400" />
              </div>
              <h3 className="text-xl font-semibold text-white mb-2 flex items-center gap-2">
                Custom Measurements
                <span className="text-xs bg-blue-600/20 text-blue-400 px-2 py-1 rounded-full font-medium">PRO</span>
              </h3>
              <p className="text-gray-300 font-medium">
                Create and customize angular and linear measurements to fit your practice. Define your own clinical standards and measurement descriptions with complete flexibility.
              </p>
            </div>

            {/* Feature 7 */}
            <div className="bg-gray-800/50 border border-gray-700/50 rounded-xl p-6 hover:border-blue-500/50 transition-all">
              <div className="bg-cyan-600/10 w-12 h-12 rounded-lg flex items-center justify-center mb-4">
                <Undo2 className="h-6 w-6 text-cyan-500" />
              </div>
              <h3 className="text-xl font-semibold text-white mb-2">Undo & Shortcuts</h3>
              <p className="text-gray-400">
                Ctrl+Z to undo placements, keyboard shortcuts for speed, and intuitive workflow.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Additional Benefits */}
      <section className="py-24">
        <div className="max-w-7xl mx-auto px-6">
          <div className="grid md:grid-cols-2 gap-16 items-center">
            <div>
              <h2 className="text-4xl font-bold text-white mb-6">
                Built for Professional Practice
              </h2>
              <p className="text-gray-400 text-lg mb-8">
                Cephalyzer combines advanced technology with an intuitive interface,
                delivering the precision you need without the complexity you don't.
              </p>
              <div className="space-y-4">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="h-6 w-6 text-green-500 flex-shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-white font-semibold mb-1">Template System</h3>
                    <p className="text-gray-400">Save custom configurations and measurement standards for consistent analysis</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="h-6 w-6 text-green-500 flex-shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-white font-semibold mb-1">Anatomical Overlays</h3>
                    <p className="text-gray-400">6 overlay types including nasal floor, cranial base, and mandible visualization</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="h-6 w-6 text-green-500 flex-shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-white font-semibold mb-1">Multi-Format Support</h3>
                    <p className="text-gray-400">Import PNG, JPG, JPEG, GIF, TIF, TIFF images with intelligent compression</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="h-6 w-6 text-green-500 flex-shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-white font-semibold mb-1">.ceph File Format</h3>
                    <p className="text-gray-400">Save complete analysis state with 50-70% compression for easy sharing</p>
                  </div>
                </div>
              </div>
            </div>
            <div className="bg-gradient-to-br from-gray-800 to-gray-900 rounded-2xl p-8 border border-gray-700">
              <div className="space-y-6">
                <div className="flex items-center gap-4">
                  <div className="bg-blue-600/10 p-3 rounded-lg">
                    <Shield className="h-6 w-6 text-blue-500" />
                  </div>
                  <div>
                    <h4 className="text-white font-semibold">Production Ready</h4>
                    <p className="text-gray-400 text-sm">Enterprise-grade reliability and stability</p>
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <div className="bg-green-600/10 p-3 rounded-lg">
                    <Zap className="h-6 w-6 text-green-500" />
                  </div>
                  <div>
                    <h4 className="text-white font-semibold">Lightning Fast</h4>
                    <p className="text-gray-400 text-sm">Optimized performance with hardware acceleration</p>
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <div className="bg-purple-600/10 p-3 rounded-lg">
                    <Lock className="h-6 w-6 text-purple-500" />
                  </div>
                  <div>
                    <h4 className="text-white font-semibold">100% Client-Side Processing</h4>
                    <p className="text-gray-400 text-sm">All processing runs in your browser - no images transmitted to servers</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Launch App Section */}
      <section id="demo" className="py-24 bg-gray-900/50">
        <div className="max-w-7xl mx-auto px-6">
          <div className="text-center mb-12">
            <h2 className="text-4xl font-bold text-white mb-4">
              Ready to Get Started?
            </h2>
            <p className="text-gray-400 text-lg">
              Launch the web app and start analyzing in seconds
            </p>
          </div>

          <div className="max-w-2xl mx-auto">
            <div className="bg-gradient-to-br from-gray-800 to-gray-900 border border-gray-700 rounded-2xl p-12 text-center hover:border-blue-500/50 transition-all">
              <div className="flex items-center justify-center mx-auto mb-6">
                <img
                  src="/cephalyzer-logo.jpg"
                  alt="Cephalyzer"
                  className="h-20 w-auto object-contain rounded-xl"
                />
              </div>
              <h3 className="text-3xl font-bold text-white mb-4">Launch Cephalyzer</h3>
              <p className="text-gray-400 mb-8 text-lg">
                100% Private & Local • No installation required • Your data never leaves your device
              </p>
              <a
                href="/app"
                className="bg-blue-600 hover:bg-blue-700 text-white px-10 py-4 rounded-lg text-lg font-semibold transition-all hover:scale-105 inline-flex items-center gap-2 shadow-lg shadow-blue-600/30"
              >
                Launch Web App
                <ArrowRight className="h-6 w-6" />
              </a>
            </div>
          </div>

          <p className="text-center text-gray-500 mt-12">
            Free to use • 100% Private & Local • Fully customizable • Professional results
          </p>
        </div>
      </section>

      {/* Disclaimer Section */}
      <section className="py-16 bg-gray-900/80 border-y border-gray-800/50">
        <div className="max-w-4xl mx-auto px-6">
          <div className="bg-amber-950/30 border border-amber-900/50 rounded-xl p-8">
            <div className="flex items-start gap-4">
              <div className="flex-shrink-0">
                <AlertTriangle className="h-8 w-8 text-amber-500" />
              </div>
              <div className="flex-1">
                <h3 className="text-xl font-bold text-amber-300 mb-3">Important Disclaimer</h3>
                <div className="space-y-3 text-gray-300 text-sm leading-relaxed">
                  <p>
                    <strong className="text-amber-200">Cephalyzer is a passion project and educational tool.</strong> This software is NOT a certified medical device and is NOT licensed for clinical diagnosis or treatment planning.
                  </p>
                  <p>
                    This application is provided "as-is" for educational, research, and reference purposes only. It is intended for use by dental professionals, orthodontists, and students who understand cephalometric analysis principles and can exercise their own professional judgment.
                  </p>
                  <p>
                    <strong className="text-amber-200">Use at your own risk.</strong> By using this software, you acknowledge that:
                  </p>
                  <ul className="list-disc list-inside space-y-1 ml-4 text-gray-400">
                    <li>You are solely responsible for validating all measurements and analyses</li>
                    <li>Clinical decisions should be made using certified diagnostic tools and professional expertise</li>
                    <li>The developers assume no liability for any clinical outcomes, errors, or inaccuracies</li>
                    <li>This tool should not replace professional judgment or certified diagnostic equipment</li>
                  </ul>
                  <p className="text-amber-300 font-semibold pt-2">
                    No warranty, guarantee, or certification is provided. Users assume all responsibility and liability for their use of this software.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-gray-900 border-t border-gray-800 py-12">
        <div className="max-w-7xl mx-auto px-6">
          <div className="flex flex-col md:flex-row justify-between items-center gap-6">
            <div className="flex items-center gap-3">
              <img
                src="/cephalyzer-logo.jpg"
                alt="Cephalyzer"
                className="h-10 w-auto object-contain rounded-md"
              />
              <span className="text-xl font-semibold text-white">Cephalyzer</span>
            </div>
            <div className="flex gap-8 text-gray-400 text-sm">
              <a href="#" className="hover:text-gray-200 transition-colors">Documentation</a>
              <a href="#" className="hover:text-gray-200 transition-colors">GitHub</a>
              <a href="#" className="hover:text-gray-200 transition-colors">Support</a>
              <a href="#" className="hover:text-gray-200 transition-colors">Privacy</a>
            </div>
          </div>
          <div className="text-center mt-8 text-gray-500 text-sm space-y-2">
            <p>© 2026 Cephalyzer. Passion project for educational and research purposes.</p>
            <p className="text-xs text-gray-600">
              Not a certified medical device. No warranty provided. Use at your own risk and responsibility.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
