<script lang="ts">
	/**
	 * SVG tracing overlay for the ceph tool, rendered inside ImageViewport's transformed
	 * wrapper in NATURAL-IMAGE pixels. `k` (screen px per image px) keeps markers,
	 * strokes and labels a constant size on screen at any zoom.
	 *
	 * The SVG root ignores pointers so clicks reach the viewport (landmark placement);
	 * only placed landmarks and freehand endpoints opt in, for selecting and dragging.
	 */
	import type { CephFreehandDistance, CephTemplate } from '$lib/types';
	import type { XY } from '$lib/services/ceph/geometry';
	import type { CephScale, ShownMeasurement } from '$lib/services/ceph/analysis';
	import { freehandMm, geometryAnchor, vertexArc } from '$lib/services/ceph/analysis';
	import { CALIBRATION_POINTS, landmarkCode } from '$lib/services/ceph/standard-template';
	import { OVERLAY_FILL, OVERLAY_STROKE, OVERLAY_STROKE_WIDTH, type CephOverlayPath } from '$lib/services/ceph/overlays';

	let {
		naturalWidth,
		naturalHeight,
		k,
		definition,
		points,
		placed,
		selectedName,
		layers,
		scale,
		freehand,
		pendingFreehand,
		measureMode,
		shown = [],
		angleLabels = [],
		overlays = [],
		onSelect,
		onDragStart,
		onDrag,
		onFreehandDragStart,
		onFreehandDrag,
	}: {
		naturalWidth: number;
		naturalHeight: number;
		k: number;
		definition: CephTemplate;
		/** Placed + constructed points by landmark name. */
		points: Map<string, XY>;
		/** Names of landmarks the user placed (draggable); constructed points are not. */
		placed: Set<string>;
		selectedName: string | null;
		layers: { points: boolean; lines: boolean; softTissue: boolean };
		scale: CephScale | null;
		freehand: CephFreehandDistance[];
		pendingFreehand: XY | null;
		measureMode: boolean;
		/** Measurements whose construction is drawn (several at once, each in its colour). */
		shown?: ShownMeasurement[];
		/** Custom three-point angles drawn with arc + value (classic draws these on the canvas). */
		angleLabels?: { vertex: XY; p1: XY; p3: XY; text: string }[];
		/** Anatomical outlines (O layer), already filtered by the caller's toggles. */
		overlays?: CephOverlayPath[];
		onSelect: (name: string) => void;
		onDragStart: () => void;
		onDrag: (name: string, x: number, y: number) => void;
		onFreehandDragStart: () => void;
		onFreehandDrag: (id: string, end: 'a' | 'b', x: number, y: number) => void;
	} = $props();

	const px = $derived(1 / (k || 1)); // one screen pixel, in image px

	let svgEl = $state<SVGSVGElement | null>(null);
	let drag: { kind: 'landmark'; name: string } | { kind: 'freehand'; id: string; end: 'a' | 'b' } | null = null;
	let dragStarted = false;
	let downAt = { x: 0, y: 0 };
	let hover = $state<XY | null>(null);

	const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

	/** Pointer (visual px) → natural-image px via the SVG's own rect (root zoom cancels in the ratio). */
	function toImage(clientX: number, clientY: number): XY | null {
		if (!svgEl) return null;
		const r = svgEl.getBoundingClientRect();
		if (r.width <= 0 || r.height <= 0) return null;
		return {
			x: clamp(((clientX - r.left) / r.width) * naturalWidth, 0, naturalWidth),
			y: clamp(((clientY - r.top) / r.height) * naturalHeight, 0, naturalHeight),
		};
	}

	function startDrag(e: PointerEvent, d: NonNullable<typeof drag>) {
		if (e.button !== 0) return;
		e.stopPropagation();
		e.preventDefault();
		drag = d;
		dragStarted = false;
		downAt = { x: e.clientX, y: e.clientY };
		if (d.kind === 'landmark') onSelect(d.name);
		(e.currentTarget as Element).setPointerCapture(e.pointerId);
	}

	function moveDrag(e: PointerEvent) {
		if (!drag) return;
		// A plain click selects; only real movement starts a drag (and an undo step)
		if (!dragStarted) {
			if (Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) < 3) return;
			dragStarted = true;
			if (drag.kind === 'landmark') onDragStart();
			else onFreehandDragStart();
		}
		const p = toImage(e.clientX, e.clientY);
		if (!p) return;
		if (drag.kind === 'landmark') onDrag(drag.name, p.x, p.y);
		else onFreehandDrag(drag.id, drag.end, p.x, p.y);
	}

	function endDrag() {
		drag = null;
	}

	// Rubber band for the second click of the measure tool
	$effect(() => {
		if (!pendingFreehand) {
			hover = null;
			return;
		}
		const onMove = (e: PointerEvent) => (hover = toImage(e.clientX, e.clientY));
		window.addEventListener('pointermove', onMove);
		return () => window.removeEventListener('pointermove', onMove);
	});

	// ── Derived drawing data ────────────────────────────────────────────────
	const typeOf = $derived(new Map(definition.points.map((p) => [p.name, p.type])));

	const lineSegs = $derived(
		definition.lines
			.filter((l) => l.visible)
			.map((l) => {
				const a = points.get(l.pointNames[0]);
				const b = points.get(l.pointNames[1]);
				if (!a || !b) return null;
				if (!l.extendedMode) return { a, b, color: l.color };
				const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
				const ext = Math.max(naturalWidth, naturalHeight);
				const ux = (b.x - a.x) / len;
				const uy = (b.y - a.y) / len;
				return { a: { x: a.x - ux * ext, y: a.y - uy * ext }, b: { x: b.x + ux * ext, y: b.y + uy * ext }, color: l.color };
			})
			.filter((s): s is { a: XY; b: XY; color: string | undefined } => !!s),
	);

	/** Soft-tissue profile: quadratic curve through the placed soft-tissue points in template order (classic algorithm). */
	const softPath = $derived.by(() => {
		const pts = definition.points.filter((p) => p.type === 'soft_tissue').map((p) => points.get(p.name)).filter((p): p is XY => !!p);
		if (pts.length < 3) return '';
		let d = `M ${pts[0].x} ${pts[0].y}`;
		for (let i = 1; i < pts.length - 1; i++) {
			const c = pts[i];
			const n = pts[i + 1];
			d += ` Q ${c.x} ${c.y} ${(c.x + n.x) / 2} ${(c.y + n.y) / 2}`;
		}
		const last = pts[pts.length - 1];
		return `${d} L ${last.x} ${last.y}`;
	});

	const markers = $derived(
		definition.points
			.filter((p) => p.type !== 'soft_tissue' && p.type !== 'freehand')
			.map((p) => ({ name: p.name, type: p.type, at: points.get(p.name) }))
			.filter((m): m is { name: string; type: CephTemplate['points'][number]['type']; at: XY } => !!m.at),
	);
	const softMarkers = $derived(
		definition.points
			.filter((p) => p.type === 'soft_tissue')
			.map((p) => ({ name: p.name, at: points.get(p.name) }))
			.filter((m): m is { name: string; at: XY } => !!m.at),
	);

	function markerColor(name: string): string {
		const t = typeOf.get(name);
		if (t === 'intersection') return '#fbbf24';
		if (t === 'reference') return '#f87171';
		return '#ffffff';
	}

	const calib = $derived.by(() => {
		const a = points.get(CALIBRATION_POINTS[0]);
		const b = points.get(CALIBRATION_POINTS[1]);
		return a && b ? { a, b } : null;
	});

	function capPath(a: XY, b: XY, size: number): string {
		const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
		const nx = (-(b.y - a.y) / len) * size;
		const ny = ((b.x - a.x) / len) * size;
		return `M ${a.x + nx} ${a.y + ny} L ${a.x - nx} ${a.y - ny} M ${b.x + nx} ${b.y + ny} L ${b.x - nx} ${b.y - ny}`;
	}

	/** Dashed arc at a shown angle's vertex. */
	function arcFor(m: ShownMeasurement): string {
		const a = vertexArc(m.geometry);
		if (!a) return '';
		const r = 34 * px;
		const s0 = { x: a.v.x + r * Math.cos(a.start), y: a.v.y + r * Math.sin(a.start) };
		const e0 = { x: a.v.x + r * Math.cos(a.start + a.sweep), y: a.v.y + r * Math.sin(a.start + a.sweep) };
		return `M ${s0.x} ${s0.y} A ${r} ${r} 0 0 ${a.sweep > 0 ? 1 : 0} ${e0.x} ${e0.y}`;
	}

	/** Dashed arc at the vertex between the rays to p1 and p3, plus the label position. */
	function angleArc(v: XY, p1: XY, p3: XY, r: number): { d: string; label: XY } {
		const a1 = Math.atan2(p1.y - v.y, p1.x - v.x);
		let sweep = Math.atan2(p3.y - v.y, p3.x - v.x) - a1;
		while (sweep > Math.PI) sweep -= 2 * Math.PI;
		while (sweep < -Math.PI) sweep += 2 * Math.PI;
		const s0 = { x: v.x + r * Math.cos(a1), y: v.y + r * Math.sin(a1) };
		const e0 = { x: v.x + r * Math.cos(a1 + sweep), y: v.y + r * Math.sin(a1 + sweep) };
		const mid = a1 + sweep / 2;
		return {
			d: `M ${s0.x} ${s0.y} A ${r} ${r} 0 0 ${sweep > 0 ? 1 : 0} ${e0.x} ${e0.y}`,
			label: { x: v.x + (r + 14 * px) * Math.cos(mid), y: v.y + (r + 14 * px) * Math.sin(mid) },
		};
	}

	const LABEL_FONT = 11;
	function labelWidth(text: string): number {
		return (text.length * 6.4 + 8) * px;
	}
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<svg
	bind:this={svgEl}
	class="absolute inset-0 w-full h-full"
	viewBox="0 0 {naturalWidth} {naturalHeight}"
	style="pointer-events: none; overflow: visible;"
	onpointermove={moveDrag}
	onpointerup={endDrag}
	onpointercancel={endDrag}
>
	<!-- Template lines -->
	{#if layers.lines}
		{#each lineSegs as s, i (i)}
			<line x1={s.a.x} y1={s.a.y} x2={s.b.x} y2={s.b.y} stroke={s.color ?? 'rgba(255,255,255,0.55)'} stroke-width={1.3 * px} />
		{/each}
	{/if}

	<!-- Custom three-point angles: dashed arc + value -->
	{#if layers.lines}
		{#each angleLabels as al, i (i)}
			{@const arc = angleArc(al.vertex, al.p1, al.p3, 30 * px)}
			<path d={arc.d} fill="none" stroke="rgba(255,255,255,0.4)" stroke-width={1 * px} stroke-dasharray="{3 * px} {3 * px}" />
			<rect x={arc.label.x - labelWidth(al.text) / 2} y={arc.label.y - 7 * px} width={labelWidth(al.text)} height={14 * px} rx={3 * px} fill="rgba(0,0,0,0.5)" />
			<text x={arc.label.x} y={arc.label.y + 3.5 * px} text-anchor="middle" font-size={10 * px} font-weight="500" fill="rgba(255,255,255,0.8)" style="user-select: none;">{al.text}</text>
		{/each}
	{/if}

	<!-- Soft-tissue profile -->
	{#if layers.softTissue && softPath}
		<path d={softPath} fill="none" stroke="rgba(255,255,255,0.1)" stroke-width={5 * px} />
		<path d={softPath} fill="none" stroke="rgba(255,255,255,0.75)" stroke-width={1.5 * px} />
	{/if}

	<!-- Anatomical overlays (classic look: blue outlines, light fill, per-structure dashes) -->
	{#each overlays as o (o.key)}
		<path
			d={o.d}
			fill={o.filled ? OVERLAY_FILL : 'none'}
			stroke={OVERLAY_STROKE}
			stroke-width={OVERLAY_STROKE_WIDTH * px}
			stroke-dasharray={o.dash.length ? o.dash.map((v) => v * px).join(' ') : undefined}
			stroke-linecap="round"
			stroke-linejoin="round"
			opacity="0.9"
		/>
	{/each}

	<!-- Calibration bar (classic look: thin white line, end caps, "25mm" in a dark pill) -->
	{#if calib && scale && (layers.points || layers.lines)}
		<line x1={calib.a.x} y1={calib.a.y} x2={calib.b.x} y2={calib.b.y} stroke="rgba(255,255,255,0.6)" stroke-width={1.5 * px} />
		<path d={capPath(calib.a, calib.b, 4 * px)} stroke="rgba(255,255,255,0.6)" stroke-width={1.5 * px} />
		{@const mid = { x: (calib.a.x + calib.b.x) / 2, y: (calib.a.y + calib.b.y) / 2 - 23 * px }}
		{@const text = `${scale.realWorldDistance}mm`}
		<rect x={mid.x - labelWidth(text) / 2} y={mid.y - 7 * px} width={labelWidth(text)} height={14 * px} rx={3 * px} fill="rgba(0,0,0,0.6)" />
		<text x={mid.x} y={mid.y + 3.5 * px} text-anchor="middle" font-size={10 * px} font-weight="500" fill="rgba(255,255,255,0.85)" style="user-select: none;">{text}</text>
	{/if}

	<!-- Shown measurement constructions (each in its own colour, with its value) -->
	{#each shown as m (m.key)}
		{@const g = m.geometry}
		{@const arc = arcFor(m)}
		{#each g.extensions as [a, b], i (i)}
			<line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={m.color} stroke-width={1.5 * px} stroke-dasharray="{5 * px} {4 * px}" />
		{/each}
		{#each g.segments as [a, b], i (i)}
			<line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="rgba(0,0,0,0.55)" stroke-width={4.5 * px} stroke-linecap="round" />
			<line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={m.color} stroke-width={2.2 * px} stroke-linecap="round" />
		{/each}
		{#if g.perpendicular}
			{@const pp = g.perpendicular}
			<line x1={pp.from.x} y1={pp.from.y} x2={pp.foot.x} y2={pp.foot.y} stroke={m.color} stroke-width={2 * px} stroke-dasharray="{4 * px} {3 * px}" />
			<circle cx={pp.foot.x} cy={pp.foot.y} r={3 * px} fill={m.color} />
		{/if}
		{#if arc}
			<path d={arc} fill="none" stroke={m.color} stroke-width={1.6 * px} stroke-dasharray="{3 * px} {3 * px}" />
		{/if}
	{/each}

	<!-- Freehand distances -->
	{#each freehand as f (f.id)}
		{@const mm = freehandMm(f, scale)}
		{@const text = `${f.name} ${mm === null ? '—' : `${mm} mm`}`}
		{@const mid = { x: (f.a.x + f.b.x) / 2, y: (f.a.y + f.b.y) / 2 - 12 * px }}
		<line x1={f.a.x} y1={f.a.y} x2={f.b.x} y2={f.b.y} stroke="rgba(0,0,0,0.5)" stroke-width={3.6 * px} />
		<line x1={f.a.x} y1={f.a.y} x2={f.b.x} y2={f.b.y} stroke="#34d399" stroke-width={1.6 * px} />
		<rect x={mid.x - labelWidth(text) / 2} y={mid.y - 8 * px} width={labelWidth(text)} height={15 * px} rx={3 * px} fill="rgba(0,0,0,0.65)" />
		<text x={mid.x} y={mid.y + 3.5 * px} text-anchor="middle" font-size={LABEL_FONT * px} font-weight="600" fill="#a7f3d0" style="user-select: none;">{text}</text>
		{#each ['a', 'b'] as const as end (end)}
			{@const p = f[end]}
			<!-- svelte-ignore a11y_no_static_element_interactions -->
			<g style="cursor: grab; pointer-events: auto;" onpointerdown={(e) => startDrag(e, { kind: 'freehand', id: f.id, end })}>
				<circle cx={p.x} cy={p.y} r={9 * px} fill="transparent" />
				<circle cx={p.x} cy={p.y} r={4 * px} fill="#34d399" stroke="#052e16" stroke-width={1.2 * px} />
			</g>
		{/each}
	{/each}
	{#if pendingFreehand}
		<circle cx={pendingFreehand.x} cy={pendingFreehand.y} r={4 * px} fill="#34d399" stroke="#052e16" stroke-width={1.2 * px} />
		{#if hover}
			<line x1={pendingFreehand.x} y1={pendingFreehand.y} x2={hover.x} y2={hover.y} stroke="#34d399" stroke-width={1.4 * px} stroke-dasharray="{5 * px} {4 * px}" />
		{/if}
	{/if}

	<!-- Soft-tissue points (small, so the profile stays readable but correctable) -->
	{#if layers.softTissue}
		{#each softMarkers as m (m.name)}
			{@const sel = m.name === selectedName}
			<!-- svelte-ignore a11y_no_static_element_interactions -->
			<g style="cursor: grab; pointer-events: {measureMode ? 'none' : 'auto'};" onpointerdown={(e) => startDrag(e, { kind: 'landmark', name: m.name })}>
				<circle cx={m.at.x} cy={m.at.y} r={8 * px} fill="transparent" />
				{#if sel}
					<circle cx={m.at.x} cy={m.at.y} r={8 * px} fill="none" stroke="#2dd4bf" stroke-width={1.6 * px} />
				{/if}
				<circle cx={m.at.x} cy={m.at.y} r={2.6 * px} fill="rgba(0,0,0,0.4)" stroke="rgba(255,255,255,0.85)" stroke-width={1.2 * px} />
			</g>
		{/each}
	{/if}

	<!-- Landmark crosshairs + labels -->
	{#if layers.points}
		{#each markers as m (m.name)}
			{@const sel = m.name === selectedName}
			{@const color = markerColor(m.name)}
			{@const arm = (sel ? 8 : 6) * px}
			{@const code = landmarkCode(m.name)}
			{@const draggable = placed.has(m.name) && !measureMode}
			<!-- svelte-ignore a11y_no_static_element_interactions -->
			<g
				style="cursor: {draggable ? 'grab' : 'default'}; pointer-events: {draggable ? 'auto' : 'none'};"
				onpointerdown={(e) => draggable && startDrag(e, { kind: 'landmark', name: m.name })}
			>
				<circle cx={m.at.x} cy={m.at.y} r={10 * px} fill="transparent" />
				<path
					d="M {m.at.x - arm} {m.at.y} L {m.at.x + arm} {m.at.y} M {m.at.x} {m.at.y - arm} L {m.at.x} {m.at.y + arm}"
					stroke="rgba(0,0,0,0.55)"
					stroke-width={3.8 * px}
					stroke-linecap="round"
				/>
				<path
					d="M {m.at.x - arm} {m.at.y} L {m.at.x + arm} {m.at.y} M {m.at.x} {m.at.y - arm} L {m.at.x} {m.at.y + arm}"
					stroke={color}
					stroke-width={(sel ? 2 : 1.5) * px}
					stroke-linecap="round"
				/>
				{#if sel}
					<circle cx={m.at.x} cy={m.at.y} r={arm + 4 * px} fill="none" stroke="#2dd4bf" stroke-width={1.6 * px} />
				{/if}
				<rect
					x={m.at.x - labelWidth(code) / 2}
					y={m.at.y - arm - 21 * px}
					width={labelWidth(code)}
					height={15 * px}
					rx={3 * px}
					fill="rgba(0,0,0,0.6)"
				/>
				<text
					x={m.at.x}
					y={m.at.y - arm - 10 * px}
					text-anchor="middle"
					font-size={LABEL_FONT * px}
					font-weight="600"
					fill={sel ? '#99f6e4' : 'rgba(255,255,255,0.92)'}
					style="user-select: none;">{code}</text
				>
			</g>
		{/each}
	{/if}

	<!-- Values of the shown measurements — on top of everything so landmark codes never cover them -->
	{#each shown as m (m.key)}
		{@const anchor = geometryAnchor(m.geometry)}
		{#if anchor}
			{@const lx = anchor.x + 14 * px}
			{@const ly = anchor.y + 20 * px}
			<rect x={lx - 4 * px} y={ly - 10 * px} width={labelWidth(m.label)} height={14 * px} rx={3 * px} fill="rgba(0,0,0,0.7)" />
			<text x={lx} y={ly} font-size={10 * px} font-weight="600" fill={m.color} style="user-select: none;">{m.label}</text>
		{/if}
	{/each}
</svg>
