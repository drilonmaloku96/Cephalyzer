# Quick Test Guide - .ceph File Validation

## 🎯 Quick Tests (5 minutes)

### **Setup**
```bash
npm run dev
```
Open http://localhost:5173

---

## **Test 1: Valid File ✅**

**Steps:**
1. Upload an image
2. Place a few points
3. Export to .ceph file
4. Clear image (X button)
5. Click "Load .ceph"
6. Select the exported file

**Expected Result:**
```
✅ Blue alert appears: "Validating file..."
✅ Turns green: "File validation successful"
✅ File information displays with:
   - Green border
   - Checkmark icon
   - All data counts visible
✅ "Load" button is enabled
✅ Click Load → file loads successfully
```

---

## **Test 2: Invalid JSON ❌**

**Use the test file:**
```bash
test-files/invalid-json.ceph
```

**Steps:**
1. Click "Load .ceph"
2. Select `invalid-json.ceph`

**Expected Result:**
```
❌ Red alert appears:
   "File is not valid JSON. The file may be corrupted."
❌ "Load" button stays disabled
❌ No crash - app remains stable
```

---

## **Test 3: Missing Required Fields ❌**

**Use the test file:**
```bash
test-files/missing-points.ceph
```

**Steps:**
1. Click "Load .ceph"
2. Select `missing-points.ceph`

**Expected Result:**
```
❌ Red alert appears:
   "Invalid points data in .ceph file"

   Validation errors:
   • points: Array must contain at least 2 element(s)

❌ "Load" button stays disabled
❌ Clear error message explaining the issue
```

---

## **Test 4: Invalid Data Types ❌**

**Use the test file:**
```bash
test-files/invalid-types.ceph
```

**Steps:**
1. Click "Load .ceph"
2. Select `invalid-types.ceph`

**Expected Result:**
```
❌ Red alert appears:
   "Invalid points data in .ceph file"

   Validation errors:
   • points.0.id: Expected string, received number
   • points.0.name: String must contain at least 1 character(s)
   • points.0.x: Expected number, received string
   • points.0.y: Expected number, received string
   • points.0.type: Invalid enum value...

   ... and possibly more errors

❌ "Load" button stays disabled
❌ Detailed list of all validation issues
```

---

## **Test 5: Dialog State Reset**

**Steps:**
1. Click "Load .ceph"
2. Select an invalid file (any from above)
3. See the red error alert
4. Click "Cancel" or click outside dialog
5. Open dialog again

**Expected Result:**
```
✅ All previous errors cleared
✅ No file selected
✅ Clean state - ready for new file
```

---

## **Test 6: Multiple File Attempts**

**Steps:**
1. Load invalid file → see errors
2. Without closing dialog, click "Choose .ceph file" again
3. Select a valid file

**Expected Result:**
```
✅ Previous errors disappear
✅ Blue "Validating..." appears
✅ Green "File validation successful" appears
✅ File info displays correctly
✅ "Load" button becomes enabled
```

---

## 🔍 Visual Indicators Guide

### **Validation States:**

| State | Color | Icon | Message |
|-------|-------|------|---------|
| Validating | 🔵 Blue | AlertCircle | "Validating file..." |
| Valid | 🟢 Green | CheckCircle2 | "File validation successful" |
| Invalid | 🔴 Red | XCircle | Specific error message |

---

## 📝 Console Output

**Open DevTools Console (F12) during tests:**

### Valid File:
```
(No Zod errors)
```

### Invalid File:
```
(No crash - errors handled gracefully)
```

---

## ✅ Success Checklist

After running all tests:

- [ ] Valid files load successfully
- [ ] Invalid JSON shows: "File is not valid JSON"
- [ ] Missing fields show specific validation errors
- [ ] Wrong data types show detailed error list
- [ ] Dialog state resets when closed
- [ ] Multiple file attempts work correctly
- [ ] No app crashes with any invalid file
- [ ] All visual indicators appear correctly
- [ ] "Load" button disabled for invalid files
- [ ] Error details are helpful and specific

---

## 🐛 If Tests Fail

### Issue: App crashes on invalid file

**Check:**
```typescript
// src/components/cephalometric/LoadDialog.tsx
// Ensure try-catch is present:
try {
  parsedData = JSON.parse(text)
} catch (parseError) {
  // Should catch and handle
}
```

### Issue: No validation errors shown

**Check:**
```typescript
// Ensure safeValidateCephFile is imported:
import { safeValidateCephFile } from '@/lib/ceph-validation'

// Ensure validation is called:
const validation = safeValidateCephFile(parsedData)
```

### Issue: "Load" button enabled for invalid files

**Check:**
```typescript
// Ensure correct condition:
const canLoad = cephData && !isLoading && validationStatus === 'valid'
```

---

## 🎉 Expected Outcome

All tests should pass, demonstrating:

1. ✅ **Security**: Invalid files can't crash the app
2. ✅ **Usability**: Clear error messages help users
3. ✅ **Reliability**: Validation catches all malformed data
4. ✅ **User Experience**: Visual feedback guides users

---

## 📊 Quick Verification

**Single command to verify build:**
```bash
npm run build
```

**Expected:**
```
✓ 2123 modules transformed
✓ built in ~20s
```

**No TypeScript errors = Validation is working correctly!**
