<script lang="ts">
	import FullScreenView from '$lib/components/ui/FullScreenView.svelte';
	import CephTemplatesSettings from '$lib/components/settings/CephTemplatesSettings.svelte';
	import { Button } from '$lib/components/ui/button';
	import { DEFAULT_TEMPLATES, prefs } from '$lib/stores/prefs.svelte';
	import { i18n } from '$lib/i18n';

	let { onClose }: { onClose: () => void } = $props();
	const t = i18n.t.settings;
	const ta = i18n.t.app;

	async function browse() {
		const [dir] = await window.desktop.openDialog({ title: t.defaultFolder, defaultPath: prefs.dialogFolder, properties: ['openDirectory', 'createDirectory'] });
		if (dir) prefs.defaultFolder = dir;
	}

	const field = 'h-9 w-full rounded-md border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-primary/60 focus:ring-2 focus:ring-ring/30';
	const label = 'flex flex-col gap-1 text-xs font-medium text-muted-foreground';
</script>

<FullScreenView open={true} class="ceph-ui" title={t.title} {onClose} maxWidth="max-w-[860px]">
	<div class="flex flex-col gap-5">
		<section class="ceph-glass flex flex-col gap-5 p-6">
			<h2 class="text-base font-semibold">{t.general}</h2>
			<div class="flex items-center gap-3 text-sm">
				<span class="w-32 text-xs font-medium text-muted-foreground">{ta.theme}</span>
				<div class="flex overflow-hidden rounded-md border border-border">
					{#each [{ k: 'light', l: ta.themeLight }, { k: 'dark', l: ta.themeDark }] as const as o (o.k)}
						<button type="button" aria-pressed={prefs.theme === o.k} class="px-3 py-1.5 text-xs font-medium {prefs.theme === o.k ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted'}" onclick={() => (prefs.theme = o.k)}>{o.l}</button>
					{/each}
				</div>
			</div>
			<div class={label}>
				<label for="default-folder">{t.defaultFolder}</label>
				<div class="flex gap-2">
					<input id="default-folder" class={field} bind:value={prefs.defaultFolder} />
					<Button variant="outline" onclick={browse}>{ta.chooseFolder}</Button>
				</div>
				<span class="font-normal">{t.defaultFolderHint}</span>
			</div>
			<div class="flex flex-col gap-2">
				<h3 class="text-sm font-medium">{t.fileNames}</h3>
				<div class="grid gap-3 sm:grid-cols-2">
					<label class={label}>{t.normalTemplate}<input class={field} bind:value={prefs.normalTemplate} placeholder={DEFAULT_TEMPLATES.normalTemplate} /></label>
					<label class={label}>{t.comparisonTemplate}<input class={field} bind:value={prefs.comparisonTemplate} placeholder={DEFAULT_TEMPLATES.comparisonTemplate} /></label>
				</div>
				<div class="flex items-start gap-3">
					<p class="flex-1 text-xs text-muted-foreground">{t.fileNamesHint}</p>
					<Button variant="ghost" size="sm" onclick={() => { prefs.normalTemplate = DEFAULT_TEMPLATES.normalTemplate; prefs.comparisonTemplate = DEFAULT_TEMPLATES.comparisonTemplate; }}>{t.reset}</Button>
				</div>
			</div>
		</section>
		<div class="ceph-glass solid p-6">
			<CephTemplatesSettings />
		</div>
	</div>
</FullScreenView>
