<script lang="ts">
	/**
	 * Settings → Clinical → Cephalometric templates: the saved templates (built-in ones +
	 * the practice's own), with new / duplicate / import (template file or .ceph) / export /
	 * delete / default, and the full template editor in a FullScreenView. Edits autosave.
	 * Analyses keep their own copy and offer "Update to template" in the ceph tool.
	 */
	import { onDestroy, onMount } from 'svelte';
	import type { CephTemplate } from '$lib/types';
	import { cephTemplates } from '$lib/stores/cephTemplates.svelte';
	import { cloneTemplate, emptyTemplate, exportTemplateJson, importTemplateJson, templateFileName } from '$lib/services/ceph/templates';
	import { pickTextFile, saveTextFileAs } from '$lib/services/files';
	import FullScreenView from '$lib/components/ui/FullScreenView.svelte';
	import CephTemplateEditor from '$lib/components/ceph/CephTemplateEditor.svelte';
	import { Button } from '$lib/components/ui/button';
	import { i18n } from '$lib/i18n';
	import { tr } from '$lib/i18n/clinical';
	import { formatDate } from '$lib/utils';

	const t = $derived(i18n.t.cephEditor);

	let loaded = $state(false);
	onMount(async () => {
		await cephTemplates.load();
		loaded = true;
	});

	let feedback = $state<{ kind: 'success' | 'error'; text: string } | null>(null);
	let feedbackTimer: ReturnType<typeof setTimeout> | null = null;
	function say(kind: 'success' | 'error', text: string) {
		feedback = { kind, text };
		if (feedbackTimer) clearTimeout(feedbackTimer);
		feedbackTimer = setTimeout(() => (feedback = null), 4000);
	}

	// ── Editing (a working copy, autosaved) ────────────────────────────────
	let editing = $state<CephTemplate | null>(null);
	let saveTimer: ReturnType<typeof setTimeout> | null = null;
	const editingBuiltIn = $derived(!!editing && cephTemplates.isBuiltIn(editing.id));

	function edit(tpl: CephTemplate) {
		editing = cloneTemplate(tpl);
	}

	/** Back / Esc: write what's pending, then drop the working copy. (Not an $effect — saving
	 * writes the template list the effect would read, which loops.) */
	async function closeEditor() {
		await flush();
		editing = null;
	}

	function scheduleSave() {
		if (saveTimer) clearTimeout(saveTimer);
		saveTimer = setTimeout(() => void flush(), 500);
	}

	async function flush() {
		if (saveTimer) {
			clearTimeout(saveTimer);
			saveTimer = null;
		}
		if (!editing) return;
		const snapshot = $state.snapshot(editing) as CephTemplate;
		if (!snapshot.name.trim()) snapshot.name = t.scratchName;
		if (cephTemplates.isBuiltIn(snapshot.id)) await cephTemplates.saveBuiltInEdits(snapshot);
		else await cephTemplates.update(snapshot);
	}

	onDestroy(() => {
		if (feedbackTimer) clearTimeout(feedbackTimer);
		if (saveTimer) void flush();
	});

	// ── List actions ───────────────────────────────────────────────────────
	async function createEmpty() {
		const created = await cephTemplates.create(emptyTemplate(t.scratchName));
		edit(created);
	}

	async function duplicate(tpl: CephTemplate) {
		const copy = await cephTemplates.duplicate(tpl.id, t.copyName.replace('{name}', tr(tpl.name)));
		if (copy) edit(copy);
	}

	async function remove(tpl: CephTemplate) {
		if (!confirm(t.deleteTemplateConfirm.replace('{name}', tr(tpl.name)))) return;
		await cephTemplates.remove(tpl.id);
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

	async function resetBuiltIn(tpl: CephTemplate) {
		if (!confirm(t.resetConfirm)) return;
		await cephTemplates.resetBuiltIn(tpl.id);
	}

	const counts = (tpl: CephTemplate) =>
		t.counts
			.replace('{p}', String(tpl.points.filter((p) => p.type !== 'freehand').length))
			.replace('{l}', String(tpl.lines.length))
			.replace('{a}', String(tpl.angles.length))
			.replace('{d}', String(tpl.distances?.length ?? 0));

	const field = 'h-9 w-full rounded-md border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-primary/60 focus:ring-2 focus:ring-ring/30';
</script>

<section class="flex flex-col gap-4">
	<div>
		<h2 class="text-base font-semibold">{t.settingsTitle}</h2>
		<p class="text-sm text-muted-foreground">{t.settingsDescription}</p>
	</div>

	{#each cephTemplates.list.filter((x) => cephTemplates.isModified(x.id)) as tpl (tpl.id)}
		<div class="flex flex-wrap items-center gap-3 rounded-lg border border-warning/40 bg-warning-light/50 px-4 py-3">
			<div class="min-w-0 flex-1">
				<p class="text-sm font-semibold text-warning">{t.settingsModified}: {tr(tpl.name)}</p>
				<p class="text-xs text-muted-foreground">{t.settingsModifiedHint}</p>
			</div>
			<Button variant="outline" size="sm" onclick={() => resetBuiltIn(tpl)}>{t.resetDefault}</Button>
		</div>
	{/each}

	<div class="flex flex-wrap items-center gap-2">
		<Button size="sm" onclick={createEmpty}>{t.newEmpty}</Button>
		<Button variant="outline" size="sm" onclick={importOne}>{t.importTemplate}</Button>
		{#if feedback}
			<span class="text-xs {feedback.kind === 'success' ? 'text-success' : 'text-critical'}">{feedback.text}</span>
		{/if}
	</div>

	{#if loaded}
		<div class="flex flex-col gap-2">
			{#each cephTemplates.list as tpl (tpl.id)}
				{@const builtIn = cephTemplates.isBuiltIn(tpl.id)}
				<div class="rounded-lg border border-border bg-card px-4 py-3">
					<div class="min-w-0">
						<div class="flex flex-wrap items-center gap-1.5">
							<span class="text-sm font-semibold text-foreground">{tr(tpl.name)}</span>
							{#if builtIn}<span class="rounded border border-border px-1.5 py-px text-[10px] text-muted-foreground">{t.builtIn}</span>{/if}
							{#if cephTemplates.defaultId === tpl.id}<span class="rounded-full bg-primary/15 px-1.5 py-px text-[10px] font-medium text-primary">{t.isDefault}</span>{/if}
						</div>
						{#if tpl.description}<p class="mt-0.5 text-xs text-muted-foreground">{tr(tpl.description)}</p>{/if}
						<p class="mt-0.5 text-xs text-muted-foreground">
							{counts(tpl)}{tpl.createdAt && !builtIn ? ` · ${t.created.replace('{date}', formatDate(tpl.createdAt.slice(0, 10)))}` : ''}
						</p>
					</div>
					<div class="-ml-2 mt-2 flex flex-wrap items-center gap-1">
						<Button variant="ghost" size="sm" class="text-primary hover:text-primary" onclick={() => edit(tpl)}>{t.edit}</Button>
						<Button variant="ghost" size="sm" onclick={() => duplicate(tpl)}>{t.duplicate}</Button>
						{#if cephTemplates.defaultId !== tpl.id}
							<Button variant="ghost" size="sm" onclick={() => cephTemplates.setDefault(tpl.id)}>{t.makeDefault}</Button>
						{/if}
						<Button variant="ghost" size="sm" onclick={() => exportOne(tpl)}>{t.exportTemplate}</Button>
						{#if !builtIn}
							<Button variant="ghost" size="sm" class="text-critical hover:text-critical" onclick={() => remove(tpl)}>{i18n.t.actions.delete}</Button>
						{/if}
					</div>
				</div>
			{/each}
		</div>
	{/if}
</section>

{#if editing}
	<FullScreenView open={true} onClose={closeEditor} title={t.editTitle.replace('{name}', tr(editing.name))} maxWidth="max-w-[1400px]">
		<div class="flex flex-col gap-4 p-4">
			{#if !editingBuiltIn}
				<section class="grid gap-3 rounded-lg border border-border bg-card px-4 py-3 sm:grid-cols-[1fr_1.6fr]">
					<label class="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
						{t.templateName}
						<input class={field} bind:value={() => tr(editing!.name), (v) => (editing!.name = v)} oninput={scheduleSave} />
					</label>
					<label class="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
						{t.templateDescription}
						<input class={field} bind:value={() => tr(editing!.description ?? ''), (v) => (editing!.description = v)} oninput={scheduleSave} />
					</label>
				</section>
			{/if}
			<CephTemplateEditor template={editing} onChange={scheduleSave} structureLocked={editingBuiltIn} />
		</div>
	</FullScreenView>
{/if}
