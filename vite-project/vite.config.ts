import path from "path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"
 
// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss()],
  // Use /app/ for web production, ./ for Electron and dev
  base: mode === 'electron' ? './' : mode === 'production' ? '/app/' : './',
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  build: {
    target: ["chrome58", "safari11"], // Target older Chrome/Safari versions for better compatibility
    minify: false, // Disable minification for debugging
    sourcemap: true, // Enable sourcemaps for debugging
    cssMinify: false,
    rollupOptions: {
      output: {
        format: 'iife', // IIFE for maximum compatibility
        manualChunks: undefined, // Single bundle
        // Content-hashed filenames — the DentVault webview caches aggressively and a
        // stable assets/index.js URL kept serving stale bundles after sync-ceph
        entryFileNames: 'assets/index-[hash].js',
        chunkFileNames: 'assets/[name]-[hash].js',
        assetFileNames: 'assets/[name]-[hash].[ext]',
        // Add polyfills for older environments
        intro: 'var global = globalThis || window; if (!window.global) window.global = window;',
      }
    },
    reportCompressedSize: false,
    chunkSizeWarningLimit: 5000,
    assetsInlineLimit: 0 // Don't inline anything
  },
  optimizeDeps: {
    include: [
      'react', 'react-dom', 'zustand', 'clsx', 'tailwind-merge',
      '@radix-ui/react-dialog', '@radix-ui/react-tabs', '@radix-ui/react-select',
      'react-hook-form', 'jspdf', 'html2canvas', 'utif'
    ],
    exclude: ['@tailwindcss/vite']
  },
  // Intel Mac specific optimizations
  esbuild: {
    target: 'es2022',
    platform: 'browser',
    supported: {
      'bigint': true,
      'top-level-await': true
    },
    legalComments: 'none',
    minifyWhitespace: true,
    minifyIdentifiers: true,
    minifySyntax: true
  },
  // Performance settings for Intel Macs
  define: {
    __DEV__: 'false',
    'process.env.NODE_ENV': '"production"'
  },
  server: {
    // 5173 belongs to DentVault (its Tauri devUrl is hardcoded to it) — a Cephalyzer
    // dev server on 5173 makes the DentVault window silently open Cephalyzer instead
    port: 5175,
    hmr: {
      overlay: false
    },
    watch: {
      ignored: ['**/node_modules/**', '**/dist-electron/**']
    }
  }
}))