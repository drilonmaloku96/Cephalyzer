<script lang="ts">
	/**
	 * Superimposed tracings of two analyses (classic Cephalyzer's ComparisonAnatomicalCanvas):
	 * dark stage, dashed outlines, drag to pan, wheel to zoom (25–300 %), Reset view, colour
	 * legend. Sized to its container, drawn at device resolution. Pointer deltas are divided by
	 * the root zoom (uiScale rule) because the canvas works in layout px.
	 */
	import { onMount } from 'svelte';
	import {
		hasRenderableContent,
		renderComparisonScene,
		type ComparisonAlignment,
		type ComparisonRenderLayer,
	} from '$lib/services/ceph/comparison';
	import { i18n } from '$lib/i18n';

	let {
		layers,
		alignment,
		zoom = $bindable(100),
		labels,
		legend,
	}: {
		layers: ComparisonRenderLayer[];
		alignment: ComparisonAlignment;
		/** Percent, 25–300. */
		zoom?: number;
		labels: string[];
		/** Superimposition / scale description lines. */
		legend: string[];
	} = $props();

	const t = $derived(i18n.t.cephCompare);
	const MIN_ZOOM = 25;
	const MAX_ZOOM = 300;

	let box = $state<HTMLDivElement | null>(null);
	let canvas = $state<HTMLCanvasElement | null>(null);
	let size = $state({ w: 600, h: 400 });
	let pan = $state({ x: 0, y: 0 });
	let dragging = $state(false);
	let last = { x: 0, y: 0 };

	const hasContent = $derived(layers.some((l) => hasRenderableContent(l.file)));
	const rootZoom = () => parseFloat(document.documentElement.style.zoom || '1') || 1;

	onMount(() => {
		if (!box) return;
		const ro = new ResizeObserver(() => {
			if (box) size = { w: box.clientWidth, h: box.clientHeight };
		});
		ro.observe(box);
		const onWheel = (e: WheelEvent) => {
			e.preventDefault();
			const next = Math.round(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom * (e.deltaY > 0 ? 0.9 : 1.1))));
			if (next !== zoom) zoom = next;
		};
		// Native listener: Svelte's wheel handlers are passive, preventDefault needs this
		box.addEventListener('wheel', onWheel, { passive: false });
		return () => {
			ro.disconnect();
			box?.removeEventListener('wheel', onWheel);
		};
	});

	// A different pair recentres the view
	$effect(() => {
		void layers.map((l) => l.file);
		pan = { x: 0, y: 0 };
	});

	$effect(() => {
		if (!canvas) return;
		const ctx = canvas.getContext('2d');
		if (!ctx) return;
		const dpr = window.devicePixelRatio || 1;
		canvas.width = Math.max(1, Math.round(size.w * dpr));
		canvas.height = Math.max(1, Math.round(size.h * dpr));
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		renderComparisonScene(ctx, {
			width: size.w,
			height: size.h,
			layers,
			viewport: { scale: zoom / 100, translateX: pan.x, translateY: pan.y },
			dashed: true,
			alignment,
			background: '#171717',
		});
	});

	function onDown(e: PointerEvent) {
		if ((e.target as HTMLElement | null)?.closest?.('button')) return;
		dragging = true;
		last = { x: e.clientX, y: e.clientY };
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
	}

	function onMove(e: PointerEvent) {
		if (!dragging) return;
		const z = rootZoom();
		pan = { x: pan.x + (e.clientX - last.x) / z, y: pan.y + (e.clientY - last.y) / z };
		last = { x: e.clientX, y: e.clientY };
	}

	function resetView() {
		pan = { x: 0, y: 0 };
		zoom = 100;
	}
</script>

<div
	bind:this={box}
	class="relative h-full w-full overflow-hidden rounded-lg bg-neutral-900 select-none {dragging ? 'cursor-grabbing' : 'cursor-grab'}"
	onpointerdown={onDown}
	onpointermove={onMove}
	onpointerup={() => (dragging = false)}
	onpointercancel={() => (dragging = false)}
	role="img"
	aria-label={t.tracings}
>
	<canvas bind:this={canvas} class="absolute inset-0" style="width: {size.w}px; height: {size.h}px;"></canvas>

	<div class="absolute left-3 top-3 rounded-md border border-neutral-700/60 bg-neutral-900/85 px-3 py-2 text-xs text-neutral-200 shadow-lg backdrop-blur-sm">
		<div class="font-medium tabular-nums">{t.zoom}: {zoom}%</div>
		<div class="text-[11px] text-neutral-400">{t.zoomHint}</div>
		<button type="button" class="mt-1 rounded px-1.5 py-0.5 text-[11px] text-neutral-300 hover:bg-white/10 hover:text-white" onclick={resetView}>
			↺ {i18n.t.imaging.resetView}
		</button>
	</div>

	<div class="absolute right-3 top-3 max-w-[260px] rounded-md border border-neutral-700/60 bg-neutral-900/85 px-3 py-2 text-xs text-neutral-200 shadow-lg backdrop-blur-sm">
		{#each labels as label, i (i)}
			<div class="flex items-center gap-2 py-0.5">
				<span class="h-1 w-4 shrink-0 rounded" style="background: {layers[i]?.color};"></span>
				<span class="truncate {layers[i]?.visible === false ? 'line-through opacity-50' : ''}">{label}</span>
			</div>
		{/each}
		{#each legend as line (line)}
			<div class="mt-1 text-[11px] text-neutral-400">{line}</div>
		{/each}
	</div>

	{#if !hasContent}
		<div class="pointer-events-none absolute inset-0 flex items-center justify-center px-10 text-center text-sm text-neutral-400">
			<div>
				<p>{t.noContent}</p>
				<p class="mt-2 text-xs text-neutral-500">{t.noContentHint}</p>
			</div>
		</div>
	{/if}
</div>
