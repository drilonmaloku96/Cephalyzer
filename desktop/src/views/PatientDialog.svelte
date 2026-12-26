<script lang="ts">
	/** Patient name and date of the X-ray — asked for a new X-ray, editable from the tool's header. */
	import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '$lib/components/ui/dialog';
	import { Button } from '$lib/components/ui/button';
	import { i18n } from '$lib/i18n';

	let {
		open = $bindable(false),
		name,
		date,
		isNew = false,
		onSave,
		onCancel,
	}: {
		open?: boolean;
		name: string;
		date: string;
		/** Asked before a new analysis (Cancel then leaves the X-ray closed) */
		isNew?: boolean;
		onSave: (name: string, date: string) => void;
		onCancel?: () => void;
	} = $props();

	const t = $derived(i18n.t.patient);
	let nameValue = $state('');
	let dateValue = $state('');
	let saved = false;
	$effect.pre(() => {
		if (open) {
			nameValue = name;
			dateValue = date;
			saved = false;
		}
	});

	function submit(e: SubmitEvent) {
		e.preventDefault();
		saved = true;
		open = false;
		onSave(nameValue.trim(), dateValue || date);
	}

	const field = 'h-9 w-full rounded-md border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-primary/60 focus:ring-2 focus:ring-ring/30';
</script>

<Dialog
	bind:open
	onOpenChange={(o) => {
		if (!o && !saved) onCancel?.();
	}}
>
	<DialogContent class="ceph-glass max-w-[400px] sm:max-w-[400px]">
		<DialogHeader>
			<DialogTitle>{t.title}</DialogTitle>
			<DialogDescription>{t.newHint}</DialogDescription>
		</DialogHeader>
		<form class="flex flex-col gap-3" onsubmit={submit}>
			<label class="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
				{t.name}
				<!-- svelte-ignore a11y_autofocus -->
				<input class={field} bind:value={nameValue} placeholder={t.namePlaceholder} maxlength="200" autofocus />
			</label>
			<label class="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
				{t.date}
				<input class={field} type="date" bind:value={dateValue} />
			</label>
			<div class="flex justify-end gap-2 pt-1">
				<Button type="button" variant="ghost" onclick={() => { open = false; onCancel?.(); }}>{i18n.t.actions.cancel}</Button>
				<Button type="submit">{isNew ? t.continue : i18n.t.actions.save}</Button>
			</div>
		</form>
	</DialogContent>
</Dialog>
