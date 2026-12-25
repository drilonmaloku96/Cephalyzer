<script lang="ts">
	/**
	 * The cephalometric tool — DentVault's ceph route (`routes/patients/[patient_id]/ceph`)
	 * without the patient record around it: the analysis is one .ceph file anywhere on this
	 * computer (lib/standalone/store.ts). Same layout, interaction and keys; port changes made
	 * there by hand. Dark stage + floating Landmarks panel + static Measurements sidebar.
	 */
	import { unitSuffix } from '$lib/services/ceph/units';
	import { onDestroy, onMount, untrack } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import type { CephAnalysisChartData, CephMeasurementDescription, CephTemplate } from '$lib/types';
	import { cephTemplates } from '$lib/stores/cephTemplates.svelte';
	import { prefs } from '$lib/stores/prefs.svelte';
	import { dirOf, exists, fileName as nameOf, joinPath } from '$lib/services/files';
	import { formatDate } from '$lib/utils';
	import { i18n } from '$lib/i18n';
	import {
		allPoints,
		calibrationScale,
		computeResults,
		highlightGeometry,
		placementOrder,
		DEFAULT_CALIBRATION_MM,
	} from '$lib/services/ceph/analysis';
	import { CALIBRATION_POINTS, MEASUREMENT_LABELS, landmarkCode } from '$lib/services/ceph/standard-template';
	import { OVERLAY_KEYS, OVERLAY_REQUIRES, buildOverlays, type CephOverlayKey } from '$lib/services/ceph/overlays';
	import type { XY } from '$lib/services/ceph/geometry';
	import type { EmbeddedImage } from '$lib/services/ceph/ceph-file';
	import { prepareEmbeddedImage, saveAnalysis, type OpenedAnalysis } from '$lib/standalone/store';
	import { generateCephPdf, renderTracingImage } from '$lib/services/ceph/ceph-pdf';
	import { HARMONY_COLUMNS } from '$lib/services/ceph/harmony';
	import FullScreenView from '$lib/components/ui/FullScreenView.svelte';
	import FloatingPanel from '$lib/components/ui/FloatingPanel.svelte';
	import ImageViewport from '$lib/components/imaging/ImageViewport.svelte';
	import CephTracingLayer from '$lib/components/ceph/CephTracingLayer.svelte';
	import CephLandmarkPanel from '$lib/components/ceph/CephLandmarkPanel.svelte';
	import CephMeasurementsPanel from '$lib/components/ceph/CephMeasurementsPanel.svelte';
	import HarmonyBoxPanel from '$lib/components/ceph/HarmonyBoxPanel.svelte';
	import CephDescriptionDialog from '$lib/components/ceph/CephDescriptionDialog.svelte';
	import CephConfigEditor from '$lib/components/ceph/CephConfigEditor.svelte';
	import { scrollIndicator } from '$lib/actions/scrollIndicator';
	import { SHOWN_COLORS, readViewPrefs, writeViewPrefs } from '$lib/services/ceph/view-prefs';
	import type { ShownMeasurement } from '$lib/services/ceph/analysis';
	import { cloneTemplate, emptyTemplate, sameContent } from '$lib/services/ceph/templates';
	import { Dialog, DialogContent, DialogHeader, DialogTitle } from '$lib/components/ui/dialog';
	import { Button } from '$lib/components/ui/button';
	import ExportDialog, { type ExportRequest } from './ExportDialog.svelte';
	import PatientDialog from './PatientDialog.svelte';

	const t = $derived(i18n.t.ceph);
	const ts = $derived(i18n.t.tool);

	let {
		opened,
		active = true,
		onClose,
		onCompare,
	}: {
		opened: OpenedAnalysis;
		/** false = another screen covers the tool: nothing drawn, no keys, but its state (undo history, selection) stays */
		active?: boolean;
		onClose: () => void;
		onCompare: () => void;
	} = $props();

	// ── Loaded state ───────────────────────────────────────────────────────────
	const initial = untrack(() => opened);
	let patientName = $state(initial.patientName);
	/** Date of the X-ray */
	let date = $state(initial.date);
	let data = $state<CephAnalysisChartData | null>(initial.data);
	const image = initial.image;
	/** Image copy for the .ceph — kept from the file when there is no X-ray, else built from it on first save. */
	let embedded = initial.embedded;
	/** The .ceph exists (a new analysis gets its file with the first change) */
	let onDisk = $state(initial.onDisk);
	let notice = $state(
		initial.unreadable ? i18n.t.tool.unreadableNotice.replace('{old}', initial.unreadable).replace('{file}', nameOf(initial.data.file)) : '',
	);
	let patientOpen = $state(false);
	let exportOpen = $state(false);

	let brightness = $state(100);
	let contrast = $state(100);

	// ── Interaction state ──────────────────────────────────────────────────────
	/** Landmark armed for placement: the next click on the image places it. */
	let activeName = $state<string | null>(null);
	/** Placed landmark selected with the selection tool (ring, arrow nudge) — clicks don't move it. */
	let selected = $state<string | null>(null);
	const skipped = new SvelteSet<string>();
	// What is shown — remembered per computer (view-prefs.ts); overlays start hidden, as in classic
	const viewPrefs = readViewPrefs();
	let layers = $state({ ...viewPrefs.layers });
	let overlayVisibility = $state<Record<CephOverlayKey, boolean>>(
		Object.fromEntries(OVERLAY_KEYS.map((k) => [k, viewPrefs.overlays[k] ?? true])) as Record<CephOverlayKey, boolean>,
	);
	/** Measurements whose construction is drawn (several at once), in the order switched on. */
	let shownKeys = $state<string[]>([...viewPrefs.shown]);
	let overlayMenuOpen = $state(false);
	let measureMode = $state(false);
	let pendingFreehand = $state<XY | null>(null);
	let landmarksPanelOpen = $state(true);
	let harmonyOpen = $state(false);
	let harmonyOffset = $state(0);
	let includeHarmony = $state(readPref('ceph_pdf_harmony', true));
	// Classic right-panel toggle (hide the measurements to give the X-ray more room)
	let sidebarOpen = $state(readPref('ceph_sidebar_open', true));
	let linesMenuOpen = $state(false);
	let shortcutsOpen = $state(false);
	let configOpen = $state(false);
	/** Freehand distance to rename right after measuring it (classic asked for a name). */
	let renameRequest = $state<string | null>(null);
	let descKey = $state<string | null>(null);
	let descOpen = $state(false);
	$effect(() => {
		if (!descOpen) descKey = null;
	});

	// Lines / overlays menus close on a click outside them (deferred: the opening click is still bubbling)
	$effect(() => {
		if (!linesMenuOpen && !overlayMenuOpen) return;
		const onDown = (e: PointerEvent) => {
			const target = e.target as HTMLElement | null;
			if (!target?.closest?.('[data-lines-menu]')) linesMenuOpen = false;
			if (!target?.closest?.('[data-overlay-menu]')) overlayMenuOpen = false;
		};
		const timer = setTimeout(() => document.addEventListener('pointerdown', onDown), 0);
		return () => {
			clearTimeout(timer);
			document.removeEventListener('pointerdown', onDown);
		};
	});

	// ── Save state ─────────────────────────────────────────────────────────────
	let saving = $state(false);
	let savedAt = $state<Date | null>(null);
	let saveError = $state(false);
	let generating = $state(false);
	let feedback = $state<{ kind: 'success' | 'error'; text: string; pdf?: string } | null>(null);

	function readPref(key: string, fallback: boolean): boolean {
		try {
			const v = localStorage.getItem(key);
			return v === null ? fallback : v === '1';
		} catch {
			return fallback;
		}
	}
	function writePref(key: string, v: boolean) {
		try {
			localStorage.setItem(key, v ? '1' : '0');
		} catch {
			/* per-computer convenience only */
		}
	}

	// ── Derived analysis state ─────────────────────────────────────────────────
	const definition = $derived<CephTemplate | null>(data?.definition ?? null);
	const points = $derived(data ? allPoints(data.definition, data.landmarks) : new Map<string, XY>());
	const overlayPaths = $derived(layers.overlays ? buildOverlays(points, overlayVisibility) : []);
	const placed = $derived(new Set(data ? Object.keys(data.landmarks) : []));
	const constructed = $derived(
		new Set(data ? data.definition.points.filter((p) => p.type === 'intersection' && points.has(p.name)).map((p) => p.name) : []),
	);
	const scale = $derived(data ? calibrationScale(data.landmarks, data.calibrationMm) : null);
	const results = $derived(data ? computeResults(data.definition, data.landmarks, data.calibrationMm, data.freehand) : []);
	const colorOf = (key: string) => SHOWN_COLORS[Math.max(0, shownKeys.indexOf(key)) % SHOWN_COLORS.length];
	const shown = $derived.by<ShownMeasurement[]>(() => {
		if (!data) return [];
		const out: ShownMeasurement[] = [];
		for (const key of shownKeys) {
			const r = results.find((x) => x.key === key);
			const geometry = r && r.value !== null ? highlightGeometry(data.definition, key, data.landmarks) : null;
			if (r && geometry) out.push({ key, color: colorOf(key), label: `${r.label} ${Math.round(r.value! * 10) / 10}${unitSuffix(r.unit)}`, geometry });
		}
		return out;
	});
	const harmonyValues = $derived(Object.fromEntries(HARMONY_COLUMNS.map((c) => [c.key, results.find((r) => r.key === c.key)?.value ?? null])));
	const order = $derived(data ? placementOrder(data.definition).map((p) => p.name) : []);
	/** The active landmark when it is already placed (selection ring, arrow nudge). */
	const selectedName = $derived(
		activeName && data?.landmarks[activeName] ? activeName : selected && data?.landmarks[selected] ? selected : null,
	);
	const fileName = $derived(data ? nameOf(data.file) : '');
	/** Title shows what the user opened: the X-ray, or the .ceph when there is none. */
	const titleName = $derived(data?.source ? nameOf(data.source) : fileName);
	const landmarkProgress = $derived(order.length ? (order.filter((n) => data?.landmarks[n]).length / order.length) * 100 : 0);
	const hiddenFreehand = $derived(new Set(data ? data.freehand.filter((f) => f.hidden).map((f) => f.id) : []));
	const visibleFreehand = $derived(data ? data.freehand.filter((f) => !f.hidden) : []);
	/** Custom three-point angles shown on the image with arc + value (classic canvas behaviour). */
	const angleLabels = $derived.by(() => {
		if (!data) return [];
		const out: { vertex: XY; p1: XY; p3: XY; text: string }[] = [];
		for (const a of data.definition.angles) {
			if (!a.visible || !a.isCustom || a.type !== 'three_point' || !a.pointNames) continue;
			const [p1, v, p3] = a.pointNames.map((n) => points.get(n));
			const value = results.find((r) => r.key === a.name)?.value;
			if (p1 && v && p3 && value != null) out.push({ vertex: v, p1, p3, text: `${value}°` });
		}
		return out;
	});
	function toggleShown(key: string) {
		if (shownKeys.includes(key)) shownKeys = shownKeys.filter((k) => k !== key);
		else {
			shownKeys = [...shownKeys, key];
			measureMode = false;
		}
	}

	/** Remembered view: kept for lines / measurements this analysis doesn't have, too. */
	$effect(() => {
		if (!data) return;
		const known = new Set([...data.definition.angles, ...(data.definition.distances ?? [])].map((m) => m.name));
		const prev = readViewPrefs();
		const lines = { ...prev.lines };
		for (const l of data.definition.lines) lines[l.name] = l.visible;
		writeViewPrefs({
			layers: { ...layers },
			overlays: { ...overlayVisibility },
			shown: [...shownKeys, ...prev.shown.filter((k) => !known.has(k) && !shownKeys.includes(k))],
			lines,
		});
	});

	function firstUnplaced(): string | null {
		if (!data) return null;
		return order.find((n) => !data!.landmarks[n] && !skipped.has(n)) ?? null;
	}

	// ── Load ───────────────────────────────────────────────────────────────────
	onMount(() => {
		// This computer's remembered line choice (a view setting — not saved unless something else changes)
		if (data) for (const l of data.definition.lines) if (l.name in viewPrefs.lines) l.visible = viewPrefs.lines[l.name];
		activeName = firstUnplaced();
		if (initial.onDisk) remember();
	});

	function remember() {
		if (data) prefs.addRecent({ path: data.file, patient: patientName, date });
	}

	// ── Autosave ───────────────────────────────────────────────────────────────
	let saveTimer: ReturnType<typeof setTimeout> | null = null;
	/** Saves run one after the other; a change made meanwhile is written by the next one. */
	let running: Promise<boolean> | null = null;
	/** Changed since the last successful write */
	let dirty = false;

	function hasContent(): boolean {
		return !!data && (Object.keys(data.landmarks).length > 0 || data.freehand.length > 0 || data.notes.trim() !== '' || onDisk);
	}

	function scheduleSave() {
		if (!hasContent()) return;
		dirty = true;
		if (saveTimer) clearTimeout(saveTimer);
		saveTimer = setTimeout(() => {
			saveTimer = null;
			void runSave();
		}, 1000);
	}

	async function runSave(): Promise<boolean> {
		while (running) await running;
		if (!data) return true;
		running = write();
		try {
			return await running;
		} finally {
			running = null;
		}
	}

	async function write(): Promise<boolean> {
		if (!data) return true;
		saving = true;
		dirty = false;
		try {
			embedded ??= await prepareEmbeddedImage(image);
			data.revision = await saveAnalysis({ data: $state.snapshot(data) as CephAnalysisChartData, patientName, date, embedded });
			savedAt = new Date();
			saveError = false;
			onDisk = true;
			remember();
			return true;
		} catch (e) {
			console.error('Saving the analysis failed:', e);
			dirty = true;
			saveError = true;
			return false;
		} finally {
			saving = false;
		}
	}

	/** Writes what is still pending. False when it could not be saved. */
	export async function flush(): Promise<boolean> {
		if (saveTimer) {
			clearTimeout(saveTimer);
			saveTimer = null;
		}
		if (running) await running;
		return dirty ? runSave() : true;
	}

	async function saveAs() {
		if (!data) return;
		const path = await window.desktop.saveDialog({ title: ts.saveAs, defaultPath: data.file, filters: [{ name: i18n.t.app.cephFilter, extensions: ['ceph'] }] });
		if (!path) return;
		while (running) await running;
		const previous = { file: data.file, analysisId: data.analysisId };
		data.file = /\.ceph$/i.test(path) ? path : `${path}.ceph`;
		// A second file is an analysis of its own
		if (onDisk && data.file !== previous.file) data.analysisId = crypto.randomUUID();
		dirty = true;
		if (!(await flush())) Object.assign(data, previous);
	}

	/** Menu commands (File menu / shortcuts). */
	export function command(name: string) {
		if (name === 'save') {
			if (data) void runSave();
		} else if (name === 'save-as') void saveAs();
		else if (name === 'export') exportOpen = true;
		else if (name === 'shortcuts') shortcutsOpen = true;
	}

	export function current() {
		return data ? { file: data.file, onDisk } : null;
	}

	function setPatient(name: string, d: string) {
		patientName = name;
		date = d;
		scheduleSave();
	}

	onDestroy(() => {
		// Normally flushed before leaving; a pending save still outlives the component
		if (saveTimer) void flush();
	});

	// ── Undo / redo (landmarks, freehand distances, calibration) ───────────────
	type Snapshot = Pick<CephAnalysisChartData, 'landmarks' | 'freehand' | 'calibrationMm'>;
	let undoStack: Snapshot[] = [];
	let redoStack: Snapshot[] = [];

	function snapshot(): Snapshot {
		const s = $state.snapshot(data!) as CephAnalysisChartData;
		return { landmarks: s.landmarks, freehand: s.freehand, calibrationMm: s.calibrationMm };
	}
	function pushUndo() {
		if (!data) return;
		undoStack.push(snapshot());
		if (undoStack.length > 50) undoStack.shift();
		redoStack = [];
	}
	function restore(s: Snapshot) {
		if (!data) return;
		data.landmarks = s.landmarks;
		data.freehand = s.freehand;
		data.calibrationMm = s.calibrationMm;
		scheduleSave();
	}
	/** After undo/redo: a landmark that just became unplaced is selected for re-placement; otherwise the selection stays. */
	function reselectAfter(before: Snapshot) {
		const unplaced = order.find((n) => before.landmarks[n] && !data!.landmarks[n]);
		if (unplaced) activeName = unplaced;
		else if (!activeName) activeName = firstUnplaced();
	}
	function undo() {
		const s = undoStack.pop();
		if (!s || !data) return;
		const before = snapshot();
		redoStack.push(before);
		restore(s);
		reselectAfter(before);
	}
	function redo() {
		const s = redoStack.pop();
		if (!s || !data) return;
		const before = snapshot();
		undoStack.push(before);
		restore(s);
		reselectAfter(before);
	}

	// ── Placement & editing ────────────────────────────────────────────────────
	const isCalibration = (n: string) => (CALIBRATION_POINTS as readonly string[]).includes(n);

	function placeAt(name: string, x: number, y: number) {
		if (!data) return;
		pushUndo();
		const replacing = !!data.landmarks[name];
		data.landmarks[name] = { x, y, placedBy: 'human' };
		skipped.delete(name);
		if (isCalibration(name) && data.calibrationMm === null && CALIBRATION_POINTS.every((n) => data!.landmarks[n])) {
			data.calibrationMm = DEFAULT_CALIBRATION_MM;
		}
		if (replacing) {
			// Re-placing a landmark takes one click, then it's back to the selection tool (classic)
			activeName = null;
			selected = name;
		} else {
			// Guided sequence: on to the next unplaced landmark
			activeName = firstUnplaced();
			selected = null;
		}
		scheduleSave();
	}

	function nextDistanceName(): string {
		const used = new Set(data?.freehand.map((f) => f.name));
		let n = (data?.freehand.length ?? 0) + 1;
		while (used.has(t.distanceName.replace('{n}', String(n)))) n++;
		return t.distanceName.replace('{n}', String(n));
	}

	/** Returns true when the click placed something (the viewport then shows the click ripple). */
	function handleImageClick(x: number, y: number): boolean {
		if (!data) return false;
		// Clicks beside the image place nothing
		if (x < 0 || y < 0 || x > data.imageWidth || y > data.imageHeight) return false;
		if (measureMode) {
			if (!pendingFreehand) {
				pendingFreehand = { x, y };
				return true;
			}
			if (Math.hypot(x - pendingFreehand.x, y - pendingFreehand.y) < 2) return false;
			pushUndo();
			const id = crypto.randomUUID();
			data.freehand.push({ id, name: nextDistanceName(), a: pendingFreehand, b: { x, y } });
			pendingFreehand = null;
			renameRequest = id;
			if (!sidebarOpen) setSidebar(true);
			scheduleSave();
			return true;
		}
		if (!activeName) {
			// Selection tool: a click on the image deselects
			selected = null;
			return false;
		}
		placeAt(activeName, x, y);
		return true;
	}

	// ── Pointer label ──────────────────────────────────────────────────────────
	let pointer = $state<{ x: number; y: number; flip: boolean; flipUp: boolean } | null>(null);
	/** Radius of the viewer's magnifier while shown (0 = off) — the label then sits outside the circle */
	let loupeRadius = $state(0);
	const pointerLabelShift = $derived.by(() => {
		if (!pointer) return '';
		if (loupeRadius) return `translate(-50%, ${pointer.flipUp ? `calc(-100% - ${loupeRadius + 8}px)` : `${loupeRadius + 8}px`})`;
		return `translate(${pointer.flip ? 'calc(-100% - 14px)' : '14px'}, 14px)`;
	});

	/** Tracks the pointer over the stage (layout px — root zoom divided out); hidden over chrome and while a button is held. */
	function onStagePointer(e: PointerEvent) {
		const el = e.currentTarget as HTMLElement;
		const target = e.target as HTMLElement | null;
		if (e.buttons || target?.closest?.('button, input, select, textarea, label, [data-viewport-chrome], [data-lines-menu], [data-overlay-menu]')) {
			pointer = null;
			return;
		}
		const zoom = parseFloat(document.documentElement.style.zoom || '1') || 1;
		const r = el.getBoundingClientRect();
		const x = (e.clientX - r.left) / zoom;
		const y = (e.clientY - r.top) / zoom;
		pointer = { x, y, flip: x > el.clientWidth - 90, flipUp: y > el.clientHeight - loupeRadius - 40 };
	}

	function onDrag(name: string, x: number, y: number) {
		const lm = data?.landmarks[name];
		if (!lm) return;
		lm.x = x;
		lm.y = y;
		lm.placedBy = 'human';
		scheduleSave();
	}

	function onFreehandDrag(id: string, end: 'a' | 'b', x: number, y: number) {
		const f = data?.freehand.find((d) => d.id === id);
		if (!f) return;
		f[end] = { x, y };
		scheduleSave();
	}

	function activate(name: string) {
		measureMode = false;
		pendingFreehand = null;
		activeName = name;
		selected = null;
	}

	/** Clicking (or dragging) a placed landmark on the image only selects it — it is not armed for re-placement. */
	function selectLandmark(name: string) {
		selected = name;
	}

	function skipActive() {
		if (!activeName) return;
		skipped.add(activeName);
		activeName = firstUnplaced();
	}

	function setCalibrationMm(mm: number | null) {
		if (!data) return;
		data.calibrationMm = mm;
		scheduleSave();
	}

	function skipCalibration() {
		for (const n of CALIBRATION_POINTS) if (data && !data.landmarks[n]) skipped.add(n);
		activeName = firstUnplaced();
	}

	function recalibrate() {
		if (!data) return;
		pushUndo();
		for (const n of CALIBRATION_POINTS) {
			delete data.landmarks[n];
			skipped.delete(n);
		}
		activeName = CALIBRATION_POINTS[0];
		scheduleSave();
	}

	function toggleFreehand(id: string) {
		const f = data?.freehand.find((d) => d.id === id);
		if (!f) return;
		f.hidden = !f.hidden;
		scheduleSave();
	}

	function stopPlacing() {
		activeName = null;
	}

	function continuePlacing() {
		measureMode = false;
		pendingFreehand = null;
		activeName = firstUnplaced();
	}

	/** Classic Point Manager "Clear All Placements" (undoable). */
	function clearAll() {
		if (!data || !confirm(t.clearAllConfirm)) return;
		pushUndo();
		data.landmarks = {};
		data.freehand = [];
		skipped.clear();
		activeName = firstUnplaced();
		scheduleSave();
	}

	/** Hide / show a measurement in this analysis (classic deleted it from the Analysis table). */
	function setMeasurementVisible(key: string, visible: boolean) {
		if (!data) return;
		const def = data.definition.angles.find((a) => a.name === key) ?? data.definition.distances?.find((d) => d.name === key);
		if (!def) return;
		def.visible = visible;
		scheduleSave();
	}

	/** Norm edit: this analysis and the template (classic: saved into the current template). */
	function editNorm(key: string, norm: { value: number; deviation: number }) {
		if (!data) return;
		data.definition.analysisStandards = { ...(data.definition.analysisStandards ?? {}), [key]: norm };
		void cephTemplates.setNorm(data.templateId, key, norm);
		scheduleSave();
	}

	function editDescriptions(key: string, desc: CephMeasurementDescription) {
		if (!data) return;
		data.definition.measurementDescriptions = { ...(data.definition.measurementDescriptions ?? {}), [key]: desc };
		void cephTemplates.setDescription(data.templateId, key, desc);
		scheduleSave();
	}

	function setLineVisible(name: string, visible: boolean) {
		const l = data?.definition.lines.find((x) => x.name === name);
		if (!l) return;
		l.visible = visible;
		if (visible) layers.lines = true;
		scheduleSave();
	}

	function setAllLines(visible: boolean) {
		if (!data) return;
		for (const l of data.definition.lines) l.visible = visible;
		if (visible) layers.lines = true;
		scheduleSave();
	}

	function setSidebar(open: boolean) {
		sidebarOpen = open;
		writePref('ceph_sidebar_open', open);
	}

	function renameFreehand(id: string, name: string) {
		const f = data?.freehand.find((d) => d.id === id);
		if (!f) return;
		f.name = name;
		scheduleSave();
	}

	function deleteFreehand(id: string) {
		if (!data) return;
		pushUndo();
		data.freehand = data.freehand.filter((d) => d.id !== id);
		scheduleSave();
	}

	function changeTemplate(id: string) {
		const tpl = cephTemplates.byId(id);
		if (!tpl || !data) return;
		data.definition = cloneTemplate(tpl);
		data.templateId = tpl.id;
		data.templateName = tpl.name;
		activeName = firstUnplaced();
		void cephTemplates.setDefault(id);
		scheduleSave();
	}

	// ── Template editor callbacks ──────────────────────────────────────────────
	/** Classic "Start from scratch": only the ruler marks, every placement cleared. */
	function startFromScratch() {
		if (!data) return;
		data.definition = emptyTemplate(i18n.t.cephEditor.scratchName);
		data.templateId = '';
		data.templateName = i18n.t.cephEditor.scratchName;
		data.landmarks = {};
		data.freehand = [];
		undoStack = [];
		redoStack = [];
		skipped.clear();
		activeName = firstUnplaced();
		scheduleSave();
	}

	function placeFromEditor(name: string) {
		landmarksPanelOpen = true;
		skipped.delete(name);
		activate(name);
	}

	/** A point was renamed in the editor: its placement (and undo history) follows the new name. */
	function renameLandmark(from: string, to: string) {
		if (!data) return;
		for (const lm of [data.landmarks, ...undoStack.map((u) => u.landmarks), ...redoStack.map((u) => u.landmarks)]) {
			if (lm[from]) {
				lm[to] = lm[from];
				delete lm[from];
			}
		}
		if (skipped.delete(from)) skipped.add(to);
		if (activeName === from) activeName = to;
		if (selected === from) selected = to;
		scheduleSave();
	}

	function dropLandmarks(names: string[]) {
		if (!data) return;
		for (const n of names) {
			delete data.landmarks[n];
			skipped.delete(n);
		}
		if (activeName && names.includes(activeName)) activeName = firstUnplaced();
		if (selected && names.includes(selected)) selected = null;
		scheduleSave();
	}

	/** The analysis' configuration still equals its template (else the header shows a hint). */
	const templateMatches = $derived.by(() => {
		if (!data) return true;
		const tpl = data.templateId ? cephTemplates.byId(data.templateId) : null;
		return !!tpl && sameContent(tpl, data.definition);
	});

	function toggleMeasure() {
		measureMode = !measureMode;
		pendingFreehand = null;
	}

	// ── Keyboard (document-level, so Esc can preventDefault before FullScreenView's window handler) ──
	let nudgeBurst: ReturnType<typeof setTimeout> | null = null;

	function isTyping(target: EventTarget | null): boolean {
		const el = target as HTMLElement | null;
		if (!el?.tagName) return false;
		const tag = el.tagName.toLowerCase();
		return tag === 'input' || tag === 'textarea' || tag === 'select' || el.isContentEditable;
	}

	function onKeydown(e: KeyboardEvent) {
		if (!active || !data || configOpen || isTyping(e.target) || document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
		const key = e.key;
		const mod = e.metaKey || e.ctrlKey;

		if (mod && key.toLowerCase() === 'z') {
			e.preventDefault();
			if (e.shiftKey) redo();
			else undo();
			return;
		}
		if (mod && key.toLowerCase() === 'y') {
			e.preventDefault();
			redo();
			return;
		}
		if (mod || e.altKey) return;

		if (key === 'Escape') {
			if (linesMenuOpen || overlayMenuOpen) linesMenuOpen = overlayMenuOpen = false;
			else if (pendingFreehand) pendingFreehand = null;
			else if (measureMode) measureMode = false;
			else if (activeName) activeName = null;
			else if (selected) selected = null;
			else return; // nothing to cancel — FullScreenView leaves (everything is autosaved)
			e.preventDefault();
			return;
		}
		if (key === '?') {
			e.preventDefault();
			shortcutsOpen = true;
			return;
		}
		const lower = key.toLowerCase();
		if (lower === 'p') layers.points = !layers.points;
		else if (lower === 'l') layers.lines = !layers.lines;
		else if (lower === 't') layers.softTissue = !layers.softTissue;
		else if (lower === 'o') layers.overlays = !layers.overlays;
		else if (lower === 'm') toggleMeasure();
		else if (key === 'Tab') {
			e.preventDefault();
			if (!order.length) return;
			const i = activeName ? order.indexOf(activeName) : -1;
			const next = e.shiftKey ? (i <= 0 ? order.length - 1 : i - 1) : (i + 1) % order.length;
			activate(order[next]);
		} else if (key.startsWith('Arrow') && selectedName) {
			e.preventDefault();
			const step = e.shiftKey ? 10 : 1;
			if (!nudgeBurst) pushUndo();
			else clearTimeout(nudgeBurst);
			nudgeBurst = setTimeout(() => (nudgeBurst = null), 800);
			const lm = data.landmarks[selectedName];
			if (key === 'ArrowLeft') lm.x = Math.max(0, lm.x - step);
			else if (key === 'ArrowRight') lm.x = Math.min(data.imageWidth, lm.x + step);
			else if (key === 'ArrowUp') lm.y = Math.max(0, lm.y - step);
			else if (key === 'ArrowDown') lm.y = Math.min(data.imageHeight, lm.y + step);
			scheduleSave();
		}
	}

	onMount(() => {
		document.addEventListener('keydown', onKeydown);
		return () => document.removeEventListener('keydown', onKeydown);
	});

	// ── Actions ────────────────────────────────────────────────────────────────
	async function showInFinder() {
		if (!data) return;
		await flush();
		// Not written yet (nothing placed): show the X-ray it will be saved beside
		await window.desktop.reveal(onDisk || !data.source ? data.file : data.source);
	}

	/** Report and / or a copy of the analysis under the chosen name. Throws when writing fails. */
	async function runExport(req: ExportRequest): Promise<void> {
		if (!data) return;
		generating = true;
		feedback = null;
		try {
			await flush();
			const files: string[] = [];
			let pdf: string | undefined;
			if (req.pdf) {
				const traced = await renderTracingImage({
					imageDataUrl: image.dataUrl,
					width: data.imageWidth,
					height: data.imageHeight,
					definition: data.definition,
					points,
					freehand: visibleFreehand,
					scale,
					layers: { lines: layers.lines, softTissue: layers.softTissue },
					overlays: overlayPaths,
					shown,
				});
				const base64 = generateCephPdf({
					tracedImage: traced,
					patientName,
					dateStr: formatDate(date),
					templateName: data.templateName,
					imageName: titleName,
					results: results.filter((r) => !(r.group === 'freehand' && hiddenFreehand.has(r.key))),
					calibrated: !!scale,
					notes: data.notes,
					includeHarmony,
					harmonyOffset,
				});
				pdf = joinPath(req.folder, `${req.name}.pdf`);
				await window.desktop.writeBase64(pdf, base64);
				files.push(nameOf(pdf));
			}
			if (req.ceph) {
				embedded ??= await prepareEmbeddedImage(image);
				const copy = joinPath(req.folder, `${req.name}.ceph`);
				await saveAnalysis({ data: $state.snapshot(data) as CephAnalysisChartData, patientName, date, embedded }, copy);
				files.push(nameOf(copy));
			}
			feedback = { kind: 'success', text: i18n.t.export.done.replace('{files}', files.join(', ')), pdf };
		} finally {
			generating = false;
		}
	}

	async function openPdf(path: string) {
		if (await exists(path)) await window.desktop.openPath(path);
	}

	async function goBack() {
		if (await flush()) onClose();
		else if (confirm(`${t.saveFailed}. ${ts.saveFailedHint}\n\n${i18n.t.actions.close}?`)) onClose();
	}

	const noticeText = $derived(notice);
	const savedText = $derived(
		savedAt ? t.savedAt.replace('{file}', fileName).replace('{time}', savedAt.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })) : '',
	);
	const placing = $derived(measureMode || !!activeName);

	const chromeBtn = 'flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium transition-colors';
</script>

<FullScreenView open={active} title={titleName} scroll={false} onClose={goBack}>
		{#snippet actions()}
			{#if data}
				<button
					type="button"
					onclick={() => (patientOpen = true)}
					title={i18n.t.patient.edit}
					class="flex h-8 max-w-[240px] items-center gap-1.5 rounded-md border border-border bg-muted/40 px-2.5 text-xs font-medium hover:bg-muted {patientName ? 'text-foreground' : 'text-muted-foreground'}"
				>
					<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="h-3.5 w-3.5 shrink-0"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></svg>
					<span class="truncate">{patientName || i18n.t.patient.none}</span>
					<span class="shrink-0 text-muted-foreground">· {formatDate(date)}</span>
				</button>
				<label class="flex items-center gap-2 text-xs text-muted-foreground">
					<span class="hidden xl:inline">{t.template}</span>
					<select
						aria-label={t.template}
						class="h-8 max-w-[170px] xl:max-w-[260px] rounded-md border border-border bg-background px-2 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring/40"
						value={data.templateId}
						onchange={(e) => changeTemplate((e.currentTarget as HTMLSelectElement).value)}
					>
						{#if !cephTemplates.byId(data.templateId)}
							<option value={data.templateId}>{data.templateName}</option>
						{/if}
						{#each cephTemplates.list as tpl (tpl.id)}
							<option value={tpl.id}>{tpl.name}</option>
						{/each}
					</select>
				</label>
				<Button
					variant="outline"
					size="sm"
					onclick={() => (configOpen = true)}
					title={templateMatches ? i18n.t.cephEditor.openEditor : `${i18n.t.cephEditor.openEditor} — ${i18n.t.cephEditor.unsaved}`}
					aria-label={i18n.t.cephEditor.openEditor}
				>
					<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="h-3.5 w-3.5"><line x1="4" x2="4" y1="21" y2="14" /><line x1="4" x2="4" y1="10" y2="3" /><line x1="12" x2="12" y1="21" y2="12" /><line x1="12" x2="12" y1="8" y2="3" /><line x1="20" x2="20" y1="21" y2="16" /><line x1="20" x2="20" y1="12" y2="3" /><line x1="2" x2="6" y1="14" y2="14" /><line x1="10" x2="14" y1="8" y2="8" /><line x1="18" x2="22" y1="16" y2="16" /></svg>
					<span class="hidden xl:inline">{i18n.t.cephEditor.openEditor}</span>
					{#if !templateMatches}<span class="h-1.5 w-1.5 rounded-full bg-warning" aria-label={i18n.t.cephEditor.unsaved}></span>{/if}
				</Button>
				<Button
					variant="outline"
					size="sm"
					disabled={!onDisk}
					onclick={async () => {
						if (await flush()) onCompare();
					}}
					title={i18n.t.cephCompare.compareHint}
					aria-label={i18n.t.cephCompare.compareButton}
				>
					<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="h-3.5 w-3.5"><circle cx="9" cy="12" r="6" /><circle cx="15" cy="12" r="6" /></svg>
					<span class="hidden xl:inline">{i18n.t.cephCompare.compareButton}</span>
				</Button>
				<Button variant={harmonyOpen ? 'secondary' : 'outline'} size="sm" onclick={() => (harmonyOpen = !harmonyOpen)}>{t.harmonyBox}</Button>
				<Button variant="outline" size="sm" onclick={showInFinder} title={t.showInFinder} aria-label={t.showInFinder}>
					<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="h-3.5 w-3.5"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" /></svg>
					<span class="hidden xl:inline">{t.showInFinder}</span>
				</Button>
				{#if !landmarksPanelOpen}
					<Button variant="outline" size="sm" onclick={() => (landmarksPanelOpen = true)}>{t.landmarks}</Button>
				{/if}
				<Button
					variant={sidebarOpen ? 'outline' : 'secondary'}
					size="sm"
					onclick={() => setSidebar(!sidebarOpen)}
					title={sidebarOpen ? t.hideSidebar : t.showSidebar}
					aria-pressed={sidebarOpen}
				>
					<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="h-3.5 w-3.5"><rect x="3" y="3" width="18" height="18" rx="2" /><line x1="15" y1="3" x2="15" y2="21" /></svg>
					{#if !sidebarOpen}{t.showSidebar}{/if}
				</Button>
			{/if}
		{/snippet}

		<div class="flex-1 min-h-0 flex">
			<!-- Pointer-following code of the landmark being placed, so it is always clear which one a click places -->
			<div
				class="relative flex-1 min-w-0 min-h-0 flex"
				role="presentation"
				onpointermove={onStagePointer}
				onpointerleave={() => (pointer = null)}
			>
				<ImageViewport
					imageDataUrl={image.dataUrl}
					naturalWidth={data?.imageWidth ?? 0}
					naturalHeight={data?.imageHeight ?? 0}
					bind:brightness
					bind:contrast
					alt={fileName}
					cursor={placing ? 'crosshair' : 'default'}
					controls
					adjustRange={[0, 200]}
					keyboard={!configOpen}
					bind:loupeRadius
					hintText={measureMode ? t.measureActiveHint : t.viewerHints}
					onImageClick={handleImageClick}
				>
					{#snippet children(k)}
						{#if data && definition}
							<CephTracingLayer
								naturalWidth={data.imageWidth}
								naturalHeight={data.imageHeight}
								{k}
								{definition}
								{points}
								{placed}
								{selectedName}
								{layers}
								{scale}
								freehand={visibleFreehand}
								{pendingFreehand}
								{measureMode}
								{shown}
								{angleLabels}
								overlays={overlayPaths}
								onSelect={selectLandmark}
								onDragStart={pushUndo}
								{onDrag}
								onFreehandDragStart={pushUndo}
								{onFreehandDrag}
							/>
						{/if}
					{/snippet}
					{#snippet overlayChrome()}
						<div class="absolute top-3 left-3 z-10 flex items-center gap-2" data-viewport-chrome>
							<div class="flex overflow-hidden rounded-md border border-neutral-700/60 bg-neutral-900/90 backdrop-blur-sm shadow-lg">
								{#each [{ key: 'points', label: t.layerPoints, k: 'P' }, { key: 'lines', label: t.layerLines, k: 'L' }, { key: 'softTissue', label: t.layerSoftTissue, k: 'T' }, { key: 'overlays', label: t.layerOverlays, k: 'O' }] as const as l (l.key)}
									<button
										type="button"
										onclick={() => (layers[l.key] = !layers[l.key])}
										title="{l.label} ({l.k})"
										aria-pressed={layers[l.key]}
										class="{chromeBtn} border-r border-neutral-700/60 {layers[l.key] ? 'text-neutral-100 bg-neutral-700/60' : 'text-neutral-500 hover:text-neutral-300'}"
									>
										{l.label}
									</button>
									{#if l.key === 'lines'}
										<!-- Classic Line Manager visibility: choose which template lines are drawn -->
										<button
											type="button"
											onclick={() => (linesMenuOpen = !linesMenuOpen)}
											data-lines-menu
											title={t.linesMenu}
											aria-label={t.linesMenu}
											aria-expanded={linesMenuOpen}
											class="flex items-center border-r border-neutral-700/60 px-1.5 text-neutral-400 hover:text-neutral-100"
										>
											<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" class="h-3 w-3"><polyline points="6 9 12 15 18 9" /></svg>
										</button>
									{:else if l.key === 'overlays'}
										<button
											type="button"
											onclick={() => (overlayMenuOpen = !overlayMenuOpen)}
											data-overlay-menu
											title={t.overlaysMenu}
											aria-label={t.overlaysMenu}
											aria-expanded={overlayMenuOpen}
											class="flex items-center px-1.5 text-neutral-400 hover:text-neutral-100"
										>
											<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" class="h-3 w-3"><polyline points="6 9 12 15 18 9" /></svg>
										</button>
									{/if}
								{/each}
							</div>
							<button
								type="button"
								onclick={toggleMeasure}
								title="{t.measure} (M)"
								aria-pressed={measureMode}
								class="{chromeBtn} rounded-md border shadow-lg backdrop-blur-sm {measureMode
									? 'border-emerald-500/60 bg-emerald-900/70 text-emerald-200'
									: 'border-neutral-700/60 bg-neutral-900/90 text-neutral-300 hover:text-neutral-100'}"
							>
								<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="h-3.5 w-3.5">
									<path d="M21.3 15.3a2.4 2.4 0 0 1 0 3.4l-2.6 2.6a2.4 2.4 0 0 1-3.4 0L2.7 8.7a2.41 2.41 0 0 1 0-3.4l2.6-2.6a2.41 2.41 0 0 1 3.4 0Z" /><path d="m14.5 12.5 2-2" /><path d="m11.5 9.5 2-2" /><path d="m8.5 6.5 2-2" /><path d="m17.5 15.5 2-2" />
								</svg>
								{t.measure}
							</button>
							<button
								type="button"
								onclick={() => (shortcutsOpen = true)}
								title="{t.shortcutsTitle} (?)"
								aria-label={t.shortcutsTitle}
								class="flex h-[30px] w-[30px] items-center justify-center rounded-md border border-neutral-700/60 bg-neutral-900/90 text-xs font-semibold text-neutral-300 shadow-lg backdrop-blur-sm hover:text-neutral-100"
							>
								?
							</button>
						</div>
						{#if linesMenuOpen && data}
							<div
								data-lines-menu
								data-viewport-chrome
								class="absolute top-12 left-3 z-[60] max-h-[60%] w-60 overflow-y-auto rounded-md border border-neutral-700/60 bg-neutral-900/95 p-2 text-xs text-neutral-200 shadow-xl backdrop-blur-sm"
							>
								<div class="mb-1.5 flex gap-1.5">
									<button type="button" class="flex-1 rounded border border-neutral-600 px-2 py-0.5 hover:bg-neutral-700/70" onclick={() => setAllLines(true)}>{t.showAllLines}</button>
									<button type="button" class="flex-1 rounded border border-neutral-600 px-2 py-0.5 hover:bg-neutral-700/70" onclick={() => setAllLines(false)}>{t.hideAllLines}</button>
								</div>
								{#each data.definition.lines as line (line.name)}
									<label class="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 hover:bg-neutral-800">
										<input type="checkbox" checked={line.visible} onchange={(e) => setLineVisible(line.name, (e.currentTarget as HTMLInputElement).checked)} class="accent-primary" />
										<span class="h-0.5 w-4 shrink-0 rounded" style="background: {line.color ?? 'rgba(255,255,255,0.7)'};"></span>
										<span class="truncate">{line.name}</span>
									</label>
								{/each}
							</div>
						{/if}
						{#if overlayMenuOpen}
							<div
								data-overlay-menu
								data-viewport-chrome
								class="absolute top-12 left-3 z-[60] w-64 rounded-md border border-neutral-700/60 bg-neutral-900/95 p-2 text-xs text-neutral-200 shadow-xl backdrop-blur-sm"
							>
								<label class="mb-1 flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 font-medium hover:bg-neutral-800">
									<input type="checkbox" bind:checked={layers.overlays} class="accent-primary" />
									{t.layerOverlays} (O)
								</label>
								<div class="border-t border-neutral-700/60 pt-1">
									{#each OVERLAY_KEYS as key (key)}
										{@const missing = OVERLAY_REQUIRES[key].filter((n) => !points.has(n))}
										<label class="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 hover:bg-neutral-800 {layers.overlays ? '' : 'opacity-50'}">
											<input type="checkbox" bind:checked={overlayVisibility[key]} class="accent-primary" />
											<span class="h-0.5 w-4 shrink-0 rounded bg-[rgba(59,130,246,0.9)]"></span>
											<span class="truncate">{t.overlayNames[key]}</span>
											{#if missing.length}
												<span class="ml-auto shrink-0 text-[10px] text-neutral-500">{t.overlayNeeds.replace('{names}', missing.map(landmarkCode).join(', '))}</span>
											{/if}
										</label>
									{/each}
								</div>
							</div>
						{/if}
						{#if measureMode}
							<!-- Classic measure-tool indicator -->
							<div class="absolute top-14 right-3 z-10 flex items-center gap-2 rounded-md border border-emerald-700/50 bg-neutral-900/90 px-3 py-1.5 text-xs text-emerald-200 shadow-lg backdrop-blur-sm">
								<span class="h-2 w-2 rounded-full bg-emerald-400"></span>
								{t.measureActiveHint}
							</div>
						{/if}
						{#if shown.length}
							<!-- Shown measurements indicator (classic's highlighted-measurement pill, now for several) -->
							<div class="absolute top-3 right-3 z-10 flex items-center gap-2 rounded-md border border-neutral-700/60 bg-neutral-900/90 px-3 py-1.5 text-xs text-neutral-200 shadow-lg backdrop-blur-sm">
								<span class="flex items-center gap-0.5">
									{#each shown as m (m.key)}<span class="h-2 w-2 rounded-full" style="background: {m.color};" title={m.label}></span>{/each}
								</span>
								<span class="font-medium">{shown.length === 1 ? shown[0].label : t.shownMany.replace('{n}', String(shown.length))}</span>
								<button type="button" class="rounded px-1 text-neutral-400 hover:bg-white/10 hover:text-neutral-100" onclick={() => (shownKeys = [])}>{t.hideAllShown}</button>
							</div>
						{/if}
						{#if noticeText}
							<div class="absolute top-3 left-1/2 -translate-x-1/2 z-10 flex max-w-[60%] items-center gap-2 rounded-md border border-neutral-700/60 bg-neutral-900/90 px-3 py-1.5 text-xs text-neutral-200 shadow-lg backdrop-blur-sm">
								<span class="truncate">{noticeText}</span>
								<button type="button" class="shrink-0 text-neutral-500 hover:text-neutral-200" aria-label={i18n.t.actions.close} onclick={() => (notice = '')}>✕</button>
							</div>
						{/if}
					{/snippet}
				</ImageViewport>
				{#if pointer && (measureMode || activeName)}
					<div
						class="pointer-events-none absolute z-20 whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] font-semibold text-neutral-900 shadow-md {measureMode ? 'bg-emerald-400' : 'bg-[#5eead4]'}"
						style="left: {pointer.x}px; top: {pointer.y}px; transform: {pointerLabelShift};"
						aria-hidden="true"
					>
						{measureMode ? t.measurePointLabel.replace('{n}', pendingFreehand ? '2' : '1') : landmarkCode(activeName ?? '')}
					</div>
				{/if}
			</div>

			<!-- Measurements — static right sidebar (same pattern as Facial Analysis) -->
			{#if sidebarOpen}
			<aside class="relative w-[300px] lg:w-[360px] shrink-0 flex flex-col border-l border-border bg-background overflow-hidden">
				<div class="shrink-0 flex items-center justify-between px-4 py-2.5 border-b border-border bg-muted/30">
					<span class="text-sm font-semibold text-foreground">{t.measurementsTitle}</span>
					<button
						type="button"
						class="rounded-md p-1 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
						title={t.hideSidebar}
						aria-label={t.hideSidebar}
						onclick={() => setSidebar(false)}
					>
						<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="h-3.5 w-3.5"><path d="M18 6L6 18M6 6l12 12" /></svg>
					</button>
				</div>
				{#if data && definition}
					<div use:scrollIndicator={{ contained: true, zIndex: 5 }} class="flex-1 min-h-0 overflow-y-auto p-3">
						<CephMeasurementsPanel
							{results}
							{definition}
							landmarks={data.landmarks}
							calibrated={!!scale}
							{landmarkProgress}
							{shownKeys}
							{colorOf}
							{hiddenFreehand}
							{renameRequest}
							onToggleShown={toggleShown}
							onEditNorm={editNorm}
							onEditDescriptions={(key) => {
								descKey = key;
								descOpen = true;
							}}
							onHide={(key) => setMeasurementVisible(key, false)}
							onShow={(key) => setMeasurementVisible(key, true)}
							onRenameFreehand={renameFreehand}
							onToggleFreehand={toggleFreehand}
							onDeleteFreehand={deleteFreehand}
							measureActive={measureMode}
							onAddDistance={toggleMeasure}
						/>
					</div>
					<div class="shrink-0 flex flex-col gap-2 border-t border-border p-3">
						<label class="flex flex-col gap-1">
							<span class="text-xs font-medium text-muted-foreground">{t.notes}</span>
							<textarea
								bind:value={data.notes}
								oninput={scheduleSave}
								placeholder={t.notesPlaceholder}
								class="min-h-[56px] max-h-[140px] resize-none rounded-md border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary/60 placeholder:text-muted-foreground/60"
							></textarea>
						</label>
						<p class="truncate text-[11px] {saveError ? 'text-destructive' : 'text-muted-foreground'}" title={savedText}>
							{saveError ? t.saveFailed : saving ? t.saving : savedText || (onDisk ? '' : ts.notSavedYet.replace('{file}', fileName))}
						</p>
						{#if saveError}
							<div class="flex items-center gap-2 text-xs text-muted-foreground">
								<span class="flex-1">{ts.saveFailedHint}</span>
								<Button variant="outline" size="sm" onclick={saveAs}>{ts.saveAs}</Button>
							</div>
						{/if}
						{#if feedback}
							<p class="text-xs {feedback.kind === 'error' ? 'text-destructive' : 'text-success'}">
								<span class="break-words">{feedback.text}</span>
								{#if feedback.pdf}
									{@const pdf = feedback.pdf}
									<button type="button" class="ml-1 font-medium text-primary underline-offset-2 hover:underline" onclick={() => openPdf(pdf)}>{i18n.t.export.openPdf}</button>
								{/if}
							</p>
						{/if}
						<Button onclick={() => (exportOpen = true)} disabled={generating}>
							{generating ? i18n.t.export.working : ts.export}
						</Button>
					</div>
				{/if}
			</aside>
			{/if}
		</div>

		<!-- Floating panels stay mounted (position and size kept — display:none would make them measure 0×0) but hidden while the template editor covers the tool -->
		<div style:visibility={configOpen ? 'hidden' : undefined}>
		{#if data && definition && landmarksPanelOpen}
			<FloatingPanel
				title={t.landmarks}
				initialX={16}
				initialY={100}
				initialWidth={280}
				initialHeight={Math.max(260, Math.min(500, window.innerHeight - 130))}
				autoDim={false}
				onclose={() => (landmarksPanelOpen = false)}
			>
				<CephLandmarkPanel
					{definition}
					landmarks={data.landmarks}
					{activeName}
					{skipped}
					calibrationMm={data.calibrationMm}
					{scale}
					{constructed}
					onActivate={activate}
					onSkip={skipActive}
					onCalibrationMm={setCalibrationMm}
					onSkipCalibration={skipCalibration}
					onRecalibrate={recalibrate}
					onStop={stopPlacing}
					onContinue={continuePlacing}
					onClearAll={clearAll}
				/>
			</FloatingPanel>
		{/if}

		{#if harmonyOpen}
			<FloatingPanel
				title={t.harmonyBox}
				initialX={Math.max(340, window.innerWidth - 360 - 440)}
				initialY={70}
				initialWidth={420}
				initialHeight={560}
				autoDim={false}
				onclose={() => (harmonyOpen = false)}
			>
				<HarmonyBoxPanel values={harmonyValues} bind:offset={harmonyOffset} />
			</FloatingPanel>
		{/if}
		</div>

		{#if configOpen && data}
			<CephConfigEditor
				bind:open={configOpen}
				{data}
				{placed}
				{points}
				{scale}
				onChange={scheduleSave}
				onApplyTemplate={changeTemplate}
				onStartFromScratch={startFromScratch}
				onPlace={placeFromEditor}
				onPointRenamed={renameLandmark}
				onPointsDeleted={dropLandmarks}
			/>
		{/if}

		{#if data}
			<PatientDialog bind:open={patientOpen} name={patientName} {date} onSave={setPatient} />
			<ExportDialog
				bind:open={exportOpen}
				{patientName}
				analysisFile={data.file}
				{onDisk}
				imageName={image.name}
				folder={dirOf(data.file)}
				{includeHarmony}
				onHarmony={(v) => {
					includeHarmony = v;
					writePref('ceph_pdf_harmony', v);
				}}
				onExport={runExport}
			/>
		{/if}

		<!-- Classic "?" keyboard shortcuts sheet -->
		<Dialog bind:open={shortcutsOpen}>
			<DialogContent class="max-w-[480px] sm:max-w-[480px]">
				<DialogHeader>
					<DialogTitle>{t.shortcutsTitle}</DialogTitle>
				</DialogHeader>
				<div class="divide-y divide-border text-sm">
					{#each t.shortcutList as row (row.keys)}
						<div class="flex items-start gap-3 py-1.5">
							<kbd class="w-24 shrink-0 rounded border border-border bg-muted px-1.5 py-0.5 text-center font-mono text-[11px]">{row.keys}</kbd>
							<span class="text-muted-foreground">{row.description}</span>
						</div>
					{/each}
				</div>
			</DialogContent>
		</Dialog>

		{#if descKey && data}
			{@const key = descKey}
			{#key key}
				<CephDescriptionDialog
					bind:open={descOpen}
					label={results.find((r) => r.key === key)?.label ?? MEASUREMENT_LABELS[key]?.label ?? key}
					initial={data.definition.measurementDescriptions?.[key] ?? {}}
					onSave={(desc) => editDescriptions(key, desc)}
				/>
			{/key}
		{/if}
	</FullScreenView>
