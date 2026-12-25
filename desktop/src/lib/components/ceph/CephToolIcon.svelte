<script lang="ts">
	/** Icon of one of the ceph tool's three windows — the same on its button and in its title bar. */
	import './glass.css';
	import type { CephToolKey } from '$lib/types';
	let { tool }: { tool: CephToolKey } = $props();
</script>

<span class="ceph-badge" aria-hidden="true">
	<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" class="h-3.5 w-3.5">
		{#if tool === 'editor'}
			<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M2 14h4M10 8h4M18 16h4" />
		{:else if tool === 'compare'}
			<circle cx="9" cy="12" r="6" /><circle cx="15" cy="12" r="6" />
		{:else}
			<rect x="3" y="3" width="18" height="18" rx="3" /><path d="M9 3v18M15 3v18" /><path d="M3 13.5 21 10" stroke-width="2.6" />
		{/if}
	</svg>
</span>
