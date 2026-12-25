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
	import { prefs } from '$lib/stores/prefs.svelte';
	import { baseName, dirOf, fileName as nameOf, joinPath, safeFileName } from '$lib/services/files';
	import { formatDate, toLocalISODate } from '$lib/utils';
	import { i18n } from '$lib/i18n';
	import { compareSource, readForComparison, samePatientInFolder, type ComparedAnalysis } from '$lib/standalone/store';
	import {
		COMPARE_COLORS,
		NOTABLE_CHANGE,
		alignmentUsed,
		compareResults,
		renderComparisonToDataUrl,
		resultsOf,
		scaleMode,
		toRenderFile,
		trendTable,
		type CompareSource,
		type ComparisonAlignment,
		type ComparisonRenderLayer,
	} from '$lib/services/ceph/comparison';
	import { IMAGE_H, IMAGE_W, generateComparisonPdf } from '$lib/services/ceph/comparison-pdf';
	import FullScreenView from '$lib/components/ui/FullScreenView.svelte';
	import CephCompareCanvas from '$lib/components/ceph/CephCompareCanvas.svelte';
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
	let alignment = $state<ComparisonAlignment>('NL');
	let zoom = $state(100);
	let generating = $state(false);
	let feedback = $state<{ kind: 'success' | 'error'; text: string; pdf?: string } | null>(null);

	const FILE_OPTION = '__file__';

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

	async function setSide(i: number, key: string) {
		feedback = null;
		if (key === FILE_OPTION) {
			const [first] = await pickFiles();
			if (first) sources[i] = compareSource(first);
			return;
		}
		const x = analyses.find((a) => String(a.entry.id) === key);
		sources[i] = x ? compareSource(x) : null;
	}

	function swap() {
		sources = [sources[1], sources[0]];
		visible = [visible[1], visible[0]];
	}

	const labelOf = (s: CompareSource) => (s.date ? `${formatDate(s.date)} · ${s.fileName}` : s.fileName);
	const optionLabel = (x: ComparedAnalysis) => `${formatDate(x.entry.entry_date)} · ${nameOf(x.data.file)}`;

	const renderFiles = $derived(sources.map((s) => (s ? toRenderFile(s) : null)));
	const layers = $derived<ComparisonRenderLayer[]>(
		renderFiles.flatMap((f, i) => (f ? [{ file: f, color: COMPARE_COLORS[i], visible: visible[i] }] : [])),
	);
	const labels = $derived(sources.flatMap((s) => (s ? [labelOf(s)] : [])));
	const both = $derived(!!sources[0] && !!sources[1]);
	const rows = $derived(both ? compareResults(resultsOf(sources[0]!), resultsOf(sources[1]!)) : []);

	const legend = $derived.by(() => {
		const files = renderFiles.filter((f): f is NonNullable<typeof f> => !!f);
		if (files.length < 2) return [];
		const used = alignmentUsed(files, alignment);
		const align = alignment === 'S' ? t.legendS : used === 'NL' ? t.legendNL : used === 'SN' ? t.legendSN : t.legendNoLine;
		const sm = scaleMode(files);
		return [align, sm === 'mm' ? t.scaleMm : sm === 'sn' ? t.scaleSn : t.scaleOwn];
	});

	const GROUPS: CephMeasurementGroup[] = ['skeletal', 'dental', 'soft_tissue', 'custom'];
	const STATUS_ICON: Record<string, string> = { normal: '●', warning: '▲', alert: '⬥', none: '○' };
	const statusTone = (s: CephMeasurementStatus | null) =>
		s === 'normal' ? 'text-success' : s === 'warning' ? 'text-warning' : s === 'alert' ? 'text-critical' : 'text-muted-foreground';
	const fmt = (v: number) => (Math.round(v * 10) / 10).toString();
	const signed = (v: number) => `${v > 0 ? '+' : ''}${fmt(v)}`;
	const unitOf = unitSuffix;

	const summary = $derived(
		(['normal', 'warning', 'alert'] as const).map((s) => {
			const a = rows.filter((r) => r.statusA === s).length;
			const b = rows.filter((r) => r.statusB === s).length;
			return { s, a, b, change: b - a, good: b === a ? null : s === 'normal' ? b > a : b < a };
		}),
	);

	// ── PDF ────────────────────────────────────────────────────────────────
	async function generatePdf() {
		if (!both || generating) return;
		const [a, b] = sources as [CompareSource, CompareSource];
		const name = `${safeFileName(patientName || baseName(b.fileName))}_${safeFileName(prefs.comparisonTemplate) || 'cephalometric-comparison'}.pdf`;
		const path = await window.desktop.saveDialog({ title: t.generatePdf, defaultPath: joinPath(dirOf(b.file ?? a.file ?? ''), name), filters: [{ name: 'PDF', extensions: ['pdf'] }] });
		if (!path) return;
		generating = true;
		feedback = null;
		try {
			// Rendered at 10 px/mm of the printed size (classic used the same 160 × 95 mm frame)
			const image = renderComparisonToDataUrl(
				layers.filter((l) => l.visible),
				IMAGE_W * 10,
				IMAGE_H * 10,
				alignment,
			);
			const base64 = generateComparisonPdf({
				patientName,
				dateStr: formatDate(toLocalISODate()),
				labels: [labelOf(a), labelOf(b)],
				legend,
				image,
				rows,
			});
			await window.desktop.writeBase64(path, base64);
			feedback = { kind: 'success', text: t.generated.replace('{file}', nameOf(path)), pdf: path };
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
	const card = 'rounded-lg border border-border bg-card';
</script>

<FullScreenView open={true} title="{t.title}{patientName ? ` — ${patientName}` : ''}" {onClose}>
	{#snippet actions()}
		<div class="flex overflow-hidden rounded-md border border-border" role="tablist">
			<button type="button" role="tab" aria-selected={mode === 'two'} class="{segBtn} {mode === 'two' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted'}" onclick={() => (mode = 'two')}>{t.modeTwo}</button>
			<button type="button" role="tab" aria-selected={mode === 'trend'} class="{segBtn} border-l border-border {mode === 'trend' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted'}" onclick={() => (mode = 'trend')}>{t.modeTrend}</button>
		</div>
		<Button variant="outline" size="sm" onclick={pickFiles}>{ta.addFiles}</Button>
		{#if mode === 'two'}
			<Button variant="outline" size="sm" onclick={swap} disabled={!both}>⇄ {t.swap}</Button>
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
		<div class="mx-auto flex max-w-[1400px] flex-col gap-4 p-4">
			{#if patientNames.length > 1}
				<p class="rounded-md border border-warning/40 bg-warning-light/50 px-3 py-2 text-xs text-warning">{ta.differentPatients.replace('{names}', patientNames.join(' · '))}</p>
			{/if}
			<div class="grid items-start gap-4 lg:grid-cols-[1fr_300px]">
				<div class="h-[58vh] min-h-[340px]">
					<CephCompareCanvas {layers} {alignment} bind:zoom {labels} {legend} />
				</div>
				<aside class="flex flex-col gap-3">
					<section class="{card} p-3">
						<h3 class="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t.tracings}</h3>
						{#each [0, 1] as i (i)}
							<div class="mb-2.5 last:mb-0">
								<div class="mb-1 flex items-center gap-2">
									<span class="h-1 w-4 rounded" style="background: {COMPARE_COLORS[i]};"></span>
									<span class="text-xs font-medium text-foreground">{i === 0 ? t.first : t.second}</span>
									<label class="ml-auto flex items-center gap-1 text-[11px] text-muted-foreground">
										<input type="checkbox" bind:checked={visible[i]} class="accent-primary" disabled={!sources[i]} />
										{i18n.t.cephEditor.show}
									</label>
								</div>
								<select
									class="h-8 w-full rounded-md border border-border bg-background px-2 text-xs text-foreground outline-none focus:border-primary/60"
									aria-label={i === 0 ? t.first : t.second}
									value={sources[i]?.key ?? ''}
									onchange={(e) => {
										const el = e.currentTarget as HTMLSelectElement;
										const picked = el.value;
										// The list keeps showing what is compared until a file was chosen
										if (picked === FILE_OPTION) el.value = sources[i]?.key ?? '';
										void setSide(i, picked);
									}}
								>
									<option value="">{t.choose}</option>
									{#each analyses as x (x.entry.id)}
										<option value={String(x.entry.id)}>{optionLabel(x)}</option>
									{/each}
									<option value={FILE_OPTION}>{t.fromFile}</option>
								</select>
							</div>
						{/each}
						{#if analyses.length < 2}
							<p class="mt-2 text-[11px] text-muted-foreground">{t.onlyOne}</p>
						{/if}
					</section>
					<section class="{card} p-3">
						<h3 class="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t.superimposition}</h3>
						<p class="mb-2 text-[11px] text-muted-foreground">{t.superimpositionHint}</p>
						{#each [{ k: 'NL', label: t.alignNL }, { k: 'SN', label: t.alignSN }, { k: 'S', label: t.alignS }] as const as o (o.k)}
							<label class="flex cursor-pointer items-center gap-2 py-1 text-xs text-foreground">
								<input type="radio" name="ceph-align" value={o.k} bind:group={alignment} class="accent-primary" />
								{o.label}
							</label>
						{/each}
					</section>
					<section class="{card} p-3">
						<div class="mb-1 flex items-center justify-between text-xs">
							<span class="font-semibold uppercase tracking-wide text-muted-foreground">{t.zoom}</span>
							<span class="tabular-nums text-foreground">{zoom}%</span>
						</div>
						<input type="range" min="25" max="300" step="5" bind:value={zoom} class="w-full accent-primary" aria-label={t.zoom} />
						<div class="flex justify-between text-[10px] text-muted-foreground"><span>25%</span><span>300%</span></div>
					</section>
					{#if feedback}
						<p class="text-xs {feedback.kind === 'success' ? 'text-success' : 'text-critical'}">
							{feedback.text}
							{#if feedback.pdf}
								{@const pdf = feedback.pdf}
								<button type="button" class="ml-1 font-medium text-primary hover:underline" onclick={() => window.desktop.openPath(pdf)}>{i18n.t.export.openPdf}</button>
							{/if}
						</p>
					{/if}
				</aside>
			</div>

			<!-- Measurements side by side (classic's comparison table) -->
			<section class={card}>
				<div class="border-b border-border px-4 py-3">
					<h2 class="text-sm font-semibold text-foreground">{t.measurements}</h2>
					<p class="text-xs text-muted-foreground">{both ? t.measurementsHint : t.needTwo}</p>
				</div>
				{#if both && !rows.length}
					<p class="px-4 py-6 text-center text-sm text-muted-foreground">{t.noMeasurements}</p>
				{:else if both}
					<div class="overflow-x-auto">
						<table class="w-full text-xs">
							<thead>
								<tr class="border-b border-border text-left text-muted-foreground">
									<th class="px-4 py-2 font-medium">{t.colMeasurement}</th>
									<th class="px-2 py-2 text-center font-medium">{t.colNorm}</th>
									<th class="px-2 py-2 text-center font-medium"><span class="mr-1 inline-block h-1 w-3 rounded align-middle" style="background: {COMPARE_COLORS[0]};"></span>{labels[0]}</th>
									<th class="px-2 py-2 text-center font-medium">{t.colVsNorm}</th>
									<th class="px-2 py-2 text-center font-medium"><span class="mr-1 inline-block h-1 w-3 rounded align-middle" style="background: {COMPARE_COLORS[1]};"></span>{labels[1]}</th>
									<th class="px-2 py-2 text-center font-medium">{t.colVsNorm}</th>
									<th class="px-4 py-2 text-center font-medium">{t.colChange}</th>
								</tr>
							</thead>
							<tbody>
								{#each GROUPS as g (g)}
									{@const groupRows = rows.filter((r) => r.group === g)}
									{#if groupRows.length}
										<tr><td colspan="7" class="bg-muted/30 px-4 py-1 text-[10px] font-semibold uppercase tracking-wide text-primary">{tc.groups[g]}</td></tr>
										{#each groupRows as r (r.key)}
											<tr class="border-b border-border/50 last:border-b-0 hover:bg-muted/30">
												<td class="px-4 py-1.5 text-foreground">{r.label}</td>
												<td class="px-2 py-1.5 text-center font-mono text-muted-foreground">{r.norm !== null ? `${fmt(r.norm)}${unitOf(r.unit)} ± ${fmt(r.sd ?? 0)}` : '—'}</td>
												{#each [[r.a, r.statusA], [r.b, r.statusB]] as const as [v, s], k (k)}
													<td class="px-2 py-1.5 text-center font-mono {statusTone(s)}">
														{#if v !== null}<span class="mr-1">{STATUS_ICON[s ?? 'none']}</span>{fmt(v)}{unitOf(r.unit)}{:else}—{/if}
													</td>
													<td class="px-2 py-1.5 text-center font-mono {statusTone(s)}">{v !== null && r.norm !== null ? `${signed(v - r.norm)}${unitOf(r.unit)}` : '—'}</td>
												{/each}
												<td class="px-4 py-1.5 text-center font-mono {r.diff !== null && Math.abs(r.diff) > NOTABLE_CHANGE ? 'font-semibold text-warning' : 'text-foreground'}">{r.diff !== null ? `${signed(r.diff)}${unitOf(r.unit)}` : '—'}</td>
											</tr>
										{/each}
									{/if}
								{/each}
							</tbody>
						</table>
					</div>
					<div class="flex flex-wrap items-start gap-4 border-t border-border px-4 py-3">
						<div class="flex flex-wrap gap-x-4 gap-y-1 text-[11px]">
							{#each ['normal', 'warning', 'alert', 'none'] as const as s (s)}
								<span class="flex items-center gap-1 {statusTone(s === 'none' ? null : s)}">{STATUS_ICON[s]} <span class="text-muted-foreground">{t.statusLegend[s]}</span></span>
							{/each}
						</div>
						<div class="ml-auto">
							<div class="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{t.summary}</div>
							<div class="flex gap-2">
								{#each summary as c (c.s)}
									<div class="rounded-md bg-muted/50 px-2.5 py-1.5 text-[11px]">
										<div class="font-medium {statusTone(c.s)}">{STATUS_ICON[c.s]} {t.statusLegend[c.s]}</div>
										<div class="tabular-nums text-muted-foreground">1: {c.a} · 2: {c.b} · <span class={c.good === true ? 'text-success' : c.good === false ? 'text-critical' : ''}>{c.change > 0 ? '+' : ''}{c.change}</span></div>
									</div>
								{/each}
							</div>
						</div>
					</div>
				{/if}
			</section>
		</div>
	{:else}
		<!-- Measurements over time -->
		<div class="mx-auto flex max-w-[1400px] flex-col gap-3 p-4">
			<div>
				<h2 class="text-sm font-semibold text-foreground">{t.trendTitle}</h2>
				<p class="text-xs text-muted-foreground">{analyses.length < 2 ? t.trendNeedTwo : t.trendHint}</p>
			</div>
			{#if trend.columns.length}
				<section class="{card} overflow-x-auto">
					<table class="w-full text-xs">
						<thead>
							<tr class="border-b border-border text-left align-bottom text-muted-foreground">
								<th class="sticky left-0 z-10 bg-card px-4 py-2 font-medium">{t.colMeasurement}</th>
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
											<td class="sticky left-0 bg-card px-4 py-1.5 text-foreground">{r.label}</td>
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
											<td class="px-4 py-1.5 text-center font-mono {r.change !== null && Math.abs(r.change) > NOTABLE_CHANGE ? 'font-semibold text-warning' : 'text-foreground'}">{r.change !== null ? `${signed(r.change)}${unitOf(r.unit)}` : '—'}</td>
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
