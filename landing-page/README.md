# Cephalyzer Landing Page

Professional landing page for Cephalyzer - Advanced cephalometric analysis software.

## Design

Built with Next.js 15, TypeScript, and Tailwind CSS, matching the dark theme aesthetic of the main application.

**Design Elements from Main App**:
- Dark gray theme (gray-900/950)
- Blue accent colors
- Brain icon and Cephalyzer branding
- Professional medical UI
- Similar navigation and button styles

## Features Highlighted

- 40-point anatomical landmark system
- Auto-save with crash recovery
- Side-by-side comparison mode
- Professional PDF export
- 18 comprehensive measurements
- Undo functionality (Ctrl+Z)
- Template system
- Anatomical overlays
- Multi-format image support
- .ceph file format

## Development

```bash
# Install dependencies
npm install

# Run development server
npm run dev

# Build for production
npm run build

# Start production server
npm start
```

Open [http://localhost:3000](http://localhost:3000) to view the landing page.

## Deployment

### Vercel (Recommended)

The easiest way to deploy:

```bash
# Install Vercel CLI
npm i -g vercel

# Deploy
vercel
```

### Other Platforms

- **Netlify**: Connect GitHub repo and deploy
- **AWS Amplify**: Deploy via GitHub
- **Static Export**: `npm run build` then deploy `/out` folder

## Structure

```
landing-page/
├── app/
│   ├── layout.tsx       # Root layout with metadata
│   ├── page.tsx         # Main landing page
│   └── globals.css      # Global styles with Tailwind
├── public/              # Static assets
├── tailwind.config.ts   # Tailwind configuration
├── tsconfig.json        # TypeScript configuration
└── package.json         # Dependencies and scripts
```

## Customization

### Update Download Links

Edit `app/page.tsx` and replace `#` with actual download URLs:

```tsx
// Windows download
<a href="https://github.com/youruser/cephalyzer/releases/download/v2.4/cephalyzer-windows.exe">

// macOS download
<a href="https://github.com/youruser/cephalyzer/releases/download/v2.4/cephalyzer-macos.dmg">

// Web app link
<a href="https://app.cephalyzer.com">
```

### Add Screenshots

1. Add images to `/public` folder
2. Import and use in `page.tsx`:

```tsx
import Image from "next/image";

<Image
  src="/screenshot.png"
  alt="Cephalyzer Screenshot"
  width={1200}
  height={800}
  className="rounded-xl shadow-2xl"
/>
```

### Modify Colors

Edit `tailwind.config.ts` or use Tailwind utility classes in components.

## SEO

Metadata is configured in `app/layout.tsx`:

- Title: "Cephalyzer - Professional Cephalometric Analysis Software"
- Description: Optimized for search engines
- Keywords: Relevant orthodontic terms

Add more SEO features:
- Open Graph tags
- Twitter cards
- JSON-LD structured data

## Performance

- **Next.js App Router**: Modern React Server Components
- **Tailwind CSS**: Utility-first styling with purging
- **TypeScript**: Type safety throughout
- **Optimized Icons**: Lucide React (tree-shakeable)

## License

Same as main Cephalyzer application.
