const { app, BrowserWindow } = require('electron')
const path = require('path')

console.log('=== EMBEDDED ELECTRON STARTUP ===')

let mainWindow

function createWindow() {
  console.log('Creating embedded window...')
  
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 1000,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: false,
      allowRunningInsecureContent: true
    },
    show: false
  })

  // Instead of loading external files, create the content directly
  const htmlContent = `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Cephalometric Analyzer</title>
    <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { 
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            background: #0a0a0a; color: white; height: 100vh; overflow: hidden;
        }
        .header { 
            background: #1a1a1a; padding: 10px 20px; border-bottom: 1px solid #333;
            display: flex; align-items: center; justify-content: space-between;
        }
        .logo { display: flex; align-items: center; gap: 10px; font-size: 18px; font-weight: bold; }
        .btn { 
            background: #2563eb; color: white; border: none; padding: 8px 16px;
            border-radius: 6px; cursor: pointer; font-size: 14px;
        }
        .btn:hover { background: #1d4ed8; }
        .main-container { display: flex; height: calc(100vh - 60px); }
        .canvas-container { 
            flex: 1; position: relative; background: #111; overflow: hidden;
            display: flex; align-items: center; justify-content: center;
        }
        #imageCanvas { border: 1px solid #333; cursor: crosshair; }
        .sidebar { 
            width: 300px; background: #1a1a1a; border-left: 1px solid #333;
            overflow-y: auto; padding: 20px;
        }
        .section { margin-bottom: 30px; }
        .section-title { 
            font-size: 16px; font-weight: bold; margin-bottom: 15px;
            color: #e5e7eb; border-bottom: 1px solid #333; padding-bottom: 5px;
        }
        .upload-area { 
            border: 2px dashed #333; border-radius: 8px; padding: 30px;
            text-align: center; cursor: pointer; transition: all 0.3s;
        }
        .upload-area:hover { border-color: #2563eb; background: rgba(37, 99, 235, 0.1); }
        .point-item { 
            display: flex; justify-content: space-between; align-items: center;
            padding: 8px; margin: 5px 0; background: #2a2a2a; border-radius: 4px; font-size: 14px;
        }
        .point-item.placed { background: #065f46; }
        .measurements { font-size: 14px; }
        .measurement { 
            display: flex; justify-content: space-between; padding: 5px 0;
            border-bottom: 1px solid #333;
        }
        .measurement-value { font-weight: bold; color: #10b981; }
        .status { 
            position: absolute; top: 10px; left: 10px;
            background: rgba(0, 0, 0, 0.8); padding: 8px 12px;
            border-radius: 4px; font-size: 12px;
        }
        #fileInput { display: none; }
        .current-point { color: #f59e0b; font-weight: bold; }
    </style>
</head>
<body>
    <div class="header">
        <div class="logo">🦷 Cephalometric Analyzer</div>
        <div>
            <button class="btn" onclick="clearPoints()">Clear Points</button>
            <button class="btn" onclick="exportResults()">Export</button>
        </div>
    </div>
    
    <div class="main-container">
        <div class="canvas-container">
            <canvas id="imageCanvas" width="800" height="600"></canvas>
            <div class="status" id="status">Load an X-ray image to begin</div>
        </div>
        
        <div class="sidebar">
            <div class="section">
                <div class="section-title">Image Upload</div>
                <div class="upload-area" onclick="document.getElementById('fileInput').click()">
                    <div>📁 Click to upload X-ray image</div>
                    <div style="font-size: 12px; color: #9ca3af; margin-top: 5px;">
                        Supports: PNG, JPG, JPEG
                    </div>
                </div>
                <input type="file" id="fileInput" accept="image/*" onchange="loadImage(event)">
            </div>
            
            <div class="section">
                <div class="section-title">Anatomical Points</div>
                <div class="point-list" id="pointList"></div>
            </div>
            
            <div class="section">
                <div class="section-title">Measurements</div>
                <div class="measurements" id="measurements">
                    <div style="color: #9ca3af; font-size: 12px; text-align: center; padding: 20px;">
                        Place points to see measurements
                    </div>
                </div>
            </div>
        </div>
    </div>

    <script>
        console.log('🦷 Embedded Cephalometric Analyzer Starting...');
        
        const POINTS = [
            { id: 'S', name: 'Sella', description: 'Center of sella turcica' },
            { id: 'N', name: 'Nasion', description: 'Frontonasal suture' },
            { id: 'A', name: 'A Point', description: 'Subspinale' },
            { id: 'B', name: 'B Point', description: 'Supramentale' },
            { id: 'Pog', name: 'Pogonion', description: 'Most anterior point on chin' },
            { id: 'Gn', name: 'Gnathion', description: 'Most anterior and inferior point on chin' },
            { id: 'Me', name: 'Menton', description: 'Most inferior point on chin' },
            { id: 'ANS', name: 'ANS', description: 'Anterior nasal spine' },
            { id: 'PNS', name: 'PNS', description: 'Posterior nasal spine' },
            { id: 'Or', name: 'Orbitale', description: 'Lowest point on orbital rim' }
        ];
        
        let canvas, ctx, currentImage = null, placedPoints = {}, currentPointIndex = 0;
        let imageScale = 1, imageOffset = { x: 0, y: 0 };
        
        window.onload = function() {
            console.log('✅ Embedded app initializing...');
            canvas = document.getElementById('imageCanvas');
            ctx = canvas.getContext('2d');
            
            canvas.addEventListener('click', handleCanvasClick);
            populatePointList();
            drawGrid();
            
            console.log('✅ Embedded app ready!');
            updateStatus('Ready - Upload an X-ray image to begin');
        };
        
        function drawGrid() {
            ctx.strokeStyle = '#333';
            ctx.lineWidth = 1;
            for (let x = 0; x < canvas.width; x += 50) {
                ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, canvas.height); ctx.stroke();
            }
            for (let y = 0; y < canvas.height; y += 50) {
                ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(canvas.width, y); ctx.stroke();
            }
        }
        
        function populatePointList() {
            const pointList = document.getElementById('pointList');
            pointList.innerHTML = '';
            POINTS.forEach((point, index) => {
                const div = document.createElement('div');
                div.className = 'point-item' + (placedPoints[point.id] ? ' placed' : '') + 
                                (index === currentPointIndex ? ' current-point' : '');
                div.innerHTML = \`
                    <div>
                        <strong>\${point.id}</strong> - \${point.name}
                        <div style="font-size: 11px; color: #9ca3af;">\${point.description}</div>
                    </div>
                    <div style="font-size: 12px; color: #9ca3af;">
                        \${placedPoints[point.id] ? 
                            \`(\${placedPoints[point.id].x}, \${placedPoints[point.id].y})\` : 
                            'Not placed'
                        }
                    </div>
                \`;
                pointList.appendChild(div);
            });
        }
        
        function loadImage(event) {
            const file = event.target.files[0];
            if (!file) return;
            console.log('Loading image:', file.name);
            updateStatus('Loading image...');
            
            const reader = new FileReader();
            reader.onload = function(e) {
                const img = new Image();
                img.onload = function() {
                    console.log('✅ Image loaded:', img.width + 'x' + img.height);
                    currentImage = img;
                    fitImageToCanvas();
                    drawImage();
                    updateStatus('Image loaded - Click to place points');
                    currentPointIndex = 0;
                    placedPoints = {};
                    populatePointList();
                };
                img.src = e.target.result;
            };
            reader.readAsDataURL(file);
        }
        
        function fitImageToCanvas() {
            if (!currentImage) return;
            const canvasRatio = canvas.width / canvas.height;
            const imageRatio = currentImage.width / currentImage.height;
            
            if (imageRatio > canvasRatio) {
                imageScale = canvas.width / currentImage.width;
            } else {
                imageScale = canvas.height / currentImage.height;
            }
            
            const scaledWidth = currentImage.width * imageScale;
            const scaledHeight = currentImage.height * imageScale;
            imageOffset.x = (canvas.width - scaledWidth) / 2;
            imageOffset.y = (canvas.height - scaledHeight) / 2;
        }
        
        function drawImage() {
            if (!currentImage) return;
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            const scaledWidth = currentImage.width * imageScale;
            const scaledHeight = currentImage.height * imageScale;
            ctx.drawImage(currentImage, imageOffset.x, imageOffset.y, scaledWidth, scaledHeight);
            drawPoints();
        }
        
        function drawPoints() {
            Object.entries(placedPoints).forEach(([pointId, coords]) => {
                ctx.fillStyle = '#ef4444'; ctx.strokeStyle = 'white'; ctx.lineWidth = 2;
                ctx.beginPath(); ctx.arc(coords.x, coords.y, 4, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
                
                ctx.fillStyle = 'rgba(0, 0, 0, 0.8)';
                ctx.fillRect(coords.x - 15, coords.y - 25, 30, 16);
                ctx.fillStyle = 'white'; ctx.font = '11px Arial'; ctx.textAlign = 'center';
                ctx.fillText(pointId, coords.x, coords.y - 12);
            });
        }
        
        function handleCanvasClick(event) {
            if (!currentImage || currentPointIndex >= POINTS.length) return;
            const rect = canvas.getBoundingClientRect();
            const x = event.clientX - rect.left;
            const y = event.clientY - rect.top;
            
            const currentPoint = POINTS[currentPointIndex];
            placedPoints[currentPoint.id] = { x: x, y: y };
            console.log(\`Placed point \${currentPoint.id} at (\${x}, \${y})\`);
            
            drawImage();
            currentPointIndex++;
            populatePointList();
            
            if (currentPointIndex >= POINTS.length) {
                updateStatus('All points placed! Calculating measurements...');
                calculateMeasurements();
            } else {
                updateStatus(\`Place point: \${POINTS[currentPointIndex].name}\`);
            }
        }
        
        function calculateMeasurements() {
            const measurements = {};
            if (placedPoints['S'] && placedPoints['N'] && placedPoints['A']) {
                const sna = calculateAngle(placedPoints['S'], placedPoints['N'], placedPoints['A']);
                measurements['SNA'] = sna.toFixed(1) + '°';
            }
            if (placedPoints['S'] && placedPoints['N'] && placedPoints['B']) {
                const snb = calculateAngle(placedPoints['S'], placedPoints['N'], placedPoints['B']);
                measurements['SNB'] = snb.toFixed(1) + '°';
            }
            if (placedPoints['A'] && placedPoints['N'] && placedPoints['B']) {
                const anb = calculateAngle(placedPoints['A'], placedPoints['N'], placedPoints['B']);
                measurements['ANB'] = anb.toFixed(1) + '°';
            }
            updateMeasurements(measurements);
        }
        
        function calculateAngle(p1, vertex, p2) {
            const a = Math.atan2(p1.y - vertex.y, p1.x - vertex.x);
            const b = Math.atan2(p2.y - vertex.y, p2.x - vertex.x);
            let angle = Math.abs(a - b) * 180 / Math.PI;
            return angle > 180 ? 360 - angle : angle;
        }
        
        function updateMeasurements(measurements) {
            const measurementsDiv = document.getElementById('measurements');
            if (Object.keys(measurements).length === 0) {
                measurementsDiv.innerHTML = '<div style="color: #9ca3af; font-size: 12px; text-align: center; padding: 20px;">Place points to see measurements</div>';
                return;
            }
            
            let html = '';
            Object.entries(measurements).forEach(([name, value]) => {
                html += \`<div class="measurement"><span>\${name}</span><span class="measurement-value">\${value}</span></div>\`;
            });
            measurementsDiv.innerHTML = html;
        }
        
        function clearPoints() {
            placedPoints = {}; currentPointIndex = 0;
            drawImage(); populatePointList();
            updateMeasurements({});
            updateStatus(currentImage ? 'Points cleared - Click to place points' : 'Load an image first');
        }
        
        function updateStatus(message) {
            document.getElementById('status').textContent = message;
            console.log('Status:', message);
        }
        
        function exportResults() {
            const results = { points: placedPoints, timestamp: new Date().toISOString() };
            console.log('Export results:', results);
            alert('Results: ' + JSON.stringify(results, null, 2));
        }
        
        console.log('✅ Embedded Cephalometric Analyzer ready!');
    </script>
</body>
</html>
  `

  // Load the content directly as a data URL
  const dataURL = 'data:text/html;charset=utf-8,' + encodeURIComponent(htmlContent)
  
  mainWindow.loadURL(dataURL)
    .then(() => {
      console.log('✅ Embedded content loaded successfully')
      mainWindow.show()
      // Open DevTools to debug
      mainWindow.webContents.openDevTools()
    })
    .catch(error => {
      console.error('❌ Failed to load embedded content:', error)
    })

  mainWindow.webContents.on('did-finish-load', () => {
    console.log('✅ Embedded page finished loading')
  })

  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

app.whenReady().then(() => {
  createWindow()
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow()
  }
})