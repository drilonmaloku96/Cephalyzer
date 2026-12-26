<script lang="ts">
	/**
	 * Edit the four interpretation texts of one measurement (classic Cephalyzer's
	 * "Edit Description" dialog). The caller saves them into the analysis and the template.
	 */
	import { untrack } from 'svelte';
	import type { CephMeasurementDescription } from '$lib/types';
	import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '$lib/components/ui/dialog';
	import { Button } from '$lib/components/ui/button';
	import { i18n } from '$lib/i18n';
	import { tr } from '$lib/i18n/clinical';

	let {
		open = $bindable(false),
		label,
		initial,
		onSave,
	}: {
		open?: boolean;
		label: string;
		initial: CephMeasurementDescription;
		onSave: (desc: CephMeasurementDescription) => void;
	} = $props();

	const t = $derived(i18n.t.ceph);
	let draft = $state<Required<CephMeasurementDescription>>(
		untrack(() => ({
			negative2SD: initial.negative2SD ?? '',
			negative1SD: initial.negative1SD ?? '',
			positive1SD: initial.positive1SD ?? '',
			positive2SD: initial.positive2SD ?? '',
		})),
	);

	const bands = $derived([
		{ key: 'negative2SD', label: t.descNeg2 },
		{ key: 'negative1SD', label: t.descNeg1 },
		{ key: 'positive1SD', label: t.descPos1 },
		{ key: 'positive2SD', label: t.descPos2 },
	] as const);

	function save() {
		const out: CephMeasurementDescription = {};
		for (const b of bands) if (draft[b.key].trim()) out[b.key] = draft[b.key].trim();
		onSave(out);
		open = false;
	}
</script>

<Dialog bind:open>
	<DialogContent class="ceph-glass max-w-[520px] sm:max-w-[520px]">
		<DialogHeader>
			<DialogTitle>{t.descTitle.replace('{name}', label)}</DialogTitle>
			<DialogDescription>{t.descHint}</DialogDescription>
		</DialogHeader>
		<div class="grid gap-3 py-2">
			{#each bands as b (b.key)}
				<label class="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
					{b.label}
					<textarea
						bind:value={() => tr(draft[b.key]), (v) => (draft[b.key] = v)}
						rows="2"
						class="resize-none rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-primary/60"
					></textarea>
				</label>
			{/each}
		</div>
		<DialogFooter>
			<Button variant="outline" onclick={() => (open = false)}>{i18n.t.actions.cancel}</Button>
			<Button onclick={save}>{i18n.t.actions.save}</Button>
		</DialogFooter>
	</DialogContent>
</Dialog>
