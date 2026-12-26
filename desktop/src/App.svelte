<script lang="ts">
	/** One window: start screen → tool / comparison, Settings over either. Owns opening files. */
	import { onMount } from 'svelte';
	import Home from './views/Home.svelte';
	import CephTool from './views/CephTool.svelte';
	import Compare from './views/Compare.svelte';
	import Settings from './views/Settings.svelte';
	import PatientDialog from './views/PatientDialog.svelte';
	import { cephTemplates } from '$lib/stores/cephTemplates.svelte';
	import { prefs } from '$lib/stores/prefs.svelte';
	import { dirOf, fileName } from '$lib/services/files';
	import { IMAGE_EXTENSIONS, OpenError, openAnalysis, type OpenedAnalysis } from '$lib/standalone/store';
	import { i18n } from '$lib/i18n';

	const t = $derived(i18n.t.app);

	let opened = $state.raw<OpenedAnalysis | null>(null);
	/** Files of the comparison; null = not open */
	let comparing = $state.raw<string[] | null>(null);
	let settingsOpen = $state(false);
	let tool = $state<CephTool>();
	/** A new X-ray waiting for its patient dialog */
	let asking = $state.raw<OpenedAnalysis | null>(null);
	let askOpen = $state(false);
	let busy = $state(false);
	let error = $state('');
	let dragging = $state(false);
	let errorTimer: ReturnType<typeof setTimeout> | undefined;

	function fail(text: string) {
		error = text;
		clearTimeout(errorTimer);
		errorTimer = setTimeout(() => (error = ''), 8000);
	}

	/** Saves the open analysis; false = it could not be saved, so stay with it. */
	async function settle(): Promise<boolean> {
		if (!tool || (await tool.flush())) return true;
		fail(`${i18n.t.ceph.saveFailed}. ${i18n.t.tool.saveFailedHint}`);
		return false;
	}

	async function open(path: string) {
		if (busy || askOpen) return;
		error = '';
		busy = true;
		try {
			if (!(await settle())) return;
			await cephTemplates.load();
			const next = await openAnalysis(path, cephTemplates.default);
			prefs.folder = dirOf(path);
			if (next.onDisk) show(next);
			else {
				asking = next;
				askOpen = true;
			}
		} catch (e) {
			console.error('Opening failed:', e);
			fail(e instanceof OpenError ? e.message : t.openFailed.replace('{file}', fileName(path)));
		} finally {
			busy = false;
		}
	}

	function show(next: OpenedAnalysis) {
		opened = next;
		comparing = null;
		settingsOpen = false;
		asking = null;
	}

	async function command(name: string) {
		// A dialog is in front: it is answered first
		if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
		if (name === 'open-image' || name === 'open-ceph') {
			const image = { name: t.imageFilter, extensions: IMAGE_EXTENSIONS };
			const ceph = { name: t.cephFilter, extensions: ['ceph'] };
			const [path] = await window.desktop.openDialog({
				defaultPath: prefs.dialogFolder,
				filters: [name === 'open-image' ? image : ceph],
				properties: ['openFile'],
			});
			if (path) await open(path);
		} else if (name === 'open-folder') {
			const [dir] = await window.desktop.openDialog({ defaultPath: prefs.dialogFolder, properties: ['openDirectory', 'createDirectory'] });
			if (!dir || !(await settle())) return;
			prefs.folder = dir;
			opened = comparing = null;
			settingsOpen = false;
		} else if (name === 'compare') {
			if (!(await settle())) return;
			const cur = tool?.current();
			settingsOpen = false;
			comparing = cur?.onDisk ? [cur.file] : [];
		} else if (name === 'settings') settingsOpen = true;
		else if (!comparing && !settingsOpen) tool?.command(name);
	}

	onMount(() => {
		const off = [
			window.desktop.onOpenFile((p) => void open(p)),
			window.desktop.onMenu((c) => void command(c)),
			window.desktop.onFlush(async () => window.desktop.flushed(tool ? await tool.flush() : true)),
		];
		void window.desktop.ready().then((p) => {
			if (p) void open(p);
		});

		// The shared template editor links to DentVault's Settings page — here that is our Settings
		const onLink = (e: MouseEvent) => {
			const a = (e.target as HTMLElement | null)?.closest?.('a[href^="/settings"]');
			if (!a) return;
			e.preventDefault();
			settingsOpen = true;
		};
		document.addEventListener('click', onLink);
		return () => {
			off.forEach((f) => f());
			document.removeEventListener('click', onLink);
		};
	});

	const hasFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files');
</script>

<svelte:window
	ondragover={(e) => {
		if (!hasFiles(e)) return;
		e.preventDefault();
		dragging = true;
	}}
	ondragleave={(e) => {
		if (!e.relatedTarget) dragging = false;
	}}
	ondrop={(e) => {
		dragging = false;
		const file = e.dataTransfer?.files[0];
		if (!file) return;
		e.preventDefault();
		void open(window.desktop.pathOfDrop(file));
	}}
/>

{#if opened}
	<!-- Kept alive under the comparison and Settings, so a look at them loses nothing -->
	{#key opened}
		<CephTool bind:this={tool} {opened} active={!comparing && !settingsOpen} onClose={() => (opened = null)} onCompare={() => command('compare')} />
	{/key}
{:else if !comparing}
	<div class="h-full" inert={settingsOpen}>
		<Home onOpen={open} onCommand={command} />
	</div>
{/if}

{#if comparing}
	{#key comparing}
		<Compare files={comparing} onClose={() => (comparing = null)} onOpen={open} />
	{/key}
{/if}

{#if settingsOpen}
	<Settings onClose={() => (settingsOpen = false)} />
{/if}

{#if asking}
	<PatientDialog bind:open={askOpen} name="" date={asking.date} isNew onSave={(name, date) => asking && show({ ...asking, patientName: name, date })} onCancel={() => (asking = null)} />
{/if}

{#if busy}
	<div class="fixed inset-0 z-[80] flex items-center justify-center bg-black/40 text-sm text-white" role="status">{i18n.t.common.loading}</div>
{/if}
{#if dragging}
	<div class="pointer-events-none fixed inset-3 z-[90] flex items-center justify-center rounded-xl border-2 border-dashed border-primary bg-primary/15 text-lg font-semibold text-foreground">{t.dropHere}</div>
{/if}
{#if error}
	<div class="fixed bottom-6 left-1/2 z-[100] flex max-w-[80%] -translate-x-1/2 items-center gap-3 rounded-lg border border-destructive/50 bg-card px-4 py-3 text-sm text-destructive shadow-xl" role="alert">
		<span>{error}</span>
		<button type="button" class="text-muted-foreground hover:text-foreground" aria-label={i18n.t.actions.close} onclick={() => (error = '')}>✕</button>
	</div>
{/if}
