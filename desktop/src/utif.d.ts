// Minimal typings for utif (TIFF decoder, no bundled types) — only what image-data.ts uses.
declare module 'utif' {
	interface IFD {
		width: number;
		height: number;
		[tag: string]: unknown;
	}
	const UTIF: {
		decode(buffer: ArrayBuffer | Uint8Array): IFD[];
		decodeImage(buffer: ArrayBuffer | Uint8Array, ifd: IFD): void;
		toRGBA8(ifd: IFD): Uint8Array;
	};
	export default UTIF;
}
