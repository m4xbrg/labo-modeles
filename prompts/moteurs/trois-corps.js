/* TROIS-CORPS-BEGIN */
/* LABO — moteur « trois corps ». Gravitation newtonienne plane, sans adoucissement.
   Unités : masse du Soleil, unité astronomique, G = 1 ; l'unité de temps vaut donc un an / 2π.
   Écrit pour trois corps, étendu à n corps (n = m.length).
   État : Float64Array [x1,y1, …, xn,yn, vx1,vy1, …, vxn,vyn]. Intégrateur : Dormand-Prince 5(4) à pas adaptatif. */
const TroisCorps = (() => {
  'use strict';
  const COLLISION = 1e-4, HUIT_T = 6.32591398;
  const PAIRES = [[0, 1], [0, 2], [1, 2]];

  function deriv(s, m, d) {
    const n = m.length, V = 2 * n;
    for (let i = 0; i < V; i++) { d[i] = s[V + i]; d[V + i] = 0; }
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const dx = s[2 * j] - s[2 * i], dy = s[2 * j + 1] - s[2 * i + 1];
      const r2 = dx * dx + dy * dy, k = 1 / (r2 * Math.sqrt(r2));
      d[V + 2 * i] += m[j] * k * dx; d[V + 1 + 2 * i] += m[j] * k * dy;
      d[V + 2 * j] -= m[i] * k * dx; d[V + 1 + 2 * j] -= m[i] * k * dy;
    }
    return d;
  }
  const dist = (s, i, j) => Math.hypot(s[2 * j] - s[2 * i], s[2 * j + 1] - s[2 * i + 1]);
  function dmin(s) {
    const n = s.length / 4; let r = Infinity;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) r = Math.min(r, dist(s, i, j));
    return r;
  }

  function energie(s, m) {
    const n = m.length, V = 2 * n; let c = 0, p = 0;
    for (let i = 0; i < n; i++) c += 0.5 * m[i] * (s[V + 2 * i] ** 2 + s[V + 1 + 2 * i] ** 2);
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) p -= m[i] * m[j] / dist(s, i, j);
    return { c, p, t: c + p };
  }
  function moment(s, m) {
    const n = m.length, V = 2 * n; let L = 0;
    for (let i = 0; i < n; i++) L += m[i] * (s[2 * i] * s[V + 1 + 2 * i] - s[2 * i + 1] * s[V + 2 * i]);
    return L;
  }
  function centre(s, m) {
    const n = m.length, V = 2 * n, M = m.reduce((a, b) => a + b, 0), c = [0, 0, 0, 0];
    for (let i = 0; i < n; i++) for (let k = 0; k < 2; k++) { c[k] += m[i] * s[2 * i + k] / M; c[2 + k] += m[i] * s[V + 2 * i + k] / M; }
    return c;
  }
  /* ramène le centre de masse au repos, à l'origine */
  function recentre(s, m) {
    const n = m.length, V = 2 * n, c = centre(s, m);
    for (let i = 0; i < n; i++) for (let k = 0; k < 2; k++) { s[2 * i + k] -= c[k]; s[V + 2 * i + k] -= c[2 + k]; }
    return s;
  }

  const A = [[], [1 / 5], [3 / 40, 9 / 40], [44 / 45, -56 / 15, 32 / 9], [19372 / 6561, -25360 / 2187, 64448 / 6561, -212 / 729],
    [9017 / 3168, -355 / 33, 46732 / 5247, 49 / 176, -5103 / 18656], [35 / 384, 0, 500 / 1113, 125 / 192, -2187 / 6784, 11 / 84]];
  const ER = [71 / 57600, 0, -71 / 16695, 71 / 1920, -17253 / 339200, 22 / 525, -1 / 40];
  /* tampons de calcul, un jeu par taille d'état */
  const TAMPONS = {}, tampon = d => TAMPONS[d] || (TAMPONS[d] = { K: Array.from({ length: 7 }, () => new Float64Array(d)), Y: new Float64Array(d) });

  /* Avance `sys` ({ s, m, h }) de T. Renvoie { ok, t, raison } : arrêt propre si deux corps se touchent.
     Le pas initial vient de sys.h, gardé d'un appel à l'autre. */
  function avance(sys, T, tol = 1e-12, maxPas = 200000) {
    const { s, m } = sys, D = s.length, { K, Y } = tampon(D);
    let t = 0, h = sys.h || 1e-3, n = 0;
    while (t < T - 1e-14) {
      if (n++ > maxPas) return { ok: false, t, raison: 'calcul' };
      if (dmin(s) < COLLISION) return { ok: false, t, raison: 'collision' };
      const dernier = t + h >= T, hh = dernier ? T - t : h;
      for (let e = 0; e < 7; e++) {
        for (let i = 0; i < D; i++) { let v = s[i]; for (let j = 0; j < e; j++) v += hh * A[e][j] * K[j][i]; Y[i] = v; }
        deriv(Y, m, K[e]);
      }
      let err = 0;
      for (let i = 0; i < D; i++) {
        let e = 0; for (let j = 0; j < 7; j++) e += ER[j] * K[j][i];
        err = Math.max(err, Math.abs(e * hh / (tol * (1 + Math.abs(s[i])))));
      }
      const f = Math.min(4, Math.max(0.2, 0.9 * Math.pow(err || 1e-10, -0.2)));
      if (err <= 1) { s.set(Y); t += hh; if (!dernier || f < 1) h = hh * f; }
      else { h = hh * f; if (!(h > 1e-14)) return { ok: false, t, raison: 'collision' }; }
    }
    sys.h = h;
    return { ok: true, t };
  }
  const cree = (p, m) => ({ s: Float64Array.from(p), m: m.slice(), h: 1e-3 });

  /* ---------- Situations de départ ---------- */
  function huit() {
    const x = 0.97000436, y = -0.24308753, vx = -0.93240737, vy = -0.86473146;
    return cree([x, y, -x, -y, 0, 0, -vx / 2, -vy / 2, -vx / 2, -vy / 2, vx, vy], [1, 1, 1]);
  }
  /* Burrau : triangle 3-4-5, chaque masse en face du côté de même longueur, au repos */
  const pythagore = () => cree([1, 3, -2, -1, 1, -1, 0, 0, 0, 0, 0, 0], [3, 4, 5]);
  /* triangle équilatéral de côté a, en rotation d'ensemble : exact quelles que soient les masses */
  function lagrange(m, a = 1.6) {
    const R = a / Math.sqrt(3), p = [];
    for (let i = 0; i < 3; i++) { const th = Math.PI / 2 + i * 2 * Math.PI / 3; p.push(R * Math.cos(th), R * Math.sin(th)); }
    const sys = cree([...p, 0, 0, 0, 0, 0, 0], m), w = Math.sqrt((m[0] + m[1] + m[2]) / a ** 3);
    recentre(sys.s, m);
    for (let i = 0; i < 3; i++) { sys.s[6 + 2 * i] = -w * sys.s[2 * i + 1]; sys.s[7 + 2 * i] = w * sys.s[2 * i]; }
    return sys;
  }
  /* binaire serrée (deux masses 1, séparées de 0,4) et un troisième corps lointain */
  function hierarchie() {
    const a = 0.4, d = 3, m = [1, 1, 0.5], vb = Math.sqrt(2 / a) / 2, vd = Math.sqrt(2.5 / d);
    const sys = cree([-a / 2, 0, a / 2, 0, d, 0, 0, -vb, 0, vb, 0, vd], m);
    recentre(sys.s, m); return sys;
  }
  /* « papillon I » de Šuvakov et Dmitrašinović (2013) */
  function papillon() {
    const a = 0.30689, b = 0.12551;
    return cree([-1, 0, 1, 0, 0, 0, a, b, a, b, -2 * a, -2 * b], [1, 1, 1]);
  }
  /* Critère de Routh : le triangle de Lagrange est linéairement stable si R = (m1+m2+m3)² / (m1m2+m1m3+m2m3) > 27 */
  const routh = m => (m[0] + m[1] + m[2]) ** 2 / (m[0] * m[1] + m[0] * m[2] + m[1] * m[2]);

  /* Corps qui s'échappe : énergie positive par rapport au centre de masse des autres, dont il s'éloigne,
     et loin d'eux (plus de 4 fois la séparation d'une paire ; au-delà de deux autres corps, plus de 8 fois
     leur rayon quadratique moyen, soit la même distance pour une paire égale). À deux corps, le plus léger. -1 sinon. */
  function echappe(s, m) {
    const n = m.length, V = 2 * n;
    if (n === 2) {
      const x = s[2] - s[0], y = s[3] - s[1], vx = s[6] - s[4], vy = s[7] - s[5];
      return x * vx + y * vy > 0 && 0.5 * (vx * vx + vy * vy) - (m[0] + m[1]) / Math.hypot(x, y) > 0 ? (m[0] < m[1] ? 0 : 1) : -1;
    }
    for (let i = 0; i < n; i++) {
      let M = 0; const g = [0, 0, 0, 0];
      for (let j = 0; j < n; j++) if (j !== i) { M += m[j]; for (let c = 0; c < 2; c++) { g[c] += m[j] * s[2 * j + c]; g[2 + c] += m[j] * s[V + 2 * j + c]; } }
      for (let c = 0; c < 4; c++) g[c] /= M;
      const x = s[2 * i] - g[0], y = s[2 * i + 1] - g[1], vx = s[V + 2 * i] - g[2], vy = s[V + 1 + 2 * i] - g[3], r = Math.hypot(x, y);
      if (!(x * vx + y * vy > 0)) continue;
      let loin, pot = M / r;
      if (n === 3) loin = 4 * dist(s, (i + 1) % 3, (i + 2) % 3);
      else {
        let q = 0; pot = 0;
        for (let j = 0; j < n; j++) if (j !== i) { q += m[j] * ((s[2 * j] - g[0]) ** 2 + (s[2 * j + 1] - g[1]) ** 2); pot += m[j] / dist(s, i, j); }
        loin = 8 * Math.sqrt(q / M);
      }
      if (r > loin && 0.5 * (vx * vx + vy * vy) - pot * (M + m[i]) / M > 0) return i;
    }
    return -1;
  }
  /* écart entre deux systèmes : plus grand déplacement d'un corps */
  function ecart(a, b) { let r = 0; for (let i = 0; i < a.length / 2; i += 2) r = Math.max(r, Math.hypot(a[i] - b[i], a[i + 1] - b[i + 1])); return r; }

  /* ---------- Systèmes emboîtés : étoiles et planètes ---------- */
  /* Assemble des corps donnés par [masse, x, y, vx, vy] */
  function assemble(c) {
    const m = c.map(b => b[0]), sys = cree([...c.flatMap(b => [b[1], b[2]]), ...c.flatMap(b => [b[3], b[4]])], m);
    recentre(sys.s, m); return sys;
  }
  /* paire (m1, m2) au périastre, demi-grand axe a, excentricité e, autour de (x, y) animé de (vx, vy) */
  function paire(m1, m2, a, e = 0, x = 0, y = 0, vx = 0, vy = 0) {
    const M = m1 + m2, r = a * (1 - e), v = Math.sqrt(M / a * (1 + e) / (1 - e));
    return [[m1, x - r * m2 / M, y, vx, vy - v * m2 / M], [m2, x + r * m1 / M, y, vx, vy + v * m1 / M]];
  }
  /* corps de masse m sur un cercle de rayon r, à l'angle th, autour d'une masse M placée à l'origine */
  function orbite(m, r, th, M) { const v = Math.sqrt((M + m) / r); return [m, r * Math.cos(th), r * Math.sin(th), -v * Math.sin(th), v * Math.cos(th)]; }
  const PLANETE = 3e-5, OR = Math.PI * (3 - Math.sqrt(5));   // dix masses terrestres ; angle d'or, pour ne pas aligner les planètes
  /* De 1 à 4 étoiles et de 0 à 5 planètes, emboîtées pour tenir : les planètes tournent autour de l'étoile seule
     ou de la paire centrale, les étoiles 3 et 4 se tiennent loin de tout le reste. */
  function compose(etoiles, planetes) {
    const seule = etoiles === 1, M = seule ? 1 : 1.8, P = [], E = seule ? [[1, 0, 0, 0, 0]] : paire(1, 0.8, 0.3);
    let ext = 0;
    for (let k = 0; k < planetes; k++) { ext = seule ? 0.4 * 1.45 ** k : 0.95 * 1.3 ** k; P.push(orbite(PLANETE, ext, 0.6 + k * OR, M)); }
    if (etoiles > 2) {
      const d = Math.max(3, 4 * ext), m = etoiles === 3 ? 0.5 : 1.1, v = Math.sqrt((M + m) / d);
      E.push(...(etoiles === 3 ? [[0.5, d, 0, 0, v]] : paire(0.6, 0.5, 0.3, 0, d, 0, 0, v)));
    }
    return assemble([...E, ...P]);
  }
  /* Kepler-16 (Doyle et coll., 2011) : une planète autour de deux étoiles. a : rayon de l'orbite de la planète. */
  const kepler16 = (a = 0.7048) => assemble([...paire(0.6897, 0.20255, 0.22431, 0.15944), orbite(3.18e-4, a, Math.PI / 2, 0.89225)]);
  /* étoile, géante à 1 UA, et deux petits corps à 8° et 12° des sommets L4 et L5 */
  const troyens = () => { const d = Math.PI / 180; return assemble([[1, 0, 0, 0, 0], orbite(1e-3, 1, 0, 1), orbite(1e-6, 1, 68 * d, 1.001), orbite(1e-6, 1, -72 * d, 1.001)]); };
  /* étoile et sept planètes égales en anneau (Maxwell) : tient si l'étoile domine assez */
  function collier(n = 7, m = 1e-4) {
    let S = 0; for (let k = 1; k < n; k++) S += 1 / Math.sin(Math.PI * k / n) / 4;
    return assemble([[1, 0, 0, 0, 0], ...Array.from({ length: n }, (_, k) => { const c = orbite(0, 1, 2 * Math.PI * k / n, 1 + m * S); c[0] = m; return c; })]);
  }

  /* ---------- Trois soleils et une planète (prémisse du roman de Liu Cixin) ----------
     Départ trouvé par recherche numérique : la planète suit A, puis B, puis C, avant une longue période sans maître. */
  function soleils() {
    const S = [[1.1, 2.78, -0.66, 0.26, 0.34], [0.95, -1.66, 1.97, -0.09, -0.26], [0.85, -1.23, -2.81, 0.23, -0.34]];
    const o = orbite(0, 0.78, 2.16, 1.1); o[0] = 3e-6; for (let i = 1; i < 5; i++) o[i] += S[0][i];
    return assemble([...S, o]);
  }
  /* Soleil suivi par la planète p (indice 3) : elle lui est liée, et les deux autres sont au moins 2,5 fois plus loin. -1 sinon. */
  function hote(s, m, p = 3) {
    const n = m.length, V = 2 * n, d = [0, 1, 2].map(i => dist(s, p, i)), h = d.indexOf(Math.min(...d)), autres = Math.min(...d.filter((_, i) => i !== h));
    const v2 = (s[V + 2 * p] - s[V + 2 * h]) ** 2 + (s[V + 1 + 2 * p] - s[V + 1 + 2 * h]) ** 2;
    return 0.5 * v2 < m[h] / d[h] && autres > 2.5 * d[h] ? h : -1;
  }
  /* Lumière reçue (1 = celle de la Terre), avec une luminosité en m^3,5, et température d'équilibre en °C :
     255 K pour la Terre, donc sans effet de serre. */
  const lumiere = (s, m, p = 3) => [0, 1, 2].reduce((a, i) => a + m[i] ** 3.5 / dist(s, p, i) ** 2, 0);
  const temperature = (s, m, p = 3) => 255 * lumiere(s, m, p) ** 0.25 - 273;

  return { COLLISION, HUIT_T, PAIRES, deriv, dist, dmin, energie, moment, centre, recentre, avance, cree, huit, pythagore, lagrange, hierarchie, papillon, routh, echappe, ecart, PLANETE, assemble, compose, kepler16, troyens, collier, soleils, hote, lumiere, temperature };
})();
/* TROIS-CORPS-END */
if (typeof module !== 'undefined') module.exports = TroisCorps;
