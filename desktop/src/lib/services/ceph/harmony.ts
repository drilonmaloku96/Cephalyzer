/**
 * Segner–Hasund harmony box — ladder data and layout math, shared by the on-screen
 * panel (HarmonyBoxPanel) and the PDF page so both always agree.
 *
 * Ported from Cephalyzer (harmony-data.ts + HarmonyBox.tsx). All vertical positions
 * are percentages of the column height: value i of a column with n entries sits at
 * (i + 1) · 100 / (n + 1) %. Classic Cephalyzer nudged the PDF line by an extra two
 * steps to make up for a different canvas layout; with one shared layout that fudge
 * is gone.
 */

export interface HarmonyColumn {
	/** Engine measurement key (also the column title). */
	key: 'SNA' | 'NL-NSL' | 'NSBa' | 'ML-NSL' | 'SNB' | 'ML-NL';
	/** ' ' entries are half-step spacers. */
	values: (number | ' ')[];
}

// If a ladder is adjusted, check that a horizontal harmony line still crosses
// corresponding values (e.g. SNA 82 / NL-NSL ~8.5 / NSBa ~130 / ML-NSL ~32 / SNB ~80).
export const HARMONY_COLUMNS: HarmonyColumn[] = [
	{ key: 'SNA', values: [62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103] },
	{ key: 'NL-NSL', values: [' ', 14, ' ', 13, ' ', 12, ' ', 11, ' ', 10, ' ', 9, ' ', 8, ' ', 7, ' ', 6, ' ', 5, ' ', 4, ' ', 3, ' ', 2, ' ', 1, ' ', 0] },
	{ key: 'NSBa', values: [141, 140, 139, 138, 137, 136, 135, 134, 133, 132, 131, 130, 129, 128, 127, 126, 125, 124, 123, 122, 121, ' '] },
	{ key: 'ML-NSL', values: [43, 42, 41, 40, 39, 38, 37, 36, 35, 34, 33, 32, 31, 30, 29, 28, 27, 26, 25, 24, 23, 22, 21, 20, 19, 18, 17, 16, 15, 14, 13] },
	{ key: 'SNB', values: [64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98] },
	{ key: 'ML-NL', values: [28, 27, 26, 25, 24, 23, 22, 21, 20, 19, 18, 17, 16, 15, 14, 13, 12] },
];

const SNA = HARMONY_COLUMNS[0];
/** One SNA step, in % of the column height — the unit for the harmony band. */
export const HARMONY_STEP = 100 / (SNA.values.length + 1);

/** Vertical position (%) of entry `index` in a column of `length` entries. */
export function entryPct(index: number, length: number): number {
	return (100 / (length + 1)) * (index + 1);
}

/** Position (%) of the entry closest to `value`, or null when the column has no numbers. */
export function valuePct(value: number, column: HarmonyColumn): number | null {
	let best = -1;
	let bestDiff = Infinity;
	column.values.forEach((v, i) => {
		if (typeof v !== 'number') return;
		const d = Math.abs(v - value);
		if (d < bestDiff) {
			bestDiff = d;
			best = i;
		}
	});
	return best === -1 ? null : entryPct(best, column.values.length);
}

/**
 * Harmony line position (%): 1.5 SNA steps above the measured SNA, or between 81 and
 * 82 without one; `offsetPct` is the user's manual nudge (1 per click).
 */
export function harmonyLinePct(sna: number | null, offsetPct: number): number {
	const fromSna = sna !== null ? valuePct(sna, SNA) : null;
	const base = fromSna !== null ? fromSna - 1.5 * HARMONY_STEP : HARMONY_STEP * (SNA.values.indexOf(81) + 1.5);
	return base + offsetPct;
}

/** Height of the harmony band per column, in SNA steps, centred on the line (ML-NL has none). */
const BAND_STEPS: Record<HarmonyColumn['key'], number | null> = {
	SNA: 4,
	'NL-NSL': 14,
	NSBa: 14,
	'ML-NSL': 11.5,
	SNB: 3.5,
	'ML-NL': null,
};

export function bandPct(key: HarmonyColumn['key'], linePct: number): { top: number; height: number } | null {
	const steps = BAND_STEPS[key];
	if (steps === null) return null;
	const height = steps * HARMONY_STEP;
	return { top: linePct - height / 2, height };
}

/** Sagittal classification bands drawn beside the SNA column. */
export const SNA_BANDS: { key: 'retrognathic' | 'orthognathic' | 'prognathic'; top: number; bottom: number }[] = (() => {
	const n = SNA.values.length;
	const at = (v: number) => entryPct(SNA.values.indexOf(v), n);
	return [
		{ key: 'retrognathic', top: at(62), bottom: at(78) },
		{ key: 'orthognathic', top: at(78), bottom: at(85) },
		{ key: 'prognathic', top: at(85), bottom: entryPct(n - 1, n) },
	];
})();
