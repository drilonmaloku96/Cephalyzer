/**
 * Copies the cephalometric tool shared with DentVault into src/lib. DentVault is only read;
 * the one difference is the hooks for German (language.mjs), added to the copies:
 *   node scripts/sync-from-dentvault.mjs [path to DentVault]   (default ../../DentVault)
 *
 * Shared files are never edited here. What is the standalone app's own: src/views (the
 * tool and comparison screens, adapted from DentVault's two routes — port changes to those
 * by hand), src/lib/standalone, and the small stand-ins src/lib/services/{db,files}.ts,
 * src/lib/utils.ts and src/lib/i18n (except shared.ts). New texts in DentVault need their
 * German in src/lib/i18n/de.ts (`npm run check` lists them) or clinical-de.ts (`npm test`).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { withLanguage } from './language.mjs';

const here = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const from = path.resolve(process.argv[2] ?? path.join(here, '../../DentVault'));
const read = (rel) => fs.readFileSync(path.join(from, rel), 'utf8');
const write = (rel, text) => {
	const to = path.join(here, rel);
	fs.mkdirSync(path.dirname(to), { recursive: true });
	fs.writeFileSync(to, text);
};

const ceph = (dir, skip = []) => fs.readdirSync(path.join(from, dir)).filter((f) => !skip.includes(f)).map((f) => `${dir}/${f}`);
const files = [
	...ceph('src/lib/services/ceph', ['ceph-store.ts']),
	...ceph('src/lib/components/ceph'),
	...ceph('src/lib/components/ui/dialog'),
	...ceph('src/lib/components/ui/button'),
	'src/lib/components/ui/FullScreenView.svelte',
	'src/lib/components/ui/FloatingPanel.svelte',
	'src/lib/components/imaging/ImageViewport.svelte',
	'src/lib/components/imaging/NormBar.svelte',
	'src/lib/components/settings/CephTemplatesSettings.svelte',
	'src/lib/actions/scrollIndicator.ts',
	'src/lib/services/image-data.ts',
	'src/lib/services/pdf-text.ts',
	'src/lib/stores/cephTemplates.svelte.ts',
	'src/app.css',
	'src/utif.d.ts',
];
// All read and adapted first, so a text that no longer fits leaves nothing half copied
const copies = files.map((f) => [f, withLanguage(f, read(f))]);
for (const [f, text] of copies) write(f, text);
// What DentVault no longer has goes here, too
for (const dir of ['src/lib/services/ceph', 'src/lib/components/ceph'])
	for (const f of fs.readdirSync(path.join(here, dir))) if (!files.includes(`${dir}/${f}`)) fs.rmSync(path.join(here, dir, f));

const between = (text, start, end, what) => {
	const a = text.indexOf(start);
	const b = text.indexOf(end, a);
	if (a < 0 || b < 0) throw new Error(`${what} not found in DentVault`);
	return text.slice(a, b);
};

const NOTE = '// Copied from DentVault by scripts/sync-from-dentvault.mjs — do not edit.\n';
const types = between(read('src/lib/types.ts'), '// ── Cephalometric analysis', 'export type TreatmentCategory', 'Ceph types');
write(
	'src/lib/types.ts',
	`${NOTE}${types}
/** What the comparison needs of an analysis' place in time (a timeline entry in DentVault). */
export interface TimelineEntry {
	id: number;
	entry_date: string | null;
}
`,
);

const en = read('src/lib/i18n/en.ts');
const blocks = ['ceph', 'cephCompare', 'cephEditor', 'imaging'].map((b) => between(en, `\n\t${b}: {`, '\n\t},', `i18n block ${b}`) + '\n\t},');
write('src/lib/i18n/shared.ts', `${NOTE}export const shared = {${blocks.join('')}\n};\n`);
console.log(`Copied ${files.length} files, the types and the texts from ${from}`);
