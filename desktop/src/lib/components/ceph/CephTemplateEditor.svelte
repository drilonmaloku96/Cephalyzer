<script lang="ts">
	/**
	 * Classic Cephalyzer's template editor managers — Points, Lines, Angles, Distances —
	 * editing one CephTemplate in place. Used by the ceph tool (the analysis' own
	 * configuration, with placement status and line lengths) and by Settings (a saved
	 * template). Every change calls `onChange`; the caller saves.
	 *
	 * `structureLocked` (built-in templates) leaves only norms and
	 * interpretation texts editable.
	 */
	import { distanceUnit } from '$lib/services/ceph/engine';
	import type { CephAngleDef, CephDistanceDef, CephMeasurementDescription, CephPointDef, CephPointType, CephTemplate } from '$lib/types';
	import type { XY } from '$lib/services/ceph/geometry';
	import { distance } from '$lib/services/ceph/geometry';
	import type { CephScale } from '$lib/services/ceph/analysis';
	import { constructionOf, normFor } from '$lib/services/ceph/analysis';
	import { ALL_POINTS, MEASUREMENT_LABELS, landmarkLabel } from '$lib/services/ceph/standard-template';
	import {
		LINE_COLORS,
		PROTECTED_LANDMARK_NAMES,
		addAngle,
		addBuiltinMeasurement as addBuiltinWithInputs,
		addDistance,
		addLine,
		addPoint,
		deleteItems,
		deleteMeasurement,
		dependentsOf,
		isPermanentPoint,
		lineNameProblem,
		measurementNameProblem,
		missingBuiltins,
		movePoint,
		pointNameProblem,
		renameLine,
		renameMeasurement,
		renamePoint,
		setNorm,
		type NameProblem,
	} from '$lib/services/ceph/templates';
	import CephDescriptionDialog from './CephDescriptionDialog.svelte';
	import { i18n } from '$lib/i18n';
	import { measurementText, num, pointDescription, tr } from '$lib/i18n/clinical';

	let {
		template,
		onChange,
		structureLocked = false,
		placed,
		points,
		scale = null,
		onPlace,
		onPointRenamed,
		onPointsDeleted,
	}: {
		template: CephTemplate;
		onChange: () => void;
		structureLocked?: boolean;
		/** Analysis context: landmarks the user placed. */
		placed?: Set<string>;
		/** Analysis context: placed + calculated positions (line lengths, calculated status). */
		points?: Map<string, XY>;
		scale?: CephScale | null;
		onPlace?: (name: string) => void;
		onPointRenamed?: (from: string, to: string) => void;
		onPointsDeleted?: (names: string[]) => void;
	} = $props();

	const t = $derived(i18n.t.cephEditor);

	const field =
		'h-8 w-full rounded-md border border-border bg-background px-2 text-xs text-foreground outline-none focus:border-primary/60 focus:ring-2 focus:ring-ring/30';
	const iconBtn =
		'flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-30';
	const smallBtn = 'rounded-md border border-border px-2 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-40';

	function problemText(p: NameProblem | string, name: string): string {
		return (t.problems as Record<string, string>)[p]?.replace('{name}', name) ?? p;
	}

	function confirmDelete(name: string, also: string[]): boolean {
		const msg = t.deleteConfirm.replace('{name}', name) + (also.length ? `\n\n${t.deleteAlso.replace('{items}', also.join(', '))}` : '');
		return confirm(msg);
	}

	const measurementLabel = (name: string) => (MEASUREMENT_LABELS[name] ? measurementText(name, MEASUREMENT_LABELS[name].label) : name);
	const nonFreehand = $derived(template.points.filter((p) => p.type !== 'freehand'));

	// ── Points ──────────────────────────────────────────────────────────────
	let pointFormOpen = $state(false);
	let np = $state({ name: '', hint: '', type: 'standard' as CephPointType, calc: 'line-line' as 'line-line' | 'point-line', l1: '', l2: '', p: '', l: '' });
	let pointError = $state('');

	function resetPointForm() {
		np = { name: '', hint: '', type: 'standard', calc: 'line-line', l1: '', l2: '', p: '', l: '' };
		pointError = '';
	}

	function submitPoint() {
		const name = np.name.trim();
		const problem = pointNameProblem(template, name);
		if (problem) return (pointError = problemText(problem, name));
		const def: CephPointDef = { name, type: np.type, visible: true, ...(np.hint.trim() ? { description: np.hint.trim() } : {}) };
		if (np.type === 'intersection') {
			if (np.calc === 'line-line') {
				if (!np.l1 || !np.l2) return (pointError = problemText('incomplete', ''));
				if (np.l1 === np.l2) return (pointError = problemText('sameLines', ''));
				def.intersectionData = { type: 'line-line', lineNames: [np.l1, np.l2] };
			} else {
				if (!np.p || !np.l) return (pointError = problemText('incomplete', ''));
				def.intersectionData = { type: 'point-line', pointName: np.p, lineName: np.l };
			}
		}
		addPoint(template, def);
		onChange();
		const keepType = np.type;
		resetPointForm();
		np.type = keepType;
		// Quick entry of several points (classic refocused the name field)
		queueMicrotask(() => document.querySelector<HTMLInputElement>('[data-ceph-new-point]')?.focus());
	}

	// The open row is a key; the draft is never null (its inputs still read it while they unmount)
	let editPoint = $state({ from: '', name: '', hint: '' });
	let editPointKey = $state<string | null>(null);
	let editPointError = $state('');

	function startEditPoint(p: CephPointDef) {
		editPoint = { from: p.name, name: p.name, hint: p.description ?? '' };
		editPointKey = p.name;
		editPointError = '';
	}

	function saveEditPoint() {
		if (editPointKey === null) return;
		const { from } = editPoint;
		const name = editPoint.name.trim();
		const problem = name === from ? null : pointNameProblem(template, name, from);
		if (problem) return (editPointError = problemText(problem, problem === 'protected' ? from : name));
		const def = template.points.find((p) => p.name === from);
		if (!def) return (editPointKey = null);
		if (editPoint.hint.trim()) def.description = editPoint.hint.trim();
		else delete def.description;
		if (name !== from) {
			renamePoint(template, from, name);
			onPointRenamed?.(from, name);
		}
		editPointKey = null;
		onChange();
	}

	function removePoint(p: CephPointDef) {
		const dep = dependentsOf(template, { points: [p.name] });
		if (!confirmDelete(tr(p.name), [...dep.points.map(tr), ...dep.lines.map(tr), ...dep.measurements.map(measurementLabel)])) return;
		deleteItems(template, { points: [p.name] });
		onPointsDeleted?.([p.name, ...dep.points]);
		onChange();
	}

	function togglePointVisible(p: CephPointDef) {
		p.visible = !p.visible;
		onChange();
	}

	function construction(p: CephPointDef): string {
		const r = constructionOf(p);
		if (!r) return '';
		return r.type === 'line-line'
			? t.calcLineLineText.replace('{a}', tr(r.lineNames[0])).replace('{b}', tr(r.lineNames[1]))
			: t.calcPointLineText.replace('{p}', tr(r.pointName)).replace('{l}', tr(r.lineName));
	}

	function pointStatus(p: CephPointDef): { label: string; tone: string } | null {
		if (isPermanentPoint(p.name)) return { label: t.status.permanent, tone: 'border-critical/40 text-critical' };
		if (!placed) return null;
		if (p.type === 'intersection')
			return points?.has(p.name)
				? { label: t.status.calculated, tone: 'border-warning/50 text-warning' }
				: { label: t.status.awaiting, tone: 'border-border text-muted-foreground' };
		return placed.has(p.name)
			? { label: t.status.placed, tone: 'border-success/50 text-success' }
			: { label: t.status.notPlaced, tone: 'border-border text-muted-foreground' };
	}

	const typeTone: Record<string, string> = {
		standard: 'bg-muted text-foreground',
		reference: 'bg-critical-light text-critical',
		soft_tissue: 'bg-info-light text-info',
		intersection: 'bg-warning-light text-warning',
		freehand: 'bg-muted text-muted-foreground',
	};

	// Pointer-based reordering (no HTML5 drag — WKWebView drag rule)
	let dragFrom = $state<number | null>(null);
	let dragOver = $state<number | null>(null);

	function onGripDown(e: PointerEvent, index: number) {
		if (structureLocked) return;
		e.preventDefault();
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
		dragFrom = index;
		dragOver = index;
	}

	function onGripMove(e: PointerEvent) {
		if (dragFrom === null) return;
		const row = (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.closest<HTMLElement>('[data-point-row]');
		if (row) dragOver = Number(row.dataset.pointRow);
	}

	function onGripUp() {
		if (dragFrom !== null && dragOver !== null && dragFrom !== dragOver) {
			// Indices refer to the full point list (freehand points never appear here)
			const from = template.points.indexOf(nonFreehand[dragFrom]);
			const to = template.points.indexOf(nonFreehand[dragOver]);
			movePoint(template, from, to);
			onChange();
		}
		dragFrom = dragOver = null;
	}

	// ── Lines ───────────────────────────────────────────────────────────────
	let lineFormOpen = $state(false);
	let nl = $state({ name: '', a: '', b: '' });
	let lineError = $state('');
	let colorFor = $state<string | null>(null); // line name, or '*' for all lines

	function submitLine() {
		const name = nl.name.trim();
		const problem = lineNameProblem(template, name);
		if (problem) return (lineError = problemText(problem, name));
		if (!nl.a || !nl.b) return (lineError = problemText('incomplete', ''));
		if (nl.a === nl.b) return (lineError = problemText('samePoints', ''));
		addLine(template, { name, pointNames: [nl.a, nl.b], visible: true, color: '', extendedMode: false });
		nl = { name: '', a: '', b: '' };
		lineError = '';
		onChange();
	}

	let editLine = $state({ from: '', name: '' });
	let editLineKey = $state<string | null>(null);
	let editLineError = $state('');

	function saveEditLine() {
		if (editLineKey === null) return;
		const name = editLine.name.trim();
		const problem = lineNameProblem(template, name, editLine.from);
		if (problem) return (editLineError = problemText(problem, name));
		if (name !== editLine.from) renameLine(template, editLine.from, name);
		editLineKey = null;
		onChange();
	}

	function removeLine(name: string) {
		const dep = dependentsOf(template, { lines: [name] });
		if (!confirmDelete(tr(name), [...dep.points.map(tr), ...dep.lines.map(tr), ...dep.measurements.map(measurementLabel)])) return;
		deleteItems(template, { lines: [name] });
		if (dep.points.length) onPointsDeleted?.(dep.points);
		onChange();
	}

	function setColor(target: string, value: string) {
		for (const l of template.lines) if (target === '*' || l.name === target) l.color = value;
		colorFor = null;
		onChange();
	}

	function lineLength(a: string, b: string): string {
		const pa = points?.get(a);
		const pb = points?.get(b);
		if (!pa || !pb) return '';
		const px = distance(pa, pb);
		return scale
			? t.lineLengthMm.replace('{px}', String(Math.round(px))).replace('{mm}', num((px / scale.scaleFactor).toFixed(1)))
			: t.lineLength.replace('{px}', String(Math.round(px)));
	}

	const allLinesVisible = $derived(template.lines.length > 0 && template.lines.some((l) => l.visible));
	const anyExtended = $derived(template.lines.some((l) => l.extendedMode));

	// ── Measurements ────────────────────────────────────────────────────────
	type Kind = 'angle' | 'distance';
	let measureForm = $state<Kind | null>(null);
	let nm = $state({
		name: '',
		description: '',
		angleType: 'line_line' as 'line_line' | 'three_point',
		distType: 'point_point' as 'point_point' | 'point_line',
		l1: '',
		l2: '',
		p1: '',
		p2: '',
		p3: '',
		norm: '',
		sd: '',
	});
	let measureError = $state('');

	function openMeasureForm(kind: Kind) {
		measureForm = measureForm === kind ? null : kind;
		nm = { name: '', description: '', angleType: 'line_line', distType: 'point_point', l1: '', l2: '', p1: '', p2: '', p3: '', norm: '', sd: '' };
		measureError = '';
	}

	function parsedNorm(): { value: number; deviation: number } | null {
		const v = parseFloat(nm.norm.replace(',', '.'));
		if (!Number.isFinite(v)) return null;
		const sd = parseFloat(nm.sd.replace(',', '.'));
		return { value: v, deviation: Number.isFinite(sd) ? Math.abs(sd) : 0 };
	}

	function submitMeasurement(kind: Kind) {
		const name = nm.name.trim();
		const problem = measurementNameProblem(template, name);
		if (problem) return (measureError = problemText(problem, name));
		const description = nm.description.trim();
		if (kind === 'angle') {
			let def: CephAngleDef;
			if (nm.angleType === 'line_line') {
				if (!nm.l1 || !nm.l2) return (measureError = problemText('incomplete', ''));
				if (nm.l1 === nm.l2) return (measureError = problemText('sameLines', ''));
				def = { name, type: 'line_line', lineNames: [nm.l1, nm.l2], visible: true, isCustom: true };
			} else {
				if (!nm.p1 || !nm.p2 || !nm.p3) return (measureError = problemText('incomplete', ''));
				if (new Set([nm.p1, nm.p2, nm.p3]).size < 3) return (measureError = problemText('samePoints', ''));
				def = { name, type: 'three_point', pointNames: [nm.p1, nm.p2, nm.p3], visible: true, isCustom: true };
			}
			if (description) def.description = description;
			addAngle(template, def, parsedNorm());
		} else {
			let def: CephDistanceDef;
			if (nm.distType === 'point_point') {
				if (!nm.p1 || !nm.p2) return (measureError = problemText('incomplete', ''));
				if (nm.p1 === nm.p2) return (measureError = problemText('samePoints', ''));
				def = { name, type: 'point_point', pointNames: [nm.p1, nm.p2], visible: true, isCustom: true };
			} else {
				if (!nm.p1 || !nm.l1) return (measureError = problemText('incomplete', ''));
				def = { name, type: 'point_line', pointName: nm.p1, lineName: nm.l1, visible: true, isCustom: true };
			}
			if (description) def.description = description;
			addDistance(template, def, parsedNorm());
		}
		measureForm = null;
		onChange();
	}

	/** Note under the built-in picker: what came along with the last added measurement. */
	let builtinNote = $state<{ kind: 'angle' | 'distance'; text: string } | null>(null);

	function addBuiltinMeasurement(value: string, kind: 'angle' | 'distance') {
		const added = addBuiltinWithInputs(template, value);
		if (!added) return;
		const items = [...added.points, ...added.lines].map(tr);
		builtinNote = items.length ? { kind, text: t.addedAlso.replace('{items}', items.join(', ')) } : null;
		onChange();
	}

	const missing = $derived(missingBuiltins(template));
	/** Ratios are listed among the distances. */
	const unitOf = (m: CephAngleDef | CephDistanceDef, unit: string) => (!m.isCustom && distanceUnit(m.name) === 'percent' ? '%' : unit);

	function measurementDefinition(m: CephAngleDef | CephDistanceDef): string {
		if (!m.isCustom) return t.builtIn;
		if ('lineNames' in m && m.lineNames) return `${tr(m.lineNames[0])} ∠ ${tr(m.lineNames[1])}`;
		if (m.type === 'three_point' && m.pointNames) return m.pointNames.map(tr).join(' – ');
		const d = m as CephDistanceDef;
		if (d.type === 'point_line' && d.pointName && d.lineName) return `${tr(d.pointName)} → ${tr(d.lineName)}`;
		if (d.pointNames) return `${tr(d.pointNames[0])} – ${tr(d.pointNames[1])}`;
		return t.custom;
	}

	// Norm being edited: the key plus a draft that is never null (inputs bind to it while they unmount)
	let normEditKey = $state<string | null>(null);
	let normDraft = $state({ value: '', sd: '' });

	function startNormEdit(m: CephAngleDef | CephDistanceDef) {
		const n = normFor(template, m);
		normDraft = { value: n ? num(n.value) : '', sd: n ? num(n.deviation) : '' };
		normEditKey = m.name;
	}

	function saveNormEdit() {
		if (!normEditKey) return;
		const v = parseFloat(normDraft.value.replace(',', '.'));
		const sd = parseFloat(normDraft.sd.replace(',', '.'));
		if (Number.isFinite(v)) {
			setNorm(template, normEditKey, { value: v, deviation: Number.isFinite(sd) ? Math.abs(sd) : 0 });
			onChange();
		}
		normEditKey = null;
	}

	let editMeasure = $state({ from: '', name: '', description: '' });
	let editMeasureKey = $state<string | null>(null);
	let editMeasureError = $state('');

	function saveEditMeasure() {
		if (editMeasureKey === null) return;
		const name = editMeasure.name.trim();
		const problem = measurementNameProblem(template, name, editMeasure.from);
		if (problem) return (editMeasureError = problemText(problem, name));
		const m = [...template.angles, ...(template.distances ?? [])].find((x) => x.name === editMeasure.from);
		if (m) {
			if (editMeasure.description.trim()) m.description = editMeasure.description.trim();
			else delete m.description;
		}
		if (name !== editMeasure.from) renameMeasurement(template, editMeasure.from, name);
		editMeasureKey = null;
		onChange();
	}

	function removeMeasurement(m: CephAngleDef | CephDistanceDef) {
		if (!confirmDelete(measurementLabel(m.name), [])) return;
		deleteMeasurement(template, m.name);
		onChange();
	}

	function toggleMeasurementVisible(m: CephAngleDef | CephDistanceDef) {
		m.visible = !m.visible;
		onChange();
	}

	let descKey = $state<string | null>(null);
	let descOpen = $state(false);
	$effect(() => {
		if (!descOpen) descKey = null;
	});

	function saveDescriptions(desc: CephMeasurementDescription) {
		if (!descKey) return;
		template.measurementDescriptions = { ...(template.measurementDescriptions ?? {}), [descKey]: desc };
		onChange();
	}

	const hasTexts = (name: string) => {
		const d = template.measurementDescriptions?.[name];
		return !!d && Object.values(d).some((v) => !!v?.trim());
	};

	/** Focus a form's first field when it opens (the `autofocus` attribute isn't applied to inserted elements). */
	function focusOnMount(el: HTMLElement) {
		queueMicrotask(() => el.focus());
	}

	function onFormKey(e: KeyboardEvent, submit: () => void, cancel: () => void) {
		if (e.key === 'Enter' && !(e.target instanceof HTMLTextAreaElement)) {
			e.preventDefault();
			submit();
		} else if (e.key === 'Escape') {
			e.preventDefault();
			e.stopPropagation();
			cancel();
		}
	}
</script>

{#snippet eye(visible: boolean, onclick: () => void)}
	<button type="button" class={iconBtn} title={visible ? t.hide : t.show} aria-label={visible ? t.hide : t.show} aria-pressed={visible} {onclick}>
		{#if visible}
			<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="h-3.5 w-3.5"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" /><circle cx="12" cy="12" r="3" /></svg>
		{:else}
			<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="h-3.5 w-3.5"><path d="M9.88 9.88a3 3 0 1 0 4.24 4.24" /><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" /><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61" /><line x1="2" x2="22" y1="2" y2="22" /></svg>
		{/if}
	</button>
{/snippet}

{#snippet pencil(onclick: () => void, disabled: boolean, title: string)}
	<button type="button" class={iconBtn} {title} aria-label={title} {disabled} {onclick}>
		<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="h-3.5 w-3.5"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" /></svg>
	</button>
{/snippet}

{#snippet trash(onclick: () => void, disabled: boolean, title: string)}
	<button type="button" class="{iconBtn} hover:!text-critical" {title} aria-label={title} {disabled} {onclick}>
		<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="h-3.5 w-3.5"><path d="M3 6h18" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" /><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /></svg>
	</button>
{/snippet}

{#snippet sectionHead(title: string, count: number, open: boolean, toggle: (() => void) | null)}
	<div class="flex items-center gap-2 border-b border-border bg-muted/30 px-3 py-2">
		<span class="text-sm font-semibold text-foreground">{title}</span>
		<span class="text-xs text-muted-foreground">{count}</span>
		<span class="flex-1"></span>
		{#if toggle}
			<button type="button" class="flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-primary hover:bg-primary/10" aria-expanded={open} onclick={toggle}>
				<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" class="h-3 w-3"><path d="M12 5v14M5 12h14" /></svg>
				{i18n.t.actions.new}
			</button>
		{/if}
	</div>
{/snippet}

{#snippet pointSelect(value: string, set: (v: string) => void, label: string)}
	<label class="flex min-w-0 flex-1 flex-col gap-1 text-[11px] font-medium text-muted-foreground">
		{label}
		<select class={field} {value} onchange={(e) => set((e.currentTarget as HTMLSelectElement).value)}>
			<option value="">{t.choose}</option>
			{#each nonFreehand as p, i (`${i}:${p.name}`)}
				<option value={p.name}>{tr(p.name)}{landmarkLabel(p).label !== p.name ? ` — ${landmarkLabel(p).label}` : ''}</option>
			{/each}
		</select>
	</label>
{/snippet}

{#snippet lineSelect(value: string, set: (v: string) => void, label: string)}
	<label class="flex min-w-0 flex-1 flex-col gap-1 text-[11px] font-medium text-muted-foreground">
		{label}
		<select class={field} {value} onchange={(e) => set((e.currentTarget as HTMLSelectElement).value)}>
			<option value="">{t.choose}</option>
			{#each template.lines as l, i (`${i}:${l.name}`)}
				<option value={l.name}>{tr(l.name)}</option>
			{/each}
		</select>
	</label>
{/snippet}

{#snippet colorMenu(target: string, current: string)}
	<div class="flex flex-wrap items-center gap-1 px-3 pb-2 text-[11px]">
		<span class="mr-1 font-medium text-muted-foreground">{target === '*' ? t.allColors : t.color}</span>
		{#each LINE_COLORS as c (c.key)}
			<button type="button" class="flex items-center gap-1 rounded border px-1.5 py-0.5 hover:bg-muted {current === c.value ? 'border-primary' : 'border-border'}" onclick={() => setColor(target, c.value)}>
				<span class="h-2.5 w-2.5 shrink-0 rounded-full border border-border" style="background: {c.swatch};"></span>
				{t.colors[c.key]}
			</button>
		{/each}
		<label class="flex cursor-pointer items-center gap-1 rounded border border-border px-1.5 py-0.5 hover:bg-muted" title={t.customColor}>
			<input type="color" class="h-3 w-3 cursor-pointer border-0 bg-transparent p-0" value={current && current.startsWith('#') ? current : '#22c55e'} onchange={(e) => setColor(target, (e.currentTarget as HTMLInputElement).value)} />
			{t.customColor}
		</label>
	</div>
{/snippet}

{#snippet measurementRows(list: (CephAngleDef | CephDistanceDef)[], unit: string)}
	{#if !list.length}
		<p class="px-3 py-3 text-xs text-muted-foreground">{t.empty}</p>
	{/if}
	{#each list as m, i (`${i}:${m.name}`)}
		{@const norm = normFor(template, m)}
		<div class="group border-b border-border/60 px-3 py-2 last:border-b-0 {m.visible ? '' : 'opacity-60'}">
			{#if editMeasureKey === m.name}
				<!-- svelte-ignore a11y_no_static_element_interactions -->
				<div class="grid gap-1.5" onkeydown={(e) => onFormKey(e, saveEditMeasure, () => (editMeasureKey = null))}>
					<input class={field} bind:value={editMeasure.name} aria-label={t.name} use:focusOnMount />
					<input class={field} bind:value={editMeasure.description} placeholder={t.descriptionPlaceholder} aria-label={t.description} />
					{#if editMeasureError}<p class="text-[11px] text-critical">{editMeasureError}</p>{/if}
					<div class="flex justify-end gap-1.5">
						<button type="button" class={smallBtn} onclick={() => (editMeasureKey = null)}>{i18n.t.actions.cancel}</button>
						<button type="button" class="{smallBtn} border-primary bg-primary text-primary-foreground hover:bg-primary/90" onclick={saveEditMeasure}>{i18n.t.actions.save}</button>
					</div>
				</div>
			{:else}
				<div class="flex items-start gap-2">
					<div class="min-w-0 flex-1">
						<div class="flex items-baseline gap-1.5">
							<span class="truncate text-sm font-medium text-foreground">{measurementLabel(m.name)}</span>
							{#if measurementLabel(m.name) !== tr(m.name)}<span class="truncate text-[11px] text-muted-foreground">{tr(m.name)}</span>{/if}
						</div>
						<div class="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground">
							<span class="rounded border border-border px-1 py-px">{m.isCustom ? t.custom : t.builtIn}</span>
							{#if m.isCustom}<span class="truncate">{measurementDefinition(m)}</span>{/if}
							{#if normEditKey === m.name}
								<!-- svelte-ignore a11y_no_static_element_interactions -->
								<span class="flex items-center gap-1" onkeydown={(e) => onFormKey(e, saveNormEdit, () => (normEditKey = null))}>
									{t.norm}
									<input class="h-6 w-14 rounded border border-border bg-background px-1 font-mono text-[11px]" bind:value={normDraft.value} aria-label={t.norm} use:focusOnMount />
									±
									<input class="h-6 w-12 rounded border border-border bg-background px-1 font-mono text-[11px]" bind:value={normDraft.sd} aria-label={t.sd} />
									{unitOf(m, unit)}
									<button type="button" class="rounded px-1 text-primary hover:bg-primary/10" onclick={saveNormEdit}>{i18n.t.actions.save}</button>
								</span>
							{:else}
								<button type="button" class="rounded px-1 font-mono hover:bg-muted hover:text-foreground" title={t.norm} onclick={() => startNormEdit(m)}>
									{norm ? `${t.norm} ${t.normText.replace('{v}', num(norm.value)).replace('{sd}', num(norm.deviation))} ${unitOf(m, unit)}` : `${t.norm}: ${t.noNorm}`}
								</button>
							{/if}
						</div>
						{#if m.description && m.isCustom}<p class="mt-0.5 text-[11px] text-muted-foreground">{m.description}</p>{/if}
					</div>
					<div class="flex shrink-0 items-center">
						<button type="button" class="{iconBtn} {hasTexts(m.name) ? '!text-primary' : ''}" title={hasTexts(m.name) ? t.textsCustomised : t.texts} aria-label={t.texts} onclick={() => { descKey = m.name; descOpen = true; }}>
							<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="h-3.5 w-3.5"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>
						</button>
						{#if !structureLocked}
							{@render eye(m.visible, () => toggleMeasurementVisible(m))}
							{@render pencil(() => { editMeasure = { from: m.name, name: m.name, description: m.description ?? '' }; editMeasureKey = m.name; editMeasureError = ''; }, !m.isCustom, m.isCustom ? i18n.t.actions.edit : t.protectedHint)}
							{@render trash(() => removeMeasurement(m), false, i18n.t.actions.delete)}
						{/if}
					</div>
				</div>
			{/if}
		</div>
	{/each}
{/snippet}

{#if structureLocked}
	<p class="mb-4 rounded-md border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">{t.lockedStandard}</p>
{/if}

<div class="@container">
<div class="grid items-start gap-4 @min-[720px]:grid-cols-2">
	<!-- ── Points ── -->
	<section class="overflow-hidden rounded-lg border border-border bg-card">
		{@render sectionHead(t.points, nonFreehand.length, pointFormOpen, structureLocked ? null : () => { pointFormOpen = !pointFormOpen; resetPointForm(); })}
		{#if pointFormOpen}
			<!-- svelte-ignore a11y_no_static_element_interactions -->
			<div class="grid gap-2 border-b border-border bg-muted/20 p-3" onkeydown={(e) => onFormKey(e, submitPoint, () => (pointFormOpen = false))}>
				<div class="flex gap-2">
					<label class="flex min-w-0 flex-1 flex-col gap-1 text-[11px] font-medium text-muted-foreground">
						{t.name}
						<input data-ceph-new-point class={field} bind:value={np.name} use:focusOnMount />
					</label>
					<label class="flex w-36 shrink-0 flex-col gap-1 text-[11px] font-medium text-muted-foreground">
						{t.type}
						<select class={field} bind:value={np.type}>
							{#each ['standard', 'reference', 'soft_tissue', 'intersection'] as const as k (k)}
								<option value={k}>{t.pointTypes[k]}</option>
							{/each}
						</select>
					</label>
				</div>
				<label class="flex flex-col gap-1 text-[11px] font-medium text-muted-foreground">
					{t.hint}
					<textarea class="{field} h-auto min-h-[52px] resize-none py-1.5" rows="2" bind:value={np.hint} placeholder={t.hintPlaceholder}></textarea>
				</label>
				{#if np.type === 'intersection'}
					<div class="grid gap-2 rounded-md border border-border bg-background/60 p-2">
						<div class="flex gap-1">
							{#each [{ k: 'line-line', label: t.calcLineLine }, { k: 'point-line', label: t.calcPointLine }] as const as o (o.k)}
								<button type="button" class="flex-1 rounded-md border px-2 py-1 text-[11px] {np.calc === o.k ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted-foreground hover:bg-muted'}" onclick={() => (np.calc = o.k)}>{o.label}</button>
							{/each}
						</div>
						{#if np.calc === 'line-line'}
							{#if template.lines.length < 2}
								<p class="text-[11px] text-muted-foreground">{t.needTwoLines}</p>
							{:else}
								<div class="flex gap-2">
									{@render lineSelect(np.l1, (v) => (np.l1 = v), t.firstLine)}
									{@render lineSelect(np.l2, (v) => (np.l2 = v), t.secondLine)}
								</div>
							{/if}
						{:else if !template.lines.length}
							<p class="text-[11px] text-muted-foreground">{t.needLine}</p>
						{:else}
							<div class="flex gap-2">
								{@render pointSelect(np.p, (v) => (np.p = v), t.point)}
								{@render lineSelect(np.l, (v) => (np.l = v), t.line)}
							</div>
						{/if}
					</div>
				{/if}
				{#if pointError}<p class="text-[11px] text-critical">{pointError}</p>{/if}
				<div class="flex justify-end gap-1.5">
					<button type="button" class={smallBtn} onclick={() => (pointFormOpen = false)}>{i18n.t.actions.cancel}</button>
					<button type="button" class="{smallBtn} border-primary bg-primary text-primary-foreground hover:bg-primary/90" onclick={submitPoint}>{i18n.t.actions.add}</button>
				</div>
			</div>
		{/if}
		<div class="max-h-[60vh] overflow-y-auto" onpointermove={onGripMove} onpointerup={onGripUp} onpointercancel={onGripUp} role="list">
			{#each nonFreehand as p, i (`${i}:${p.name}`)}
				{@const st = pointStatus(p)}
				{@const label = landmarkLabel(p).label}
				<div
					data-point-row={i}
					role="listitem"
					class="group flex items-start gap-1.5 border-b border-border/60 px-2 py-1.5 last:border-b-0 {dragOver === i && dragFrom !== null && dragFrom !== i ? 'bg-primary/10' : ''} {dragFrom === i ? 'opacity-50' : ''} {p.visible ? '' : 'opacity-60'}"
				>
					{#if !structureLocked}
						<span
							class="mt-1 flex h-5 w-4 shrink-0 cursor-grab touch-none items-center justify-center text-muted-foreground/60 hover:text-foreground"
							title={t.dragToReorder}
							onpointerdown={(e) => onGripDown(e, i)}
							role="presentation"
						>
							<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" class="h-3.5 w-3.5"><circle cx="9" cy="6" r="1.6" /><circle cx="15" cy="6" r="1.6" /><circle cx="9" cy="12" r="1.6" /><circle cx="15" cy="12" r="1.6" /><circle cx="9" cy="18" r="1.6" /><circle cx="15" cy="18" r="1.6" /></svg>
						</span>
					{/if}
					{#if editPointKey === p.name}
						<!-- svelte-ignore a11y_no_static_element_interactions -->
						<div class="grid min-w-0 flex-1 gap-1.5 py-0.5" onkeydown={(e) => onFormKey(e, saveEditPoint, () => (editPointKey = null))}>
							<input class={field} bind:value={() => tr(editPoint.name), (v) => (editPoint.name = v)} aria-label={t.name} use:focusOnMount disabled={PROTECTED_LANDMARK_NAMES.has(p.name)} title={PROTECTED_LANDMARK_NAMES.has(p.name) ? t.protectedHint : ''} />
							<textarea class="{field} h-auto min-h-[44px] resize-none py-1.5" rows="2" bind:value={() => pointDescription(editPoint.from, editPoint.hint, ALL_POINTS), (v) => (editPoint.hint = v)} placeholder={t.hintPlaceholder} aria-label={t.hint}></textarea>
							{#if editPointError}<p class="text-[11px] text-critical">{editPointError}</p>{/if}
							<div class="flex justify-end gap-1.5">
								<button type="button" class={smallBtn} onclick={() => (editPointKey = null)}>{i18n.t.actions.cancel}</button>
								<button type="button" class="{smallBtn} border-primary bg-primary text-primary-foreground hover:bg-primary/90" onclick={saveEditPoint}>{i18n.t.actions.save}</button>
							</div>
						</div>
					{:else}
						<div class="min-w-0 flex-1 py-0.5">
							<div class="flex flex-wrap items-center gap-1.5">
								<span class="text-sm font-medium text-foreground">{tr(p.name)}</span>
								{#if label !== p.name}<span class="truncate text-[11px] text-muted-foreground">{label}</span>{/if}
								<span class="rounded px-1.5 py-px text-[10px] font-medium {typeTone[p.type] ?? typeTone.standard}">{t.pointTypes[p.type]}</span>
								{#if st}<span class="rounded border px-1.5 py-px text-[10px] font-medium {st.tone}">{st.label}</span>{/if}
							</div>
							{#if p.type === 'intersection' && construction(p)}
								<p class="mt-0.5 text-[11px] text-muted-foreground">{t.calcFrom} {construction(p)}</p>
							{/if}
						</div>
						<div class="flex shrink-0 items-center">
							{#if onPlace && p.type !== 'intersection'}
								<button type="button" class="rounded-md px-1.5 py-1 text-[11px] font-medium text-primary hover:bg-primary/10" onclick={() => onPlace?.(p.name)}>
									{placed?.has(p.name) ? t.replace : t.place}
								</button>
							{/if}
							{#if !structureLocked}
								{@render eye(p.visible, () => togglePointVisible(p))}
								{@render pencil(() => startEditPoint(p), isPermanentPoint(p.name), isPermanentPoint(p.name) ? t.permanentHint : i18n.t.actions.edit)}
								{@render trash(() => removePoint(p), isPermanentPoint(p.name), isPermanentPoint(p.name) ? t.permanentHint : i18n.t.actions.delete)}
							{/if}
						</div>
					{/if}
				</div>
			{/each}
		</div>
	</section>

	<!-- ── Lines ── -->
	<section class="overflow-hidden rounded-lg border border-border bg-card">
		{@render sectionHead(t.lines, template.lines.length, lineFormOpen, structureLocked ? null : () => { lineFormOpen = !lineFormOpen; nl = { name: '', a: '', b: '' }; lineError = ''; })}
		{#if !structureLocked && template.lines.length}
			<!-- Classic "Global Line Controls" -->
			<div class="flex flex-wrap items-center gap-1.5 border-b border-border px-3 py-2">
				<button type="button" class={smallBtn} onclick={() => { const v = !allLinesVisible; for (const l of template.lines) l.visible = v; onChange(); }}>{allLinesVisible ? t.hideAll : t.showAll}</button>
				<button type="button" class={smallBtn} onclick={() => { const v = !anyExtended; for (const l of template.lines) l.extendedMode = v; onChange(); }}>{anyExtended ? t.shortenAll : t.extendAll}</button>
				<button type="button" class="{smallBtn} {colorFor === '*' ? 'bg-muted' : ''}" aria-expanded={colorFor === '*'} onclick={() => (colorFor = colorFor === '*' ? null : '*')}>{t.allColors}</button>
			</div>
			{#if colorFor === '*'}<div class="border-b border-border pt-2">{@render colorMenu('*', '')}</div>{/if}
		{/if}
		{#if lineFormOpen}
			<!-- svelte-ignore a11y_no_static_element_interactions -->
			<div class="grid gap-2 border-b border-border bg-muted/20 p-3" onkeydown={(e) => onFormKey(e, submitLine, () => (lineFormOpen = false))}>
				{#if nonFreehand.length < 2}
					<p class="text-[11px] text-muted-foreground">{t.needTwoPoints}</p>
				{:else}
					<label class="flex flex-col gap-1 text-[11px] font-medium text-muted-foreground">
						{t.name}
						<input class={field} bind:value={nl.name} use:focusOnMount />
					</label>
					<div class="flex gap-2">
						{@render pointSelect(nl.a, (v) => (nl.a = v), t.firstPoint)}
						{@render pointSelect(nl.b, (v) => (nl.b = v), t.secondPoint)}
					</div>
					{#if lineError}<p class="text-[11px] text-critical">{lineError}</p>{/if}
					<div class="flex justify-end gap-1.5">
						<button type="button" class={smallBtn} onclick={() => (lineFormOpen = false)}>{i18n.t.actions.cancel}</button>
						<button type="button" class="{smallBtn} border-primary bg-primary text-primary-foreground hover:bg-primary/90" onclick={submitLine}>{i18n.t.actions.add}</button>
					</div>
				{/if}
			</div>
		{/if}
		<div class="max-h-[60vh] overflow-y-auto">
			{#if !template.lines.length}
				<p class="px-3 py-3 text-xs text-muted-foreground">{t.empty}</p>
			{/if}
			{#each template.lines as l, i (`${i}:${l.name}`)}
				{@const len = lineLength(l.pointNames[0], l.pointNames[1])}
				<div class="border-b border-border/60 last:border-b-0">
				<div class="flex items-center gap-2 px-3 py-1.5 {l.visible ? '' : 'opacity-60'}">
					{#if editLineKey === l.name}
						<!-- svelte-ignore a11y_no_static_element_interactions -->
						<div class="grid min-w-0 flex-1 gap-1.5 py-0.5" onkeydown={(e) => onFormKey(e, saveEditLine, () => (editLineKey = null))}>
								<input class={field} bind:value={() => tr(editLine.name), (v) => (editLine.name = v)} aria-label={t.name} use:focusOnMount />
							{#if editLineError}<p class="text-[11px] text-critical">{editLineError}</p>{/if}
							<div class="flex justify-end gap-1.5">
								<button type="button" class={smallBtn} onclick={() => (editLineKey = null)}>{i18n.t.actions.cancel}</button>
								<button type="button" class="{smallBtn} border-primary bg-primary text-primary-foreground hover:bg-primary/90" onclick={saveEditLine}>{i18n.t.actions.save}</button>
							</div>
						</div>
					{:else}
						<button
							type="button"
							class="flex h-6 w-6 shrink-0 items-center justify-center rounded-md hover:bg-muted disabled:pointer-events-none {colorFor === l.name ? 'bg-muted' : ''}"
							title={t.color}
							aria-label={t.color}
							aria-expanded={colorFor === l.name}
							disabled={structureLocked}
							onclick={() => (colorFor = colorFor === l.name ? null : l.name)}
						>
							<span class="h-1 w-4 rounded" style="background: {l.color || '#9ca3af'};"></span>
						</button>
						<div class="min-w-0 flex-1">
							<div class="truncate text-sm font-medium text-foreground">{tr(l.name)}</div>
							<div class="text-[11px] text-muted-foreground">{tr(l.pointNames[0])} – {tr(l.pointNames[1])}{len ? ` · ${len}` : ''}</div>
						</div>
						{#if !structureLocked}
							<div class="flex shrink-0 items-center">
								{@render eye(l.visible, () => { l.visible = !l.visible; onChange(); })}
								<button type="button" class={iconBtn} title={l.extendedMode ? t.extended : t.pointToPoint} aria-label={l.extendedMode ? t.extended : t.pointToPoint} aria-pressed={!!l.extendedMode} onclick={() => { l.extendedMode = !l.extendedMode; onChange(); }}>
									{#if l.extendedMode}
										<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="h-3.5 w-3.5"><path d="M8 3H5a2 2 0 0 0-2 2v3" /><path d="M21 8V5a2 2 0 0 0-2-2h-3" /><path d="M3 16v3a2 2 0 0 0 2 2h3" /><path d="M16 21h3a2 2 0 0 0 2-2v-3" /></svg>
									{:else}
										<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="h-3.5 w-3.5"><path d="m8 3-4 4 4 4" /><path d="M4 7h16" /><path d="m16 21 4-4-4-4" /><path d="M20 17H4" /></svg>
									{/if}
								</button>
								{@render pencil(() => { editLine = { from: l.name, name: l.name }; editLineKey = l.name; editLineError = ''; }, false, i18n.t.actions.edit)}
								{@render trash(() => removeLine(l.name), false, i18n.t.actions.delete)}
							</div>
						{/if}
					{/if}
				</div>
				{#if colorFor === l.name}{@render colorMenu(l.name, l.color ?? '')}{/if}
				</div>
			{/each}
		</div>
	</section>

	<!-- ── Angles & Distances ── -->
	{#each [{ kind: 'angle', title: t.angles, list: template.angles, unit: '°' }, { kind: 'distance', title: t.distances, list: template.distances ?? [], unit: 'mm' }] as const as sec (sec.kind)}
		{@const builtins = sec.kind === 'angle' ? missing.angles : missing.distances}
		<section class="overflow-hidden rounded-lg border border-border bg-card">
			{@render sectionHead(sec.title, sec.list.length, measureForm === sec.kind, structureLocked ? null : () => openMeasureForm(sec.kind))}
			{#if measureForm === sec.kind}
				<!-- svelte-ignore a11y_no_static_element_interactions -->
				<div class="grid gap-2 border-b border-border bg-muted/20 p-3" onkeydown={(e) => onFormKey(e, () => submitMeasurement(sec.kind), () => (measureForm = null))}>
					<div class="flex gap-2">
						<label class="flex min-w-0 flex-1 flex-col gap-1 text-[11px] font-medium text-muted-foreground">
							{t.name}
								<input class={field} bind:value={nm.name} use:focusOnMount />
						</label>
						<label class="flex w-44 shrink-0 flex-col gap-1 text-[11px] font-medium text-muted-foreground">
							{t.type}
							{#if sec.kind === 'angle'}
								<select class={field} bind:value={nm.angleType}>
									<option value="line_line">{t.angleTypes.line_line}</option>
									<option value="three_point">{t.angleTypes.three_point}</option>
								</select>
							{:else}
								<select class={field} bind:value={nm.distType}>
									<option value="point_point">{t.distanceTypes.point_point}</option>
									<option value="point_line">{t.distanceTypes.point_line}</option>
								</select>
							{/if}
						</label>
					</div>
					<input class={field} bind:value={nm.description} placeholder={t.descriptionPlaceholder} aria-label={t.description} />
					{#if sec.kind === 'angle' && nm.angleType === 'line_line'}
						{#if template.lines.length < 2}
							<p class="text-[11px] text-muted-foreground">{t.needTwoLines}</p>
						{:else}
							<div class="flex gap-2">
								{@render lineSelect(nm.l1, (v) => (nm.l1 = v), t.firstLine)}
								{@render lineSelect(nm.l2, (v) => (nm.l2 = v), t.secondLine)}
							</div>
						{/if}
					{:else if sec.kind === 'angle'}
						<div class="flex gap-2">
							{@render pointSelect(nm.p1, (v) => (nm.p1 = v), t.firstPoint)}
							{@render pointSelect(nm.p2, (v) => (nm.p2 = v), t.vertexPoint)}
							{@render pointSelect(nm.p3, (v) => (nm.p3 = v), t.secondPoint)}
						</div>
					{:else if nm.distType === 'point_point'}
						<div class="flex gap-2">
							{@render pointSelect(nm.p1, (v) => (nm.p1 = v), t.firstPoint)}
							{@render pointSelect(nm.p2, (v) => (nm.p2 = v), t.secondPoint)}
						</div>
					{:else if !template.lines.length}
						<p class="text-[11px] text-muted-foreground">{t.needLine}</p>
					{:else}
						<div class="flex gap-2">
							{@render pointSelect(nm.p1, (v) => (nm.p1 = v), t.point)}
							{@render lineSelect(nm.l1, (v) => (nm.l1 = v), t.line)}
						</div>
					{/if}
					<div class="flex items-end gap-2">
						<label class="flex w-24 flex-col gap-1 text-[11px] font-medium text-muted-foreground">
							{t.norm} ({sec.unit})
							<input class={field} inputmode="decimal" bind:value={nm.norm} placeholder="0" />
						</label>
						<label class="flex w-24 flex-col gap-1 text-[11px] font-medium text-muted-foreground">
							± {t.sd}
							<input class={field} inputmode="decimal" bind:value={nm.sd} placeholder="0" />
						</label>
					</div>
					{#if measureError}<p class="text-[11px] text-critical">{measureError}</p>{/if}
					<div class="flex justify-end gap-1.5">
						<button type="button" class={smallBtn} onclick={() => (measureForm = null)}>{i18n.t.actions.cancel}</button>
						<button type="button" class="{smallBtn} border-primary bg-primary text-primary-foreground hover:bg-primary/90" onclick={() => submitMeasurement(sec.kind)}>{i18n.t.actions.add}</button>
					</div>
				</div>
			{/if}
			{#if !structureLocked && builtins.length}
				<div class="border-b border-border px-3 py-2">
					<select
						class={field}
						aria-label={t.addBuiltIn}
						value=""
						onchange={(e) => {
							const el = e.currentTarget as HTMLSelectElement;
							addBuiltinMeasurement(el.value, sec.kind);
							el.value = '';
						}}
					>
						<option value="">{t.addBuiltIn}</option>
						{#each builtins as b (b.name)}
							<option value={b.name}>{measurementLabel(b.name)}</option>
						{/each}
					</select>
					{#if builtinNote?.kind === sec.kind}
						<p class="mt-1.5 text-[11px] text-muted-foreground">{builtinNote.text}</p>
					{/if}
				</div>
			{/if}
			<div class="max-h-[60vh] overflow-y-auto">
				{@render measurementRows(sec.list, sec.unit)}
			</div>
		</section>
	{/each}
</div>

{#if descKey}
	{#key descKey}
		<CephDescriptionDialog
			bind:open={descOpen}
			label={measurementLabel(descKey)}
			initial={template.measurementDescriptions?.[descKey] ?? {}}
			onSave={saveDescriptions}
		/>
	{/key}
{/if}
</div>
