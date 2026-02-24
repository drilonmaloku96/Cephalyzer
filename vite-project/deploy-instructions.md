# Web Deployment Instructions

## Quick Start

### 1. Set up Google Analytics (Optional but Recommended)
1. Go to [Google Analytics](https://analytics.google.com)
2. Create a new GA4 property for your app
3. Get your Measurement ID (format: G-XXXXXXXXXX)
4. Create a `.env` file in the project root:
   ```
   VITE_GA_MEASUREMENT_ID=G-XXXXXXXXXX
   ```

### 2. Build for Web
```bash
npm run build
```

This creates an optimized production build in the `dist/` folder.

### 3. Test Locally
```bash
npm run preview
```
Visit http://localhost:4173 to test the production build.

## Deployment Options

### Option A: Vercel (Recommended - Free)
1. Install Vercel CLI:
   ```bash
   npm i -g vercel
   ```

2. Deploy:
   ```bash
   vercel
   ```

3. Follow the prompts:
   - Link to existing project? No
   - What's your project's name? cephalometric-analyzer
   - In which directory is your code located? ./
   - Want to override settings? No

Your app will be live at: https://cephalometric-analyzer.vercel.app

**Vercel Analytics:** 
- Automatically included for free
- View at: https://vercel.com/analytics

### Option B: Netlify (Alternative - Free)
1. Install Netlify CLI:
   ```bash
   npm i -g netlify-cli
   ```

2. Deploy:
   ```bash
   netlify deploy --prod --dir=dist
   ```

3. Follow prompts to create a new site

Your app will be live at: https://[your-site-name].netlify.app

### Option C: GitHub Pages
1. Install gh-pages:
   ```bash
   npm install --save-dev gh-pages
   ```

2. Add to package.json scripts:
   ```json
   "predeploy": "npm run build",
   "deploy": "gh-pages -d dist"
   ```

3. Deploy:
   ```bash
   npm run deploy
   ```

Your app will be live at: https://[username].github.io/[repo-name]

## Analytics Dashboard

### Google Analytics
- Visit [Google Analytics](https://analytics.google.com)
- View real-time users, page views, events
- Track:
  - Image uploads
  - PDF/Ceph exports
  - Template usage
  - Analysis completions
  - Comparison mode usage

### Vercel Analytics (if using Vercel)
- Automatic visitor tracking
- Page performance metrics
- Geographic distribution
- Device/browser stats

## Important Notes

1. **File Saving:** The web version saves files to browser downloads (no direct file system access)
2. **Performance:** Web version may be slightly slower for large images
3. **Browser Support:** Works best in Chrome, Firefox, Edge (modern browsers)
4. **CORS:** All features work without CORS issues

## Environment Variables

Create `.env` file:
```env
# Required for analytics
VITE_GA_MEASUREMENT_ID=G-XXXXXXXXXX

# Optional: Add custom branding
VITE_APP_TITLE=Cephalometric Analyzer
```

## Updating the Deployment

### Vercel
```bash
vercel --prod
```

### Netlify
```bash
netlify deploy --prod --dir=dist
```

### GitHub Pages
```bash
npm run deploy
```

## Monitoring Usage

### Key Metrics to Track
- **Daily/Monthly Active Users**
- **Geographic Distribution**
- **Most Used Features**
- **Average Session Duration**
- **Export Frequency**
- **Error Rate**

### Setting Up Alerts (Google Analytics)
1. Go to Analytics > Admin > Custom Insights
2. Create alerts for:
   - Sudden traffic spikes
   - High error rates
   - Low engagement

## Troubleshooting

### Build Issues
```bash
# Clear cache and rebuild
rm -rf node_modules dist
npm install
npm run build
```

### Analytics Not Working
- Check `.env` file has correct GA ID
- Ensure not in development mode
- Check browser console for errors
- Verify GA4 property is active

### Deployment Failed
- Check build completes locally: `npm run build`
- Verify all dependencies installed
- Check deployment logs for specific errors

## Security Considerations

1. **Environment Variables:** Never commit `.env` to git
2. **API Keys:** Keep all keys in environment variables
3. **Headers:** Security headers are configured in `vercel.json`
4. **HTTPS:** All deployment platforms provide automatic HTTPS

## Support

For issues or questions:
- Check browser console for errors
- Review deployment platform logs
- Test locally with `npm run preview`