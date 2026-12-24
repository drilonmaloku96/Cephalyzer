/**
 * Plane geometry for cephalometric constructions — pure, no DOM, no DB.
 * Ported from Cephalyzer's cephalometric-utils.ts (findLineIntersection /
 * findPerpendicularIntersection), rewritten with vector math.
 */

export interface XY {
	x: number;
	y: number;
}

/** Intersection of the infinite lines a1→a2 and b1→b2; null when (nearly) parallel or degenerate. */
export function lineIntersection(a1: XY, a2: XY, b1: XY, b2: XY): XY | null {
	const d1x = a2.x - a1.x;
	const d1y = a2.y - a1.y;
	const d2x = b2.x - b1.x;
	const d2y = b2.y - b1.y;
	const denom = d1x * d2y - d1y * d2x;
	if (Math.abs(denom) < 1e-10) return null;
	const t = ((b1.x - a1.x) * d2y - (b1.y - a1.y) * d2x) / denom;
	return { x: a1.x + t * d1x, y: a1.y + t * d1y };
}

/** Foot of the perpendicular from p onto the infinite line a→b; null when a and b coincide. */
export function perpendicularFoot(p: XY, a: XY, b: XY): XY | null {
	const dx = b.x - a.x;
	const dy = b.y - a.y;
	const len2 = dx * dx + dy * dy;
	if (len2 < 1e-10) return null;
	const t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2;
	return { x: a.x + t * dx, y: a.y + t * dy };
}

export function distance(a: XY, b: XY): number {
	return Math.hypot(b.x - a.x, b.y - a.y);
}
