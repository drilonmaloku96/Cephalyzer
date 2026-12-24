/**
 * What the ceph tool shows, remembered per computer (localStorage — different people work
 * at different stations and want different lines on the ceph): layer toggles, anatomical
 * outlines, the measurements whose construction is drawn, and template-line visibility by
 * line name. Applied to every analysis opened on this computer; entries for lines or
 * measurements an analysis doesn't have are kept for the next one that does.
 */
import type { CephOverlayKey } from './overlays';

export interface CephViewPrefs {
	layers: { points: boolean; lines: boolean; softTissue: boolean; overlays: boolean };
	overlays: Partial<Record<CephOverlayKey, boolean>>;
	/** Measurement keys whose construction is drawn, in the order they were switched on. */
	shown: string[];
	/** Template line name → visible. */
	lines: Record<string, boolean>;
}

const KEY = 'ceph_view';

export const DEFAULT_VIEW: CephViewPrefs = {
	// Overlays start hidden, as in classic
	layers: { points: true, lines: true, softTissue: true, overlays: false },
	overlays: {},
	shown: [],
	lines: {},
};

export function readViewPrefs(): CephViewPrefs {
	try {
		const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<CephViewPrefs> | null;
		if (!v || typeof v !== 'object') return structuredClone(DEFAULT_VIEW);
		return {
			layers: { ...DEFAULT_VIEW.layers, ...(v.layers ?? {}) },
			overlays: v.overlays && typeof v.overlays === 'object' ? v.overlays : {},
			shown: Array.isArray(v.shown) ? v.shown.filter((k) => typeof k === 'string') : [],
			lines: v.lines && typeof v.lines === 'object' ? v.lines : {},
		};
	} catch {
		return structuredClone(DEFAULT_VIEW);
	}
}

export function writeViewPrefs(p: CephViewPrefs): void {
	try {
		localStorage.setItem(KEY, JSON.stringify(p));
	} catch {
		/* storage unavailable — the view just isn't remembered */
	}
}

/** Colours of the shown measurement constructions (screen and PDF), by position in `shown`. */
export const SHOWN_COLORS = ['#5eead4', '#f472b6', '#a78bfa', '#60a5fa', '#fb923c', '#facc15', '#f87171', '#4ade80'] as const;
