<script lang="ts">
	/** Start screen: open an X-ray or analysis, browse a folder, recent analyses. */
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

	const t = i18n.t.app;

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
	const logo = 'cephalyzer-logo.jpg';
	const rowClass = 'flex w-full items-center gap-3 px-4 py-2 text-left text-sm hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none';
</script>

<svelte:window onfocus={() => read(prefs.folder)} />

<div class="flex h-full flex-col">
	<header class="flex shrink-0 items-center gap-4 border-b border-border px-6 py-4">
		<img src={logo} alt="" class="h-12 w-12 rounded-lg object-cover" />
		<div class="min-w-0 flex-1">
			<h1 class="text-lg font-semibold leading-tight">{t.name}</h1>
			<p class="text-xs text-muted-foreground">{t.tagline}</p>
		</div>
		<Button variant="outline" size="sm" onclick={() => onCommand('compare')}>{t.compare}</Button>
		<Button variant="outline" size="sm" onclick={() => onCommand('settings')}>{t.settings}</Button>
	</header>

	<div class="mx-auto flex min-h-0 w-full max-w-[1100px] flex-1 flex-col gap-5 p-6">
		<section class="flex shrink-0 flex-col items-center gap-3 rounded-xl border border-dashed border-border bg-muted/20 px-6 py-7 text-center">
			<div class="flex flex-wrap justify-center gap-2">
				<Button onclick={() => onCommand('open-image')}>{t.openImage}</Button>
				<Button variant="outline" onclick={() => onCommand('open-ceph')}>{t.openCeph}</Button>
			</div>
			<p class="text-sm text-muted-foreground">{t.dropHint}</p>
			<p class="text-xs text-muted-foreground/80">{t.formats.replace('{mb}', String(MAX_IMAGE_MB))}</p>
		</section>

		<div class="grid min-h-0 flex-1 grid-cols-[1.4fr_1fr] gap-5">
			<section class="flex min-h-0 flex-col overflow-hidden rounded-xl border border-border">
				<div class="flex shrink-0 items-center gap-2 border-b border-border bg-muted/30 px-4 py-2">
					{#if prefs.folder}
						<button type="button" class="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground" title={t.folderUp} aria-label={t.folderUp} onclick={() => (prefs.folder = dirOf(prefs.folder))}>
							<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="h-4 w-4"><path d="M12 19V5M5 12l7-7 7 7" /></svg>
						</button>
					{/if}
					<h2 class="min-w-0 flex-1 truncate text-sm font-semibold" title={prefs.folder}>{prefs.folder ? fileName(prefs.folder) || prefs.folder : t.folder}</h2>
					{#if rows.length > 8}
						<input type="search" class="h-8 w-40 rounded-md border border-border bg-background px-2 text-xs outline-none focus:border-primary/60" placeholder={t.search} aria-label={t.search} bind:value={search} />
					{/if}
					<Button variant="outline" size="sm" onclick={() => onCommand('open-folder')}>{t.chooseFolder}</Button>
				</div>
				<div class="min-h-0 flex-1 overflow-y-auto">
					{#each shown as r (r.path)}
						<button type="button" class={rowClass} onclick={() => pick(r)}>
							<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="h-4 w-4 shrink-0 {r.kind === 'folder' ? 'text-warning' : r.kind === 'image' ? 'text-muted-foreground' : 'text-primary'}">
								{#if r.kind === 'folder'}<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />{:else}<rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="9" cy="9" r="2" /><path d="m21 15-4-4L5 21" />{/if}
							</svg>
							<span class="min-w-0 flex-1 truncate">{r.name}</span>
							{#if r.kind === 'analysed' || r.kind === 'analysis'}
								<span class="rounded-full bg-primary/15 px-2 py-px text-[11px] font-medium text-primary">{r.kind === 'analysed' ? t.analysed : t.analysisOnly}</span>
							{/if}
							{#if r.kind !== 'folder'}<span class="shrink-0 text-xs tabular-nums text-muted-foreground">{formatDate(r.date)}</span>{/if}
						</button>
					{:else}
						<p class="px-4 py-8 text-center text-sm text-muted-foreground">{!prefs.folder ? t.noFolder : failed ? t.folderGone : t.folderEmpty}</p>
					{/each}
				</div>
			</section>

			<section class="flex min-h-0 flex-col overflow-hidden rounded-xl border border-border">
				<div class="flex h-[49px] shrink-0 items-center gap-2 border-b border-border bg-muted/30 px-4">
					<h2 class="flex-1 text-sm font-semibold">{t.recent}</h2>
					{#if prefs.recent.length}<button type="button" class="text-xs text-muted-foreground hover:text-foreground" onclick={() => prefs.clearRecent()}>{t.clearRecent}</button>{/if}
				</div>
				<div class="min-h-0 flex-1 overflow-y-auto">
					{#each prefs.recent as r (r.path)}
						<div class="group flex items-center">
							<button type="button" class="{rowClass} min-w-0 flex-1" title={r.path} onclick={() => onOpen(r.path)}>
								<span class="min-w-0 flex-1">
									<span class="block truncate">{r.patient || baseName(r.path)}</span>
									<span class="block truncate text-xs text-muted-foreground">{formatDate(r.date)}{r.patient ? ` · ${fileName(r.path)}` : ''}</span>
								</span>
							</button>
							<button type="button" class="mr-2 rounded p-1 text-xs text-muted-foreground opacity-0 hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100" title={t.removeRecent} aria-label={t.removeRecent} onclick={() => prefs.removeRecent(r.path)}>✕</button>
						</div>
					{:else}
						<p class="px-4 py-8 text-center text-sm text-muted-foreground">{t.noRecent}</p>
					{/each}
				</div>
			</section>
		</div>
		<p class="shrink-0 text-center text-[11px] text-muted-foreground">{t.disclaimer}</p>
	</div>
</div>
