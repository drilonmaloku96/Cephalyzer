const fs = require('fs')
const path = require('path')

console.log('Creating Electron-compatible HTML...')

const htmlPath = path.join(__dirname, 'dist', 'index.html')
const originalHtml = fs.readFileSync(htmlPath, 'utf8')

console.log('Original HTML:', originalHtml)

// Vite content-hashes the bundle filename (e.g. assets/index-AbCd1234.js) and emits
// it as an ES module <script> tag. Pull the real tags out of Vite's own output
// instead of hardcoding a filename — a hardcoded "./assets/index.js" 404s silently
// (the file never exists) and React never mounts, which is exactly what happened here.
const scriptTags = originalHtml.match(/<script[^>]*type="module"[^>]*><\/script>/g) || []
const stylesheetTags = originalHtml.match(/<link[^>]*rel="stylesheet"[^>]*>/g) || []
const modulePreloadTags = originalHtml.match(/<link[^>]*rel="modulepreload"[^>]*>/g) || []

if (scriptTags.length === 0) {
  throw new Error('fix-html.cjs: could not find the built module <script> tag in dist/index.html — aborting so we don\'t ship a build that silently fails to load')
}

const assetTags = [...modulePreloadTags, ...stylesheetTags, ...scriptTags].join('\n    ')

// Create a completely new, simple HTML that will work with Electron
const electronHTML = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <link rel="icon" type="image/svg+xml" href="./vite.svg" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Cephalometric Analyzer</title>
    <style>
      body { 
        margin: 0; 
        padding: 0; 
        background: #0a0a0a; 
        color: white; 
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      }
      #loading { 
        position: fixed; 
        top: 50%; 
        left: 50%; 
        transform: translate(-50%, -50%); 
        text-align: center; 
        z-index: 1000;
      }
      #error { 
        display: none; 
        position: fixed; 
        top: 20px; 
        left: 20px; 
        right: 20px; 
        background: #dc2626; 
        color: white; 
        padding: 20px; 
        border-radius: 8px; 
        z-index: 9999;
        box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);
      }
    </style>
  </head>
  <body>
    <div id="loading">
      <h2>🦷 Cephalometric Analyzer</h2>
      <p>Loading professional orthodontic analysis...</p>
      <div style="width: 40px; height: 40px; border: 3px solid #333; border-top: 3px solid #fff; border-radius: 50%; animation: spin 1s linear infinite; margin: 20px auto;"></div>
    </div>
    <div id="error">
      <h3>❌ Loading Error</h3>
      <p id="error-message">Application failed to start</p>
      <button onclick="location.reload()" style="background: #fff; color: #dc2626; border: none; padding: 8px 16px; border-radius: 4px; cursor: pointer; margin-top: 10px;">Reload</button>
    </div>
    <div id="root"></div>
    
    <style>
      @keyframes spin {
        0% { transform: rotate(0deg); }
        100% { transform: rotate(360deg); }
      }
    </style>
    
    ${assetTags}

    <script>
      console.log('=== CEPHALOMETRIC ANALYZER v1.0.0 ===');
      console.log('Platform:', navigator.platform);
      console.log('User Agent:', navigator.userAgent.substring(0, 100) + '...');
      
      // Hide loading screen once React loads
      function checkReactLoaded() {
        const root = document.getElementById('root');
        if (root && root.innerHTML.trim() !== '') {
          console.log('✅ React application loaded successfully');
          document.getElementById('loading').style.display = 'none';
          return true;
        }
        return false;
      }
      
      // Check periodically for React to load
      let checkCount = 0;
      const checkInterval = setInterval(() => {
        checkCount++;
        if (checkReactLoaded() || checkCount > 30) { // Max 15 seconds
          clearInterval(checkInterval);
          if (checkCount > 30) {
            console.error('❌ React failed to load after 15 seconds');
            document.getElementById('loading').style.display = 'none';
            document.getElementById('error').style.display = 'block';
            document.getElementById('error-message').textContent = 'The application failed to start. Please try reloading the page or check the developer console for more details.';
          }
        }
      }, 500);
      
      // Global error handlers
      window.addEventListener('error', (e) => {
        console.error('❌ Global error:', e.message, 'at', e.filename + ':' + e.lineno);
        if (e.message.includes('Loading') || e.message.includes('import') || e.message.includes('module')) {
          document.getElementById('loading').style.display = 'none';
          document.getElementById('error').style.display = 'block';
          document.getElementById('error-message').textContent = 'Failed to load application modules: ' + e.message;
        }
      });
      
      window.addEventListener('unhandledrejection', (e) => {
        console.error('❌ Unhandled Promise rejection:', e.reason);
      });
      
      // Log when page is fully loaded
      window.addEventListener('load', () => {
        console.log('✅ Page fully loaded');
      });
      
      console.log('🔄 Starting application...');
    </script>
  </body>
</html>`;

console.log('Writing new Electron-compatible HTML...')
fs.writeFileSync(htmlPath, electronHTML, 'utf8')
console.log('✅ HTML rewritten for better Electron compatibility')