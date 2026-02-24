# Line Visibility Toggle Investigation Report

## Problem Summary
Some lines in the cephalometric analysis app cannot be toggled on/off for visibility in the canvas. The visibility toggle function calls `updateLine` correctly, and the store `updateLine` function appears correct, but lines still don't render properly.

## Root Cause Analysis

### 1. Point ID Resolution Failures in Template Loading
**Location**: `src/stores/cephalometric.ts` lines 520-568
**Issue**: The template loading logic creates lines by looking up points by name. If the lookup fails, lines get empty pointIds `['', '']`.

**Problematic Code**:
```typescript
// If point lookup fails, pointIds remain empty
let pointIds: [string, string] = ['', '']
if (lineName === 'S-N Line') {
  const sPoint = templatePoints.find(p => p.name === 'S')
  const nPoint = templatePoints.find(p => p.name === 'N')
  if (sPoint && nPoint) pointIds = [sPoint.id, nPoint.id]
}
```

**Impact**: Lines with empty pointIds will never render because the canvas can't find the associated points.

### 2. Silent Rendering Failures
**Location**: `src/components/cephalometric/ImageCanvas.tsx` lines 217-249
**Issue**: The rendering logic fails silently when points aren't found or aren't placed.

**Problematic Code**:
```typescript
lines.forEach(line => {
  if (!line.visible) return  // Early return prevents debugging
  
  const point1 = currentImagePoints.find(p => p.id === line.pointIds[0])
  const point2 = currentImagePoints.find(p => p.id === line.pointIds[1])
  
  // Silent failure - no error logging
  if (point1 && point2 && point1.x >= 0 && point1.y >= 0 && point2.x >= 0 && point2.y >= 0) {
    // Only renders if all conditions met
  }
})
```

**Impact**: Lines that should be visible fail to render without any indication of why.

### 3. Template Line Visibility Issues
**Location**: `src/data/default-templates.ts` lines 66-96
**Issue**: Template lines are defined with `visible: false` by default, but some should be visible initially.

**Problematic Code**:
```typescript
lines: [
  { name: 'S-N Line', visible: false },  // Should some be visible by default?
  { name: 'N-A Line', visible: false },
  // ...
]
```

### 4. Incomplete Line Creation Logic
**Location**: `src/stores/cephalometric.ts` lines 520-568
**Issue**: The hardcoded line creation logic doesn't handle all possible line types from templates.

**Missing Cases**:
- Lines not handled in the switch-like if/else chain get empty pointIds
- New line types added to templates won't be processed correctly
- Complex line relationships (like intersection-dependent lines) may fail

## Recommended Fixes

### Fix 1: Add Comprehensive Debugging
Add logging to track line creation and rendering failures:

```typescript
// In template loading
console.log('Creating line:', lineName, 'with pointIds:', pointIds)
if (pointIds[0] === '' || pointIds[1] === '') {
  console.warn('Line created with empty pointIds:', lineName)
}

// In canvas rendering
lines.forEach(line => {
  if (!line.visible) {
    console.log('Line hidden by visibility toggle:', line.name)
    return
  }
  
  const point1 = currentImagePoints.find(p => p.id === line.pointIds[0])
  const point2 = currentImagePoints.find(p => p.id === line.pointIds[1])
  
  if (!point1 || !point2) {
    console.warn('Line points not found:', line.name, 'pointIds:', line.pointIds)
    return
  }
  
  if (point1.x < 0 || point1.y < 0 || point2.x < 0 || point2.y < 0) {
    console.log('Line points not placed yet:', line.name)
    return
  }
  
  // Render line...
})
```

### Fix 2: Improve Template Line Creation
Make the line creation more robust and data-driven:

```typescript
// Create a mapping of line names to point name pairs
const linePointMappings = {
  'S-N Line': ['S', 'N'],
  'N-A Line': ['N', 'A'],
  'N-B Line': ['N', 'B'],
  'T1-Ar Line': ['T1', 'Ar'],
  'T2-Me Line': ['T2', 'Me'],
  'Occlusal Plane': ['LM Cusp', 'UK IS1'],
  // ... add all line types
}

// Use the mapping instead of hardcoded if/else
for (let i = 0; i < template.lines.length; i++) {
  const lineTemplate = template.lines[i]
  const lineName = lineTemplate.name
  const pointNames = linePointMappings[lineName]
  
  let pointIds: [string, string] = ['', '']
  
  if (pointNames) {
    const point1 = templatePoints.find(p => p.name === pointNames[0])
    const point2 = templatePoints.find(p => p.name === pointNames[1])
    if (point1 && point2) {
      pointIds = [point1.id, point2.id]
    } else {
      console.warn(`Points not found for line ${lineName}:`, pointNames)
    }
  } else {
    console.warn(`No point mapping found for line: ${lineName}`)
  }
  
  templateLines.push({
    id: `line-${i}`,
    name: lineName,
    pointIds,
    visible: lineTemplate.visible
  })
}
```

### Fix 3: Add Line Validation
Add validation to prevent lines with invalid pointIds:

```typescript
// In the store's addLine function
addLine: (line) => {
  // Validate line before adding
  if (!line.pointIds[0] || !line.pointIds[1]) {
    console.error('Cannot add line with empty pointIds:', line.name)
    return
  }
  
  // Check if points exist
  const state = get()
  const point1 = state.getPointById(line.pointIds[0])
  const point2 = state.getPointById(line.pointIds[1])
  
  if (!point1 || !point2) {
    console.error('Cannot add line - points not found:', line.name, line.pointIds)
    return
  }
  
  set((state) => ({
    lines: [...state.lines, { ...line, id: Date.now().toString() }]
  }))
},
```

### Fix 4: Enhanced Canvas Rendering Debug
Add visual indicators for problematic lines:

```typescript
// In ImageCanvas, add debug rendering for problematic lines
const debugProblematicLines = () => {
  lines.forEach(line => {
    if (!line.visible) return
    
    const point1 = currentImagePoints.find(p => p.id === line.pointIds[0])
    const point2 = currentImagePoints.find(p => p.id === line.pointIds[1])
    
    if (!point1 || !point2) {
      // Draw error indicator for lines with missing points
      ctx.fillStyle = 'red'
      ctx.font = '12px Arial'
      ctx.fillText(`ERROR: ${line.name} - missing points`, 10, 30)
    } else if (point1.x < 0 || point2.x < 0) {
      // Draw warning for lines with unplaced points
      ctx.fillStyle = 'orange'
      ctx.font = '12px Arial'
      ctx.fillText(`WARN: ${line.name} - unplaced points`, 10, 50)
    }
  })
}
```

## Testing Strategy

1. **Load Template and Check Console**: Load a template and check browser console for warnings about empty pointIds
2. **Toggle Line Visibility**: Try toggling each line's visibility and check if it renders
3. **Point Placement Test**: Place points manually and verify that associated lines appear
4. **Template Integrity Test**: Verify that all template lines have valid point mappings

## Expected Outcome

After implementing these fixes:
1. All lines should have valid pointIds when created from templates
2. Lines should render correctly when visibility is toggled on
3. Clear error messages should appear for any problematic lines
4. The line visibility toggle should work consistently for all lines

## Files to Modify

1. `src/stores/cephalometric.ts` - Improve template loading and add validation
2. `src/components/cephalometric/ImageCanvas.tsx` - Add debug logging and error handling
3. `src/data/default-templates.ts` - Review and fix line visibility defaults
4. `src/components/cephalometric/LineManager.tsx` - Add error handling for line operations