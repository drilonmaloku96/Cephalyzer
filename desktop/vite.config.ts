import path from 'node:path';
import { svelte, vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	base: './', // loaded from file:// by Electron
	plugins: [tailwindcss(), svelte({ preprocess: vitePreprocess() })],
	resolve: { alias: { $lib: path.resolve('src/lib') } },
	build: { chunkSizeWarningLimit: 2000 },
});
