# Cephalyzer Deployment Guide

This guide explains how to deploy Cephalyzer with the landing page at the root (`cephalyzer.com`) and the app at `/app` (`cephalyzer.com/app`).

## Architecture

- **Landing Page**: `/home/drilon/App-Vite/landing-page/` (Next.js 16)
- **Main App**: `/home/drilon/App-Vite/vite-project/` (React + Vite)
- **Deployment Structure**:
  - `cephalyzer.com` → Landing page
  - `cephalyzer.com/app` → Main application

## Deployment Options

### Option 1: Integrated Deployment (Recommended)

Build the Vite app and include it in the Next.js deployment.

#### Step 1: Configure Vite for `/app` Base Path

Edit `/home/drilon/App-Vite/vite-project/vite.config.ts`:

```typescript
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

export default defineConfig({
  base: '/app/', // Set base path to /app
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  // ... rest of config
})
```

#### Step 2: Build the Vite App

```bash
cd /home/drilon/App-Vite/vite-project
npm run build
```

This creates the production build in `dist/`.

#### Step 3: Copy Build to Landing Page

```bash
# Create app directory in landing page public folder
mkdir -p /home/drilon/App-Vite/landing-page/public/app

# Copy the entire Vite build to public/app
cp -r /home/drilon/App-Vite/vite-project/dist/* /home/drilon/App-Vite/landing-page/public/app/
```

#### Step 4: Deploy Landing Page

```bash
cd /home/drilon/App-Vite/landing-page
npm run build
vercel --prod
```

The entire site (landing + app) is now deployed together!

---

### Option 2: Separate Deployments with Rewrites

Deploy the landing page and app separately, then use Next.js rewrites to proxy `/app` to the Vite app.

#### Step 1: Deploy the Vite App

```bash
cd /home/drilon/App-Vite/vite-project
npm run build
# Deploy to Vercel/Netlify and get the URL (e.g., https://cephalyzer-app.vercel.app)
```

#### Step 2: Configure Next.js Rewrites

Edit `/home/drilon/App-Vite/landing-page/next.config.ts`:

```typescript
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async rewrites() {
    return [
      {
        source: '/app',
        destination: 'https://cephalyzer-app.vercel.app/',
      },
      {
        source: '/app/:path*',
        destination: 'https://cephalyzer-app.vercel.app/:path*',
      },
    ];
  },
};

export default nextConfig;
```

#### Step 3: Deploy Landing Page

```bash
cd /home/drilon/App-Vite/landing-page
vercel --prod
```

---

## Quick Deploy Script (Option 1)

Create this script for easy deployment:

```bash
#!/bin/bash
# deploy.sh

echo "🚀 Building Cephalyzer for deployment..."

# Build Vite app
echo "📦 Building main app..."
cd /home/drilon/App-Vite/vite-project
npm run build

# Copy to landing page
echo "📋 Copying app to landing page..."
rm -rf /home/drilon/App-Vite/landing-page/public/app
mkdir -p /home/drilon/App-Vite/landing-page/public/app
cp -r dist/* /home/drilon/App-Vite/landing-page/public/app/

# Deploy landing page with integrated app
echo "🌐 Deploying to production..."
cd /home/drilon/App-Vite/landing-page
vercel --prod

echo "✅ Deployment complete!"
echo "Landing page: cephalyzer.com"
echo "App: cephalyzer.com/app"
```

Make it executable:
```bash
chmod +x /home/drilon/App-Vite/deploy.sh
```

Run deployment:
```bash
/home/drilon/App-Vite/deploy.sh
```

---

## Environment Variables

### Vite App (.env)
```env
VITE_SUPABASE_URL=your_supabase_url
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
```

### Landing Page (.env.local)
No additional environment variables needed.

---

## Vercel Configuration

If using Vercel, create `vercel.json` in the landing page directory:

```json
{
  "buildCommand": "npm run build",
  "outputDirectory": ".next",
  "framework": "nextjs",
  "routes": [
    {
      "src": "/app/(.*)",
      "dest": "/app/$1"
    }
  ]
}
```

---

## Testing Locally

### Test Landing Page
```bash
cd /home/drilon/App-Vite/landing-page
npm run dev
# Visit http://localhost:3000
```

### Test Integrated Setup
```bash
# Build and copy app
cd /home/drilon/App-Vite/vite-project
npm run build
cp -r dist/* ../landing-page/public/app/

# Run landing page
cd ../landing-page
npm run build
npm start
# Visit http://localhost:3000 (landing) and http://localhost:3000/app (app)
```

---

## Troubleshooting

### Issue: App assets not loading at `/app`
**Solution**: Ensure `base: '/app/'` is set in `vite.config.ts`

### Issue: 404 on refresh in app
**Solution**: Configure Next.js to handle SPA routing for `/app` path

### Issue: OAuth redirect URL mismatch
**Solution**: Update Supabase redirect URLs to include both:
- `https://cephalyzer.com`
- `https://cephalyzer.com/app`

---

## Post-Deployment Checklist

- [ ] Landing page loads at `cephalyzer.com`
- [ ] App loads at `cephalyzer.com/app`
- [ ] All "Launch App" buttons redirect to `/app`
- [ ] OAuth authentication works correctly
- [ ] Logo displays properly on both sites
- [ ] No console errors in browser
- [ ] Google Analytics tracking active (if configured)

---

## Domain Configuration

Point `cephalyzer.com` to Vercel:
1. Add domain in Vercel dashboard
2. Update DNS A record to Vercel IP: `76.76.21.21`
3. Add CNAME record: `www` → `cname.vercel-dns.com`
4. Enable HTTPS (automatic with Vercel)

---

**Recommended**: Use **Option 1 (Integrated Deployment)** for simplicity and better performance (single deployment, no cross-origin issues).
