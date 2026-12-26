<script lang="ts" module>
	export interface ExportRequest {
		/** File name without extension */
		name: string;
		folder: string;
		pdf: boolean;
		ceph: boolean;
	}
</script>

<script lang="ts">
	/** Export as PDF report and / or a .ceph copy: name from the pattern in Settings, any folder. */
	import { untrack } from 'svelte';
	import { Dialog, DialogContent, DialogHeader, DialogTitle } from '$lib/components/ui/dialog';
	import { Button } from '$lib/components/ui/button';
	import { baseName, exists, fileName, joinPath, safeFileName } from '$lib/services/files';
	import { defaultFileNames, prefs } from '$lib/stores/prefs.svelte';
	import { i18n } from '$lib/i18n';

	let {
		open = $bindable(false),
		patientName,
		analysisFile,
		onDisk,
		imageName,
		folder,
		includeHarmony,
		onHarmony,
		onExport,
	}: {
		open?: boolean;
		patientName: string;
		analysisFile: string;
		onDisk: boolean;
		imageName: string;
		folder: string;
		includeHarmony: boolean;
		onHarmony: (v: boolean) => void;
		onExport: (r: ExportRequest) => Promise<void>;
	} = $props();

	const t = $derived(i18n.t.export);
	let name = $state('');
	let target = $state('');
	let pdf = $state(localStorage.getItem('cephalyzer:export_pdf') !== '0');
	let ceph = $state(localStorage.getItem('cephalyzer:export_ceph') === '1');
	let working = $state(false);
	let error = $state('');

	$effect.pre(() => {
		if (!open) return;
		untrack(() => {
			name = `${safeFileName(patientName) || safeFileName(baseName(imageName))}_${safeFileName(prefs.normalTemplate) || defaultFileNames().normalTemplate}`;
			target = folder;
			error = '';
		});
	});

	async function changeFolder() {
		const [dir] = await window.desktop.openDialog({ title: t.folder, defaultPath: target, properties: ['openDirectory', 'createDirectory'] });
		if (dir) target = dir;
	}

	async function submit(e: SubmitEvent) {
		e.preventDefault();
		if (working) return;
		error = '';
		const file = safeFileName(name.replace(/\.(pdf|ceph)$/i, ''));
		if (!file) return;
		if (!pdf && !ceph) {
			error = t.pickFormat;
			return;
		}
		const targets = [...(pdf ? [`${file}.pdf`] : []), ...(ceph ? [`${file}.ceph`] : [])];
		if (ceph && joinPath(target, `${file}.ceph`).toLowerCase() === analysisFile.toLowerCase()) {
			error = t.sameFile;
			return;
		}
		const taken: string[] = [];
		for (const f of targets) if (await exists(joinPath(target, f))) taken.push(f);
		if (taken.length && !confirm(t.overwrite.replace('{files}', taken.join(', ')))) return;
		localStorage.setItem('cephalyzer:export_pdf', pdf ? '1' : '0');
		localStorage.setItem('cephalyzer:export_ceph', ceph ? '1' : '0');
		working = true;
		try {
			await onExport({ name: file, folder: target, pdf, ceph });
			open = false;
		} catch (err) {
			console.error('Export failed:', err);
			error = t.failed;
		} finally {
			working = false;
		}
	}

	const field = 'h-9 w-full rounded-md border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-primary/60 focus:ring-2 focus:ring-ring/30';
</script>

<Dialog bind:open>
	<DialogContent class="ceph-glass max-w-[480px] sm:max-w-[480px]">
		<DialogHeader>
			<DialogTitle>{t.title}</DialogTitle>
		</DialogHeader>
		<form class="flex min-w-0 flex-col gap-4" onsubmit={submit}>
			<label class="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
				{t.fileName}
				<input class={field} bind:value={name} required />
			</label>
			<div class="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
				{t.folder}
				<div class="flex items-center gap-2">
					<span class="min-w-0 flex-1 truncate rounded-md border border-border bg-muted/40 px-3 py-2 text-sm font-normal text-foreground" title={target}>{target}</span>
					<Button type="button" variant="outline" size="sm" onclick={changeFolder}>{t.change}</Button>
				</div>
			</div>
			<fieldset class="flex flex-col gap-2 text-sm">
				<legend class="mb-1 text-xs font-medium text-muted-foreground">{t.formats}</legend>
				<label class="flex items-start gap-2">
					<input type="checkbox" bind:checked={pdf} class="mt-1 accent-primary" />
					<span>{t.pdf}<span class="block text-xs text-muted-foreground">{t.pdfHint}</span></span>
				</label>
				<label class="ml-6 flex items-start gap-2 {pdf ? '' : 'opacity-50'}">
					<input type="checkbox" checked={includeHarmony} disabled={!pdf} onchange={(e) => onHarmony(e.currentTarget.checked)} class="mt-1 accent-primary" />
					<span>{t.harmony}<span class="block text-xs text-muted-foreground">{t.harmonyHint}</span></span>
				</label>
				<label class="flex items-start gap-2">
					<input type="checkbox" bind:checked={ceph} class="mt-1 accent-primary" />
					<span>{t.ceph}<span class="block text-xs text-muted-foreground">{onDisk ? t.cephHint.replace('{file}', fileName(analysisFile)) : t.cephHintUnsaved}</span></span>
				</label>
			</fieldset>
			{#if error}<p class="text-xs text-destructive">{error}</p>{/if}
			<div class="flex justify-end gap-2">
				<Button type="button" variant="ghost" onclick={() => (open = false)}>{i18n.t.actions.cancel}</Button>
				<Button type="submit" disabled={working}>{working ? t.working : t.button}</Button>
			</div>
		</form>
	</DialogContent>
</Dialog>
