<script lang="ts">
	/**
	 * Landmarks panel of the ceph tool (content of a FloatingPanel): calibration card,
	 * the active landmark with its hint, progress, and the grouped checklist. Clicking a
	 * landmark makes it active — the next click on the image places (or moves) it.
	 */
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
	import { scrollIndicator } from '$lib/actions/scrollIndicator';

	let {
		definition,
		landmarks,
		activeName,
		skipped,
		calibrationMm,
		scale,
		constructed,
		onActivate,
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
		onActivate: (name: string) => void;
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
	let hintExpanded = $state(false);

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

	function onMmInput(e: Event) {
		const v = parseFloat((e.currentTarget as HTMLInputElement).value.replace(',', '.'));
		onCalibrationMm(Number.isFinite(v) && v > 0 ? v : null);
	}
</script>

<div class="relative h-full flex flex-col gap-3 p-3">
	<!-- Calibration -->
	{#if hasCalibration}
		{@const active = isCalibration(activeName)}
		<div class="shrink-0 rounded-lg border px-3 py-2.5 {active ? 'border-primary/50 bg-primary/5' : 'border-border bg-muted/20'}">
			<div class="flex items-center justify-between gap-2">
				<p class="flex items-center gap-2 text-sm font-semibold text-foreground">
					{t.calibrationTitle}
					<span
						class="rounded-full px-1.5 py-px font-mono text-[10px] font-medium
							{calibrationPlaced ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'}"
						>{CALIBRATION_POINTS.filter((n) => landmarks[n]).length}/2</span
					>
				</p>
				{#if calibrationPlaced || calibrationSkipped}
					<button type="button" class="text-xs text-primary hover:underline" onclick={onRecalibrate}>{t.recalibrate}</button>
				{/if}
			</div>
			{#if calibrationSkipped}
				<p class="mt-1 text-xs text-muted-foreground">{t.calibrationSkipped}</p>
			{:else}
				{#if !calibrationPlaced}
					<p class="mt-1 text-xs text-muted-foreground">{t.calibrationHint}</p>
					{#if activeLabel && active}
						<p class="mt-1 text-xs font-medium text-primary">{t.calibrationNext.replace('{name}', activeLabel.label)}</p>
					{/if}
				{/if}
				<div class="mt-2 flex items-center gap-2">
					<input
						type="number"
						min="0.1"
						step="0.1"
						value={calibrationMm ?? ''}
						oninput={onMmInput}
						aria-label={t.calibrationTitle}
						class="h-7 w-20 rounded-md border border-border bg-background px-2 text-sm font-mono outline-none focus:border-primary/60"
					/>
					<span class="text-xs text-muted-foreground">mm</span>
					{#if calibrationPlaced && scale}
						<span class="ml-auto text-[11px] font-mono text-muted-foreground">
							{t.calibrationDone.replace('{mm}', String(scale.realWorldDistance)).replace('{px}', String(Math.round(scale.pixelDistance)))}
						</span>
					{:else if !calibrationPlaced}
						<button
							type="button"
							class="ml-auto rounded-md px-2 py-1 text-xs text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
							onclick={onSkipCalibration}
						>
							{t.skipCalibration}
						</button>
						{#if active}
							<button
								type="button"
								class="rounded-md px-2 py-1 text-xs text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
								onclick={onStop}
							>
								{t.stopPlacing}
							</button>
						{/if}
					{/if}
				</div>
			{/if}
		</div>
	{/if}

	<!-- Active landmark -->
	{#if activeDef && activeLabel && !isCalibration(activeName)}
		<div class="shrink-0 rounded-lg border border-primary/40 bg-primary/5 px-3 py-2.5">
			<div class="flex items-start gap-2">
				<button
					type="button"
					class="min-w-0 flex-1 text-left"
					onclick={() => (hintExpanded = !hintExpanded)}
					title={hintExpanded ? t.collapseHint : t.expandHint}
				>
					<p class="text-sm font-semibold text-foreground">
						{activeLabel.label}
						<span class="ml-1 rounded bg-muted px-1 py-px font-mono text-[10px] font-normal text-muted-foreground">{landmarkCode(activeDef.name)}</span>
					</p>
					{#if activeLabel.hint}
						<p class="mt-0.5 text-xs text-muted-foreground {hintExpanded ? 'whitespace-normal' : 'truncate'}">{activeLabel.hint}</p>
					{/if}
				</button>
				<button
					type="button"
					class="shrink-0 rounded-md px-2 py-0.5 text-xs text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
					onclick={onSkip}
				>
					{t.skip}
				</button>
				<button
					type="button"
					class="shrink-0 rounded-md px-2 py-0.5 text-xs text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
					onclick={onStop}
				>
					{t.stopPlacing}
				</button>
			</div>
		</div>
	{/if}

	<!-- Progress, continue, clear all -->
	<div class="shrink-0 flex items-center gap-2">
		<p class="min-w-0 flex-1 text-xs font-medium {remaining === 0 ? 'text-success' : 'text-muted-foreground'}">
			{remaining === 0 ? t.allPlaced : t.remaining.replace('{n}', String(remaining)).replace('{total}', String(order.length))}
		</p>
		{#if !activeName && remaining > 0}
			<button type="button" class="shrink-0 rounded-md border border-primary/40 px-2 py-0.5 text-xs text-primary hover:bg-primary/10" onclick={onContinue}>
				{t.continuePlacing}
			</button>
		{/if}
		{#if placedCount > 0}
			<button
				type="button"
				class="shrink-0 rounded-md px-2 py-0.5 text-xs text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
				onclick={onClearAll}
			>
				{t.clearAll}
			</button>
		{/if}
	</div>

	<!-- Checklist -->
	<!-- Classic's "scroll for more" arrow — inside the panel so it moves with it -->
	<div use:scrollIndicator={{ contained: true, zIndex: 5 }} class="flex-1 min-h-[80px] overflow-y-auto -mx-1 px-1 space-y-2">
		{#each grouped as g (g.group)}
			<div>
				<p class="px-2 pb-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground/70">{t.groups[g.group]}</p>
				{#each g.items as p (p.name)}
					{@const lbl = landmarkLabel(p)}
					{@const isConstructed = p.type === 'intersection'}
					{@const done = isConstructed ? constructed.has(p.name) : !!landmarks[p.name]}
					{@const wasSkipped = !done && skipped.has(p.name)}
					<button
						type="button"
						disabled={isConstructed}
						onclick={() => onActivate(p.name)}
						title={lbl.hint}
						class="w-full flex items-center gap-2 rounded-md px-2 py-1 text-left text-xs transition-colors
							{p.name === activeName ? 'bg-primary/10 ring-1 ring-primary/40' : isConstructed ? '' : 'hover:bg-muted/50'}"
					>
						<span
							class="h-3.5 w-3.5 shrink-0 rounded-full flex items-center justify-center
								{done ? 'bg-success/20 text-success' : wasSkipped ? 'border border-dashed border-muted-foreground/50' : 'border border-muted-foreground/40'}"
						>
							{#if done}
								<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" class="h-2.5 w-2.5">
									<polyline points="20 6 9 17 4 12" />
								</svg>
							{/if}
						</span>
						<span class="truncate {isConstructed ? 'text-muted-foreground' : 'text-foreground'}">{lbl.label}</span>
						{#if isConstructed}
							<span class="text-[10px] italic text-muted-foreground/70">{t.calculated}</span>
						{/if}
						<span class="ml-auto shrink-0 font-mono text-[10px] text-muted-foreground/70">{landmarkCode(p.name)}</span>
					</button>
				{/each}
			</div>
		{/each}
	</div>
</div>
