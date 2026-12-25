<script lang="ts">
	/** Opens one of the ceph tool's windows: own colour and icon (violet editor, blue comparison, amber harmony box). */
	import type { CephToolKey } from '$lib/types';
	import CephToolIcon from './CephToolIcon.svelte';

	let {
		tool,
		label,
		title = label,
		pressed,
		disabled = false,
		dot = '',
		alwaysLabel = false,
		onclick,
	}: {
		tool: CephToolKey;
		label: string;
		title?: string;
		/** Set for a window that is toggled by the button */
		pressed?: boolean;
		disabled?: boolean;
		/** Text of a small warning dot */
		dot?: string;
		/** false = icon only in narrow windows */
		alwaysLabel?: boolean;
		onclick: () => void;
	} = $props();
</script>

<button type="button" class="ceph-tool ceph-tone-{tool} {alwaysLabel ? '' : 'max-[1139px]:!px-1'}" {title} aria-label={label} aria-pressed={pressed} {disabled} {onclick}>
	<CephToolIcon {tool} />
	<span class={alwaysLabel ? '' : 'max-[1139px]:hidden'}>{label}</span>
	{#if dot}<span class="h-1.5 w-1.5 rounded-full bg-warning" title={dot}></span>{/if}
</button>
