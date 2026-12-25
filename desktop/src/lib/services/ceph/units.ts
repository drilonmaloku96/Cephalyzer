import type { CephUnit } from '$lib/types';

/** Unit as printed after a value: "82°", "4 mm", "80.1 %". */
export const unitSuffix = (u: CephUnit): string => (u === 'deg' ? '°' : u === 'percent' ? ' %' : ' mm');
