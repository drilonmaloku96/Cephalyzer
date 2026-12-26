/**
 * What the copied files need so Cephalyzer can speak German. DentVault is English only and
 * stays as it is: these changes are made to the copies while syncing (sync-from-dentvault.mjs).
 * [file]: list of [text in DentVault, text here, times it occurs (default 1)]. A text that is
 * no longer found stops the sync, so nothing gets lost silently.
 */
const CLINICAL = "from '$lib/i18n/clinical';";
const afterI18n = (names) => ["	import { i18n } from '$lib/i18n';", `	import { i18n } from '$lib/i18n';\n	import { ${names} } ${CLINICAL}`];
const ROUNDED = ['(Math.round(v * 10) / 10).toString()', 'num(Math.round(v * 10) / 10)'];
const C = 'src/lib/components/ceph/';
const S = 'src/lib/services/ceph/';

export const CHANGES = {
	[`${S}standard-template.ts`]: [
		["from '$lib/types';", `from '$lib/types';\nimport { codeText, landmarkText } ${CLINICAL}`],
		['return LANDMARK_CODES[name] ?? name;', 'return codeText(name, LANDMARK_CODES[name] ?? name);'],
		['if (known) return known;', 'if (known) return landmarkText(p.name, known);'],
	],
	[`${S}comparison.ts`]: [
		["import { i18n } from '$lib/i18n';", `import { i18n } from '$lib/i18n';\nimport { num, shownResults } ${CLINICAL}`],
		['${Math.round(r.value * 10) / 10}', '${num(Math.round(r.value * 10) / 10)}'],
		['=> computeResults(s.definition, s.landmarks, s.calibrationMm, s.freehand);', '=> shownResults(computeResults(s.definition, s.landmarks, s.calibrationMm, s.freehand));'],
	],
	[`${S}comparison-pdf.ts`]: [["import { i18n } from '$lib/i18n';", `import { i18n } from '$lib/i18n';\nimport { num } ${CLINICAL}`], ROUNDED],
	[`${S}ceph-pdf.ts`]: [
		["import { i18n } from '$lib/i18n';", `import { i18n } from '$lib/i18n';\nimport { num } ${CLINICAL}`],
		ROUNDED,
		['${input.scale.realWorldDistance}mm', '${num(input.scale.realWorldDistance)}mm'],
		['` ${mm} mm`', '` ${num(mm)} mm`'],
	],
	[`${C}CephTracingLayer.svelte`]: [
		["	import { CALIBRATION_POINTS, landmarkCode }", `	import { num } ${CLINICAL}\n	import { CALIBRATION_POINTS, landmarkCode }`],
		['${scale.realWorldDistance}mm', '${num(scale.realWorldDistance)}mm'],
		['`${mm} mm`', '`${num(mm)} mm`'],
	],
	[`${C}CephPointBar.svelte`]: [afterI18n('num'), ['String(scale.realWorldDistance)', 'num(scale.realWorldDistance)']],
	[`${C}HarmonyBoxPanel.svelte`]: [afterI18n('num'), ['{col.key}: {cur}°', '{col.key}: {num(cur ?? 0)}°']],
	[`${C}CephCompareTable.svelte`]: [afterI18n('num'), ROUNDED],
	[`${C}CephMeasurementsPanel.svelte`]: [
		afterI18n('measurementHint, measurementText, num'),
		ROUNDED,
		['(MEASUREMENT_LABELS[d.name]?.label ?? d.name)', 'measurementText(d.name, MEASUREMENT_LABELS[d.name]?.label ?? d.name)'],
		['MEASUREMENT_LABELS[r.key]?.hint ?? r.key', "r.group === 'custom' ? r.key : measurementHint(r.key, MEASUREMENT_LABELS[r.key]?.hint ?? r.key)"],
		["String(r.norm ?? '')", "num(r.norm ?? '')"],
		["String(r.sd ?? '')", "num(r.sd ?? '')"],
	],
	[`${C}CephDescriptionDialog.svelte`]: [
		afterI18n('tr'),
		// Shown translated; what isn't touched is saved back as it was
		['bind:value={draft[b.key]}', 'bind:value={() => tr(draft[b.key]), (v) => (draft[b.key] = v)}'],
	],
	[`${C}CephTemplateEditor.svelte`]: [
		afterI18n('measurementText, num, pointDescription, tr'),
		['import { MEASUREMENT_LABELS, landmarkLabel }', 'import { ALL_POINTS, MEASUREMENT_LABELS, landmarkLabel }'],
		['(name: string) => MEASUREMENT_LABELS[name]?.label ?? name', '(name: string) => (MEASUREMENT_LABELS[name] ? measurementText(name, MEASUREMENT_LABELS[name].label) : name)'],
		['confirmDelete(p.name, [...dep.points, ...dep.lines,', 'confirmDelete(tr(p.name), [...dep.points.map(tr), ...dep.lines.map(tr),'],
		['confirmDelete(name, [...dep.points, ...dep.lines,', 'confirmDelete(tr(name), [...dep.points.map(tr), ...dep.lines.map(tr),'],
		["replace('{a}', r.lineNames[0]).replace('{b}', r.lineNames[1])", "replace('{a}', tr(r.lineNames[0])).replace('{b}', tr(r.lineNames[1]))"],
		["replace('{p}', r.pointName).replace('{l}', r.lineName)", "replace('{p}', tr(r.pointName)).replace('{l}', tr(r.lineName))"],
		['(px / scale.scaleFactor).toFixed(1)', 'num((px / scale.scaleFactor).toFixed(1))'],
		['const items = [...added.points, ...added.lines];', 'const items = [...added.points, ...added.lines].map(tr);'],
		['`${m.lineNames[0]} ∠ ${m.lineNames[1]}`', '`${tr(m.lineNames[0])} ∠ ${tr(m.lineNames[1])}`'],
		["m.pointNames.join(' – ')", "m.pointNames.map(tr).join(' – ')"],
		['`${d.pointName} → ${d.lineName}`', '`${tr(d.pointName)} → ${tr(d.lineName)}`'],
		['`${d.pointNames[0]} – ${d.pointNames[1]}`', '`${tr(d.pointNames[0])} – ${tr(d.pointNames[1])}`'],
		["n ? String(n.value) : ''", "n ? num(n.value) : ''"],
		["n ? String(n.deviation) : ''", "n ? num(n.deviation) : ''"],
		['String(norm.value)', 'num(norm.value)'],
		['String(norm.deviation)', 'num(norm.deviation)'],
		["<option value={p.name}>{p.name}{landmarkLabel(p).label !== p.name", "<option value={p.name}>{tr(p.name)}{landmarkLabel(p).label !== p.name"],
		['<option value={l.name}>{l.name}</option>', '<option value={l.name}>{tr(l.name)}</option>'],
		['{#if measurementLabel(m.name) !== m.name}', '{#if measurementLabel(m.name) !== tr(m.name)}'],
		['text-muted-foreground">{m.name}</span>', 'text-muted-foreground">{tr(m.name)}</span>'],
		['text-foreground">{p.name}</span>', 'text-foreground">{tr(p.name)}</span>'],
		['text-foreground">{l.name}</div>', 'text-foreground">{tr(l.name)}</div>'],
		['{l.pointNames[0]} – {l.pointNames[1]}', '{tr(l.pointNames[0])} – {tr(l.pointNames[1])}'],
		['bind:value={editPoint.name}', 'bind:value={() => tr(editPoint.name), (v) => (editPoint.name = v)}'],
		['bind:value={editPoint.hint}', 'bind:value={() => pointDescription(editPoint.from, editPoint.hint, ALL_POINTS), (v) => (editPoint.hint = v)}'],
		['bind:value={editLine.name}', 'bind:value={() => tr(editLine.name), (v) => (editLine.name = v)}'],
	],
	[`${C}CephConfigEditor.svelte`]: [
		afterI18n('tr'),
		["replace('{name}', tpl.name)", "replace('{name}', tr(tpl.name))", 4],
		["replace('{name}', current.name)", "replace('{name}', tr(current.name))", 3],
		['data.templateName || t.scratchName', 'tr(data.templateName) || t.scratchName', 2],
		["replace('{name}', data.templateName)", "replace('{name}', tr(data.templateName))"],
		['text-foreground">{tpl.name}</span>', 'text-foreground">{tr(tpl.name)}</span>'],
		['{tpl.description}</p>', '{tr(tpl.description)}</p>'],
	],
	'src/lib/components/settings/CephTemplatesSettings.svelte': [
		afterI18n('tr'),
		["replace('{name}', tpl.name)", "replace('{name}', tr(tpl.name))", 4],
		["replace('{name}', editing.name)", "replace('{name}', tr(editing.name))"],
		['{t.settingsModified}: {tpl.name}', '{t.settingsModified}: {tr(tpl.name)}'],
		['text-foreground">{tpl.name}</span>', 'text-foreground">{tr(tpl.name)}</span>'],
		['{tpl.description}</p>', '{tr(tpl.description)}</p>'],
		['bind:value={editing.name}', 'bind:value={() => tr(editing!.name), (v) => (editing!.name = v)}'],
		['bind:value={editing.description}', "bind:value={() => tr(editing!.description ?? ''), (v) => (editing!.description = v)}"],
	],
	'src/lib/components/ui/FloatingPanel.svelte': [
		['<script lang="ts">', "<script lang=\"ts\">\n	import { i18n } from '$lib/i18n';"],
		['aria-label="Close"', 'aria-label={i18n.t.actions.close}'],
	],
	'src/lib/components/ui/dialog/dialog-content.svelte': [
		['<script lang="ts">', "<script lang=\"ts\">\n	import { i18n } from '$lib/i18n';"],
		['<span class="sr-only">Close</span>', '<span class="sr-only">{i18n.t.actions.close}</span>'],
	],
};

export function withLanguage(file, text) {
	for (const [from, to, times = 1] of CHANGES[file] ?? []) {
		const parts = text.split(from);
		if (parts.length !== times + 1) throw new Error(`${file}: expected ${times}× “${from}”, found ${parts.length - 1}×. Adjust scripts/language.mjs.`);
		text = parts.join(to);
	}
	return text;
}
