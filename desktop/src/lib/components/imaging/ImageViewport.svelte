<script lang="ts">
	import { flushSync, untrack, type Snippet } from 'svelte';
	import { i18n } from '$lib/i18n';

	let {
		imageDataUrl,
		naturalWidth,
		naturalHeight,
		brightness = $bindable(100),
		contrast = $bindable(100),
		hintText = '',
		alt = '',
		cursor = 'default',
		controls = false,
		adjustRange = [10, 300],
		keyboard = true,
		loupeRadius = $bindable(0),
		children,
		overlayChrome,
		bottomChrome,
		reserveBottom = 0,
		onImageLoad,
		onImageClick,
	}: {
		imageDataUrl: string;
		naturalWidth: number;
		naturalHeight: number;
		brightness?: number;
		contrast?: number;
		hintText?: string;
		alt?: string;
		/** Pointer cursor while no drag/pan is active (e.g. 'crosshair' while placing landmarks). */
		cursor?: string;
		/**
		 * Classic Cephalyzer image controls along the bottom: brightness / contrast / zoom
		 * sliders with values, Reset View (zoom, pan, brightness, contrast) and the
		 * Scroll-to-Zoom on/off switch. Without it the wheel always zooms.
		 */
		controls?: boolean;
		/** Brightness/contrast range in % for sliders and drag-adjust (classic Cephalyzer: 0–200). */
		adjustRange?: [number, number];
		/** false while something covers the viewer (e.g. a full-screen editor), so Z/B/C/0 stay inactive */
		keyboard?: boolean;
		/**
		 * Read-only for callers: radius (layout px) of the magnifier while it is shown under the
		 * pointer, else 0 — so labels that follow the pointer can stay outside the circle.
		 */
		loupeRadius?: number;
		/**
		 * Overlay content, rendered in NATURAL-IMAGE pixel space inside the transformed container.
		 * Receives the effective scale (screen px per image px) so overlays can keep markers a
		 * constant size on screen.
		 */
		children?: Snippet<[number]>;
		/** Fixed chrome (e.g. a flip button) rendered on top of the viewer, outside the transform. */
		overlayChrome?: Snippet;
		/** Chrome above the hint line and the control bar, bottom centre (e.g. the ceph tool's point bar). */
		bottomChrome?: Snippet;
		/**
		 * Layout px kept free for `bottomChrome`: with it the picture is fitted into the space above the
		 * bars instead of behind them (at most 38 % of the viewer).
		 */
		reserveBottom?: number;
		/** Fired once the image loads, reporting its natural pixel dimensions. */
		onImageLoad?: (naturalWidth: number, naturalHeight: number) => void;
		/**
		 * Fired on a plain left click (no drag-adjust mode, movement below threshold) with
		 * NATURAL-IMAGE pixel coords. Return true when the click placed something — the
		 * viewport then shows classic Cephalyzer's click ripple at that spot.
		 */
		onImageClick?: (x: number, y: number) => boolean | void;
	} = $props();

	// ── Viewer state (interaction model carried over from classic Cephalyzer) ──
	let scale = $state(1);
	let tx = $state(0);
	let ty = $state(0);

	type DragAdjustMode = 'zoom' | 'brightness' | 'contrast';
	let dragAdjustMode = $state<DragAdjustMode | null>(null);
	let isPanning = $state(false);
	let isDragAdjusting = $state(false);
	let dragStartX = 0;
	let dragStartValue = 0;
	let lastPanX = 0;
	let lastPanY = 0;

	// Click detection (place-landmark): track the down position + accumulated movement.
	let clickCandidate = false;
	let downX = 0;
	let downY = 0;
	let movedDist = 0;

	// ── Scroll-to-Zoom switch (per computer; seeded from classic Cephalyzer's own setting,
	// which lived on this same origin) ──
	const SCROLL_ZOOM_KEY = 'dv_scroll_wheel_zoom';
	function readScrollZoom(): boolean {
		try {
			const v = localStorage.getItem(SCROLL_ZOOM_KEY) ?? localStorage.getItem('cephalyzer_scroll_wheel_zoom');
			return v !== 'false';
		} catch {
			return true;
		}
	}
	let scrollZoom = $state(readScrollZoom());
	function toggleScrollZoom() {
		scrollZoom = !scrollZoom;
		try {
			localStorage.setItem(SCROLL_ZOOM_KEY, String(scrollZoom));
		} catch {
			/* per-computer convenience only */
		}
	}

	// ── Magnifier (loupe): the picture stays as it is, a circle under the pointer shows the spot
	// enlarged, with a plus on exactly the point a click hits. Per computer. ──
	const LOUPE_KEY = 'dv_image_loupe';
	const LOUPE_ZOOM_KEY = 'dv_image_loupe_zoom';
	const LOUPE_SIZE = 220;
	const LOUPE_MIN = 2;
	const LOUPE_MAX = 10;
	const CHROME_SELECTOR = 'button, input, select, textarea, label, [data-viewport-chrome]';
	function readLoupe(): { on: boolean; zoom: number } {
		try {
			const z = Number(localStorage.getItem(LOUPE_ZOOM_KEY));
			return { on: localStorage.getItem(LOUPE_KEY) === 'true', zoom: z >= LOUPE_MIN && z <= LOUPE_MAX ? z : 4 };
		} catch {
			return { on: false, zoom: 4 };
		}
	}
	const storedLoupe = readLoupe();
	let loupeOn = $state(storedLoupe.on);
	let loupeZoom = $state(storedLoupe.zoom);
	/** Pointer over the picture: client px, layout px inside the viewer, natural-image px. */
	let pointerAt = $state.raw<{ cx: number; cy: number; x: number; y: number; ix: number; iy: number } | null>(null);
	let loupeCanvas = $state<HTMLCanvasElement | null>(null);
	let imgEl = $state<HTMLImageElement | null>(null);
	let imageLoads = $state(0);

	function storeLoupe() {
		try {
			localStorage.setItem(LOUPE_KEY, String(loupeOn));
			localStorage.setItem(LOUPE_ZOOM_KEY, String(loupeZoom));
		} catch {
			/* per-computer convenience only */
		}
	}
	function toggleLoupe() {
		loupeOn = !loupeOn;
		storeLoupe();
	}

	function pointAt(cx: number, cy: number) {
		const p = mapToImage(cx, cy);
		if (!p || !viewerEl || p.x < 0 || p.y < 0 || p.x > naturalWidth || p.y > naturalHeight) return null;
		const r = viewerEl.getBoundingClientRect();
		const zoom = rootZoom();
		return { cx, cy, x: (cx - r.left) / zoom, y: (cy - r.top) / zoom, ix: p.x, iy: p.y };
	}

	function trackPointer(e: PointerEvent) {
		const overChrome = !!(e.target as HTMLElement | null)?.closest?.(CHROME_SELECTOR);
		pointerAt = overChrome ? null : pointAt(e.clientX, e.clientY);
		// Overlays inside the magnifier map the pointer through their own rect (the measure tool's
		// rubber band listens on window), so the circle has to have moved before they run
		if (loupeOn) flushSync();
	}

	function resetView() {
		scale = 1;
		tx = 0;
		ty = 0;
		if (controls) {
			brightness = 100;
			contrast = 100;
		}
	}

	// ── Click ripple (classic Cephalyzer placement feedback) ──
	let ripples = $state<{ id: number; x: number; y: number }[]>([]);
	let rippleSeq = 0;
	function addRipple(clientX: number, clientY: number) {
		if (!viewerEl) return;
		const r = viewerEl.getBoundingClientRect();
		const zoom = rootZoom();
		const id = ++rippleSeq;
		ripples.push({ id, x: (clientX - r.left) / zoom, y: (clientY - r.top) / zoom });
		setTimeout(() => (ripples = ripples.filter((rp) => rp.id !== id)), 600);
	}

	let viewerEl = $state<HTMLDivElement | null>(null);
	let wrapperEl = $state<HTMLDivElement | null>(null);
	let viewerW = $state(0);
	let viewerH = $state(0);
	let imageLoaded = $state(false);

	const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

	/**
	 * Root-zoom coordinate rule (CLAUDE.md): uiScale sets `zoom` on <html>, so
	 * pointer clientX/Y deltas are visual px while translate values are layout px —
	 * divide pointer deltas by the root zoom factor.
	 */
	function rootZoom(): number {
		return parseFloat(document.documentElement.style.zoom || '1') || 1;
	}

	/** object-contain fit factor so the natural-sized wrapper fits the viewer at scale = 1. */
	let controlsH = $state(0);
	const reserved = $derived(reserveBottom ? Math.min(viewerH * 0.38, reserveBottom + controlsH + 24) : 0);
	const baseScale = $derived(
		naturalWidth > 0 && naturalHeight > 0 && viewerW > 0 && viewerH > 0
			? Math.min(viewerW / naturalWidth, (viewerH - reserved) / naturalHeight)
			: 1,
	);

	const loupeVisible = $derived(controls && loupeOn && !!pointerAt && imageLoaded && !isPanning && !isDragAdjusting && !dragAdjustMode);
	/** Layout px per image px inside the magnifier. */
	const loupeScale = $derived(scale * baseScale * loupeZoom);

	$effect(() => {
		loupeRadius = loupeVisible ? LOUPE_SIZE / 2 : 0;
	});

	// Zooming, resetting or resizing moves the picture under a resting pointer
	$effect(() => {
		void [scale, tx, ty, baseScale, reserved];
		untrack(() => {
			if (pointerAt) pointerAt = pointAt(pointerAt.cx, pointerAt.cy);
		});
	});

	// The enlarged picture is drawn on a small canvas: a second full-size <img> under a filter and
	// a large transform would be re-rasterised on every pointer move
	$effect(() => {
		void imageLoads;
		const canvas = loupeCanvas;
		if (!canvas || !imgEl || !pointerAt) return;
		const ratio = (window.devicePixelRatio || 1) * rootZoom();
		const size = Math.round(LOUPE_SIZE * ratio);
		if (canvas.width !== size) canvas.width = canvas.height = size;
		const ctx = canvas.getContext('2d');
		if (!ctx) return;
		const s = (loupeScale * size) / LOUPE_SIZE;
		ctx.setTransform(1, 0, 0, 1, 0, 0);
		ctx.clearRect(0, 0, size, size);
		ctx.imageSmoothingQuality = 'high';
		ctx.setTransform(s, 0, 0, s, size / 2 - pointerAt.ix * s, size / 2 - pointerAt.iy * s);
		ctx.drawImage(imgEl, 0, 0, naturalWidth, naturalHeight);
	});

	function isTypingTarget(t: EventTarget | null): boolean {
		const el = t as HTMLElement | null;
		if (!el || !el.tagName) return false;
		const tag = el.tagName.toLowerCase();
		return tag === 'input' || tag === 'textarea' || tag === 'select' || el.isContentEditable;
	}

	function handleKeydown(e: KeyboardEvent) {
		if (!keyboard || isTypingTarget(e.target)) return;
		const key = e.key.toLowerCase();
		if (key === 'b' && !e.ctrlKey && !e.metaKey) {
			dragAdjustMode = dragAdjustMode === 'brightness' ? null : 'brightness';
		} else if (key === 'c' && !e.ctrlKey && !e.metaKey) {
			dragAdjustMode = dragAdjustMode === 'contrast' ? null : 'contrast';
		} else if (key === 'z' && !e.ctrlKey && !e.metaKey) {
			dragAdjustMode = dragAdjustMode === 'zoom' ? null : 'zoom';
		} else if (key === 'g' && controls && !e.ctrlKey && !e.metaKey && !e.altKey) {
			toggleLoupe();
		} else if (key === '0' && !e.ctrlKey && !e.metaKey) {
			// Fit the image back into the viewer
			scale = 1;
			tx = 0;
			ty = 0;
		} else if (key === 'escape' && dragAdjustMode) {
			// Clear the mode and consume the key so FullScreenView doesn't also close
			dragAdjustMode = null;
			e.preventDefault();
		}
	}

	function onViewerPointerDown(e: PointerEvent) {
		clickCandidate = false;
		// Buttons and controls layered over the stage (layer toggles, Flip, the control bar)
		// must not place a landmark underneath them
		if ((e.target as HTMLElement | null)?.closest?.(CHROME_SELECTOR)) return;
		if (e.button === 2) {
			e.preventDefault();
			isPanning = true;
			lastPanX = e.clientX;
			lastPanY = e.clientY;
			(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
		} else if (e.button === 0 && dragAdjustMode) {
			e.preventDefault();
			isDragAdjusting = true;
			dragStartX = e.clientX;
			dragStartValue =
				dragAdjustMode === 'brightness' ? brightness : dragAdjustMode === 'contrast' ? contrast : scale;
			(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
		} else if (e.button === 0) {
			// Potential place-landmark click — confirmed on pointerup if it stayed still.
			clickCandidate = true;
			downX = e.clientX;
			downY = e.clientY;
			movedDist = 0;
		}
	}

	function onViewerPointerMove(e: PointerEvent) {
		const zoom = rootZoom();
		if (clickCandidate) {
			movedDist = Math.max(movedDist, Math.hypot(e.clientX - downX, e.clientY - downY));
			// A left press that moves is a pan (the natural gesture on a trackpad); a press that
			// stays put is still a click. Right-drag pans as before.
			if (!isPanning && movedDist >= 5 && e.buttons === 1) {
				isPanning = true;
				lastPanX = e.clientX;
				lastPanY = e.clientY;
				viewerEl?.setPointerCapture(e.pointerId);
			}
		}
		if (isDragAdjusting && dragAdjustMode) {
			e.preventDefault();
			const deltaX = (e.clientX - dragStartX) / zoom;
			if (dragAdjustMode === 'brightness') {
				brightness = Math.round(clamp(dragStartValue + deltaX * 0.5, adjustRange[0], adjustRange[1]));
			} else if (dragAdjustMode === 'contrast') {
				contrast = Math.round(clamp(dragStartValue + deltaX * 0.5, adjustRange[0], adjustRange[1]));
			} else {
				scale = clamp(dragStartValue + deltaX * 0.005, 0.1, 5);
			}
			return;
		}
		if (!isPanning) {
			trackPointer(e);
			return;
		}
		e.preventDefault();
		tx += (e.clientX - lastPanX) / zoom;
		ty += (e.clientY - lastPanY) / zoom;
		lastPanX = e.clientX;
		lastPanY = e.clientY;
	}

	/** Map a viewport pointer to natural-image pixel coordinates via the overlay's bounding rect. */
	function mapToImage(clientX: number, clientY: number): { x: number; y: number } | null {
		if (!wrapperEl || naturalWidth <= 0 || naturalHeight <= 0) return null;
		const rect = wrapperEl.getBoundingClientRect();
		if (rect.width <= 0 || rect.height <= 0) return null;
		// clientX/Y and rect are both visual px, so the root-zoom factor cancels in the ratio.
		const fx = (clientX - rect.left) / rect.width;
		const fy = (clientY - rect.top) / rect.height;
		return { x: fx * naturalWidth, y: fy * naturalHeight };
	}

	function onViewerPointerUp(e: PointerEvent) {
		if (e.button === 2 || e.button === 0) isPanning = false;
		trackPointer(e);
		if (isDragAdjusting) {
			isDragAdjusting = false;
			// Auto-deactivate after one drag (classic Cephalyzer behaviour)
			dragAdjustMode = null;
		}
		if (clickCandidate && e.button === 0 && movedDist < 5 && onImageClick) {
			const p = mapToImage(e.clientX, e.clientY);
			if (p && onImageClick(p.x, p.y) === true) addRipple(e.clientX, e.clientY);
		}
		clickCandidate = false;
	}

	function onViewerPointerCancel() {
		isPanning = false;
		isDragAdjusting = false;
		clickCandidate = false;
	}

	/** Zooms to `next`, keeping the image point under the pointer where it is. */
	function zoomAt(next: number, clientX: number, clientY: number) {
		next = clamp(next, 0.1, 5);
		if (next === scale || !viewerEl) return;
		// The wrapper is centred in the viewer and scales about its own centre, so an offset d
		// from the viewer centre shows image offset (d − t) / s. Pointer px are visual,
		// translate is layout px.
		const rect = viewerEl.getBoundingClientRect();
		const zoom = rootZoom();
		const dx = (clientX - (rect.left + rect.width / 2)) / zoom;
		const dy = (clientY - (rect.top + rect.height / 2)) / zoom + reserved / 2;
		const ratio = next / scale;
		tx = dx - (dx - tx) * ratio;
		ty = dy - (dy - ty) * ratio;
		scale = next;
	}

	// Wheel zoom toward the pointer — non-passive so preventDefault works.
	// A single wheel notch (events far apart) zooms one fixed step, as before. A stream of
	// events — a two-finger scroll on a trackpad, a pinch (ctrl + wheel), a fast spin — zooms
	// by how far the fingers moved: the fixed step per event used to slam a trackpad scroll
	// straight to the limit.
	let lastWheelAt = 0;
	function handleWheel(e: WheelEvent) {
		// Scroll-to-Zoom off: the wheel does nothing on the image (classic behaviour)
		if (controls && !scrollZoom) return;
		// Lists in menus and bars on the stage scroll
		if ((e.target as HTMLElement | null)?.closest?.('[data-viewport-chrome]')) return;
		e.preventDefault();
		if (e.deltaY === 0) return;
		const now = performance.now();
		const stream = now - lastWheelAt < 80;
		lastWheelAt = now;
		let factor: number;
		if (e.ctrlKey) factor = Math.exp(-e.deltaY * 0.012);
		else if (stream) factor = Math.exp(-e.deltaY * 0.003);
		else factor = e.deltaY > 0 ? 1 / 1.12 : 1.12;
		zoomAt(scale * clamp(factor, 0.75, 1.33), e.clientX, e.clientY);
	}

	// Trackpad pinch in WKWebView (the macOS app) arrives as gesture events, not as wheel events
	let gestureStartScale = 1;
	function onGestureStart(e: Event) {
		e.preventDefault();
		gestureStartScale = scale;
	}
	function onGestureChange(e: Event) {
		e.preventDefault();
		const g = e as Event & { scale?: number; clientX?: number; clientY?: number };
		if (!g.scale || !viewerEl) return;
		const rect = viewerEl.getBoundingClientRect();
		zoomAt(gestureStartScale * g.scale, g.clientX ?? rect.left + rect.width / 2, g.clientY ?? rect.top + rect.height / 2);
	}

	$effect(() => {
		const el = viewerEl;
		if (!el) return;
		el.addEventListener('wheel', handleWheel, { passive: false });
		el.addEventListener('gesturestart', onGestureStart);
		el.addEventListener('gesturechange', onGestureChange);
		const ro = new ResizeObserver(() => {
			viewerW = el.offsetWidth;
			viewerH = el.offsetHeight;
		});
		ro.observe(el);
		viewerW = el.offsetWidth;
		viewerH = el.offsetHeight;
		return () => {
			el.removeEventListener('wheel', handleWheel);
			el.removeEventListener('gesturestart', onGestureStart);
			el.removeEventListener('gesturechange', onGestureChange);
			ro.disconnect();
		};
	});

	function handleImgLoad(e: Event) {
		const img = e.currentTarget as HTMLImageElement;
		imageLoaded = true;
		imageLoads++;
		onImageLoad?.(img.naturalWidth, img.naturalHeight);
	}
</script>

<svelte:window onkeydown={handleKeydown} />

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
	bind:this={viewerEl}
	data-viewport
	class="relative flex-1 min-h-0 flex items-center justify-center overflow-hidden bg-neutral-900 select-none touch-none {loupeVisible ? 'loupe-active' : ''}"
	style="cursor: {dragAdjustMode ? 'ew-resize' : isPanning ? 'grabbing' : cursor};"
	onpointerdown={onViewerPointerDown}
	onpointermove={onViewerPointerMove}
	onpointerup={onViewerPointerUp}
	onpointercancel={onViewerPointerCancel}
	onpointerleave={() => (pointerAt = null)}
	oncontextmenu={(e) => e.preventDefault()}
>
	{#if imageDataUrl}
		<!-- shrink-0: as a flex item the natural-size wrapper would otherwise shrink to the
		     viewer's width and squash the image horizontally -->
		<div
			bind:this={wrapperEl}
			class="relative shrink-0"
			style="width: {naturalWidth > 0 ? naturalWidth + 'px' : 'auto'}; height: {naturalHeight > 0
				? naturalHeight + 'px'
				: 'auto'}; transform: translate({tx}px, {ty - reserved / 2}px) scale({scale * baseScale}); transform-origin: center center;"
		>
			<img
				bind:this={imgEl}
				src={imageDataUrl}
				{alt}
				draggable="false"
				onload={handleImgLoad}
				class="block w-full h-full select-none pointer-events-none"
				style="filter: brightness({brightness}%) contrast({contrast}%);"
			/>
			{#if children && naturalWidth > 0 && naturalHeight > 0}
				{@render children(scale * baseScale)}
			{/if}
		</div>
	{:else}
		<div class="absolute inset-0 flex items-center justify-center">
			<svg class="animate-spin h-6 w-6 text-neutral-500" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
				<circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
				<path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
			</svg>
		</div>
	{/if}

	<!-- Drag-adjust mode indicator -->
	{#if dragAdjustMode && imageLoaded}
		<div class="viewport-bar absolute top-3 right-3 z-10 rounded-md border border-neutral-700/60 bg-neutral-900/90 backdrop-blur-sm px-3 py-1.5 shadow-lg">
			<div class="flex items-center gap-2 text-xs">
				{#if dragAdjustMode === 'brightness'}
					<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="h-3.5 w-3.5 text-amber-400">
						<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>
					</svg>
				{:else if dragAdjustMode === 'contrast'}
					<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="h-3.5 w-3.5 text-neutral-300">
						<circle cx="12" cy="12" r="10"/><path d="M12 2a10 10 0 010 20z" fill="currentColor" stroke="none"/>
					</svg>
				{:else}
					<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="h-3.5 w-3.5 text-neutral-300">
						<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="11" y1="8" x2="11" y2="14"/><line x1="8" y1="11" x2="14" y2="11"/>
					</svg>
				{/if}
				<span class="text-neutral-200 font-medium capitalize">{dragAdjustMode}</span>
				<span class="text-neutral-500 font-mono">
					{#if dragAdjustMode === 'brightness'}{brightness}%{:else if dragAdjustMode === 'contrast'}{contrast}%{:else}{Math.round(scale * 100)}%{/if}
				</span>
			</div>
		</div>
	{/if}

	<!-- Caller-supplied overlay chrome (e.g. flip button) -->
	{@render overlayChrome?.()}

	<!-- Magnifier: inert, so clicks and drags go to the picture underneath -->
	{#if loupeVisible && pointerAt}
		<div
			inert
			aria-hidden="true"
			class="pointer-events-none absolute z-[15] overflow-hidden rounded-full bg-neutral-900 shadow-2xl ring-2 ring-white/70"
			style="width: {LOUPE_SIZE}px; height: {LOUPE_SIZE}px; left: {pointerAt.x - LOUPE_SIZE / 2}px; top: {pointerAt.y - LOUPE_SIZE / 2}px;"
		>
			<canvas bind:this={loupeCanvas} class="absolute inset-0 h-full w-full" style="filter: brightness({brightness}%) contrast({contrast}%);"></canvas>
			{#if children}
				<div
					class="absolute"
					style="width: {naturalWidth * loupeScale}px; height: {naturalHeight * loupeScale}px; left: {LOUPE_SIZE / 2 - pointerAt.ix * loupeScale}px; top: {LOUPE_SIZE / 2 - pointerAt.iy * loupeScale}px;"
				>
					{@render children(loupeScale)}
				</div>
			{/if}
			<svg class="absolute inset-0 h-full w-full" viewBox="-110 -110 220 220">
				<path d="M-9 0H9M0 -9V9" stroke="rgba(0,0,0,0.6)" stroke-width="3" stroke-linecap="round" />
				<path d="M-9 0H9M0 -9V9" stroke="#5eead4" stroke-width="1.2" stroke-linecap="round" />
			</svg>
		</div>
	{/if}

	<!-- Click ripples -->
	{#each ripples as rp (rp.id)}
		<div class="pointer-events-none absolute z-20" style="left: {rp.x}px; top: {rp.y}px;" aria-hidden="true">
			<div class="ripple-ring absolute -left-4 -top-4 h-8 w-8 rounded-full border-2 border-sky-400/60"></div>
			<div class="ripple-dot absolute -left-1 -top-1 h-2 w-2 rounded-full bg-white/80"></div>
		</div>
	{/each}

	<!-- Hint line above the control bar: one column, so a bar that wraps never covers the hint -->
	<div class="pointer-events-none absolute inset-x-3 bottom-3 z-10 flex flex-col items-center gap-2">
		{@render bottomChrome?.()}
		{#if hintText}
			<div class="max-w-full rounded-md bg-neutral-900/80 backdrop-blur-sm px-3 py-1.5">
				<p class="text-center text-[11px] text-neutral-400">{hintText}</p>
			</div>
		{/if}

		<!-- Image controls (classic Cephalyzer's left-sidebar block, as one bar) -->
		{#if controls && imageDataUrl}
			<div
				data-viewport-chrome
				bind:offsetHeight={controlsH}
				class="viewport-bar pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-x-3 gap-y-1.5 rounded-md border border-neutral-700/60 bg-neutral-900/90 px-3 py-2 text-xs text-neutral-300 shadow-lg backdrop-blur-sm"
			>
				<label class="flex items-center gap-2" title="B">
					<span class="text-neutral-400">{i18n.t.imaging.brightness}</span>
					<input type="range" min={adjustRange[0]} max={adjustRange[1]} step="1" bind:value={brightness} class="h-1 w-20 accent-primary" />
					<span class="w-9 text-right font-mono tabular-nums">{brightness}%</span>
				</label>
				<label class="flex items-center gap-2" title="C">
					<span class="text-neutral-400">{i18n.t.imaging.contrast}</span>
					<input type="range" min={adjustRange[0]} max={adjustRange[1]} step="1" bind:value={contrast} class="h-1 w-20 accent-primary" />
					<span class="w-9 text-right font-mono tabular-nums">{contrast}%</span>
				</label>
				<label class="flex items-center gap-2" title="Z">
					<span class="text-neutral-400">{i18n.t.imaging.zoom}</span>
					<input
						type="range"
						min="10"
						max="500"
						step="10"
						value={Math.round(scale * 100)}
						oninput={(e) => (scale = Number((e.currentTarget as HTMLInputElement).value) / 100)}
						class="h-1 w-20 accent-primary"
					/>
					<span class="w-10 text-right font-mono tabular-nums">{Math.round(scale * 100)}%</span>
				</label>
				<button type="button" onclick={resetView} title="0" class="rounded border border-neutral-600 px-2 py-0.5 text-neutral-200 hover:bg-neutral-700/70">
					{i18n.t.imaging.resetView}
				</button>
				<button
					type="button"
					onclick={toggleScrollZoom}
					aria-pressed={scrollZoom}
					class="rounded border px-2 py-0.5 {scrollZoom ? 'border-sky-500/60 bg-sky-900/40 text-sky-200' : 'border-neutral-600 text-neutral-400 hover:text-neutral-200'}"
				>
					{scrollZoom ? i18n.t.imaging.scrollZoomOn : i18n.t.imaging.scrollZoomOff}
				</button>
				<button
					type="button"
					onclick={toggleLoupe}
					aria-pressed={loupeOn}
					title="{i18n.t.imaging.magnifierHint} (G)"
					class="rounded border px-2 py-0.5 {loupeOn ? 'border-sky-500/60 bg-sky-900/40 text-sky-200' : 'border-neutral-600 text-neutral-400 hover:text-neutral-200'}"
				>
					{loupeOn ? i18n.t.imaging.magnifierOn : i18n.t.imaging.magnifierOff}
				</button>
				{#if loupeOn}
					<label class="flex items-center gap-2" title={i18n.t.imaging.magnifierStrength}>
						<input
							type="range"
							min={LOUPE_MIN}
							max={LOUPE_MAX}
							step="0.5"
							bind:value={loupeZoom}
							onchange={storeLoupe}
							aria-label={i18n.t.imaging.magnifierStrength}
							class="h-1 w-20 accent-primary"
						/>
						<span class="w-8 text-right font-mono tabular-nums">{loupeZoom}×</span>
					</label>
				{/if}
			</div>
		{/if}
	</div>
</div>

<style>
	/* The magnifier's plus is the pointer */
	.loupe-active,
	.loupe-active :global(*) {
		cursor: none !important;
	}
	@keyframes ripple-ring {
		0% {
			transform: scale(0.8);
			opacity: 0.8;
		}
		100% {
			transform: scale(2.5);
			opacity: 0;
		}
	}
	@keyframes ripple-dot {
		0% {
			transform: scale(1);
			opacity: 1;
		}
		50% {
			transform: scale(1.2);
			opacity: 0.6;
		}
		100% {
			transform: scale(0.8);
			opacity: 0;
		}
	}
	.ripple-ring {
		animation: ripple-ring 600ms ease-out forwards;
		box-shadow: 0 0 8px rgba(96, 165, 250, 0.3);
	}
	.ripple-dot {
		animation: ripple-dot 600ms ease-out forwards;
		box-shadow: 0 0 6px rgba(255, 255, 255, 0.4);
	}
</style>
