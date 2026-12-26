/**
 * Clinical texts in the chosen language. Analyses and templates always store the English
 * defaults (a .ceph stays the same file for every reader, whatever its language); these
 * functions translate them where they are shown or printed. Texts a user wrote themself
 * are not in the dictionary and stay as they are.
 *
 * Plain TypeScript without imports of app code: the calculation modules use it, too.
 */
import type { CephMeasurementResult, CephPointDef } from '$lib/types';
import { CODES, LANDMARKS, MEASUREMENTS, PHRASES, TEXTS } from './clinical-de';

let german = () => false;
/** Set by language.svelte.ts, whose state it reads — so what is on screen follows the switch. */
export const setGermanReader = (fn: () => boolean) => void (german = fn);
export const isGerman = () => german();

const has = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);

/** A stored default text (interpretation, line, template, …). */
export function tr(text: string): string {
	if (!text || !german()) return text;
	if (has(TEXTS, text)) return TEXTS[text];
	const m = /^(Clearly|Slightly) outside the norm: (.+)\.$/.exec(text);
	return m && has(PHRASES, m[2]) ? `${m[1] === 'Clearly' ? 'Deutlich' : 'Leicht'} außerhalb der Norm: ${PHRASES[m[2]]}.` : text;
}

/** Numbers with the language's decimal sign. */
export const num = (v: number | string): string => (german() ? String(v).replace('.', ',') : String(v));

export const landmarkText = <T extends { label: string; hint: string }>(name: string, english: T): { label: string; hint: string } =>
	german() && has(LANDMARKS, name) ? LANDMARKS[name] : english;
export const codeText = (name: string, english: string): string => (german() && has(CODES, name) ? CODES[name] : english);
export const measurementText = (key: string, english: string): string => (german() && has(MEASUREMENTS, key) ? MEASUREMENTS[key][0] : english);
export const measurementHint = (key: string, english: string): string => (german() && has(MEASUREMENTS, key) ? MEASUREMENTS[key][1] : english);

/** A point's own description in the template editor: "Nasion - …" as built in, or what the user wrote. */
export function pointDescription(name: string, text: string, defaults: readonly CephPointDef[]): string {
	if (!german() || !has(LANDMARKS, name) || defaults.find((p) => p.name === name)?.description !== text) return text;
	return `${LANDMARKS[name].label} - ${LANDMARKS[name].hint}`;
}

/** Results as shown and printed (what is saved keeps the English texts). Own measurements keep their names. */
export const shownResults = (results: CephMeasurementResult[]): CephMeasurementResult[] =>
	german()
		? results.map((r) => ({
				...r,
				label: r.group === 'custom' || r.group === 'freehand' ? r.label : measurementText(r.key, r.label),
				interpretation: tr(r.interpretation ?? ''),
			}))
		: results;
