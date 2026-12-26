<script lang="ts">
	/**
	 * The active landmark, at the bottom centre of the X-ray (ImageViewport's `bottomChrome`):
	 * its name in large type, where it is, progress, Back / Skip / Stop, the calibration.
	 * Three sizes: small (only the name), normal, large (full description + every landmark).
	 * The grip moves it (double-click puts it back). Size and place are kept per computer.
	 * Clicking a landmark in the list makes it active — the next click on the image places it.
	 */
	import './glass.css';
	import { onMount } from 'svelte';
	import type { CephLandmark, CephTemplate } from '$lib/types';
	import type { CephScale } from '$lib/services/ceph/analysis';
	import { placementOrder } from '$lib/services/ceph/analysis';
	import {
		CALIBRATION_POINTS,
		landmarkCode,
		landmarkGroup,
		landmarkLabel,
		type CephLandmarkGroup,
	} from '$lib/services/ceph/standard-template';
	import { i18n } from '$lib/i18n';
	import { num } from '$lib/i18n/clinical';
	import { scrollIndicator } from '$lib/actions/scrollIndicator';

	let {
		definition,
		landmarks,
		activeName,
		skipped,
		calibrationMm,
		scale,
		constructed,
		measuring,
		onActivate,
		onBack,
		onSkip,
		onCalibrationMm,
		onSkipCalibration,
		onRecalibrate,
		onStop,
		onContinue,
		onClearAll,
	}: {
		definition: CephTemplate;
		landmarks: Record<string, CephLandmark>;
		activeName: string | null;
		skipped: Set<string>;
		calibrationMm: number | null;
		scale: CephScale | null;
		/** Names of constructed points that could be calculated. */
		constructed: Set<string>;
		/** The measure tool is on: clicks place no landmark. */
		measuring: boolean;
		onActivate: (name: string) => void;
		/** The landmark before the active one, to place it again. */
		onBack: () => void;
		onSkip: () => void;
		onCalibrationMm: (mm: number | null) => void;
		onSkipCalibration: () => void;
		onRecalibrate: () => void;
		/** Classic "Stop placement": no active landmark, clicks place nothing. */
		onStop: () => void;
		/** Classic "Start": continue with the next unplaced landmark. */
		onContinue: () => void;
		/** Classic Point Manager "Clear All Placements". */
		onClearAll: () => void;
	} = $props();

	const t = $derived(i18n.t.ceph);
	const tb = $derived(i18n.t.ceph.pointBar);

	// ── Size and place (per computer) ──
	type Size = 'small' | 'normal' | 'large';
	const KEY = 'ceph_point_bar';
	function stored(): { size: Size; before: Size; x: number; y: number } {
		try {
			const v = JSON.parse(localStorage.getItem(KEY) ?? '{}');
			const n = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : 0);
			return { size: ['small', 'large'].includes(v.size) ? v.size : 'normal', before: v.before === 'small' ? 'small' : 'normal', x: n(v.x), y: n(v.y) };
		} catch {
			return { size: 'normal', before: 'normal', x: 0, y: 0 };
		}
	}
	const start = stored();
	let size = $state<Size>(start.size);
	/** Size to go back to from the large one */
	let before = $state<Size>(start.before);
	/** Offset from the bottom centre, layout px */
	let x = $state(start.x);
	let y = $state(start.y);
	let el = $state<HTMLElement | null>(null);
	let grab: { px: number; py: number; x: number; y: number } | null = null;

	function store() {
		try {
			localStorage.setItem(KEY, JSON.stringify({ size, before, x, y }));
		} catch {
			/* per-computer convenience only */
		}
	}
	function setSize(next: Size) {
		if (next === 'large' && size !== 'large') before = size;
		size = next;
		store();
	}
	const rootZoom = () => parseFloat(document.documentElement.style.zoom || '1') || 1;

	/** Keeps the whole bar on the stage (rects are visual px, the offset is layout px). */
	function keepInside() {
		const stage = el?.closest('[data-viewport]')?.getBoundingClientRect();
		if (!el || !stage) return;
		const r = el.getBoundingClientRect();
		const z = rootZoom();
		const m = 8 * z;
		const fix = (lo: number, hi: number, from: number, to: number) => (lo < from + m ? from + m - lo : hi > to - m ? to - m - hi : 0) / z;
		if (r.width <= stage.width) x += fix(r.left, r.right, stage.left, stage.right);
		if (r.height <= stage.height) y += fix(r.top, r.bottom, stage.top, stage.bottom);
	}
	onMount(() => {
		if (!el) return;
		// The bar changes its size with its content and with the window: a moved bar stays on the stage
		const ro = new ResizeObserver(() => (x || y) && keepInside());
		ro.observe(el);
		const stage = el.closest('[data-viewport]');
		if (stage) ro.observe(stage);
		return () => ro.disconnect();
	});

	function onGrab(e: PointerEvent) {
		if (e.button !== 0) return;
		grab = { px: e.clientX, py: e.clientY, x, y };
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
		e.preventDefault();
	}
	function onGrabMove(e: PointerEvent) {
		if (!grab) return;
		x = grab.x + (e.clientX - grab.px) / rootZoom();
		y = grab.y + (e.clientY - grab.py) / rootZoom();
	}
	function onRelease() {
		if (!grab) return;
		grab = null;
		keepInside();
		store();
	}
	function putBack() {
		x = y = 0;
		store();
	}
	function pick(name: string) {
		onActivate(name);
		// The large size covers the picture that is clicked next
		if (size === 'large') setSize(before);
	}

	const order = $derived(placementOrder(definition));
	const placedCount = $derived(order.filter((p) => landmarks[p.name]).length);
	const remaining = $derived(order.length - placedCount);

	const isCalibration = (name: string | null) => !!name && (CALIBRATION_POINTS as readonly string[]).includes(name);
	const hasCalibration = $derived(CALIBRATION_POINTS.every((n) => definition.points.some((p) => p.name === n)));
	const calibrationPlaced = $derived(CALIBRATION_POINTS.every((n) => landmarks[n]));
	const calibrationSkipped = $derived(!calibrationPlaced && CALIBRATION_POINTS.every((n) => skipped.has(n) || landmarks[n]));

	const activeDef = $derived(activeName ? (definition.points.find((p) => p.name === activeName) ?? null) : null);
	const activeLabel = $derived(activeDef ? landmarkLabel(activeDef) : null);

	const GROUPS: CephLandmarkGroup[] = ['skeletal', 'dental', 'soft_tissue', 'constructed'];
	const grouped = $derived(
		GROUPS.map((g) => ({ group: g, items: definition.points.filter((p) => p.type !== 'freehand' && landmarkGroup(p) === g) })).filter(
			(g) => g.items.length > 0,
		),
	);

	const title = $derived(
		measuring ? t.measure : activeLabel ? activeLabel.label : remaining === 0 ? t.allPlaced : tb.paused,
	);
	const eyebrow = $derived(measuring ? tb.measuring : activeName ? (landmarks[activeName] ? tb.again : tb.place) : remaining === 0 ? tb.done : tb.selection);
	const description = $derived(
		measuring ? t.measureActiveHint : isCalibration(activeName) ? t.calibrationHint : activeLabel ? activeLabel.hint : t.viewerHints,
	);

	const round = 'flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-white/10 hover:text-foreground';
	const action = 'flex shrink-0 items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-medium text-foreground/85 transition-colors hover:bg-white/10';

	function onMmInput(e: Event) {
		const v = parseFloat((e.currentTarget as HTMLInputElement).value.replace(',', '.'));
		onCalibrationMm(Number.isFinite(v) && v > 0 ? v : null);
	}
</script>

{#snippet icon(d: string)}
	<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" class="h-4 w-4"><path {d} /></svg>
{/snippet}

{#snippet sizeButton(next: Size, label: string, d: string)}
	<button type="button" class={round} title={label} aria-label={label} onclick={() => setSize(next)}>{@render icon(d)}</button>
{/snippet}

{#snippet grip()}
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<span
		class="flex h-9 w-5 shrink-0 cursor-grab touch-none items-center justify-center text-muted-foreground/70 hover:text-foreground active:cursor-grabbing"
		title={tb.move}
		onpointerdown={onGrab}
		onpointermove={onGrabMove}
		onpointerup={onRelease}
		onpointercancel={onRelease}
		ondblclick={putBack}
	>
		<svg viewBox="0 0 8 18" fill="currentColor" class="h-4 w-2"><circle cx="2" cy="3" r="1.3" /><circle cx="6" cy="3" r="1.3" /><circle cx="2" cy="9" r="1.3" /><circle cx="6" cy="9" r="1.3" /><circle cx="2" cy="15" r="1.3" /><circle cx="6" cy="15" r="1.3" /></svg>
	</span>
{/snippet}

<div
	bind:this={el}
	data-viewport-chrome
	role="region"
	aria-label={t.landmarks}
	class="dark ceph-glass pointer-events-auto relative flex max-w-full flex-col overflow-hidden text-foreground
		{size === 'small' ? '' : size === 'normal' ? 'w-[680px]' : 'solid max-h-[66vh] w-[860px]'}"
	style="transform: translate({x}px, {y}px);{size === 'small' ? ' border-radius: 999px;' : ''}"
>
	{#if size === 'small'}
		<div class="flex items-center gap-2 py-1 pl-2 pr-1.5">
			{@render grip()}
			<span class="truncate text-base font-semibold" aria-live="polite">{title}</span>
			{@render sizeButton('normal', tb.restore, 'M6 15l6-6 6 6')}
		</div>
	{:else}
		<div class="flex shrink-0 items-start gap-2 py-3 pl-2 pr-3">
			{@render grip()}
			<div class="min-w-0 flex-1">
				<p class="flex flex-wrap items-center gap-x-2 text-[11px] font-medium text-muted-foreground">
					<span class={measuring ? 'text-emerald-300' : activeName ? 'text-primary' : remaining === 0 ? 'text-success' : ''}>{eyebrow}</span>
					<span class="tabular-nums">{t.remaining.replace('{n}', String(remaining)).replace('{total}', String(order.length))}</span>
				</p>
				<p class="flex flex-wrap items-baseline gap-x-2 text-xl font-semibold leading-tight" aria-live="polite">
					{title}
					{#if activeDef && !measuring}<span class="rounded-md bg-primary/20 px-1.5 py-0.5 font-mono text-xs font-semibold text-primary">{landmarkCode(activeDef.name)}</span>{/if}
				</p>
				<p class="mt-0.5 text-[13px] leading-snug text-foreground/80 {size === 'normal' ? 'line-clamp-2' : ''}" title={size === 'normal' ? description : undefined}>{description}</p>
			</div>
			<div class="flex shrink-0 items-center gap-1">
				{#if !measuring && activeName}
					<button type="button" class={action} title="{tb.backHint} (⇧Tab)" onclick={onBack}>{@render icon('M15 6l-6 6 6 6')}{i18n.t.actions.back}</button>
					<button type="button" class={action} title={tb.skipHint} onclick={onSkip}>{t.skip}{@render icon('M9 6l6 6-6 6')}</button>
					<button type="button" class="{action} hover:!text-destructive" title={tb.stopHint} onclick={onStop}>{t.stopPlacing}</button>
				{:else if !measuring && remaining > 0}
					<button type="button" class="rounded-xl bg-primary px-3.5 py-2 text-[13px] font-semibold text-primary-foreground hover:bg-primary/90" onclick={onContinue}>{t.continuePlacing}</button>
				{/if}
				<span class="mx-0.5 h-5 w-px bg-border"></span>
				{@render sizeButton('small', tb.minimize, 'M5 12h14')}
				{#if size === 'normal'}
					{@render sizeButton('large', tb.maximize, 'M8 3H3v5M16 3h5v5M8 21H3v-5M16 21h5v-5')}
				{:else}
					{@render sizeButton('normal', tb.restore, 'M3 8h5V3M21 8h-5V3M3 16h5v5M21 16h-5v5')}
				{/if}
			</div>
		</div>

		<!-- Calibration: while its two marks are placed, and always in the large size -->
		{#if hasCalibration && (size === 'large' || isCalibration(activeName))}
			<div class="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-border px-4 py-2 text-xs">
				<span class="flex items-center gap-2 font-semibold">
					{t.calibrationTitle}
					<span class="rounded-full px-1.5 py-px font-mono text-[10px] {calibrationPlaced ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'}">{CALIBRATION_POINTS.filter((n) => landmarks[n]).length}/2</span>
				</span>
				{#if calibrationSkipped}
					<span class="text-muted-foreground">{t.calibrationSkipped}</span>
				{:else}
					<label class="flex items-center gap-1.5 text-muted-foreground">
						<input
							type="number"
							min="0.1"
							step="0.1"
							value={calibrationMm ?? ''}
							oninput={onMmInput}
							aria-label={t.calibrationTitle}
							class="h-7 w-20 rounded-lg border border-border bg-background/70 px-2 font-mono text-sm text-foreground outline-none focus:border-primary/60"
						/>
						mm
					</label>
					{#if calibrationPlaced && scale}
						<span class="font-mono text-[11px] text-muted-foreground">{t.calibrationDone.replace('{mm}', num(scale.realWorldDistance)).replace('{px}', String(Math.round(scale.pixelDistance)))}</span>
					{:else}
						<button type="button" class="ml-auto {action}" onclick={onSkipCalibration}>{t.skipCalibration}</button>
					{/if}
				{/if}
				{#if calibrationPlaced || calibrationSkipped}
					<button type="button" class="ml-auto font-medium text-primary hover:underline" onclick={onRecalibrate}>{t.recalibrate}</button>
				{/if}
			</div>
		{/if}

		{#if size === 'large'}
			<!-- Every landmark, in columns -->
			<div use:scrollIndicator={{ contained: true, zIndex: 5 }} class="min-h-0 flex-1 overflow-y-auto border-t border-border px-3 py-3">
				<div class="columns-2 gap-4 sm:columns-3">
					{#each grouped as g (g.group)}
						<p class="break-after-avoid px-2 pb-0.5 pt-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{t.groups[g.group]}</p>
						{#each g.items as p (p.name)}
							{@const lbl = landmarkLabel(p)}
							{@const isConstructed = p.type === 'intersection'}
							{@const done = isConstructed ? constructed.has(p.name) : !!landmarks[p.name]}
							{@const wasSkipped = !done && skipped.has(p.name)}
							<button
								type="button"
								disabled={isConstructed}
								onclick={() => pick(p.name)}
								title={lbl.hint}
								class="flex w-full break-inside-avoid items-center gap-2 rounded-lg px-2 py-1 text-left text-xs transition-colors
									{p.name === activeName ? 'bg-primary/20 ring-1 ring-primary/50' : isConstructed ? '' : 'hover:bg-muted'}"
							>
								<span class="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full {done ? 'bg-success/25 text-success' : wasSkipped ? 'border border-dashed border-muted-foreground/60' : 'border border-muted-foreground/50'}">
									{#if done}
										<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" class="h-2.5 w-2.5"><polyline points="20 6 9 17 4 12" /></svg>
									{/if}
								</span>
								<span class="truncate {isConstructed ? 'text-muted-foreground' : ''}">{lbl.label}</span>
								{#if isConstructed}<span class="text-[10px] italic text-muted-foreground">{t.calculated}</span>{/if}
								<span class="ml-auto shrink-0 font-mono text-[10px] text-muted-foreground">{landmarkCode(p.name)}</span>
							</button>
						{/each}
					{/each}
				</div>
			</div>
			<div class="flex shrink-0 items-center gap-3 border-t border-border px-4 py-2">
				<p class="min-w-0 flex-1 text-[11px] leading-snug text-muted-foreground">{t.viewerHints}</p>
				{#if placedCount > 0}
					<button type="button" class="{action} hover:!text-destructive" onclick={onClearAll}>{t.clearAll}</button>
				{/if}
			</div>
		{/if}

		<div class="h-[3px] shrink-0 bg-white/10" aria-hidden="true">
			<div class="h-full bg-primary transition-[width] duration-300" style="width: {order.length ? (placedCount / order.length) * 100 : 0}%;"></div>
		</div>
	{/if}
</div>
