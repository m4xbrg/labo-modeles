/* Tests du moteur trois-corps. node prompts/moteurs/trois-corps.test.js [page.html]
   Avec une page en argument : vérifie aussi que le bloc copié est identique à la référence. */
const fs = require('fs'), path = require('path');
const T = require('./trois-corps.js');
let bons = 0, rates = 0;
const ok = (c, nom, info = '') => { if (c) bons++; else { rates++; console.log('ÉCHEC ' + nom, info); } };
const run = (s, duree, pas = 0.01) => { for (let i = 0; i < Math.round(duree / pas); i++) { const r = T.avance(s, pas); if (!r.ok) return r; } return { ok: true }; };
const horizon = k => { const a = T.pythagore(), b = T.pythagore(); b.s[0] += 10 ** -k; T.recentre(b.s, b.m); let t = 0; while (t < 90) { T.avance(a, 0.01); T.avance(b, 0.01); t += 0.01; if (T.ecart(a.s, b.s) > 0.1) break; } return t; };

{ // 1. Le huit : période, conservation, chorégraphie
  const s = T.huit(), d = s.s.slice(), e0 = T.energie(s.s, s.m).t;
  T.avance(s, T.HUIT_T / 3);
  const dep = [0, 1, 2].map(i => Math.min(...[0, 1, 2].filter(j => j !== i).map(j => Math.hypot(s.s[2 * i] - d[2 * j], s.s[2 * i + 1] - d[2 * j + 1]))));
  ok(Math.max(...dep) < 1e-6, 'huit : après T/3 chaque corps occupe la place d’un autre', dep);
  T.avance(s, T.HUIT_T * 2 / 3);
  ok(T.ecart(s.s, d) < 1e-6, 'huit : retour au départ après T', T.ecart(s.s, d));
  T.avance(s, T.HUIT_T * 19);
  ok(T.ecart(s.s, d) < 1e-5, 'huit : retour après 20 périodes');
  ok(Math.abs(T.energie(s.s, s.m).t - e0) < 1e-9, 'huit : énergie conservée');
  ok(Math.abs(T.moment(s.s, s.m)) < 1e-9, 'huit : moment cinétique nul');
}
{ // 2. Pythagore : Burrau 1913, Szebehely et Peters 1967
  const s = T.pythagore(), e0 = T.energie(s.s, s.m).t;
  ok(Math.abs(e0 + 769 / 60) < 1e-12, 'Pythagore : énergie −769/60', e0);
  let t = 0, esc = null;
  while (t < 75) { T.avance(s, 0.01); t += 0.01; const x = T.echappe(s.s, s.m); if (x < 0) esc = null; else if (!esc) esc = [x, t]; }
  ok(esc && esc[0] === 0 && esc[1] > 58 && esc[1] < 63, 'Pythagore : la masse 3 s’échappe vers t = 60', esc);
  ok(Math.abs(T.energie(s.s, s.m).t - e0) < 1e-6, 'Pythagore : énergie conservée malgré les passages serrés');
  ok(Math.abs(T.moment(s.s, s.m)) < 1e-6, 'Pythagore : moment cinétique nul');
  const c = T.centre(s.s, s.m); ok(Math.hypot(...c) < 1e-9, 'Pythagore : centre de masse immobile', c);
}
{ // 3. Sensibilité : gagner un facteur 1000 ajoute, ne multiplie pas
  const h3 = horizon(3), h6 = horizon(6);
  console.log('horizons 1e-3 et 1e-6 :', h3.toFixed(2), h6.toFixed(2));
  ok(Math.abs(h3 - 33.7) < 0.3 && Math.abs(h6 - 47.4) < 0.3, 'horizons cités par la page', [h3, h6]);
}
{ // 4. Lagrange : solution exacte, puis Routh
  const m = [1, 0.5, 0.25], s = T.lagrange(m), L0 = T.dist(s.s, 0, 1); run(s, 10);
  ok([[0, 1], [0, 2], [1, 2]].every(([i, j]) => Math.abs(T.dist(s.s, i, j) - L0) < 1e-5), 'Lagrange : triangle équilatéral gardé, masses quelconques');
  const rapport = (mu, duree) => { const M = [1, mu, mu], q = T.lagrange(M); q.s[0] += 0.005; T.recentre(q.s, M); let mx = 1; for (let t = 0; t < duree; t += 0.05) { if (!T.avance(q, 0.05).ok) return 99; const d = T.PAIRES.map(([i, j]) => T.dist(q.s, i, j)); mx = Math.max(mx, Math.max(...d) / Math.min(...d)); } return mx; };
  ok(T.routh([1, 1, 1]) === 3 && T.routh([1, 0.01, 0.01]) > 27, 'Routh : valeurs');
  ok(rapport(1, 14) > 1.5, 'masses égales poussées : le triangle se défait');
  ok(rapport(0.01, 100) < 1.1, 'R > 27 : le triangle poussé tient');
}
{ // 5. Réversibilité, collision
  const s = T.huit(), d = s.s.slice(); T.avance(s, 5); for (let i = 6; i < 12; i++) s.s[i] *= -1; T.avance(s, 5);
  ok([0, 1, 2, 3, 4, 5].every(i => Math.abs(s.s[i] - d[i]) < 1e-6), 'réversible dans le temps');
  const c = T.cree([-1, 0, 1, 0, 0, 50, 0, 0, 0, 0, 0, 0], [1, 1, 1e-3]), r = run(c, 5);
  ok(!r.ok && r.raison === 'collision', 'chute frontale : collision signalée', r);
  const h = T.hierarchie(); ok(run(h, 60).ok && T.echappe(h.s, h.m) < 0, 'binaire et lointain : lié pendant 60 unités');
  const p = T.papillon(), p0 = p.s.slice(); T.avance(p, 6.2356); ok(T.ecart(p.s, p0) < 5e-3, 'papillon : période 6,2356');
}
/* Pousse le dernier corps de 1 % de la distance à son voisin, puis avance de `duree`.
   Renvoie le premier arrêt ou la première fuite, sinon null. */
const tient = (s, duree, pousse) => {
  const n = s.m.length, d = Math.min(...s.m.slice(0, -1).map((_, j) => T.dist(s.s, n - 1, j)));
  if (pousse) { s.s[2 * n - 2] += 0.01 * d; T.recentre(s.s, s.m); }
  const r0 = s.m.map((_, i) => Math.hypot(s.s[2 * i], s.s[2 * i + 1])), max = 1.6 * Math.max(...r0);
  for (let t = 0; t < duree; t += 0.1) {
    const r = T.avance(s, 0.1, 1e-10); if (!r.ok) return [r.raison, t];
    if (T.echappe(s.s, s.m) >= 0) return ['fuite', t];
    for (let i = 0; i < n; i++) if (Math.hypot(s.s[2 * i], s.s[2 * i + 1]) > max) return ['loin', t];
  }
  return null;
};
{ // 6. Deux corps : la période de Kepler
  const s = T.compose(2, 0), d = s.s.slice(); T.avance(s, 2 * Math.PI * Math.sqrt(0.3 ** 3 / 1.8));
  ok(T.ecart(s.s, d) < 1e-8, 'deux corps : retour après une période de Kepler', T.ecart(s.s, d));
  ok(T.echappe(T.assemble([[1, 0, 0, 0, 0], [0.1, 1, 0, 2, 0]]).s, [1, 0.1]) === 1, 'deux corps : le plus léger s’échappe');
}
{ // 7. Toutes les compositions offertes par la page tiennent 300 unités, poussées ou non
  for (let e = 1; e <= 4; e++) for (let p = e === 1 ? 1 : 0; p <= 5; p++) for (const pousse of [false, true]) {
    const s = T.compose(e, p), E0 = T.energie(s.s, s.m).t, r = tient(s, 300, pousse);
    ok(s.m.length === e + p && r === null, `composition ${e} étoile(s) + ${p} planète(s), poussée : ${pousse}`, r);
    if (!pousse) ok(Math.abs(T.energie(s.s, s.m).t / E0 - 1) < 1e-5, `composition ${e} + ${p} : énergie conservée`);
  }
}
{ // 8. Les scénarios stables, et le contre-exemple
  for (const [nom, f] of [['huit', T.huit], ['hiérarchie', T.hierarchie], ['Kepler-16', T.kepler16], ['troyens', T.troyens], ['collier', T.collier]])
    for (const pousse of [false, true]) { const r = tient(f(), 300, pousse); ok(r === null, `${nom} tient 300 unités, poussée : ${pousse}`, r); }
  const fuite = tol => { const s = T.kepler16(0.45); for (let t = 0; t < 60; t += 0.05) { T.avance(s, 0.05, tol); if (T.echappe(s.s, s.m) === 2 && Math.hypot(s.s[4], s.s[5]) > 5) return t; } return null; };
  const f = [fuite(1e-10), fuite(1e-12)]; console.log('Kepler-16 à 0,45 UA, planète au-delà de 5 UA à t =', f);
  ok(f[0] !== null && f[1] !== null, 'planète à 0,45 UA : éjectée', f);
  const r = tient(T.collier(7, 0.01), 60, true); ok(r !== null, 'collier cent fois plus lourd et poussé : se défait', r);
}
{ // 9. Trois soleils : même récit à trois précisions de calcul, jusqu'à la fuite de la planète
  const recit = tol => { const s = T.soleils(), suivis = [], tmp = []; let h0 = -2, n = 0, loin = null, m90 = 0;
    for (let k = 1; k <= 32000 && !loin; k++) { if (!T.avance(s, 0.005, tol).ok) return null; const h = T.hote(s.s, s.m), t = k * 0.005, c = T.temperature(s.s, s.m); if (t < 90) m90 = Math.max(m90, c); if (k === 1) tmp.push(c);
      if (h === h0) { if (++n === 600 && h >= 0 && suivis[suivis.length - 1] !== h && t < 90) suivis.push(h); } else { h0 = h; n = 0; }
      if (Math.hypot(s.s[6], s.s[7]) > 10) loin = t; }
    return { suivis: suivis.join(), loin, t0: tmp[0], m90 }; };
  const R = [1e-10, 1e-12, 1e-13].map(recit); console.log('trois soleils :', JSON.stringify(R));
  ok(R.every(r => r && r.suivis === '0,1,2'), 'soleils : la planète suit A, puis B, puis C avant t = 90', R);
  ok(R.every(r => Math.abs(r.loin - R[1].loin) < 0.5), 'soleils : la fuite ne dépend pas de la précision', R);
  ok(R[1].t0 > 20 && R[1].t0 < 60 && R[1].m90 > 100, 'soleils : tempérée au départ, brûlante avant t = 90', R[1]);
  const T1 = T.assemble([[1, 0, 0, 0, 0], [1e-9, 900, 0, 0, 0], [1e-9, -900, 0, 0, 0], [3e-6, 1, 0, 0, 1]]); ok(Math.abs(T.temperature(T1.s, T1.m) + 18) < 0.5, 'température : −18 °C pour la Terre sans effet de serre', T.temperature(T1.s, T1.m));
}
if (process.argv[2]) {
  const bloc = f => { const x = fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n'); return x.slice(x.indexOf('/* TROIS-CORPS-BEGIN */'), x.indexOf('/* TROIS-CORPS-END */')); };
  const a = bloc(path.join(__dirname, 'trois-corps.js')); ok(a.length > 1000 && a === bloc(process.argv[2]), 'bloc de page identique à la référence');
}
console.log(`Bilan : ${bons} réussis, ${rates} échec(s).`);
if (rates) process.exit(1);
