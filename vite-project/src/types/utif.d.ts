declare module 'utif' {
  interface IFD {
    width: number
    height: number
    data: ArrayBuffer
    t256?: number[]
    t257?: number[]
    t258?: number[]
    t259?: number[]
    t262?: number[]
    t273?: number[]
    t277?: number[]
    t278?: number[]
    t279?: number[]
    t282?: number[]
    t283?: number[]
    t296?: number[]
    t297?: number[]
    t305?: string
    t306?: string
    t315?: string
    t316?: string
    t317?: string
    t318?: string
    t319?: string
    t320?: string
    t338?: number[]
    t339?: number[]
    t340?: number[]
    t341?: number[]
    t342?: number[]
    [key: string]: any
  }

  export function decode(buffer: ArrayBuffer): IFD[]
  export function decodeImage(buffer: ArrayBuffer, ifd: IFD): void
  export function encode(ifds: IFD[]): ArrayBuffer
  export function encodeImage(rgba: Uint8Array, width: number, height: number): ArrayBuffer
  export function toRGBA8(ifd: IFD): Uint8Array
  export function replaceIMG(imgElement: HTMLImageElement): void
}