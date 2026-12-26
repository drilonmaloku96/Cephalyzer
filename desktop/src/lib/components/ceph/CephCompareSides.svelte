<script lang="ts">
	/** Head of the comparison: which two analyses, each in its tracing colour, with a show / hide switch. */
	import { COMPARE_COLORS, type CompareSource } from '$lib/services/ceph/comparison';
	import { i18n } from '$lib/i18n';

	let {
		sources,
		visible = $bindable(),
		options,
		busy = [false, false],
		onPick,
		onSwap,
	}: {
		sources: (CompareSource | null)[];
		visible: boolean[];
		/** Analyses to choose from; a chosen one that isn't among them (a file from elsewhere) is added by its name. */
		options: { key: string; label: string }[];
		busy?: boolean[];
		/** `null` = choose a .ceph file, '' = none */
		onPick: (side: number, key: string | null) => void;
		onSwap: () => void;
	} = $props();

	const t = $derived(i18n.t.cephCompare);
	const FILE = '__file__';
</script>

{#snippet side(i: number)}
	{@const s = sources[i]}
	{@const on = visible[i] && !!s}
	<div class="flex min-w-0 items-center gap-2">
		<span class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white {on ? '' : 'opacity-40'}" style="background: {COMPARE_COLORS[i]};">{i + 1}</span>
		<select
			class="h-9 min-w-0 flex-1 rounded-xl border-2 bg-background px-2.5 text-[13px] font-medium text-foreground outline-none"
			style="border-color: color-mix(in srgb, {COMPARE_COLORS[i]} 55%, transparent);"
			aria-label={i === 0 ? t.first : t.second}
			value={s?.key ?? ''}
			disabled={busy[i]}
			onchange={(e) => {
				const el = e.currentTarget as HTMLSelectElement;
				const picked = el.value;
				// The list keeps showing what is compared until a file was chosen
				if (picked === FILE) el.value = s?.key ?? '';
				onPick(i, picked === FILE ? null : picked);
			}}
		>
			<option value="">{t.choose}</option>
			{#if s && !options.some((o) => o.key === s.key)}<option value={s.key}>{s.fileName}</option>{/if}
			{#each options as o (o.key)}
				<option value={o.key}>{o.label}</option>
			{/each}
			<option value={FILE}>{t.fromFile}</option>
		</select>
		<button
			type="button"
			class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-40"
			aria-pressed={on}
			aria-label={t.showTracing.replace('{n}', String(i + 1))}
			title="{t.showTracing.replace('{n}', String(i + 1))} ({i + 1})"
			disabled={!s}
			onclick={() => (visible[i] = !visible[i])}
		>
			<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="h-4 w-4">
				<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" />
				{#if !on}<path d="M4 4l16 16" />{/if}
			</svg>
		</button>
	</div>
{/snippet}

<div class="ceph-glass grid shrink-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 px-3 py-2">
	{@render side(0)}
	<button type="button" class="flex h-9 w-9 items-center justify-center rounded-full text-lg text-primary hover:bg-primary/15 disabled:opacity-40" title={t.swap} aria-label={t.swap} disabled={!sources[0] || !sources[1]} onclick={onSwap}>⇄</button>
	{@render side(1)}
</div>
