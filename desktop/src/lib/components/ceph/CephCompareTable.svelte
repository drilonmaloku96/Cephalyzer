<script lang="ts">
	/** Values of both analyses next to the tracings. Clicking a row draws that measurement on both. */
	import type { CephMeasurementGroup, CephMeasurementStatus } from '$lib/types';
	import { COMPARE_COLORS, compareSummary, isNotable, type ComparisonRow } from '$lib/services/ceph/comparison';
	import { unitSuffix } from '$lib/services/ceph/units';
	import { i18n } from '$lib/i18n';
	import { num } from '$lib/i18n/clinical';

	let { rows, ready, selected = $bindable() }: { rows: ComparisonRow[]; /** both analyses chosen */ ready: boolean; selected: string | null } = $props();

	const t = $derived(i18n.t.cephCompare);
	const GROUPS: CephMeasurementGroup[] = ['skeletal', 'dental', 'soft_tissue', 'custom'];
	const ICON = { normal: '●', warning: '▲', alert: '⬥', none: '○' } as const;
	const tone = (s: CephMeasurementStatus | null) => (s === 'normal' ? 'text-success' : s === 'warning' ? 'text-warning' : s === 'alert' ? 'text-critical' : 'text-muted-foreground');
	const fmt = (v: number) => num(Math.round(v * 10) / 10);
	const signed = (v: number) => `${v > 0 ? '+' : ''}${fmt(v)}`;

	let filter = $state<'all' | 'changed' | 'outside'>('all');
	const outside = (s: CephMeasurementStatus | null) => s === 'warning' || s === 'alert';
	const passes = {
		all: () => true,
		changed: (r: ComparisonRow) => isNotable(r.diff),
		outside: (r: ComparisonRow) => outside(r.statusA) || outside(r.statusB),
	};
	const shown = $derived(rows.filter(passes[filter]));
	const cols = 'grid grid-cols-[minmax(0,1fr)_58px_58px_54px] items-center gap-x-1';
</script>

<section class="ceph-glass solid flex min-h-0 flex-col overflow-hidden" aria-label={t.measurements}>
	{#if !ready || !rows.length}
		<p class="m-auto px-6 py-10 text-center text-sm text-muted-foreground">{ready ? t.noMeasurements : t.needTwo}</p>
	{:else}
		<div class="flex shrink-0 overflow-hidden border-b border-border p-2">
			<div class="flex w-full overflow-hidden rounded-lg border border-border" role="group">
				{#each [['all', t.filterAll, ''], ['changed', t.filterChanged, t.filterChangedHint], ['outside', t.filterOutside, '']] as const as [key, label, hint] (key)}
					<button type="button" aria-pressed={filter === key} title={hint || undefined} class="h-7 flex-1 whitespace-nowrap px-1 text-xs font-medium {filter === key ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted'}" onclick={() => (filter = key)}>
						{label} <span class="tabular-nums opacity-75">{rows.filter(passes[key]).length}</span>
					</button>
				{/each}
			</div>
		</div>
		<div class="min-h-0 flex-1 overflow-y-auto">
		<div class="{cols} sticky top-0 z-10 border-b border-border bg-card px-3 py-1.5 text-[11px] font-medium text-muted-foreground" title={t.measurementsHint}>
			<span class="truncate">{t.colMeasurement}</span>
			{#each [0, 1] as i (i)}
				<span class="ml-auto flex h-[18px] w-[18px] items-center justify-center rounded-full text-[11px] font-bold text-white" style="background: {COMPARE_COLORS[i]};">{i + 1}</span>
			{/each}
			<span class="text-right">{t.colChange}</span>
		</div>
			{#each GROUPS as g (g)}
				{@const list = shown.filter((r) => r.group === g)}
				{#if list.length}
					<h3 class="bg-muted px-3 py-1 text-[10px] font-semibold uppercase tracking-wide text-primary">{i18n.t.ceph.groups[g]}</h3>
					{#each list as r (r.key)}
						{@const unit = unitSuffix(r.unit)}
						{@const on = selected === r.key}
						<button
							type="button"
							aria-pressed={on}
							class="{cols} w-full border-b border-border/50 px-3 py-1.5 text-left tabular-nums {on ? 'bg-primary/20 shadow-[inset_3px_0_0_var(--primary)]' : 'hover:bg-primary/10'}"
							onclick={() => (selected = on ? null : r.key)}
						>
							<span class="min-w-0">
								<span class="line-clamp-2 text-[13px] leading-snug text-foreground" title={r.label}>{r.label}</span>
								<span class="block text-[11px] text-muted-foreground">{r.norm !== null ? `${t.normLabel} ${fmt(r.norm)}${unit} ± ${fmt(r.sd ?? 0)}` : t.statusLegend.none}</span>
							</span>
							{#each [[r.a, r.statusA], [r.b, r.statusB]] as const as [v, s], k (k)}
								<span class="whitespace-nowrap text-right {tone(s)}" title={t.statusLegend[s ?? 'none']}>
									{#if v !== null}
										<span class="block text-[13px] font-semibold"><span class="mr-0.5 text-[8px] align-middle">{ICON[s ?? 'none']}</span>{fmt(v)}{unit.trim()}</span>
										{#if r.norm !== null}<span class="block text-[11px]" title={t.colVsNorm}>{signed(v - r.norm)}</span>{/if}
									{:else}<span class="text-muted-foreground">–</span>{/if}
								</span>
							{/each}
							<span class="whitespace-nowrap text-right text-[13px] {isNotable(r.diff) ? 'font-bold text-foreground' : 'text-muted-foreground'}">{r.diff !== null ? signed(r.diff) : '–'}</span>
						</button>
					{/each}
				{/if}
			{/each}
			{#if !shown.length}<p class="px-4 py-8 text-center text-xs text-muted-foreground">{t.filterEmpty}</p>{/if}
		</div>
		<div class="shrink-0 border-t border-border px-3 py-2 text-[11px]">
			<p class="mb-1.5 text-muted-foreground">{t.rowHint}</p>
			<h3 class="mb-1 font-semibold text-muted-foreground">{t.summary}</h3>
			{#each compareSummary(rows) as c (c.s)}
				<div class="grid grid-cols-[minmax(0,1fr)_34px_34px_34px] whitespace-nowrap tabular-nums">
					<span class={tone(c.s)}><span class="mr-1 text-[8px]">{ICON[c.s]}</span>{t.statusLegend[c.s]}</span>
					<span class="text-right">{c.a}</span>
					<span class="text-right">{c.b}</span>
					<span class="text-right {c.good === true ? 'font-semibold text-success' : c.good === false ? 'font-semibold text-critical' : 'text-muted-foreground'}">{signed(c.change)}</span>
				</div>
			{/each}
		</div>
	{/if}
</section>
