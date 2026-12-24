/**
 * jsPDF's standard fonts (Helvetica etc.) only encode WinAnsi. Every PDF generator in
 * the app passes user text through pdfText() so names like "Đorđević" print as
 * "Dordevic" instead of garbage.
 */
/** Characters jsPDF's standard fonts can encode (WinAnsi) beyond Latin-1. */
const WIN_ANSI_EXTRA = new Set('€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ');
const CHAR_FALLBACK: Record<string, string> = {
	'đ': 'd', 'Đ': 'D', 'ł': 'l', 'Ł': 'L', 'ı': 'i', '−': '–', '‐': '-', '‑': '-',
	'′': "'", '″': '"', '→': '->', '←': '<-', '✓': 'x',
};

/** Map text onto what the standard PDF fonts can draw (strip unsupported diacritics). */
export function pdfText(s: string): string {
	let out = '';
	for (const ch of (s ?? '').normalize('NFC')) {
		const code = ch.codePointAt(0) ?? 0;
		if (code === 0x0a) { out += '\n'; continue; }
		if (code === 0x09 || code === 0x0d) { out += code === 0x09 ? ' ' : ''; continue; }
		if ((code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff) || WIN_ANSI_EXTRA.has(ch)) { out += ch; continue; }
		if (code === 0x202f || code === 0x2009 || code === 0x2007 || code === 0x2002 || code === 0x2003) { out += ' '; continue; }
		if (CHAR_FALLBACK[ch]) { out += CHAR_FALLBACK[ch]; continue; }
		const base = ch.normalize('NFD').replace(/[̀-ͯ]/g, '');
		if (base && base !== ch && [...base].every((c) => (c.codePointAt(0) ?? 0) < 0x7f)) { out += base; continue; }
		out += '?';
	}
	return out;
}
