<script lang="ts" module>
	/** Text-color class for a value against its norm: within 1 SD success, within 2 SD warning, beyond destructive. */
	export function normTone(value: number | null, norm: number | null, sd: number | null): string {
		if (value === null || norm === null || !sd) return 'text-muted-foreground';
		const z = Math.abs((value - norm) / sd);
		return z <= 1 ? 'text-success' : z <= 2 ? 'text-warning' : 'text-destructive';
	}
</script>

<script lang="ts">
	/**
	 * Norm bar shared by the image-analysis sidebars (facial, ceph): a track spanning
	 * norm ± 3 SD, the ±1 SD band tinted, and a marker at the value.
	 */
	let { value, norm, sd }: { value: number; norm: number; sd: number } = $props();

	const pct = $derived(Math.max(0, Math.min(100, ((value - (norm - 3 * sd)) / (6 * sd)) * 100)));
	const tone = $derived(normTone(value, norm, sd).replace('text-', 'bg-'));
</script>

<div class="relative h-1.5 rounded-full bg-muted">
	<!-- ±1 SD band -->
	<div class="absolute inset-y-0 rounded-full bg-success/25" style="left: 33.33%; right: 33.33%;"></div>
	<!-- value marker -->
	<div class="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-background {tone}" style="left: {pct}%;"></div>
</div>
