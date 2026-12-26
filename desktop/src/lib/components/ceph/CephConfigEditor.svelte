<script lang="ts">
	/**
	 * The ceph tool's template editor (classic Cephalyzer's Template Editor page): edits the
	 * open analysis' own configuration live, and manages saved templates around it — save
	 * the current configuration as a template, load / export / delete / import templates,
	 * start from scratch, reset norms and texts to the defaults, update to the template.
	 * A panel from the right over the tool, so the X-ray stays in sight while its points and lines change.
	 *
	 * Esc closes it (a capture listener consumes the key so the ceph tool's FullScreenView
	 * and shortcuts underneath don't also react); so does a click beside it.
	 */
	import { baseTemplate } from '$lib/services/ceph/builtin-templates';
	import { onDestroy } from 'svelte';
	import type { CephAnalysisChartData, CephTemplate } from '$lib/types';
	import type { XY } from '$lib/services/ceph/geometry';
	import type { CephScale } from '$lib/services/ceph/analysis';
	import { cephTemplates } from '$lib/stores/cephTemplates.svelte';
	import {
		cloneTemplate,
		exportTemplateJson,
		importTemplateJson,
		modifiedDefaults,
		newTemplateId,
		resetToDefaults,
		sameContent,
		templateFileName,
	} from '$lib/services/ceph/templates';
	import { pickTextFile, saveTextFileAs } from '$lib/services/files';
	import { fly } from 'svelte/transition';
	import './glass.css';
	import CephToolIcon from './CephToolIcon.svelte';
	import CephTemplateEditor from './CephTemplateEditor.svelte';
	import { Button } from '$lib/components/ui/button';
	import { i18n } from '$lib/i18n';
	import { tr } from '$lib/i18n/clinical';
	import { formatDate } from '$lib/utils';

	let {
		open = $bindable(false),
		data,
		placed,
		points,
		scale,
		onChange,
		onApplyTemplate,
		onStartFromScratch,
		onPlace,
		onPointRenamed,
		onPointsDeleted,
	}: {
		open?: boolean;
		data: CephAnalysisChartData;
		placed: Set<string>;
		points: Map<string, XY>;
		scale: CephScale | null;
		onChange: () => void;
		/** Replace the analysis' configuration with a saved template (landmarks kept). */
		onApplyTemplate: (id: string) => void;
		onStartFromScratch: () => void;
		onPlace: (name: string) => void;
		onPointRenamed: (from: string, to: string) => void;
		onPointsDeleted: (names: string[]) => void;
	} = $props();

	const t = $derived(i18n.t.cephEditor);
	const current = $derived(data.templateId ? cephTemplates.byId(data.templateId) : null);
	const matches = $derived(!!current && sameContent(current, data.definition));
	const modified = $derived(modifiedDefaults(data.definition));

	let saveFormOpen = $state(false);
	let saveName = $state('');
	let saveDescription = $state('');
	let feedback = $state<{ kind: 'success' | 'error'; text: string } | null>(null);
	let feedbackTimer: ReturnType<typeof setTimeout> | null = null;

	function say(kind: 'success' | 'error', text: string) {
		feedback = { kind, text };
		if (feedbackTimer) clearTimeout(feedbackTimer);
		feedbackTimer = setTimeout(() => (feedback = null), 4000);
	}
	onDestroy(() => {
		if (feedbackTimer) clearTimeout(feedbackTimer);
	});

	async function saveAsTemplate() {
		const name = saveName.trim();
		if (!name) return;
		const created = await cephTemplates.create({
			...cloneTemplate(data.definition),
			basedOn: baseTemplate(data.definition).id,
			id: newTemplateId(),
			name,
			description: saveDescription.trim(),
			createdAt: new Date().toISOString(),
		});
		data.templateId = created.id;
		data.templateName = created.name;
		await cephTemplates.setDefault(created.id);
		onChange();
		saveFormOpen = false;
		saveName = saveDescription = '';
		say('success', t.savedAs.replace('{name}', name));
	}

	function focusOnMount(el: HTMLElement) {
		queueMicrotask(() => el.focus());
	}

	function load(tpl: CephTemplate) {
		if (!confirm(t.loadConfirm.replace('{name}', tr(tpl.name)))) return;
		onApplyTemplate(tpl.id);
	}

	function updateToTemplate() {
		if (!current || !confirm(t.updateConfirm.replace('{name}', tr(current.name)))) return;
		onApplyTemplate(current.id);
	}

	async function exportOne(tpl: CephTemplate) {
		try {
			if (await saveTextFileAs(templateFileName(tpl), exportTemplateJson(tpl), { name: 'JSON', extensions: ['json'] }))
				say('success', t.exported.replace('{name}', tr(tpl.name)));
		} catch (e) {
			console.error('Template export failed:', e);
		}
	}

	async function importOne() {
		try {
			const file = await pickTextFile({ name: t.importFilter, extensions: ['json', 'ceph'] });
			if (!file) return;
			const base = file.path.split(/[\\/]/).pop()?.replace(/\.[^.]+$/, '') || t.importedName;
			const tpl = importTemplateJson(file.text, base);
			if (!tpl) return say('error', t.importFailed);
			await cephTemplates.create(tpl);
			say('success', t.imported.replace('{name}', tr(tpl.name)));
		} catch (e) {
			console.error('Template import failed:', e);
			say('error', t.importFailed);
		}
	}

	async function remove(tpl: CephTemplate) {
		if (!confirm(t.deleteTemplateConfirm.replace('{name}', tr(tpl.name)))) return;
		await cephTemplates.remove(tpl.id);
	}

	function startFromScratch() {
		if (!confirm(t.startScratchConfirm)) return;
		onStartFromScratch();
	}

	function resetDefaults() {
		if (!confirm(t.resetConfirm)) return;
		resetToDefaults(data.definition);
		onChange();
	}

	const counts = (tpl: CephTemplate) =>
		t.counts
			.replace('{p}', String(tpl.points.filter((p) => p.type !== 'freehand').length))
			.replace('{l}', String(tpl.lines.length))
			.replace('{a}', String(tpl.angles.length))
			.replace('{d}', String(tpl.distances?.length ?? 0));

	// Esc: blur a field first, else close — consumed so the tool underneath doesn't react
	$effect(() => {
		if (!open) return;
		const onKey = (e: KeyboardEvent) => {
			if (e.key !== 'Escape' || e.defaultPrevented) return;
			if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
			e.preventDefault();
			const el = e.target as HTMLElement | null;
			if (el && /^(input|textarea|select)$/i.test(el.tagName)) {
				el.blur();
				return;
			}
			open = false;
		};
		document.addEventListener('keydown', onKey, true);
		return () => document.removeEventListener('keydown', onKey, true);
	});
</script>

<button type="button" class="fixed inset-0 z-[45] cursor-default bg-black/25" tabindex="-1" aria-hidden="true" onclick={() => (open = false)}></button>
<div
	class="ceph-glass ceph-tone-editor solid fixed inset-y-2.5 right-2.5 z-[46] flex w-[clamp(min(780px,100vw-48px),62vw,1080px)] flex-col overflow-hidden"
	role="region"
	aria-label={t.openEditor}
	transition:fly={{ x: 420, duration: 220 }}
>
	<header class="panel-bar flex h-[52px] shrink-0 items-center gap-2.5 border-b px-4">
		<CephToolIcon tool="editor" />
		<h2 class="min-w-0 flex-1 truncate text-sm font-semibold">{t.analysisTitle.replace('{name}', tr(data.templateName) || t.scratchName)}</h2>
		<button type="button" class="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground" title="{i18n.t.actions.close} (Esc)" aria-label={i18n.t.actions.close} onclick={() => (open = false)}>
			<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" class="h-4 w-4"><path d="M18 6 6 18M6 6l12 12" /></svg>
		</button>
	</header>
	<div class="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
		<!-- Templates band (classic: full-width section above the managers) -->
		<section class="@container shrink-0 rounded-2xl border border-border bg-card/60">
			<div class="flex flex-wrap items-center gap-2 border-b border-border px-4 py-3">
				<div class="min-w-0 flex-1">
					<div class="flex flex-wrap items-center gap-2">
						<span class="text-sm font-semibold text-foreground">{t.basedOn.replace('{name}', tr(data.templateName) || t.scratchName)}</span>
						{#if !matches}
							<span class="rounded-full border border-warning/50 bg-warning-light px-2 py-px text-[11px] font-medium text-warning">{t.unsaved}</span>
						{/if}
					</div>
					<p class="mt-0.5 text-xs text-muted-foreground">
						{#if matches && current}
							{t.matches.replace('{name}', tr(current.name))}
						{:else if current}
							{t.differs.replace('{name}', tr(current.name))}
						{:else if data.templateId}
							{t.templateGone.replace('{name}', tr(data.templateName))}
						{:else}
							{t.notSaved}
						{/if}
						{t.analysisHint}
					</p>
				</div>
				{#if current && !matches}
					<Button variant="outline" size="sm" onclick={updateToTemplate}>{t.updateToTemplate}</Button>
				{/if}
				{#if !matches}
					<Button size="sm" onclick={() => (saveFormOpen = !saveFormOpen)} aria-expanded={saveFormOpen}>{t.saveAsTemplate}</Button>
				{/if}
			</div>

			{#if saveFormOpen && !matches}
				<form
					class="grid gap-2 border-b border-border bg-muted/20 px-4 py-3 @min-[640px]:grid-cols-[1fr_1.4fr_auto] @min-[640px]:items-end"
					onsubmit={(e) => {
						e.preventDefault();
						void saveAsTemplate();
					}}
				>
					<label class="flex flex-col gap-1 text-[11px] font-medium text-muted-foreground">
						{t.templateName}
						<input class="h-8 rounded-md border border-border bg-background px-2 text-sm text-foreground outline-none focus:border-primary/60" bind:value={saveName} use:focusOnMount />
					</label>
					<label class="flex flex-col gap-1 text-[11px] font-medium text-muted-foreground">
						{t.templateDescription}
						<input class="h-8 rounded-md border border-border bg-background px-2 text-sm text-foreground outline-none focus:border-primary/60" bind:value={saveDescription} />
					</label>
					<div class="flex gap-1.5">
						<Button type="button" variant="outline" size="sm" onclick={() => (saveFormOpen = false)}>{i18n.t.actions.cancel}</Button>
						<Button type="submit" size="sm" disabled={!saveName.trim()}>{i18n.t.actions.save}</Button>
					</div>
				</form>
			{/if}

			{#if modified.length}
				<div class="flex flex-wrap items-center gap-2 border-b border-border bg-warning-light/40 px-4 py-2">
					<span class="text-xs font-semibold text-warning">{t.settingsModified}</span>
					<span class="flex-1 text-xs text-muted-foreground">{t.settingsModifiedHint} ({modified.length === 1 ? t.modifiedOne : t.modifiedMany.replace('{n}', String(modified.length))})</span>
					<Button variant="outline" size="sm" onclick={resetDefaults}>{t.resetDefault}</Button>
				</div>
			{/if}

			<div class="px-4 py-3">
				<div class="mb-2 flex flex-wrap items-center gap-2">
					<span class="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t.savedTemplates} ({cephTemplates.list.length})</span>
					<span class="flex-1"></span>
					<Button variant="outline" size="sm" onclick={importOne}>{t.importTemplate}</Button>
					<Button variant="outline" size="sm" onclick={startFromScratch} title={t.startScratchHint}>{t.startScratch}</Button>
					<a href="/settings?section=cephTemplates" class="text-xs text-primary hover:underline">{t.manage}</a>
				</div>
				{#if feedback}
					<p class="mb-2 text-xs {feedback.kind === 'success' ? 'text-success' : 'text-critical'}">{feedback.text}</p>
				{/if}
				<div class="grid gap-1.5 @min-[560px]:grid-cols-2 @min-[960px]:grid-cols-3">
					{#each cephTemplates.list as tpl (tpl.id)}
						{@const active = matches && current?.id === tpl.id}
						<div class="flex items-start gap-2 rounded-md border px-3 py-2 {active ? 'border-primary/60 bg-primary/5' : 'border-border'}">
							<div class="min-w-0 flex-1">
								<div class="flex flex-wrap items-center gap-1.5">
									<span class="truncate text-sm font-medium text-foreground">{tr(tpl.name)}</span>
									{#if active}<span class="rounded-full bg-primary/15 px-1.5 py-px text-[10px] font-medium text-primary">{t.active}</span>{/if}
									{#if cephTemplates.isBuiltIn(tpl.id)}<span class="rounded border border-border px-1.5 py-px text-[10px] text-muted-foreground">{t.builtIn}</span>{/if}
									{#if cephTemplates.defaultId === tpl.id}<span class="rounded border border-border px-1.5 py-px text-[10px] text-muted-foreground">{t.isDefault}</span>{/if}
								</div>
								{#if tpl.description}<p class="mt-0.5 line-clamp-2 text-[11px] text-muted-foreground">{tr(tpl.description)}</p>{/if}
								<p class="mt-0.5 text-[11px] text-muted-foreground">
									{counts(tpl)}{tpl.createdAt && !cephTemplates.isBuiltIn(tpl.id) ? ` · ${t.created.replace('{date}', formatDate(tpl.createdAt.slice(0, 10)))}` : ''}
								</p>
							</div>
							<div class="flex shrink-0 flex-col items-end gap-1">
								<button type="button" class="rounded px-1.5 py-0.5 text-[11px] font-medium text-primary hover:bg-primary/10 disabled:opacity-40" disabled={active} onclick={() => load(tpl)}>{t.load}</button>
								<button type="button" class="rounded px-1.5 py-0.5 text-[11px] text-muted-foreground hover:bg-muted hover:text-foreground" onclick={() => exportOne(tpl)}>{t.exportTemplate}</button>
								{#if !cephTemplates.isBuiltIn(tpl.id)}
									<button type="button" class="rounded px-1.5 py-0.5 text-[11px] text-muted-foreground hover:bg-critical-light hover:text-critical" onclick={() => remove(tpl)}>{i18n.t.actions.delete}</button>
								{/if}
							</div>
						</div>
					{/each}
				</div>
			</div>
		</section>

		<CephTemplateEditor
			template={data.definition}
			{onChange}
			{placed}
			{points}
			{scale}
			onPlace={(name) => {
				open = false;
				onPlace(name);
			}}
			{onPointRenamed}
			{onPointsDeleted}
		/>
	</div>
</div>
