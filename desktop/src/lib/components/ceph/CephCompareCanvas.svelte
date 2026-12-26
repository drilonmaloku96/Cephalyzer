<script lang="ts">
	/**
	 * Superimposed tracings of two analyses on a dark stage: drag to pan, wheel / pinch to zoom at
	 * the pointer (25–400 %), double-click or 0 to fit. Controls lie on the picture; the drawing is
	 * fitted between them. Pointer deltas are divided by the root zoom (uiScale rule) because the
	 * canvas works in layout px.
	 */
	import { onMount } from 'svelte';
	import { SAME_COLOR, hasRenderableContent, renderComparisonScene, type CompareView, type ComparisonRenderLayer } from '$lib/services/ceph/comparison';
	import { i18n } from '$lib/i18n';

	let {
		layers,
		view = $bindable(),
		names,
		legend,
	}: {
		layers: ComparisonRenderLayer[];
		view: CompareView;
		/** Short name per layer (its date). */
		names: string[];
		/** Superimposition / scale description lines. */
		legend: string[];
	} = $props();

	const t = $derived(i18n.t.cephCompare);
	const MIN = 25;
	const MAX = 400;

	let box = $state<HTMLDivElement | null>(null);
	let canvas = $state<HTMLCanvasElement | null>(null);
	let bar = $state(0);
	let size = $state({ w: 600, h: 400 });
	let zoom = $state(100);
	let pan = $state({ x: 0, y: 0 });
	let dragging = $state(false);
	let last = { x: 0, y: 0 };

	const hasContent = $derived(layers.some((l) => hasRenderableContent(l.file)));
	const bothVisible = $derived(layers.filter((l) => l.visible).length > 1);
	const rootZoom = () => parseFloat(document.documentElement.style.zoom || '1') || 1;

	/** Zooms with the spot under the pointer (else the middle) staying where it is. */
	function zoomTo(next: number, at: { clientX: number; clientY: number } | null = null) {
		next = Math.min(MAX, Math.max(MIN, next));
		const f = next / zoom;
		let [mx, my] = [0, 0];
		if (at && box) {
			const r = box.getBoundingClientRect();
			mx = (at.clientX - r.left - r.width / 2) / rootZoom();
			my = (at.clientY - r.top - r.height / 2) / rootZoom();
		}
		pan = { x: mx - (mx - pan.x) * f, y: my - (my - pan.y) * f };
		zoom = next;
	}

	export function resetView() {
		pan = { x: 0, y: 0 };
		zoom = 100;
	}
	export const zoomBy = (f: number) => zoomTo(zoom * f);

	onMount(() => {
		const el = box;
		if (!el) return;
		const ro = new ResizeObserver(() => (size = { w: el.clientWidth, h: el.clientHeight }));
		ro.observe(el);
		const onWheel = (e: WheelEvent) => {
			e.preventDefault();
			const dy = e.deltaMode === 1 ? e.deltaY * 30 : e.deltaY;
			zoomTo(zoom * Math.exp(-Math.max(-80, Math.min(80, dy)) * (e.ctrlKey ? 0.01 : 0.002)), e);
		};
		// Pinch in the Mac app's webview
		let start = 100;
		const onGesture = (e: Event) => {
			e.preventDefault();
			const g = e as Event & { scale: number; clientX: number; clientY: number };
			if (e.type === 'gesturestart') start = zoom;
			else zoomTo(start * g.scale, g);
		};
		// Native listeners: Svelte's wheel handlers are passive, preventDefault needs this
		el.addEventListener('wheel', onWheel, { passive: false });
		el.addEventListener('gesturestart', onGesture);
		el.addEventListener('gesturechange', onGesture);
		return () => {
			ro.disconnect();
			el.removeEventListener('wheel', onWheel);
			el.removeEventListener('gesturestart', onGesture);
			el.removeEventListener('gesturechange', onGesture);
		};
	});

	// A different pair recentres the view; hiding one or clicking a value doesn't
	const pair = $derived(layers.map((l) => l.file.imageSize));
	$effect(() => {
		void pair.length;
		resetView();
	});

	$effect(() => {
		if (!canvas) return;
		const ctx = canvas.getContext('2d');
		if (!ctx) return;
		const dpr = (window.devicePixelRatio || 1) * rootZoom();
		canvas.width = Math.max(1, Math.round(size.w * dpr));
		canvas.height = Math.max(1, Math.round(size.h * dpr));
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		renderComparisonScene(ctx, {
			width: size.w,
			height: size.h,
			layers,
			viewport: { scale: zoom / 100, translateX: pan.x, translateY: pan.y },
			view,
			background: '#14181b',
			inset: { top: 40, bottom: bar + 14 },
		});
	});

	function onDown(e: PointerEvent) {
		if (e.button > 1 || (e.target as HTMLElement | null)?.closest?.('[data-viewport-chrome]')) return;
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

	const seg = (on: boolean) => `h-7 px-2.5 text-xs font-medium transition-colors ${on ? 'bg-primary text-primary-foreground' : 'text-neutral-300 hover:bg-white/10 hover:text-white'}`;
	const icon = 'flex h-7 w-7 items-center justify-center rounded-lg text-base text-neutral-300 hover:bg-white/10 hover:text-white';
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
	bind:this={box}
	class="@container dark relative h-full w-full select-none overflow-hidden rounded-[18px] border border-white/15 bg-neutral-900 shadow-xl {dragging ? 'cursor-grabbing' : 'cursor-grab'}"
	onpointerdown={onDown}
	onpointermove={onMove}
	onpointerup={() => (dragging = false)}
	onpointercancel={() => (dragging = false)}
	ondblclick={(e) => !(e.target as HTMLElement).closest('[data-viewport-chrome]') && resetView()}
>
	<canvas bind:this={canvas} class="absolute inset-0" style="width: {size.w}px; height: {size.h}px;" aria-label={t.tracings}></canvas>

	<!-- Colours -->
	<div data-viewport-chrome class="absolute left-3 top-3 flex max-w-[45%] flex-col gap-1 text-xs text-neutral-200" title={legend.join(' · ')}>
		{#each names as name, i (i)}
			<div class="flex items-center gap-2 {layers[i]?.visible === false ? 'line-through opacity-50' : ''}">
				<span class="h-[3px] w-5 shrink-0 rounded" style="background: {layers[i]?.color};"></span><span class="truncate tabular-nums">{name}</span>
			</div>
		{/each}
		{#if bothVisible}
			<div class="flex items-center gap-2 text-neutral-400"><span class="h-[3px] w-5 shrink-0 rounded" style="background: {SAME_COLOR};"></span>{t.same}</div>
		{/if}
	</div>

	<!-- What is drawn -->
	<div data-viewport-chrome class="viewport-bar ceph-tone-compare absolute right-3 top-3 flex overflow-hidden border" role="group" aria-label={t.onTracings}>
		{#each [['bone', t.bone], ['teeth', t.teeth], ['soft', t.softTissue]] as const as [key, label] (key)}
			<button type="button" class={seg(view.show[key])} aria-pressed={view.show[key]} onclick={() => (view.show[key] = !view.show[key])}>{label}</button>
		{/each}
	</div>

	<!-- Superimposition and zoom -->
	<div data-viewport-chrome bind:clientHeight={bar} class="absolute inset-x-3 bottom-3 flex flex-wrap items-end justify-between gap-2">
		<div class="viewport-bar ceph-tone-compare flex min-w-0 flex-col border px-1.5 py-1 @min-[660px]:px-2.5 @min-[660px]:py-1.5" title={legend.join(' · ')}>
			<div class="flex items-center gap-2">
				<span class="hidden text-[11px] text-neutral-400 @min-[660px]:inline" title={t.superimpositionHint}>{t.superimposition}</span>
				<div class="flex overflow-hidden rounded-lg border border-white/15" role="radiogroup" aria-label={t.superimposition}>
					{#each [['NL', t.alignNL], ['SN', t.alignSN], ['S', t.alignS]] as const as [key, hint] (key)}
						<button type="button" role="radio" aria-checked={view.alignment === key} title={hint} class={seg(view.alignment === key)} onclick={() => (view.alignment = key)}>{t.alignShort[key]}</button>
					{/each}
				</div>
			</div>
			{#if legend.length}<p class="mt-1 hidden text-[11px] leading-tight @min-[660px]:block text-neutral-400">{legend.join(' · ')}</p>{/if}
		</div>
		<div class="viewport-bar ceph-tone-compare flex items-center gap-1 border px-1.5 py-1" title={t.zoomHint}>
			<button type="button" class={icon} aria-label={t.zoomOut} title="{t.zoomOut} (−)" onclick={() => zoomBy(0.8)}>−</button>
			<input type="range" min={MIN} max={MAX} step="5" value={zoom} oninput={(e) => zoomTo(+e.currentTarget.value)} class="w-12 accent-primary @min-[660px]:w-24" aria-label={t.zoom} />
			<button type="button" class={icon} aria-label={t.zoomIn} title="{t.zoomIn} (+)" onclick={() => zoomBy(1.25)}>+</button>
			<span class="w-10 text-center text-xs tabular-nums text-neutral-200">{Math.round(zoom)}%</span>
			<button type="button" class="h-7 rounded-lg px-2 text-xs text-neutral-300 hover:bg-white/10 hover:text-white" title="{i18n.t.imaging.resetView} (0)" onclick={resetView}>{i18n.t.imaging.resetView}</button>
		</div>
	</div>

	{#if !hasContent}
		<div class="pointer-events-none absolute inset-0 flex items-center justify-center px-10 text-center text-sm text-neutral-400">
			<div>
				<p>{layers.length ? t.noContent : t.needTwo}</p>
				{#if layers.length}<p class="mt-2 text-xs text-neutral-500">{t.noContentHint}</p>{/if}
			</div>
		</div>
	{/if}
</div>
