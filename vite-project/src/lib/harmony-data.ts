// Segner–Hasund harmony scheme column ladders — single shared copy used by the
// on-screen Harmony Box (HarmonyBox.tsx) and the PDF renderer (pdf-harmony-box.ts).
// ' ' entries are half-step spacers. If you adjust a ladder, verify a horizontal
// harmony line still crosses corresponding values (e.g. SNA 82 / NL-NSL ~8.5 /
// NSBa ~130 / ML-NSL ~32 / SNB ~80) against the printed original.
export interface HarmonyColumn {
  title: string
  values: (number | string)[]
}

export const harmonyBoxData: HarmonyColumn[] = [
  {
    title: 'SNA',
    values: [62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103]
  },
  {
    title: 'NL-NSL',
    values: [' ', 14, ' ', 13, ' ', 12, ' ', 11, ' ', 10, ' ', 9, ' ', 8, ' ', 7, ' ', 6, ' ', 5, ' ', 4, ' ', 3, ' ', 2, ' ', 1, ' ', 0]
  },
  {
    title: 'NSBa',
    values: [141, 140, 139, 138, 137, 136, 135, 134, 133, 132, 131, 130, 129, 128, 127, 126, 125, 124, 123, 122, 121, ' ']
  },
  {
    title: 'ML-NSL',
    values: [43, 42, 41, 40, 39, 38, 37, 36, 35, 34, 33, 32, 31, 30, 29, 28, 27, 26, 25, 24, 23, 22, 21, 20, 19, 18, 17, 16, 15, 14, 13]
  },
  {
    title: 'SNB',
    values: [64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98]
  },
  {
    title: 'ML-NL',
    values: [28, 27, 26, 25, 24, 23, 22, 21, 20, 19, 18, 17, 16, 15, 14, 13, 12]
  }
]
