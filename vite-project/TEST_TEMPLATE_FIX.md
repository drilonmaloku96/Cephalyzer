# Quick Test Guide - Template Point/Line Mapping Fix

## 🎯 Quick Verification (5 minutes)

### **Test 1: Verify Default Template Loads**

```bash
# Start the dev server
npm run dev
```

**Steps:**
1. Open http://localhost:5173
2. Upload any X-ray image
3. Open Console (F12)
4. Look for these messages:

**Expected Console Output:**
```
Step 4: Creating basic lines...
✅ Line "S-N Line": Using stored pointNames [S, N]
✅ Line "N-A Line": Using stored pointNames [N, A]
✅ Line "T1-Ar Line": Using stored pointNames [T1, Ar]
... (more lines)
Step 5: Created 17 lines
```

**✅ Pass Criteria:** All lines show "Using stored pointNames" (not legacy mapping)

---

### **Test 2: Create & Save Custom Template**

**Steps:**
1. With image loaded, click **"Start from Scratch"** (orange button)
2. Place only: IP1, IP2, and create 2 custom points:
   - Right sidebar → Points tab → Add custom point "TestA"
   - Add another custom point "TestB"
3. Place these 4 points on the image
4. Go to **Lines tab** → Add Custom Line:
   - Name: "TestLine"
   - Point 1: TestA
   - Point 2: TestB
   - Color: Blue
5. Go to **Templates** section
6. Click "Save Template"
   - Name: "Custom Test Template"
   - Click Save

**Expected Console Output:**
```
🔵 handleSaveTemplate called with: Custom Test Template
🔵 Current points: 4
🔵 Current lines: 1
🔵 Template object created: {
  ...
  lines: [{
    name: "TestLine",
    pointNames: ["TestA", "TestB"],  ← ✅ This should be present!
    visible: true,
    color: "blue"
  }]
}
```

**✅ Pass Criteria:** Template object shows `pointNames: ["TestA", "TestB"]`

---

### **Test 3: Load Custom Template**

**Steps:**
1. Clear current image (X button top right)
2. Upload a new image
3. Templates section → Click the "Play" button on "Custom Test Template"
4. Place the points when prompted

**Expected Console Output:**
```
Step 4: Creating basic lines...
✅ Line "TestLine": Using stored pointNames [TestA, TestB]
Step 5: Created 1 lines
```

**Expected Result:**
- TestLine appears on canvas connecting TestA and TestB
- Line is blue
- No errors in console

**✅ Pass Criteria:** Custom line renders correctly on canvas

---

### **Test 4: Export & Import Template**

**Steps:**
1. With "Custom Test Template" loaded
2. Click Download icon next to template name
3. Template JSON file downloads
4. Open the JSON file in a text editor

**Verify JSON Content:**
```json
{
  "template": {
    "name": "Custom Test Template",
    "version": 2,
    "lines": [
      {
        "name": "TestLine",
        "pointNames": ["TestA", "TestB"],  ← ✅ Check this!
        "visible": true,
        "color": "blue",
        "extendedMode": false
      }
    ]
  }
}
```

**✅ Pass Criteria:** JSON file contains `pointNames` array

---

## 🐛 Common Issues & Solutions

### Issue: Console shows "Using legacy mapping"

**Cause:** You're loading an old template created before the fix

**Solution:** Re-save the template:
1. Load the template
2. Make any small change (toggle line visibility)
3. Save as new template
4. Delete old template

---

### Issue: Custom line doesn't appear on canvas

**Cause 1:** Points not placed yet
- **Solution:** Place both points on the image

**Cause 2:** Line broken (console shows ❌)
- **Check console for:** `❌ Line "...": Could not find points`
- **Solution:** The template is corrupted, create new template

---

### Issue: TypeScript errors during build

**Run:** `npm run build`

**If errors appear:**
```bash
# Check the error message
# Most likely a template somewhere is missing pointNames

# Search for templates without pointNames:
grep -r "lines:" src/data/
```

---

## 📊 Success Checklist

After running all tests, verify:

- [ ] Default template loads with "Using stored pointNames" messages
- [ ] Can create custom template with custom lines
- [ ] Custom template saves with `pointNames` in JSON
- [ ] Custom template loads correctly (line renders on canvas)
- [ ] No console errors or warnings (except for old templates)
- [ ] `npm run build` completes successfully

---

## 🎉 If All Tests Pass

**Congratulations!** The template point/line mapping fix is working correctly.

**What You Can Do Now:**
1. ✅ Create truly custom templates with arbitrary line configurations
2. ✅ Share templates with colleagues (they'll work correctly)
3. ✅ Rename points/lines without breaking templates
4. ✅ Trust that template data is preserved accurately

**Recommended:**
- Re-save any existing templates to upgrade them to v2 format
- The system will continue to support old templates via legacy mappings

---

## 🔍 Advanced Debugging

### Enable Verbose Logging

The fix includes extensive console logging. Watch for these patterns:

**Good (✅):**
```
✅ Line "MyLine": Using stored pointNames [Point1, Point2]
```

**Legacy but OK (⚠️):**
```
⚠️ Line "S-N Line": Using legacy mapping [S, N] (template should be re-saved)
```

**Broken (❌):**
```
❌ Line "BrokenLine": No pointNames in template and no legacy mapping found
❌ Line "BrokenLine": Could not find points "Point1" and/or "Point2"
```

### Check Template in localStorage

```javascript
// Open Console in browser
// View all templates
JSON.parse(localStorage.getItem('cephalometric-templates'))

// Should see templates with version: 2 and pointNames arrays
```

---

## 📞 Need Help?

If tests fail, check:
1. Console errors - look for ❌ messages
2. Browser DevTools → Network tab (any failed requests?)
3. TypeScript compilation - run `npm run build`
4. Template JSON structure - verify `pointNames` exists

**Report Issues:**
Include in your report:
- Which test failed
- Console error messages
- Template JSON (if relevant)
- Steps to reproduce
