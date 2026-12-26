<script lang="ts">
	/**
	 * Segner–Hasund harmony box (content of a FloatingPanel). Layout math lives in
	 * services/ceph/harmony.ts and is shared with the PDF page. The SVG scales with
	 * the panel; current values are boxed, the harmony band is tinted.
	 */
	import { HARMONY_COLUMNS, SNA_BANDS, bandPct, entryPct, harmonyLinePct, valuePct } from '$lib/services/ceph/harmony';
	import { i18n } from '$lib/i18n';
	import { num } from '$lib/i18n/clinical';

	let {
		values,
		offset = $bindable(0),
	}: {
		/** Current value per engine key (SNA, NL-NSL, NSBa, ML-NSL, SNB, ML-NL). */
		values: Record<string, number | null>;
		offset?: number;
	} = $props();

	const t = $derived(i18n.t.ceph);

	// SVG layout (user units)
	const W = 560;
	const H = 760;
	const LEFT = 120;
	const RIGHT = 12;
	const TOP = 46;
	const BOTTOM = 14;
	const colW = (W - LEFT - RIGHT) / HARMONY_COLUMNS.length;
	const ladderH = H - TOP - BOTTOM;
	const y = (pct: number) => TOP + (pct / 100) * ladderH;
	const cx = (i: number) => LEFT + colW * i + colW / 2;

	const linePct = $derived(harmonyLinePct(values['SNA'] ?? null, offset));
	const BAND_CLASS = { retrognathic: 'fill-critical', orthognathic: 'fill-warning', prognathic: 'fill-info' } as const;
</script>

<div class="h-full flex flex-col">
	<div class="shrink-0 flex items-center justify-end gap-1 px-3 pt-2">
		<button type="button" class="h-6 w-6 rounded flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted" title={t.harmonyLineUp} aria-label={t.harmonyLineUp} onclick={() => (offset -= 1)}>
			<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" class="h-3.5 w-3.5"><polyline points="18 15 12 9 6 15" /></svg>
		</button>
		<button type="button" class="h-6 w-6 rounded flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted" title={t.harmonyLineDown} aria-label={t.harmonyLineDown} onclick={() => (offset += 1)}>
			<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" class="h-3.5 w-3.5"><polyline points="6 9 12 15 18 9" /></svg>
		</button>
		<button type="button" class="h-6 w-6 rounded flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted disabled:opacity-40" title={t.harmonyLineReset} aria-label={t.harmonyLineReset} disabled={offset === 0} onclick={() => (offset = 0)}>
			<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" class="h-3.5 w-3.5"><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /></svg>
		</button>
	</div>
	<svg viewBox="0 0 {W} {H}" class="flex-1 min-h-0 w-full text-foreground" preserveAspectRatio="xMidYMid meet" role="img" aria-label={t.harmonyBox}>
		<!-- Harmony band -->
		{#each HARMONY_COLUMNS as col, i (col.key)}
			{@const band = bandPct(col.key, linePct)}
			{#if band}
				<rect x={LEFT + colW * i + 2} y={y(band.top)} width={colW - 4} height={(band.height / 100) * ladderH} class="fill-success/20" />
			{/if}
		{/each}

		<!-- SNA classification bands -->
		{#each SNA_BANDS as b (b.key)}
			<rect x={LEFT - 18} y={y(b.top)} width="4" height={y(b.bottom) - y(b.top)} class={BAND_CLASS[b.key]} />
			<text x={LEFT - 26} y={(y(b.top) + y(b.bottom)) / 2} text-anchor="end" dominant-baseline="middle" font-size="13" font-weight="600" class={BAND_CLASS[b.key]}>{t[b.key]}</text>
		{/each}

		<!-- Columns -->
		{#each HARMONY_COLUMNS as col, i (col.key)}
			<rect x={LEFT + colW * i + 6} y="6" width={colW - 12} height="26" rx="5" class="fill-muted stroke-border" />
			<text x={cx(i)} y="23" text-anchor="middle" font-size="13" font-weight="600" class="fill-foreground">{col.key}</text>
			{#each col.values as v, j (j)}
				{#if typeof v === 'number'}
					<text x={cx(i)} y={y(entryPct(j, col.values.length))} text-anchor="middle" dominant-baseline="middle" font-size="12" class="fill-foreground" style="font-variant-numeric: tabular-nums;">{v}</text>
				{/if}
			{/each}
			{@const cur = values[col.key]}
			{#if cur !== null && cur !== undefined}
				{@const p = valuePct(cur, col)}
				{#if p !== null}
					<rect x={cx(i) - 20} y={y(p) - 10} width="40" height="20" rx="3" class="fill-primary/10 stroke-primary" stroke-width="2">
						<title>{col.key}: {num(cur ?? 0)}°</title>
					</rect>
				{/if}
			{/if}
		{/each}

		<!-- Harmony line -->
		<line x1={LEFT - 10} x2={W - RIGHT} y1={y(linePct)} y2={y(linePct)} stroke="#c2673f" stroke-width="2" />
	</svg>
</div>
