<script lang="ts">
	/**
	 * Cephalometric comparison — DentVault's ceph-compare route for analyses that are files:
	 *  - Two analyses: superimposed tracings (registered at S; palatal plane / S–N / S only;
	 *    common mm or S–N scale), per-tracing visibility, zoom, side-by-side table, PDF.
	 *  - Over time: every analysis in the comparison, oldest X-ray first.
	 * `files` starts the list; more can be added from any folder. Nothing is written but the PDF.
	 */
	import { unitSuffix } from '$lib/services/ceph/units';
	import { onMount } from 'svelte';
	import type { CephMeasurementGroup, CephMeasurementStatus } from '$lib/types';
	import { defaultFileNames, prefs } from '$lib/stores/prefs.svelte';
	import { baseName, dirOf, fileName as nameOf, joinPath, safeFileName, showPdf } from '$lib/services/files';
	import { formatDate, toLocalISODate } from '$lib/utils';
	import { i18n } from '$lib/i18n';
	import { measurementText, num } from '$lib/i18n/clinical';
	import { compareSource, readForComparison, samePatientInFolder, type ComparedAnalysis } from '$lib/standalone/store';
	import {
		compareLayers,
		compareLegend,
		compareResults,
		defaultCompareView,
		isNotable,
		renderComparisonToDataUrl,
		resultsOf,
		toRenderFile,
		trendTable,
		type CompareSource,
	} from '$lib/services/ceph/comparison';
	import { IMAGE_H, IMAGE_W, generateComparisonPdf } from '$lib/services/ceph/comparison-pdf';
	import FullScreenView from '$lib/components/ui/FullScreenView.svelte';
	import '$lib/components/ceph/glass.css';
	import CephCompareWorkspace from '$lib/components/ceph/CephCompareWorkspace.svelte';
	import CephToolIcon from '$lib/components/ceph/CephToolIcon.svelte';
	import { Button } from '$lib/components/ui/button';

	const t = $derived(i18n.t.cephCompare);
	const tc = $derived(i18n.t.ceph);
	const ta = $derived(i18n.t.compare);

	let {
		files,
		onClose,
		onOpen,
	}: {
		/** .ceph files to start with; a single one brings the same patient's others from its folder */
		files: string[];
		onClose: () => void;
		onOpen: (path: string) => void;
	} = $props();

	let mode = $state<'two' | 'trend'>('two');
	let analyses = $state.raw<ComparedAnalysis[]>([]);
	let loaded = $state(false);
	const patientNames = $derived([...new Set(analyses.map((x) => x.patientName.trim()).filter(Boolean))]);
	const patientName = $derived(patientNames.length === 1 ? patientNames[0] : '');

	let sources = $state<[CompareSource | null, CompareSource | null]>([null, null]);
	let visible = $state([true, true]);
	let view = $state(defaultCompareView());
	let generating = $state(false);
	let feedback = $state<{ kind: 'success' | 'error'; text: string; pdf?: string } | null>(null);

	const byAge = (x: ComparedAnalysis, y: ComparedAnalysis) => x.entry.entry_date.localeCompare(y.entry.entry_date) || x.entry.id - y.entry.id;

	onMount(async () => {
		await add(files);
		if (files.length === 1 && analyses.length === 1) analyses = [...analyses, ...(await samePatientInFolder(files[0], analyses[0].patientName))].sort(byAge);
		// The opened analysis and the one closest before it (else after it); the older one is analysis 1
		if (files.length === 1 && analyses.length > 1) {
			const i = analyses.findIndex((x) => x.data.file === files[0]);
			const j = i > 0 ? i - 1 : i + 1;
			setSide(0, String(analyses[Math.min(i, j)].entry.id));
			setSide(1, String(analyses[Math.max(i, j)].entry.id));
		} else fillSides();
		loaded = true;
	});

	/** Empty sides take the next analyses not shown yet. */
	function fillSides() {
		for (const i of [0, 1]) {
			if (sources[i]) continue;
			const next = analyses.find((x) => !sources.some((s) => s?.key === String(x.entry.id)));
			if (next) sources[i] = compareSource(next);
		}
	}

	async function add(paths: string[]) {
		const failed: string[] = [];
		const found: ComparedAnalysis[] = [];
		for (const p of paths) {
			if (analyses.some((x) => x.data.file === p)) continue;
			try {
				found.push(await readForComparison(p));
			} catch (e) {
				console.error('Comparison file failed:', e);
				failed.push(nameOf(p));
			}
		}
		analyses = [...analyses, ...found].sort(byAge);
		feedback = failed.length ? { kind: 'error', text: ta.notRead.replace('{files}', failed.join(', ')) } : null;
		return found;
	}

	async function pickFiles(): Promise<ComparedAnalysis[]> {
		const paths = await window.desktop.openDialog({
			title: ta.addFiles,
			defaultPath: analyses.length ? dirOf(analyses[analyses.length - 1].data.file) : prefs.dialogFolder,
			filters: [{ name: i18n.t.app.cephFilter, extensions: ['ceph'] }],
			properties: ['openFile', 'multiSelections'],
		});
		const found = await add(paths);
		fillSides();
		return found;
	}

	function remove(id: number) {
		analyses = analyses.filter((x) => x.entry.id !== id);
		for (const i of [0, 1]) if (sources[i]?.key === String(id)) sources[i] = null;
	}

	async function setSide(i: number, key: string | null) {
		feedback = null;
		if (key === null) {
			const [first] = await pickFiles();
			if (first) sources[i] = compareSource(first);
			return;
		}
		const x = analyses.find((a) => String(a.entry.id) === key);
		sources[i] = x ? compareSource(x) : null;
	}

	const labelOf = (s: CompareSource) => (s.date ? `${formatDate(s.date)} · ${s.fileName}` : s.fileName);
	const optionLabel = (x: ComparedAnalysis) => `${formatDate(x.entry.entry_date)} · ${nameOf(x.data.file)}`;

	const options = $derived(analyses.map((x) => ({ key: String(x.entry.id), label: optionLabel(x) })));
	const both = $derived(!!sources[0] && !!sources[1]);

	const GROUPS: CephMeasurementGroup[] = ['skeletal', 'dental', 'soft_tissue', 'custom'];
	const statusTone = (s: CephMeasurementStatus | null) =>
		s === 'normal' ? 'text-success' : s === 'warning' ? 'text-warning' : s === 'alert' ? 'text-critical' : 'text-muted-foreground';
	const fmt = (v: number) => num(Math.round(v * 10) / 10);
	const signed = (v: number) => `${v > 0 ? '+' : ''}${fmt(v)}`;
	const unitOf = unitSuffix;

	// ── PDF ────────────────────────────────────────────────────────────────
	async function generatePdf() {
		if (!both || generating) return;
		const [a, b] = sources as [CompareSource, CompareSource];
		const name = `${safeFileName(patientName || baseName(b.fileName))}_${safeFileName(prefs.comparisonTemplate) || defaultFileNames().comparisonTemplate}.pdf`;
		const path = await window.desktop.saveDialog({ title: t.generatePdf, defaultPath: joinPath(dirOf(b.file ?? a.file ?? ''), name), filters: [{ name: 'PDF', extensions: ['pdf'] }] });
		if (!path) return;
		generating = true;
		feedback = null;
		try {
			const files = [toRenderFile(a), toRenderFile(b)];
			// What the screen shows (superimposition, structures, clicked value), always the whole tracing
			const image = renderComparisonToDataUrl(compareLayers([a, b], files, visible, view), IMAGE_W * 12, IMAGE_H * 12, view);
			const base64 = generateComparisonPdf({
				patientName,
				dateStr: formatDate(toLocalISODate()),
				labels: [labelOf(a), labelOf(b)],
				legend: compareLegend(files, view.alignment),
				image,
				rows: compareResults(resultsOf(a), resultsOf(b)),
			});
			await window.desktop.writeBase64(path, base64);
			feedback = { kind: 'success', text: t.generated.replace('{file}', nameOf(path)), pdf: path };
			await showPdf(path);
		} catch (e) {
			console.error('Comparison PDF failed:', e);
			feedback = { kind: 'error', text: t.generateFailed };
		} finally {
			generating = false;
		}
	}

	// ── Over time ──────────────────────────────────────────────────────────
	const trend = $derived(trendTable(analyses));

	function sparkline(values: (number | null)[], norm: number | null, sd: number | null) {
		const W = 110;
		const H = 26;
		const pts = values.map((v, i) => ({ v, i })).filter((p): p is { v: number; i: number } => p.v !== null);
		if (!pts.length) return null;
		const lo = Math.min(...pts.map((p) => p.v), ...(norm !== null ? [norm - (sd ?? 0)] : []));
		const hi = Math.max(...pts.map((p) => p.v), ...(norm !== null ? [norm + (sd ?? 0)] : []));
		const span = hi - lo || 1;
		const x = (i: number) => (values.length < 2 ? W / 2 : 4 + (i * (W - 8)) / (values.length - 1));
		const y = (v: number) => H - 3 - ((v - lo) / span) * (H - 6);
		return {
			W,
			H,
			band: norm !== null && sd ? { y1: y(norm + sd), y2: y(norm - sd) } : null,
			normY: norm !== null ? y(norm) : null,
			line: pts.map((p) => `${x(p.i)},${y(p.v)}`).join(' '),
			dots: pts.map((p) => ({ cx: x(p.i), cy: y(p.v), i: p.i })),
		};
	}

	function compareWithPrevious(col: number) {
		const a = trend.columns[col - 1];
		const b = trend.columns[col];
		mode = 'two';
		void setSide(0, String(a.entryId));
		void setSide(1, String(b.entryId));
	}

	const segBtn = 'px-3 py-1.5 text-xs font-medium transition-colors';
	const card = 'ceph-glass solid overflow-hidden';
</script>

<FullScreenView open={true} scroll={false} class="ceph-ui ceph-tone-compare" title="{t.title}{patientName ? ` — ${patientName}` : ''}" {onClose}>
	{#snippet icon()}<CephToolIcon tool="compare" />{/snippet}
	{#snippet actions()}
		<div class="flex overflow-hidden rounded-[11px] border border-border [&>button]:!rounded-none" role="tablist">
			<button type="button" role="tab" aria-selected={mode === 'two'} class="{segBtn} {mode === 'two' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted'}" onclick={() => (mode = 'two')}>{t.modeTwo}</button>
			<button type="button" role="tab" aria-selected={mode === 'trend'} class="{segBtn} border-l border-border {mode === 'trend' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted'}" onclick={() => (mode = 'trend')}>{t.modeTrend}</button>
		</div>
		<Button variant="outline" size="sm" onclick={pickFiles}>{ta.addFiles}</Button>
		{#if mode === 'two'}
			<Button size="sm" onclick={generatePdf} disabled={!both || generating}>{generating ? t.generating : t.generatePdf}</Button>
		{/if}
	{/snippet}

	{#if !loaded}
		<p class="p-6 text-sm text-muted-foreground">{i18n.t.common.loading}</p>
	{:else if !analyses.length}
		<div class="mx-auto flex max-w-md flex-col items-center gap-4 py-24 text-center">
			<p class="text-sm text-muted-foreground">{ta.empty}</p>
			<Button onclick={pickFiles}>{ta.addFiles}</Button>
			{#if feedback}<p class="text-xs text-critical">{feedback.text}</p>{/if}
		</div>
	{:else if mode === 'two'}
		<CephCompareWorkspace bind:sources bind:visible bind:view {options} onPick={setSide}>
			{#snippet note()}
				{#if patientNames.length > 1}
					<p class="shrink-0 rounded-xl border border-warning/40 bg-warning-light/50 px-3 py-1.5 text-xs text-warning">{ta.differentPatients.replace('{names}', patientNames.join(' · '))}</p>
				{/if}
				{#if feedback}
					<p role="status" class="ceph-glass solid flex shrink-0 items-center gap-2 px-3 py-1.5 text-xs {feedback.kind === 'success' ? 'text-success' : 'text-critical'}">
						{feedback.text}
						{#if feedback.pdf}
							{@const pdf = feedback.pdf}
							<button type="button" class="font-medium text-primary hover:underline" onclick={() => window.desktop.openPath(pdf)}>{i18n.t.export.openPdf}</button>
						{/if}
						<button type="button" class="ml-auto px-1 text-muted-foreground hover:text-foreground" aria-label={i18n.t.actions.close} onclick={() => (feedback = null)}>✕</button>
					</p>
				{/if}
				{#if analyses.length < 2}<p class="shrink-0 px-1 text-xs text-muted-foreground">{t.onlyOne}</p>{/if}
			{/snippet}
		</CephCompareWorkspace>
	{:else}
		<!-- Measurements over time -->
		<div class="mx-auto flex min-h-0 w-full max-w-[1400px] flex-1 flex-col gap-3 p-4">
			<div>
				<h2 class="text-sm font-semibold text-foreground">{t.trendTitle}</h2>
				<p class="text-xs text-muted-foreground">{analyses.length < 2 ? t.trendNeedTwo : t.trendHint}</p>
			</div>
			{#if trend.columns.length}
				<section class="{card} min-h-0 !overflow-auto">
					<table class="w-full text-xs">
						<thead>
							<tr class="text-left align-bottom text-muted-foreground [&>th]:sticky [&>th]:top-0 [&>th]:z-10 [&>th]:border-b [&>th]:border-border [&>th]:bg-card">
								<th class="left-0 !z-20 px-4 py-2 font-medium">{t.colMeasurement}</th>
								<th class="px-2 py-2 text-center font-medium">{t.colNorm}</th>
								{#each trend.columns as c, i (c.entryId)}
									<th class="min-w-[92px] px-2 py-2 text-center font-medium">
										<div class="text-foreground">{formatDate(c.date)}</div>
										<div class="truncate text-[10px] font-normal" title={c.file}>{nameOf(c.file)}</div>
										<div class="mt-1 flex justify-center gap-1">
											<button type="button" class="rounded px-1 text-[10px] text-primary hover:bg-primary/10" onclick={() => onOpen(c.file)} title={t.trendOpen}>{tc.openButton}</button>
											{#if i > 0}
												<button type="button" class="rounded px-1 text-[10px] text-primary hover:bg-primary/10" onclick={() => compareWithPrevious(i)} title={t.trendCompare}>{t.compareButton}</button>
											{/if}
											<button type="button" class="rounded px-1 text-[10px] text-muted-foreground hover:bg-muted" onclick={() => remove(c.entryId)} title={ta.remove} aria-label={ta.remove}>✕</button>
										</div>
									</th>
								{/each}
								<th class="px-2 py-2 text-center font-medium">{t.trendTrend}</th>
								<th class="px-4 py-2 text-center font-medium">{t.colChange}</th>
							</tr>
						</thead>
						<tbody>
							{#each GROUPS as g (g)}
								{@const groupRows = trend.rows.filter((r) => r.group === g)}
								{#if groupRows.length}
									<tr><td colspan={trend.columns.length + 4} class="bg-muted/30 px-4 py-1 text-[10px] font-semibold uppercase tracking-wide text-primary">{tc.groups[g]}</td></tr>
									{#each groupRows as r (r.key)}
										{@const sp = sparkline(r.values, r.norm, r.sd)}
										<tr class="border-b border-border/50 last:border-b-0 hover:bg-muted/30">
											<td class="sticky left-0 bg-card px-4 py-1.5 text-foreground">{r.group === 'custom' ? r.label : measurementText(r.key, r.label)}</td>
											<td class="px-2 py-1.5 text-center font-mono text-muted-foreground">{r.norm !== null ? `${fmt(r.norm)} ± ${fmt(r.sd ?? 0)}` : '—'}</td>
											{#each r.values as v, i (i)}
												<td class="px-2 py-1.5 text-center font-mono {statusTone(r.statuses[i])}">{v !== null ? `${fmt(v)}${unitOf(r.unit)}` : '—'}</td>
											{/each}
											<td class="px-2 py-1">
												{#if sp}
													<svg width={sp.W} height={sp.H} viewBox="0 0 {sp.W} {sp.H}" class="mx-auto block text-foreground" aria-hidden="true">
														{#if sp.band}<rect x="0" y={sp.band.y1} width={sp.W} height={Math.max(1, sp.band.y2 - sp.band.y1)} class="fill-success/15" />{/if}
														{#if sp.normY !== null}<line x1="0" x2={sp.W} y1={sp.normY} y2={sp.normY} class="stroke-success/50" stroke-dasharray="2 2" />{/if}
														<polyline points={sp.line} fill="none" stroke="currentColor" stroke-width="1.3" opacity="0.7" />
														{#each sp.dots as d (d.i)}
															<circle cx={d.cx} cy={d.cy} r="2.2" class={r.statuses[d.i] === 'alert' ? 'fill-critical' : r.statuses[d.i] === 'warning' ? 'fill-warning' : r.statuses[d.i] === 'normal' ? 'fill-success' : 'fill-muted-foreground'} />
														{/each}
													</svg>
												{/if}
											</td>
											<td class="px-4 py-1.5 text-center font-mono {isNotable(r.change) ? 'font-bold text-foreground' : 'text-muted-foreground'}">{r.change !== null ? `${signed(r.change)}${unitOf(r.unit)}` : '—'}</td>
										</tr>
									{/each}
								{/if}
							{/each}
						</tbody>
					</table>
				</section>
			{/if}
		</div>
	{/if}
</FullScreenView>
