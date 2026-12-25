<script lang="ts">
	/** Head of the comparison: both analyses next to each other, each in its tracing colour, with its key values. */
	import type { Snippet } from 'svelte';
	import { COMPARE_COLORS, resultsOf, type CompareSource } from '$lib/services/ceph/comparison';
	import { unitSuffix } from '$lib/services/ceph/units';
	import { formatDate } from '$lib/utils';
	import { i18n } from '$lib/i18n';

	let {
		sources,
		visible = $bindable(),
		picker,
		onSwap,
	}: {
		sources: (CompareSource | null)[];
		visible: boolean[];
		/** The selection of side 0 / 1 */
		picker: Snippet<[number]>;
		onSwap: () => void;
	} = $props();

	const t = $derived(i18n.t.cephCompare);
	const KEYS = ['SNA', 'SNB', 'ANB', 'Wits', 'ML-NSL'];
	const results = $derived(sources.map((s) => (s ? resultsOf(s) : [])));
	/** The same values on both cards, "–" where one of them isn't measured */
	const shown = $derived(KEYS.filter((k) => results.some((l) => l.some((r) => r.key === k && r.value !== null))));
	const TONE: Record<string, string> = { normal: 'text-success', warning: 'text-warning', alert: 'text-critical' };
</script>

{#snippet side(i: number)}
	{@const s = sources[i]}
	<section class="ceph-glass flex min-w-0 flex-col gap-2.5 p-4" style="border-top: 3px solid {COMPARE_COLORS[i]};">
		<div class="flex items-center gap-2.5">
			<span class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white" style="background: {COMPARE_COLORS[i]};">{i + 1}</span>
			<div class="min-w-0 flex-1">
				<p class="truncate text-lg font-semibold leading-tight tabular-nums">{s ? (s.date ? formatDate(s.date) : s.fileName) : i === 0 ? t.first : t.second}</p>
				{#if s?.date}<p class="truncate text-[11px] text-muted-foreground" title={s.fileName}>{s.fileName}</p>{/if}
			</div>
			<label class="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
				<input type="checkbox" bind:checked={visible[i]} class="accent-primary" disabled={!s} />
				{i18n.t.cephEditor.show}
			</label>
		</div>
		{@render picker(i)}
		{#if s && shown.length}
			<dl class="flex flex-wrap gap-x-5 gap-y-1">
				{#each shown as key (key)}
					{@const r = results[i].find((x) => x.key === key)}
					<div>
						<dt class="text-[11px] text-muted-foreground">{r?.label ?? results[1 - i].find((x) => x.key === key)?.label ?? key}</dt>
						<dd class="text-base font-semibold leading-tight tabular-nums {TONE[r?.status ?? ''] ?? ''}">{r && r.value !== null ? `${Math.round(r.value * 10) / 10}${unitSuffix(r.unit)}` : '–'}</dd>
					</div>
				{/each}
			</dl>
		{/if}
	</section>
{/snippet}

<div class="grid grid-cols-[1fr_auto_1fr] items-stretch gap-3">
	{@render side(0)}
	<button type="button" class="ceph-glass flex h-11 w-11 items-center justify-center self-center !rounded-full text-lg text-primary hover:brightness-110 disabled:opacity-40" title={t.swap} aria-label={t.swap} disabled={!sources[0] || !sources[1]} onclick={onSwap}>⇄</button>
	{@render side(1)}
</div>
