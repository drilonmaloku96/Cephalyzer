/**
 * Image bytes (base64 from `read_base64_file`) → a data: URL the webview can display.
 * TIFF X-rays are decoded with utif and re-encoded as PNG: WebView2 (Windows) and
 * webkit2gtk can't show TIFF at all, and classic Cephalyzer converted them the same way.
 * Shared by the image-analysis tools (ceph, facial analysis, X-ray report).
 */
import UTIF from 'utif';
import { getMimeType } from '$lib/services/files';

export const isTiff = (filename: string) => /\.tiff?$/i.test(filename);

function base64ToBytes(b64: string): Uint8Array {
	const bin = atob(b64);
	const out = new Uint8Array(bin.length);
	for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
	return out;
}

/** First page of a TIFF as a PNG data URL. Throws when the file holds no decodable image. */
export function tiffToPngDataUrl(base64: string): string {
	const bytes = base64ToBytes(base64);
	const ifds = UTIF.decode(bytes);
	if (!ifds.length) throw new Error('No image in the TIFF file');
	const page = ifds[0];
	UTIF.decodeImage(bytes, page);
	const rgba = UTIF.toRGBA8(page);
	const canvas = document.createElement('canvas');
	canvas.width = page.width;
	canvas.height = page.height;
	const ctx = canvas.getContext('2d');
	if (!ctx) throw new Error('Canvas not available');
	const img = ctx.createImageData(page.width, page.height);
	img.data.set(rgba);
	ctx.putImageData(img, 0, 0);
	return canvas.toDataURL('image/png');
}

/** data: URL for displaying an image file's bytes (TIFF converted to PNG). */
export function imageDataUrl(base64: string, filename: string): { dataUrl: string; mimeType: string } {
	if (isTiff(filename)) return { dataUrl: tiffToPngDataUrl(base64), mimeType: 'image/png' };
	const mimeType = getMimeType(filename);
	return { dataUrl: `data:${mimeType};base64,${base64}`, mimeType };
}
