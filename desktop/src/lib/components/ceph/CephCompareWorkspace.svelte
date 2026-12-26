<script lang="ts">
	/**
	 * Two analyses side by side in one screen: chooser on top, tracings left, values right — nothing
	 * scrolls but the list. Used by DentVault's ceph-compare route and Cephalyzer's Compare view,
	 * which only bring the analyses. Keys: 1 / 2 show / hide a tracing, + − 0 zoom, Esc clears the
	 * clicked value before it leaves.
	 */
	import type { Snippet } from 'svelte';
	import { compareLayers, compareLegend, compareResults, resultsOf, toRenderFile, type CompareSource, type CompareView } from '$lib/services/ceph/comparison';
	import { formatDate } from '$lib/utils';
	import CephCompareSides from './CephCompareSides.svelte';
	import CephCompareCanvas from './CephCompareCanvas.svelte';
	import CephCompareTable from './CephCompareTable.svelte';

	let {
		sources = $bindable(),
		visible = $bindable(),
		view = $bindable(),
		options,
		busy,
		onPick,
		note,
	}: {
		sources: [CompareSource | null, CompareSource | null];
		visible: boolean[];
		view: CompareView;
		options: { key: string; label: string }[];
		busy?: boolean[];
		onPick: (side: number, key: string | null) => void;
		/** Messages under the chooser */
		note?: Snippet;
	} = $props();

	let stage = $state<ReturnType<typeof CephCompareCanvas> | null>(null);

	const files = $derived(sources.map((s) => (s ? toRenderFile(s) : null)));
	const layers = $derived(compareLayers(sources, files, visible, view));
	const names = $derived(sources.flatMap((s) => (s ? [s.date && sources[0]?.date !== sources[1]?.date ? formatDate(s.date) : s.fileName] : [])));
	const legend = $derived(compareLegend(files, view.alignment));
	const rows = $derived(sources[0] && sources[1] ? compareResults(resultsOf(sources[0]), resultsOf(sources[1])) : []);

	function swap() {
		sources = [sources[1], sources[0]];
		visible = [visible[1], visible[0]];
	}

	function onKey(e: KeyboardEvent) {
		if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
		if (e.key === 'Escape') {
			if (!view.selected) return;
			view.selected = null;
		} else if ((e.target as HTMLElement | null)?.closest?.('input, select, textarea')) return;
		else if (e.key === '1' || e.key === '2') visible[+e.key - 1] = !visible[+e.key - 1];
		else if (e.key === '0') stage?.resetView();
		else if (e.key === '+' || e.key === '=') stage?.zoomBy(1.25);
		else if (e.key === '-') stage?.zoomBy(0.8);
		else return;
		e.preventDefault();
	}
</script>

<!-- On document, so Esc is handled before the full-screen view closes -->
<svelte:document onkeydown={onKey} />

<div class="flex min-h-0 flex-1 flex-col gap-2.5 p-2.5">
	<CephCompareSides {sources} bind:visible {options} {busy} {onPick} onSwap={swap} />
	{@render note?.()}
	<div class="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_300px] gap-2.5 lg:grid-cols-[minmax(0,1fr)_370px]">
		<CephCompareCanvas bind:this={stage} {layers} bind:view {names} {legend} />
		<CephCompareTable {rows} ready={!!sources[0] && !!sources[1]} bind:selected={view.selected} />
	</div>
</div>
