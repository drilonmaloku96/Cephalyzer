/** Constructed head with known angles (Norms) and a soft-tissue profile (report): 10 px = 1 mm, facing right. No patient. */
export const rad = (d) => (d * Math.PI) / 180;
/** From a point: `deg` clockwise from straight ahead (0 = anterior, 90 = down), patient facing right. */
export const go = (p, deg, len) => ({ x: p.x + len * Math.cos(rad(deg)), y: p.y + len * Math.sin(rad(deg)) });
export const cross = (a, da, b, db) => {
	const [u, v] = [go({ x: 0, y: 0 }, da, 1), go({ x: 0, y: 0 }, db, 1)];
	const t = ((b.x - a.x) * v.y - (b.y - a.y) * v.x) / (u.x * v.y - u.y * v.x);
	return go(a, da, t);
};

// 10 px = 1 mm; Frankfort horizontal = image horizontal; S-N rises 7° to the front.
export const N = { x: 1000, y: 300 };
export const S = go(N, 180 - 7, 700);
export const P = { N, S, Po: { x: 200, y: 600 }, Or: { x: 900, y: 600 } };
P.A = go(N, 90 + 1, 580); // N-A 1° behind the vertical → SNA 82
P.B = go(N, 90 + 3, 950); // SNB 80
P.Pog = go(N, 90 + 2, 1100); // SNPg 81, facial angle 88
P.D = go(N, 90 + 7, 1100); // SND 76
P.Me = go(P.Pog, 130, 120);
P.Gn = go(P.Pog, 110, 70);
P.T2 = go(P.Me, 180 + 25, 600); // mandibular plane 25° to Frankfort, 32° to S-N
P.Ar = { x: S.x - 130, y: S.y + 330 };
P.T1 = go(P.Ar, 95, 300);
P.Ba = go(N, 180 - 27, 1080);
P.Spa = { x: 1010, y: 800 };
P.Spp = go(P.Spa, 180 + 1.5, 520); // palatal plane 8.5° to S-N
P.IP1 = { x: 50, y: 100 };
P.IP2 = { x: 50, y: 350 };
P['LM Cusp'] = go({ x: 1000, y: 1100 }, 180 + 9, 330); // occlusal plane 9° to Frankfort
P['UK IS1'] = { x: 1000, y: 1100 };
P['UK AP1'] = go(P['UK IS1'], 25 + 95, 220); // 95° to the mandibular plane
export const ocp = 9;
P['OK IS1'] = go(go(P['UK IS1'], ocp, 30), ocp + 90, 25); // overjet 3, overbite 2.5
P['OK Ap1'] = go(P['OK IS1'], 180 + 70, 230); // 110° to Frankfort
P.Prn = { x: 1200, y: 800 };
P["Pog'"] = { x: 1080, y: 1400 };
P.Ls = go(P["Pog'"], 180 + 93 + 9, 330); // H line 9° to N-B
P["N'"] = { x: 1050, y: 300 };
P.Sn = { x: 1090, y: 880 };
P["G'"] = { x: 1060, y: 200 };
P.Li = { x: 1100, y: 1180 };
P.Infralabiale = { x: 1050, y: 1280 };
P.Co = { x: P.Ar.x + 20, y: P.Ar.y - 100 };
P.Pt = { x: 480, y: 650 };
P.Xi = { x: 420, y: 1000 };
P.Pm = go(P.Xi, 40, 500);
P.DC = go(P.Xi, 180 + 40 + 26, 300); // mandibular arc 26°
Object.assign(P, {
	NSp: { x: 1115, y: 560 },
	Columella: { x: 1172, y: 852 },
	'Columella 2': { x: 1125, y: 872 },
	Supralabiale: { x: 1102, y: 970 },
	Ls2: { x: 1130, y: 1112 },
	Stomion: { x: 1098, y: 1132 },
	Li2: { x: 1088, y: 1222 },
	"Gn'": { x: 1040, y: 1480 },
	"Me'": { x: 950, y: 1515 },
});
