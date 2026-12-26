<script lang="ts">
	/**
	 * Measurement list of the ceph tool's right sidebar (classic Cephalyzer's Analysis
	 * panel): progress and status counts, collapsible groups, norm bars, interpretation and
	 * "needs …" hints. Click rows to show their construction on the image (several at once,
	 * each in its colour — remembered per computer), click a
	 * norm to edit it, hover for "edit interpretation texts" / "hide". Hidden measurements
	 * can be shown again. Freehand distances: rename, show/hide, delete.
	 */
	import { unitSuffix } from '$lib/services/ceph/units';
	import type { CephLandmark, CephMeasurementGroup, CephMeasurementResult, CephTemplate } from '$lib/types';
	import { missingLandmarkLabels } from '$lib/services/ceph/analysis';
	import { MEASUREMENT_LABELS } from '$lib/services/ceph/standard-template';
	import NormBar, { normTone } from '$lib/components/imaging/NormBar.svelte';
	import { i18n } from '$lib/i18n';
	import { measurementHint, measurementText, num } from '$lib/i18n/clinical';

	let {
		results,
		definition,
		landmarks,
		calibrated,
		landmarkProgress,
		shownKeys,
		colorOf,
		hiddenFreehand,
		renameRequest = null,
		onToggleShown,
		onEditNorm,
		onEditDescriptions,
		onHide,
		onShow,
		onRenameFreehand,
		onToggleFreehand,
		onDeleteFreehand,
		measureActive = false,
		onAddDistance,
	}: {
		results: CephMeasurementResult[];
		definition: CephTemplate;
		landmarks: Record<string, CephLandmark>;
		calibrated: boolean;
		/** Placed landmarks in % (classic "Progress"). */
		landmarkProgress: number;
		/** Measurements whose construction is drawn on the image. */
		shownKeys: string[];
		colorOf: (key: string) => string;
		hiddenFreehand: Set<string>;
		/** Freehand distance to start renaming right away (classic asked for a name after measuring). */
		renameRequest?: string | null;
		onToggleShown: (key: string) => void;
		onEditNorm: (key: string, norm: { value: number; deviation: number }) => void;
		onEditDescriptions: (key: string) => void;
		onHide: (key: string) => void;
		onShow: (key: string) => void;
		onRenameFreehand: (id: string, name: string) => void;
		onToggleFreehand: (id: string) => void;
		onDeleteFreehand: (id: string) => void;
		/** The measure tool is on (two clicks on the image add a distance). */
		measureActive?: boolean;
		/** Starts / stops the measure tool from the Measured distances group. */
		onAddDistance: () => void;
	} = $props();

	const t = $derived(i18n.t.ceph);
	const ORDER: CephMeasurementGroup[] = ['skeletal', 'dental', 'soft_tissue', 'custom', 'freehand'];

	const groups = $derived(
		ORDER.map((g) => ({ group: g, items: results.filter((r) => r.group === g) })).filter((g) => g.items.length > 0 || g.group === 'freehand'),
	);
	const clinical = $derived(results.filter((r) => r.group !== 'freehand'));
	const measured = $derived(clinical.filter((r) => r.value !== null).length);
	const counts = $derived({
		normal: clinical.filter((r) => r.status === 'normal').length,
		warning: clinical.filter((r) => r.status === 'warning').length,
		alert: clinical.filter((r) => r.status === 'alert').length,
	});
	const outside = $derived(counts.warning + counts.alert);
	/** Classic "Descriptions n/m": measurements that have interpretation texts. */
	const withTexts = $derived(clinical.filter((r) => definition.measurementDescriptions?.[r.key]).length);

	/** Measurements hidden in this analysis (classic: deleted from the Analysis table). */
	const hidden = $derived(
		[...definition.angles, ...(definition.distances ?? [])]
			.filter((d) => !d.visible)
			.map((d) => ({ key: d.name, label: d.isCustom ? d.name : measurementText(d.name, MEASUREMENT_LABELS[d.name]?.label ?? d.name) })),
	);
	let showHidden = $state(false);

	// Collapsible groups (classic: collapsible sections + "collapse all")
	let collapsed = $state<Record<string, boolean>>({});
	const allCollapsed = $derived(groups.every((g) => collapsed[g.group]));
	function toggleAll() {
		const next = !allCollapsed;
		for (const g of groups) collapsed[g.group] = next;
	}

	const fmt = (v: number) => num(Math.round(v * 10) / 10);
	const unit = (r: CephMeasurementResult) => unitSuffix(r.unit);

	function needsText(r: CephMeasurementResult): string {
		const missing = missingLandmarkLabels(definition, r.key, landmarks);
		if (missing.length) return t.needs.replace('{list}', missing.slice(0, 3).join(', ') + (missing.length > 3 ? '…' : ''));
		if (r.unit === 'mm' && !calibrated) return t.needsCalibration;
		return '';
	}

	// ── Freehand rename ──
	let editingId = $state<string | null>(null);
	let editValue = $state('');
	let lastRequest: string | null = null;
	$effect(() => {
		if (renameRequest && renameRequest !== lastRequest) {
			lastRequest = renameRequest;
			const r = results.find((x) => x.key === renameRequest);
			if (r) startRename(r);
		}
	});
	function startRename(r: CephMeasurementResult) {
		editingId = r.key;
		editValue = r.label;
	}
	/** Focus the name field with its text selected, so typing replaces "Distance 1" (classic asked for a name). */
	function focusSelect(el: HTMLInputElement) {
		queueMicrotask(() => {
			el.focus();
			el.select();
		});
	}
	function commitRename() {
		if (editingId && editValue.trim()) onRenameFreehand(editingId, editValue.trim());
		editingId = null;
	}
	function onRenameKey(e: KeyboardEvent) {
		if (e.key === 'Enter') commitRename();
		else if (e.key === 'Escape') {
			e.preventDefault();
			e.stopPropagation();
			editingId = null;
		}
	}

	// ── Inline norm edit (classic: click the standard) ──
	let normKey = $state<string | null>(null);
	let normValue = $state('');
	let normSd = $state('');
	function startNorm(r: CephMeasurementResult) {
		normKey = r.key;
		normValue = num(r.norm ?? '');
		normSd = num(r.sd ?? '');
	}
	function commitNorm() {
		const v = parseFloat(normValue.replace(',', '.'));
		const sd = parseFloat(normSd.replace(',', '.'));
		if (normKey && Number.isFinite(v) && Number.isFinite(sd) && sd >= 0) onEditNorm(normKey, { value: v, deviation: sd });
		normKey = null;
	}
	function onNormKey(e: KeyboardEvent) {
		if (e.key === 'Enter') commitNorm();
		else if (e.key === 'Escape') {
			e.preventDefault();
			e.stopPropagation();
			normKey = null;
		}
	}
	function onNormBlur(e: FocusEvent) {
		// Leaving both inputs commits; moving between them doesn't
		const next = e.relatedTarget as HTMLElement | null;
		if (!next?.closest?.('[data-norm-edit]')) commitNorm();
	}

	const iconBtn =
		'h-5 w-5 shrink-0 rounded flex items-center justify-center text-muted-foreground/60 hover:text-foreground hover:bg-muted transition-colors';
</script>

<div class="space-y-3">
	<!-- Summary: progress, measured, status counts, interpretation texts -->
	<div class="space-y-1">
		<div class="flex items-center gap-2">
			<p class="min-w-0 flex-1 text-xs text-muted-foreground">
				{t.progress.replace('{pct}', String(Math.round(landmarkProgress)))} ·
				{t.summary.replace('{measured}', String(measured)).replace('{total}', String(clinical.length)).replace('{outside}', String(outside))}
			</p>
			<button type="button" class={iconBtn} title={allCollapsed ? t.expandAll : t.collapseAll} aria-label={allCollapsed ? t.expandAll : t.collapseAll} onclick={toggleAll}>
				<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="h-3.5 w-3.5">
					{#if allCollapsed}<polyline points="7 13 12 18 17 13" /><polyline points="7 6 12 11 17 6" />{:else}<polyline points="17 11 12 6 7 11" /><polyline points="17 18 12 13 7 18" />{/if}
				</svg>
			</button>
		</div>
		<div class="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-muted-foreground">
			<span class="flex items-center gap-1"><span class="h-2 w-2 rounded-full bg-success"></span>{counts.normal} {t.legendNormal}</span>
			<span class="flex items-center gap-1"><span class="h-2 w-2 rounded-full bg-warning"></span>{counts.warning} {t.legendWarning}</span>
			<span class="flex items-center gap-1"><span class="h-2 w-2 rounded-full bg-destructive"></span>{counts.alert} {t.legendAlert}</span>
			<span>{t.interpretationsCount.replace('{n}', String(withTexts)).replace('{total}', String(clinical.length))}</span>
		</div>
		<p class="text-[10px] text-muted-foreground/70">{t.legendHint}</p>
	</div>

	{#each groups as g (g.group)}
		<div class="space-y-1.5">
			<button
				type="button"
				class="flex w-full items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground/70 hover:text-foreground"
				onclick={() => (collapsed[g.group] = !collapsed[g.group])}
				aria-expanded={!collapsed[g.group]}
			>
				<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" class="h-3 w-3 transition-transform {collapsed[g.group] ? '' : 'rotate-90'}"><polyline points="9 6 15 12 9 18" /></svg>
				{t.groups[g.group]}
				<span class="font-normal normal-case tracking-normal">({g.items.length})</span>
			</button>

			{#if !collapsed[g.group]}
				{#if g.group === 'freehand' && g.items.length === 0}
					<p class="text-xs text-muted-foreground/80">{t.noDistances}</p>
				{/if}

				{#each g.items as r (r.key)}
					{#if g.group === 'freehand'}
						{@const off = hiddenFreehand.has(r.key)}
						<div class="group/fh flex items-center gap-2 rounded-md border border-border/60 bg-muted/10 px-2.5 py-1.5 {off ? 'opacity-60' : ''}">
							<span class="h-2 w-2 shrink-0 rounded-full bg-emerald-400"></span>
							{#if editingId === r.key}
								<input
									bind:value={editValue}
									onkeydown={onRenameKey}
									onblur={commitRename}
									use:focusSelect
									aria-label={t.renameDistance}
									class="h-6 min-w-0 flex-1 rounded border border-border bg-background px-1.5 text-xs outline-none focus:border-primary/60"
								/>
							{:else}
								<button type="button" class="min-w-0 flex-1 truncate text-left text-xs font-medium text-foreground" title={t.renameDistance} onclick={() => startRename(r)}>
									{r.label}
								</button>
							{/if}
							<span class="shrink-0 font-mono text-xs font-semibold text-foreground">{r.value === null ? '—' : `${fmt(r.value)} mm`}</span>
							<button type="button" onclick={() => onToggleFreehand(r.key)} class={iconBtn} title={off ? t.showDistance : t.hideDistance} aria-label={off ? t.showDistance : t.hideDistance}>
								<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="h-3 w-3">
									{#if off}<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" /><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" /><line x1="1" y1="1" x2="23" y2="23" />{:else}<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" />{/if}
								</svg>
							</button>
							<button
								type="button"
								onclick={() => onDeleteFreehand(r.key)}
								class="opacity-0 group-hover/fh:opacity-100 {iconBtn} hover:text-destructive hover:bg-destructive/10"
								title={t.deleteDistance}
								aria-label={t.deleteDistance}
							>
								<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" class="h-3 w-3"><path d="M18 6L6 18M6 6l12 12"/></svg>
							</button>
						</div>
					{:else}
						{@const active = shownKeys.includes(r.key)}
						{@const hint = r.value === null ? needsText(r) : ''}
						<!-- svelte-ignore a11y_click_events_have_key_events -->
						<!-- svelte-ignore a11y_no_static_element_interactions -->
						<div
							onclick={() => r.value !== null && onToggleShown(r.key)}
							title={`${r.group === 'custom' ? r.key : measurementHint(r.key, MEASUREMENT_LABELS[r.key]?.hint ?? r.key)} — ${active ? t.hideConstruction : t.showConstruction}`}
							aria-pressed={active}
							class="group/m relative w-full rounded-md border px-2.5 py-2 text-left transition-colors
								{active ? 'border-primary/60 bg-primary/5' : 'border-border/60 bg-muted/10'}
								{r.value === null ? '' : 'cursor-pointer hover:border-primary/40'}"
							style={active ? `border-left: 3px solid ${colorOf(r.key)};` : ''}
						>
							<div class="flex items-baseline justify-between gap-2">
								<span class="truncate text-xs font-medium {r.value === null ? 'text-muted-foreground' : 'text-foreground'}">{r.label}</span>
								<span class="flex shrink-0 items-center gap-0.5">
									<span class="hidden group-hover/m:flex items-center gap-0.5" onclick={(e) => e.stopPropagation()} role="presentation">
										<button type="button" class={iconBtn} title={t.editInterpretations} aria-label={t.editInterpretations} onclick={() => onEditDescriptions(r.key)}>
											<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="h-3 w-3"><path d="M12 20h9" /><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" /></svg>
										</button>
										<button type="button" class={iconBtn} title={t.hideMeasurement} aria-label={t.hideMeasurement} onclick={() => onHide(r.key)}>
											<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="h-3 w-3"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" /><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" /><line x1="1" y1="1" x2="23" y2="23" /></svg>
										</button>
									</span>
									<span class="font-mono text-xs font-semibold {normTone(r.value, r.norm, r.sd)}">
										{r.value === null ? '—' : `${fmt(r.value)}${unit(r)}`}
									</span>
								</span>
							</div>
							{#if r.value !== null && r.norm !== null && r.sd}
								<div class="mt-1.5">
									<NormBar value={r.value} norm={r.norm} sd={r.sd} />
								</div>
							{/if}
							{#if normKey === r.key}
								<!-- svelte-ignore a11y_click_events_have_key_events -->
								<div data-norm-edit class="mt-1 flex items-center gap-1 text-[10px] text-muted-foreground" onclick={(e) => e.stopPropagation()} role="presentation">
									{t.normLabel}
									<!-- svelte-ignore a11y_autofocus -->
									<input bind:value={normValue} onkeydown={onNormKey} onblur={onNormBlur} autofocus inputmode="decimal" aria-label={t.normLabel} class="h-5 w-14 rounded border border-border bg-background px-1 font-mono text-[11px] text-foreground outline-none focus:border-primary/60" />
									±
									<input bind:value={normSd} onkeydown={onNormKey} onblur={onNormBlur} inputmode="decimal" aria-label={t.sdLabel} class="h-5 w-12 rounded border border-border bg-background px-1 font-mono text-[11px] text-foreground outline-none focus:border-primary/60" />
								</div>
							{:else}
								<p class="mt-0.5 text-[10px] text-muted-foreground">
									<button type="button" class="hover:text-foreground hover:underline" title={t.editNorm} onclick={(e) => { e.stopPropagation(); startNorm(r); }}>
										{r.norm !== null ? t.norm.replace('{value}', `${fmt(r.norm)}${unit(r)}`).replace('{sd}', fmt(r.sd ?? 0)) : t.editNorm}
									</button>
									{#if hint}<span> · {hint}</span>{/if}
								</p>
							{/if}
							{#if r.interpretation}
								<p class="mt-1 text-[11px] leading-snug {normTone(r.value, r.norm, r.sd)}">{r.interpretation}</p>
							{/if}
						</div>
					{/if}
				{/each}
				{#if g.group === 'freehand'}
					<!-- Quick ad-hoc distances (airway etc.) — saved with this analysis only, never in the template -->
					<button
						type="button"
						onclick={onAddDistance}
						aria-pressed={measureActive}
						class="flex w-full items-center justify-center gap-1.5 rounded-md border border-dashed px-2.5 py-1.5 text-xs font-medium transition-colors {measureActive
							? 'border-emerald-500/60 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
							: 'border-border text-muted-foreground hover:border-primary/50 hover:text-foreground'}"
					>
						{#if measureActive}
							<span class="h-2 w-2 rounded-full bg-emerald-400"></span>
							{t.addDistanceActive}
						{:else}
							<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" class="h-3 w-3"><path d="M12 5v14M5 12h14" /></svg>
							{t.addDistance}
						{/if}
					</button>
				{/if}
			{/if}
		</div>
	{/each}

	<!-- Hidden measurements (classic: deleted from the table; here restorable) -->
	{#if hidden.length}
		<div class="space-y-1 border-t border-border/60 pt-2">
			<button type="button" class="text-[11px] text-muted-foreground hover:text-foreground hover:underline" onclick={() => (showHidden = !showHidden)}>
				{t.hiddenCount.replace('{n}', String(hidden.length))} · {t.showHidden}
			</button>
			{#if showHidden}
				{#each hidden as h (h.key)}
					<div class="flex items-center justify-between gap-2 rounded px-2 py-1 text-xs text-muted-foreground hover:bg-muted/40">
						<span class="truncate">{h.label}</span>
						<button type="button" class="shrink-0 text-primary hover:underline" onclick={() => onShow(h.key)}>{t.showMeasurement}</button>
					</div>
				{/each}
			{/if}
		</div>
	{/if}
</div>
