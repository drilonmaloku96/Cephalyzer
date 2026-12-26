<script lang="ts">
	/** Start screen: open an X-ray or analysis, browse a folder. */
	import '$lib/components/ceph/glass.css';
	import CephToolButton from '$lib/components/ceph/CephToolButton.svelte';
	import { Button } from '$lib/components/ui/button';
	import { prefs } from '$lib/stores/prefs.svelte';
	import { baseName, dirOf, fileName } from '$lib/services/files';
	import { MAX_IMAGE_MB, isCephPath } from '$lib/standalone/store';
	import { formatDate, toLocalISODate } from '$lib/utils';
	import { i18n } from '$lib/i18n';

	let {
		onOpen,
		onCommand,
	}: {
		onOpen: (path: string) => void;
		onCommand: (name: string) => void;
	} = $props();

	const t = $derived(i18n.t.app);

	interface Row {
		name: string;
		path: string;
		date: string;
		mtime: number;
		kind: 'folder' | 'image' | 'analysed' | 'analysis';
	}
	let rows = $state.raw<Row[]>([]);
	let failed = $state(false);
	let search = $state('');

	async function read(dir: string) {
		if (!dir) {
			rows = [];
			return;
		}
		try {
			const files = await window.desktop.listDir(dir);
			if (dir !== prefs.folder) return; // another folder was chosen meanwhile
			failed = false;
			const cephs = new Set(files.filter((f) => !f.isDir && isCephPath(f.name)).map((f) => baseName(f.name)));
			const images = new Set(files.filter((f) => !f.isDir && !isCephPath(f.name)).map((f) => baseName(f.name)));
			rows = files
				// An X-ray and its analysis are one row
				.filter((f) => f.isDir || !isCephPath(f.name) || !images.has(baseName(f.name)))
				.map((f): Row => ({
					name: f.name,
					path: f.path,
					mtime: f.mtime,
					date: toLocalISODate(new Date(f.mtime)),
					kind: f.isDir ? 'folder' : isCephPath(f.name) ? 'analysis' : cephs.has(baseName(f.name)) ? 'analysed' : 'image',
				}))
				.sort((a, b) => Number(b.kind === 'folder') - Number(a.kind === 'folder') || (a.kind === 'folder' ? a.name.localeCompare(b.name, undefined, { numeric: true }) : b.mtime - a.mtime));
		} catch (e) {
			console.error('Folder not readable:', e);
			rows = [];
			failed = true;
		}
	}
	$effect(() => {
		search = '';
		void read(prefs.folder);
	});
	const shown = $derived(rows.filter((r) => r.name.toLowerCase().includes(search.trim().toLowerCase())));

	const pick = (r: Row) => (r.kind === 'folder' ? (prefs.folder = r.path) : onOpen(r.path));
</script>

<svelte:window onfocus={() => void read(prefs.folder)} />

{#snippet picture(cls: string)}
	<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" class={cls}><rect x="3" y="3" width="18" height="18" rx="3" /><circle cx="9" cy="9" r="2" /><path d="m21 15-4-4L5 21" /></svg>
{/snippet}

<div class="ceph-ui flex h-full flex-col">
	<header class="flex shrink-0 items-center gap-3">
		<img src="cephalyzer-logo.jpg" alt="" class="h-9 w-9 rounded-xl object-cover" />
		<div class="min-w-0 flex-1">
			<h1 class="text-[15px] font-semibold leading-tight">{t.name}</h1>
			<p class="truncate text-[11px] text-muted-foreground">{t.tagline}</p>
		</div>
		<CephToolButton tool="compare" label={t.compare} alwaysLabel onclick={() => onCommand('compare')} />
		<Button variant="outline" size="sm" onclick={() => onCommand('settings')}>
			<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M4.9 4.9 7 7M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1 7 17M17 7l2.1-2.1" /></svg>
			{t.settings}
		</Button>
	</header>

	<div class="mx-auto grid min-h-0 w-full max-w-[1480px] flex-1 grid-cols-[minmax(0,1fr)_330px] gap-4 px-6 pb-2 pt-5 xl:grid-cols-[minmax(0,1fr)_390px]">
		<!-- One large place to start -->
		<section class="ceph-glass relative min-h-0 overflow-hidden">
			<button type="button" class="group flex h-full w-full flex-col items-center justify-center gap-7 px-8 pb-20 pt-8 text-center focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-primary" aria-label={t.openImage} onclick={() => onCommand('open-image')}>
				<span class="flex h-36 w-36 shrink-0 items-center justify-center rounded-[2.25rem] bg-primary text-primary-foreground shadow-xl transition-transform group-hover:scale-105">
					<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" class="h-20 w-20">
					<!-- Profile with two landmarks -->
					<path d="M27 5C15 4 7 12 8 23c.5 6 3 9 3.500 20M27 5c4 .8 6 3.500 6 7.500 0 3.500 5.500 7 5.500 9.300 0 1.700-3.700 1.700-3.700 3.200 0 1.300 1.700 1.700 1.700 3s-1.700 1.500-1.700 3 .8 2 .3 4.200c-.8 3-5.100 3.300-9.100 2.800" />
					<path d="M20 18h5M22.500 15.500v5M18 29h5M20.500 26.500v5" stroke-width="2" opacity=".8" />
				</svg>
				</span>
				<span class="min-w-0">
					<span class="block text-4xl font-semibold tracking-tight">{t.heroTitle}</span>
					<span class="mt-2.5 block text-sm text-muted-foreground">{t.dropHint}</span>
					<span class="mt-1 block text-xs text-muted-foreground">{t.formats.replace('{mb}', String(MAX_IMAGE_MB))}</span>
				</span>
			</button>
			<div class="absolute bottom-7 left-1/2 -translate-x-1/2">
				<Button variant="outline" class="rounded-xl" onclick={() => onCommand('open-ceph')}>{t.openCeph}</Button>
			</div>
		</section>

		<section class="ceph-glass flex min-h-0 flex-col overflow-hidden">
			<div class="flex shrink-0 flex-col gap-2 border-b border-border p-3">
				<div class="flex items-center gap-1.5">
					{#if prefs.folder}
						<button type="button" class="rounded-lg p-1 text-muted-foreground hover:bg-muted hover:text-foreground" title={t.folderUp} aria-label={t.folderUp} onclick={() => (prefs.folder = dirOf(prefs.folder))}>
							<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="h-4 w-4"><path d="M12 19V5M5 12l7-7 7 7" /></svg>
						</button>
					{/if}
					<h2 class="min-w-0 flex-1 truncate text-sm font-semibold" title={prefs.folder}>{prefs.folder ? fileName(prefs.folder) || prefs.folder : t.folder}</h2>
					<Button variant="outline" size="sm" class="rounded-xl" onclick={() => onCommand('open-folder')}>{t.chooseFolder}</Button>
				</div>
				{#if rows.length > 8}
					<input type="search" class="h-8 w-full rounded-xl border border-border bg-background/60 px-3 text-xs outline-none focus:border-primary/60" placeholder={t.search} aria-label={t.search} bind:value={search} />
				{/if}
			</div>
			<div class="min-h-0 flex-1 overflow-y-auto p-1.5">
				{#each shown as r (r.path)}
					<button type="button" class="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-sm hover:bg-muted focus-visible:bg-muted focus-visible:outline-none" onclick={() => pick(r)}>
						{#if r.kind === 'folder'}
							<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="h-4 w-4 shrink-0 text-warning"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" /></svg>
						{:else}
							{@render picture(`h-4 w-4 shrink-0 ${r.kind === 'image' ? 'text-muted-foreground' : 'text-primary'}`)}
						{/if}
						<span class="min-w-0 flex-1">
							<span class="block truncate">{r.name}</span>
							{#if r.kind !== 'folder'}<span class="block text-[11px] tabular-nums text-muted-foreground">{formatDate(r.date)}</span>{/if}
						</span>
						{#if r.kind === 'analysed' || r.kind === 'analysis'}
							<span class="shrink-0 rounded-full bg-primary/15 px-2 py-px text-[11px] font-medium text-primary">{r.kind === 'analysed' ? t.analysed : t.analysisOnly}</span>
						{/if}
					</button>
				{:else}
					<p class="px-4 py-8 text-center text-sm text-muted-foreground">{!prefs.folder ? t.noFolder : failed ? t.folderGone : t.folderEmpty}</p>
				{/each}
			</div>
		</section>
	</div>
	<p class="shrink-0 pb-2.5 text-center text-[11px] text-muted-foreground">{t.disclaimer}</p>
</div>
