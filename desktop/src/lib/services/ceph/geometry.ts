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

/**
 * Smooth SVG path THROUGH every point, in order (centripetal Catmull–Rom as cubic Béziers) —
 * the soft-tissue profile on screen, in the PDF and in the comparison. Centripetal spacing keeps
 * the curve free of loops and bulges where the points are unevenly spaced (forehead vs. lips).
 * Until Dec 2026 the points were used as Bézier control points, so the line missed all but the
 * first and the last one.
 */
export function smoothPath(points: XY[]): string {
	const p = points.filter((q, i) => i === 0 || distance(q, points[i - 1]) > 1e-3);
	if (p.length < 2) return '';
	let d = `M ${p[0].x} ${p[0].y}`;
	for (let i = 0; i < p.length - 1; i++) {
		const [a, b] = [p[i], p[i + 1]];
		const prev = p[i - 1];
		const next = p[i + 2];
		const mid = Math.sqrt(distance(a, b));
		/** Handle at `at` towards `to`; `beyond` is the neighbour on the other side of `at`. */
		const handle = (at: XY, to: XY, beyond: XY | undefined): XY => {
			if (!beyond) return { x: at.x + (to.x - at.x) / 3, y: at.y + (to.y - at.y) / 3 };
			const e = Math.sqrt(distance(at, beyond));
			const w = 2 * e * e + 3 * e * mid + mid * mid;
			const n = 3 * e * (e + mid);
			return { x: (e * e * to.x - mid * mid * beyond.x + w * at.x) / n, y: (e * e * to.y - mid * mid * beyond.y + w * at.y) / n };
		};
		const c1 = handle(a, b, prev);
		const c2 = handle(b, a, next);
		d += ` C ${c1.x} ${c1.y} ${c2.x} ${c2.y} ${b.x} ${b.y}`;
	}
	return d;
}
