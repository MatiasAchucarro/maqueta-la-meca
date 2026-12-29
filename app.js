'use strict';
// Maqueta: todo vive en memoria y se pierde al recargar.
const $ = (s, c = document) => c.querySelector(s), $$ = (s, c = document) => [...c.querySelectorAll(s)];
const esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const pesos = n => '$\u00a0' + Math.round(n).toLocaleString('es-AR');
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
const quieto = matchMedia('(prefers-reduced-motion: reduce)');

/* Redibuja sin perder el foco del teclado (los botones llevan data-k) */
function pinta(el, html) {
  const k = el.contains(document.activeElement) && document.activeElement.dataset.k;
  el.innerHTML = html;
  if (k) $(`[data-k="${CSS.escape(k)}"]`, el)?.focus({ preventScroll: true });
}
let tNota;
function nota(t) {
  const n = $('[data-nota]');
  n.textContent = t; n.classList.add('ver');
  clearTimeout(tNota); tNota = setTimeout(() => n.classList.remove('ver'), 3600);
}

/* ---------- Fecha y hora del club: el día termina a las 2 ---------- */
const DIA = 864e5;
function ahora() {
  const p = {};
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit' })
    .formatToParts(new Date()).forEach(x => p[x.type] = +x.value);
  const f = Date.UTC(p.year, p.month - 1, p.day);
  return p.hour < 2 ? { f: f - DIA, h: p.hour + 24 } : { f, h: p.hour };
}
const HORAS = Array.from({ length: 18 }, (_, i) => i + 8);
const hh = h => `${h % 24} h`;
let hoy = ahora();
const arranca = hoy.h >= 25 ? 1 : 0;
const DIAS = Array.from({ length: 7 }, (_, i) => hoy.f + (i + arranca) * DIA);
const fmt = (d, o) => new Intl.DateTimeFormat('es-AR', { timeZone: 'UTC', ...o }).format(d);
const diaLargo = d => fmt(d, { weekday: 'long' }) + ' ' + fmt(d, { day: 'numeric' });
// entre las 0 y las 2 sigue el turno de anoche, pero "hoy" ya es la fecha nueva
const hoyCal = () => hoy.f + (hoy.h >= 24 ? DIA : 0);
const diaCorto = d => d < hoyCal() ? 'Esta noche' : d === hoyCal() ? 'Hoy' : d === hoyCal() + DIA ? 'Mañana' : fmt(d, { weekday: 'long' }).replace(/^./, c => c.toUpperCase());
const horasDe = d => HORAS.filter(h => d > hoy.f || h > hoy.h);
const abierto = () => hoy.h >= 8;
function estado() {
  const p = $('[data-estado]');
  p.textContent = abierto() ? 'Abierto ahora, hasta las 2' : 'Cerrado ahora, abre a las 8';
  p.classList.toggle('si', abierto());
  $('[data-estado2]').textContent = abierto() ? '(abierto ahora)' : '(cerrado ahora)';
}

/* ---------- Canchas, precios de ejemplo y turnos ---------- */
const DEP = {
  padel: { n: 11, pre: 'p', corto: 'pádel', nom: 'Cancha de pádel', cant: 4, precio: 32000, zona: 'pa', cls: 'z-padel', tit: 'Pádel', vb: '0 0 100 200', dib: '#c-padel' },
  f5: { n: 6, pre: 'c', corto: 'fútbol 5', nom: 'Cancha de fútbol 5', cant: 10, precio: 48000, zona: 'f5', cls: 'z-f5', tit: 'Fútbol 5', vb: '0 0 200 110', dib: '#c-fut' },
  f8: { n: 2, pre: 'o', corto: 'fútbol 8', nom: 'Cancha de fútbol 8', cant: 16, precio: 72000, zona: 'f8', cls: 'z-f8', tit: 'Fútbol 8', vb: '0 0 200 110', dib: '#c-fut' }
};
const canchas = dep => Array.from({ length: DEP[dep].n }, (_, i) => DEP[dep].pre + (i + 1));
const depDe = id => Object.keys(DEP).find(d => DEP[d].pre === id[0]);
const numDe = id => id.slice(1);
const nomDe = id => `${DEP[depDe(id)].nom} ${numDe(id)}`;
const azar = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); return ((h ^ h >>> 13) >>> 0) / 4294967296; };
const reg = new Map(); // 'dia|hora|cancha' -> 'mia' | true | false
const clave = (d, h, id) => `${d}|${h}|${id}`;
const turno = (d, h, id) => reg.get(clave(d, h, id)) ?? azar(clave(d, h, id)) < (h >= 18 && h <= 23 ? .66 : h >= 24 ? .3 : .2);
const libres = (d, h, dep) => canchas(dep).filter(id => !turno(d, h, id)).length;

/* ---------- Mi visita: un solo pedido con todo ---------- */
let items = [];
function pon(it, aviso) {
  const i = items.findIndex(x => x.k === it.k);
  i < 0 ? items.push(it) : items[i] = it;
  cuenta(); if (aviso) nota(aviso);
}
function quita(k) {
  const it = items.find(x => x.k === k);
  items = items.filter(x => x.k !== k);
  it?.q?.(); cuenta();
}
function cuenta() {
  $$('[data-cuenta]').forEach(c => { c.textContent = items.length || ''; c.hidden = !items.length; });
}

/* ---------- Reservar ---------- */
const est = { dep: 'padel', dia: DIAS[0], hora: 0, sel: null, gente: 4, publicar: true };
{ const h = horasDe(DIAS[0]); est.hora = h.includes(20) ? 20 : h[0]; }

function reservar() {
  const hs = horasDe(est.dia);
  if (!hs.includes(est.hora)) est.hora = hs[0];
  pinta($('[data-tira-dias]'), DIAS.map(d => `<button type="button" class="fi" data-k="d${d}" data-dia="${d}" aria-pressed="${d === est.dia}">${diaCorto(d)}<small>${fmt(d, { day: 'numeric', month: 'numeric' })}</small></button>`).join(''));
  pinta($('[data-tira-horas]'), hs.map(h => {
    const n = libres(est.dia, h, est.dep);
    return `<button type="button" class="fi" data-k="h${h}" data-hora="${h}" aria-pressed="${h === est.hora}">${hh(h)}<small>${n ? plural(n, 'libre', 'libres') : 'completo'}</small></button>`;
  }).join(''));
  plano(); tuTurno();
}
function gente(id, dep) {
  const pos = dep === 'padel' ? [[30, 50], [70, 58], [32, 148], [70, 140]]
    : Array.from({ length: DEP[dep].cant }, (_, i) => [18 + azar(id + est.hora + 'x' + i) * 164, 14 + azar(id + est.hora + 'y' + i) * 82]);
  return pos.map(([x, y]) => `<circle class="gente" cx="${x.toFixed()}" cy="${y.toFixed()}" r="${dep === 'padel' ? 8 : 5}"/>`).join('');
}
function plano() {
  const el = $('[data-plano]');
  el.classList.toggle('noche', est.hora >= 18);
  pinta(el, Object.entries(DEP).map(([dep, D]) => `<div class="zona ${D.cls}"><h3>${D.tit}</h3>${canchas(dep).map(id => {
    const t = turno(est.dia, est.hora, id), mia = t === 'mia', sel = est.sel === id;
    const di = mia ? 'reservada por vos' : t ? 'ocupada' : sel ? 'elegida' : 'libre';
    return `<button type="button" class="cancha${mia ? ' mia' : ''}" data-k="${id}" data-cancha="${id}" aria-pressed="${sel || mia}"${t && !mia ? ' aria-disabled="true"' : ''} aria-label="${nomDe(id)}, ${di}"><svg viewBox="${D.vb}" preserveAspectRatio="none" aria-hidden="true"><use href="${D.dib}"/>${t && !mia ? gente(id, dep) : ''}</svg><b>${numDe(id)}</b></button>`;
  }).join('')}</div>`).join('')
    + '<a class="edif" href="#bar" style="grid-area:ba">Bar</a><a class="edif" href="#store" style="grid-area:st">Meca Store</a><a class="edif" href="#kora" style="grid-area:ko">Kora Pilates</a><div class="estac"><span>Estacionamiento</span></div>');
}
function tuTurno() {
  const el = $('[data-turno]'), cuando = `${diaLargo(est.dia)}, de ${hh(est.hora)} a ${hh(est.hora + 1)}`;
  if (!est.sel) {
    const n = libres(est.dia, est.hora, est.dep), D = DEP[est.dep];
    pinta(el, `<p><b>${cuando}</b></p><p>${n ? `${n === 1 ? 'Queda' : 'Quedan'} ${plural(n, 'cancha', 'canchas')} de ${D.corto}. Tocá una libre en el plano.` : `No quedan canchas de ${D.corto} a esa hora. Probá con otro horario.`}</p>`);
    return;
  }
  const D = DEP[depDe(est.sel)], faltan = D.cant - est.gente;
  pinta(el, `<p><b>${nomDe(est.sel)}</b><br>${cuando}</p>
    <p class="grande">${pesos(D.precio / D.cant)}</p><p>por jugador, siendo ${D.cant}. La cancha sale ${pesos(D.precio)}.</p>
    <div class="paso"><button type="button" data-k="g-" data-gente="-1" aria-label="Un jugador menos">−</button><output>${plural(est.gente, 'jugador', 'jugadores')}</output><button type="button" data-k="g+" data-gente="1" aria-label="Un jugador más">+</button></div>
    ${faltan ? `<label class="tilde"><input type="checkbox" data-k="pub" data-publicar ${est.publicar ? 'checked' : ''}> ${faltan === 1 ? 'Publicar que falta 1' : `Publicar que faltan ${faltan}`} en Falta uno</label>` : ''}
    <button type="button" class="b b-pelota" data-k="ok" data-reservar>Sumar a mi visita</button>`);
}
function confirmaTurno() {
  const { sel: id, dia, hora } = est, dep = depDe(id), D = DEP[dep], k = clave(dia, hora, id), falta = est.gente < D.cant && est.publicar;
  reg.set(k, 'mia');
  if (falta) partidos.unshift({ id: 'x' + k, dep, dia, hora, cancha: id, nivel: 'Partido tuyo', propio: true, jug: Array.from({ length: D.cant }, (_, i) => i === 0 ? 'Vos' : i < est.gente ? 'Grupo' : null) });
  pon({
    k, t: nomDe(id), s: `${diaLargo(dia)}, ${hh(hora)}, ${plural(est.gente, 'jugador', 'jugadores')}${falta ? ', publicado en Falta uno' : ''}`, p: D.precio,
    q() { reg.delete(k); partidos = partidos.filter(p => p.id !== 'x' + k); faltaUno(); reservar(); }
  }, falta ? 'Listo: está en tu visita y publicado en Falta uno' : 'Listo: la cancha está en tu visita');
  est.sel = null; reservar(); faltaUno();
}

/* ---------- Falta uno ---------- */
const LUGAR = {
  padel: [[16, 27], [16, 73], [84, 27], [84, 73]],
  f5: [[8, 50], [24, 24], [24, 76], [41, 24], [41, 76], [92, 50], [76, 24], [76, 76], [59, 24], [59, 76]],
  f8: [[8, 30], [8, 70], [23, 18], [23, 50], [23, 82], [38, 18], [38, 50], [38, 82], [92, 30], [92, 70], [77, 18], [77, 50], [77, 82], [62, 18], [62, 50], [62, 82]]
};
let partidos = [
  { id: 'a', dep: 'padel', dia: DIAS[1], hora: 20, cancha: 'p4', nivel: 'Séptima, mixto', jug: ['Nico', 'Flor', 'Agus', null] },
  { id: 'b', dep: 'f5', dia: DIAS[2], hora: 21, cancha: 'c2', nivel: 'Tranqui, después birra', jug: ['Juan', 'Seba', 'Lean', 'Tomi', 'Fede', 'Gabi', 'Pato', 'Maxi', null, null] },
  { id: 'c', dep: 'padel', dia: DIAS[3], hora: 10, cancha: 'p9', nivel: 'Principiantes', jug: ['Vale', null, 'Romi', null] }
];
partidos.forEach(p => reg.set(clave(p.dia, p.hora, p.cancha), true));
function faltaUno() {
  pinta($('[data-partidos]'), partidos.map(p => {
    const D = DEP[p.dep], n = p.jug.filter(x => !x).length, yo = !p.propio && p.jug.includes('Vos');
    const pj = p.jug.map((x, i) => {
      const st = `style="left:${LUGAR[p.dep][i][0]}%;top:${LUGAR[p.dep][i][1]}%"`, k = `${p.id}-${i}`;
      if (p.propio) return `<span class="jug${x ? '' : ' hueco'}" ${st}>${x || 'Libre'}</span>`;
      if (x === 'Vos') return `<button type="button" class="jug vos" ${st} data-k="${k}" data-lugar="${k}" aria-label="Bajarme de este partido">Vos</button>`;
      return x ? `<span class="jug" ${st}>${x}</span>` : `<button type="button" class="jug" ${st} data-k="${k}" data-lugar="${k}" aria-label="Sumarme en este lugar">+</button>`;
    }).join('');
    return `<article class="partido"><h3>${p.nivel}</h3><p>${D.tit}, ${diaLargo(p.dia)}, ${hh(p.hora)}. Cancha ${numDe(p.cancha)}.</p>
      <div class="pista${p.dep === 'padel' ? '' : ' pasto'}"><svg viewBox="${p.dep === 'padel' ? '0 0 400 200' : D.vb}" preserveAspectRatio="none" aria-hidden="true"><use href="${p.dep === 'padel' ? '#c-padel-h' : D.dib}"/></svg>${pj}</div>
      <footer><span>${n ? (n === 1 ? 'Falta 1' : `Faltan ${n}`) : 'Completo'}${yo ? ', estás adentro' : ''}</span><b>${pesos(D.precio / D.cant)} cada uno</b></footer></article>`;
  }).join(''));
}
function lugar(k) {
  const c = k.lastIndexOf('-'), p = partidos.find(x => x.id === k.slice(0, c)), i = +k.slice(c + 1), D = DEP[p.dep], ki = 'partido' + p.id;
  if (p.jug[i] === 'Vos') { quita(ki); nota('Te bajaste del partido'); return; }
  const antes = p.jug.indexOf('Vos');
  if (antes >= 0) p.jug[antes] = null;
  p.jug[i] = 'Vos';
  pon({
    k: ki, t: `Lugar en partido de ${D.corto}`, s: `${diaLargo(p.dia)}, ${hh(p.hora)}, cancha ${numDe(p.cancha)}`, p: D.precio / D.cant,
    q() { const j = p.jug.indexOf('Vos'); if (j >= 0) p.jug[j] = null; faltaUno(); }
  }, 'Listo: tenés lugar en el partido');
  faltaUno();
}

/* ---------- Tu jugada: la persona la pone en marcha ---------- */
// Puntos sobre la foto de la cámara (1080 x 1052): x, y, golpe y altura del vuelo desde el punto anterior.
const CLIPS = [
  { t: 'Globo y remate', p: [[486, 480, 'Globo'], [640, 256, 'Pique', 210], [735, 172, 'Bajada', 6], [430, 285, 'Remate', 40], [720, 266, 'Pique', 0], [905, 205, 'Punto', 30]] },
  { t: 'Bajada de pared', p: [[697, 178, 'Saque'], [330, 640, 'Pique', 30], [215, 900, '', 40], [300, 780, 'De pared', 0], [800, 252, 'Pique', 240], [965, 140, 'Afuera', 50]] },
  { t: 'Bandeja ganadora', p: [[467, 190, 'Globo'], [985, 425, 'Bandeja', 190], [380, 258, 'Pique', 20], [262, 215, '', 0], [225, 262, 'Punto', 10]] }
];
CLIPS.forEach(c => c.p = c.p.flatMap((b, i) => {
  const a = c.p[i - 1];
  if (!a) return [b];
  return Array.from({ length: 16 }, (_, k) => { const f = (k + 1) / 16; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f - b[3] * 4 * f * (1 - f), k === 15 ? b[2] : '']; });
}));
let clip = 0, cuadroAnim = 0;
const largo = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
function golpes(pts) {
  // Solo el último golpe lleva nombre: a lo lejos los puntos quedan muy juntos.
  $('[data-golpes]').innerHTML = pts.filter(p => p[2]).map(([x, y, t], i, h) =>
    `<circle cx="${x}" cy="${y}" r="9"/>` + (i < h.length - 1 ? '' : `<text x="${x}" y="${y < 200 ? y + 58 : y - 28}" text-anchor="${x > 860 ? 'end' : x < 240 ? 'start' : 'middle'}">${t}</text>`)).join('');
}
function dibujaClip(hasta) {
  const pts = CLIPS[clip].p, hechos = [pts[0]];
  let falta = hasta, pos = pts[0];
  for (let i = 1; i < pts.length; i++) {
    const l = largo(pts[i - 1], pts[i]);
    if (falta >= l) { falta -= l; pos = pts[i]; hechos.push(pts[i]); continue; }
    const f = falta / l; pos = [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f];
    break;
  }
  $('[data-traza]').setAttribute('d', 'M' + [...hechos, pos].map(p => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('L'));
  $('[data-bola]').setAttribute('cx', pos[0]); $('[data-bola]').setAttribute('cy', pos[1]);
  golpes(hechos);
}
const total = () => CLIPS[clip].p.slice(1).reduce((s, p, i) => s + largo(CLIPS[clip].p[i], p), 0);
function repeticion(mover) {
  cancelAnimationFrame(cuadroAnim);
  pinta($('[data-clips]'), CLIPS.map((c, i) => `<button type="button" class="fi" data-k="c${i}" data-clip="${i}" aria-pressed="${i === clip}">${c.t}</button>`).join(''));
  if (!mover) return dibujaClip(1e9);
  let antes = 0, va = 0; const fin = total();
  const paso = t => {
    if (antes) va += (t - antes) * ($('[data-lenta]').checked ? .3 : .95);
    antes = t; dibujaClip(va);
    if (va < fin) cuadroAnim = requestAnimationFrame(paso);
  };
  cuadroAnim = requestAnimationFrame(paso);
}

/* ---------- Torneo ---------- */
const CUADRO = [
  ['Cuartos', [['Nico y Agus', '6 6', 'Leo y Santi', '3 4'], ['Caro y Meli', '7 6', 'Ro y Juli', '5 2'], ['Fede y Pato', '4 6 6', 'Dani y Ale', '6 2 3'], ['Vale y Flor', '6 6', 'Luz y Mica', '1 4']]],
  ['Semifinal', [['Nico y Agus', '6 7', 'Caro y Meli', '4 5'], ['Fede y Pato', '6 3', 'Vale y Flor', '4 2', 1]]],
  ['Final', [['Nico y Agus', '', 'A definir', '', 2]]]
];
let parejas = [['Nahue y Tomi', 'Octava'], ['Sol y Cami', 'Mixto'], ['Gabi y Lean', 'Séptima'], ['Romi y Juan', 'Mixto'], ['Maxi y Seba', 'Octava']];
function torneo() {
  $('[data-cuadro]').innerHTML = CUADRO.map(([t, cs]) => `<div class="ronda"><h3>${t}</h3><div>${cs.map(([a, ra, b, rb, juega]) =>
    `<div class="cruce"><p${juega ? '' : ' class="gana"'}><span>${a}</span><span>${ra}</span></p><p><span>${b}</span><span>${rb}</span></p>${juega === 1 ? '<em>En juego, cancha 3</em>' : ''}</div>`).join('')}</div></div>`).join('');
}
function listaParejas() {
  $('[data-inscriptas]').textContent = `${plural(parejas.length, 'pareja anotada', 'parejas anotadas')} de 16`;
  $('[data-parejas]').innerHTML = parejas.map(([n, c, mia]) => `<li${mia ? ' class="nueva"' : ''}><span>${esc(n)}</span> <span>${c}</span></li>`).join('');
}
function error(campo, texto) {
  const e = $('#e-' + campo.name); e.textContent = texto;
  texto ? campo.setAttribute('aria-invalid', 'true') : campo.removeAttribute('aria-invalid');
}
const FALTA = { a: 'Escribí tu nombre', b: 'Escribí el nombre de tu pareja' };
function anotaPareja(f) {
  const { a, b, c } = f.elements;
  [a, b].forEach(x => error(x, x.value.trim() ? '' : FALTA[x.name]));
  const mal = [a, b].find(x => x.getAttribute('aria-invalid'));
  if (mal) return mal.focus();
  const n = `${a.value.trim()} y ${b.value.trim()}`, k = 'torneo' + n.toLowerCase();
  if (parejas.some(p => p[0].toLowerCase() === n.toLowerCase())) { error(a, 'Esa pareja ya está anotada'); return a.focus(); }
  if (parejas.length >= 16) { error(a, 'El torneo está completo'); return a.focus(); }
  const fila = [n, c.value, true];
  parejas.unshift(fila);
  pon({ k, t: 'Inscripción al torneo', s: `${n}, ${c.value}`, p: 24000, q() { parejas = parejas.filter(p => p !== fila); listaParejas(); } }, 'Listo: tu pareja está en la lista');
  f.reset(); listaParejas();
}

/* ---------- Clases y Kora ---------- */
const CLASES = [
  ['Pádel', 'Pádel desde cero', 'Lunes y miércoles, 19 h. Hasta 4 por cancha.', 14000],
  ['Pádel', 'Táctica y juego de pareja', 'Martes, 21 h. Para séptima y sexta.', 16000],
  ['Chicos', 'Academia de pádel para chicos', 'Sábados, 10 h. De 6 a 12 años.', 11000],
  ['Chicos', 'Escuela de fútbol', 'Martes y jueves, 18 h. De 5 a 13 años.', 9000],
  ['Fútbol', 'Entrenamiento de arqueros', 'Viernes, 19 h. Desde los 14 años.', 10000]
];
let filtro = 'Todas';
const tiene = k => items.some(x => x.k === k);
function clases() {
  pinta($('[data-filtro-clases]'), ['Todas', 'Pádel', 'Fútbol', 'Chicos'].map(f => `<button type="button" class="fi" data-k="f${f}" data-filtro="${f}" aria-pressed="${f === filtro}">${f}</button>`).join(''));
  pinta($('[data-clases]'), CLASES.map((c, i) => [c, i]).filter(([c]) => filtro === 'Todas' || c[0] === filtro || (filtro === 'Fútbol' && c[1] === 'Escuela de fútbol')).map(([c, i]) => {
    const si = tiene('clase' + i);
    return `<li><h3>${c[1]}</h3><p>${c[2]} ${pesos(c[3])} la clase.</p><button type="button" class="b${si ? ' si' : ''}" data-k="cl${i}" data-clase="${i}" aria-pressed="${si}" aria-label="${si ? 'Anotado en' : 'Anotarme en'} ${c[1]}">${si ? 'Lugar guardado' : 'Anotarme'}</button></li>`;
  }).join(''));
}
function clase(i) {
  const k = 'clase' + i, c = CLASES[i];
  if (tiene(k)) { quita(k); return nota('Saqué la clase de tu visita'); }
  pon({ k, t: c[1], s: c[2], p: c[3], q: clases }, 'Listo: tenés lugar en la clase'); clases();
}
const KORA = DIAS.slice(1).filter(d => new Date(d).getUTCDay()).slice(0, 3).flatMap((d, i) => [[d, [9, 10, 8][i]], [d, [18, 19, 20][i]]]);
const kora = { h: 0, c: 0, mias: {} };
const camaOcupada = (h, c) => azar(`kora${KORA[h]}|${c}`) < .45;
function pilates() {
  pinta($('[data-kora-horas]'), KORA.map(([d, h], i) => `<button type="button" class="fi" data-k="k${i}" data-kora="${i}" aria-pressed="${i === kora.h}">${hh(h)}<small>${diaCorto(d)}</small></button>`).join(''));
  const mia = kora.mias[kora.h];
  pinta($('[data-camillas]'), Array.from({ length: 8 }, (_, i) => i + 1).map(c => {
    const oc = camaOcupada(kora.h, c) && mia !== c;
    return `<button type="button" class="camilla" data-k="m${c}" data-camilla="${c}" aria-pressed="${kora.c === c || mia === c}" ${oc ? 'disabled' : ''} aria-label="Camilla ${c}${oc ? ', ocupada' : mia === c ? ', reservada por vos' : ''}"><span>${c}</span></button>`;
  }).join(''));
  const b = $('[data-kora-ok]');
  b.disabled = !kora.c || kora.c === mia;
  b.textContent = !b.disabled ? (mia ? `Cambiar a la camilla ${kora.c}` : `Reservar la camilla ${kora.c}`) : mia ? `Camilla ${mia} reservada` : 'Elegí una camilla';
}
function reservaCamilla() {
  const { h, c } = kora, [d, hora] = KORA[h];
  kora.mias[h] = c; kora.c = 0;
  pon({ k: 'kora' + h, t: 'Pilates en Kora', s: `${diaLargo(d)}, ${hh(hora)}, camilla ${c}`, p: 13000, q() { delete kora.mias[h]; pilates(); } }, 'Listo: tu camilla está guardada');
  pilates();
}

/* ---------- Bar ---------- */
const CARTA = [
  ['Para picar', [['Papas con cheddar', 9500, 'papas'], ['Bastones de muzzarella', 8800, 'bastones'], ['Empanadas, media docena', 13500, 'empanadas']]],
  ['Cocina y café', [['Hamburguesa con papas', 12500, 'burger'], ['Milanesa napolitana', 16500, 'mila'], ['Café con leche', 6200, 'cafe']]],
  ['Para tomar', [['Fernet con cola', 7500, 'fernet'], ['Tinto de verano', 6800, 'tinto'], ['Trago de la casa', 8200, 'coctel']]]
];
const PLATOS = CARTA.flatMap(c => c[1]), cant = {};
function bar() {
  let i = 0;
  pinta($('[data-carta]'), CARTA.map(([t, ps]) => `<div><h3>${t}</h3>${ps.map(([n, p, f]) => {
    const k = i++, q = cant[k] || 0;
    return `<div class="plato"><div class="foto"><img src="fotos/${f}.webp" width="600" height="600" loading="lazy" alt=""></div><span class="que">${n}<small>${pesos(p)}</small></span><div class="paso"><button type="button" data-k="b-${k}" data-plato="${k}" data-suma="-1" aria-label="Sacar ${n}" ${q ? '' : 'disabled'}>−</button><output>${q}</output><button type="button" data-k="b+${k}" data-plato="${k}" data-suma="1" aria-label="Agregar ${n}">+</button></div></div>`;
  }).join('')}</div>`).join(''));
}
function pide(i, s) {
  const [n, p] = PLATOS[i], q = Math.min(20, Math.max(0, (cant[i] || 0) + s));
  if (!q) quita('bar' + i);
  else { cant[i] = q; pon({ k: 'bar' + i, t: `${q} x ${n}`, s: 'Bar, para después de jugar', p: p * q, q() { cant[i] = 0; bar(); } }); }
  bar();
}

/* ---------- Store ---------- */
const COL = { Azul: '#1b4fd8', Tinta: '#0a1b3d', Blanco: '#f4f7fd', Lima: '#dff24a' };
const linea = c => c === 'Blanco' || c === 'Lima' ? '#0a1b3d' : '#fff';
const marca = (x, y, s, c) => `<text x="${x}" y="${y}" text-anchor="middle" font-family="Archivo,sans-serif" font-weight="900" font-size="${s}" fill="${c}">MECA</text>`;
const ROPA = [
  { t: 'Camiseta', p: 38000, tl: ['S', 'M', 'L', 'XL'], c: 'Azul', d: (f, l) => `<path d="M68 28 24 50l14 40 18-7v89h88V83l18 7 14-40-44-22c-6 14-58 14-64 0Z" fill="${f}"/><path d="M68 28c6 14 58 14 64 0" fill="none" stroke-width="6"/>${marca(100, 96, 19, l)}` },
  { t: 'Buzo', p: 64000, tl: ['S', 'M', 'L', 'XL'], c: 'Tinta', d: (f, l) => `<path d="M70 32 38 48 18 146l26 8 12-54v74h88v-74l12 54 26-8-20-98-32-16c-4 20-56 20-60 0Z" fill="${f}"/><path d="M70 32c0-20 60-20 60 0-4 20-56 20-60 0Z" fill="${f}"/><path d="M92 48v20m16-20v20" stroke="${l}" stroke-width="3"/><path d="M76 136h48l10 28H66Z" fill="none"/>${marca(100, 108, 18, l)}` },
  { t: 'Gorra', p: 22000, tl: ['Único'], c: 'Lima', d: (f, l) => `<path d="M34 116c0-78 116-78 116 0Z" fill="${f}"/><path d="M92 116c50-6 92 2 92 20-30-10-62-10-92-4Z" fill="${f}"/><path d="M92 58v-6" stroke-width="7"/>${marca(88, 102, 18, l)}` },
  { t: 'Paleta', p: 145000, tl: ['Control', 'Potencia'], c: 'Azul', d: (f, l) => `<path d="M100 14c40 0 56 28 56 58 0 34-34 40-44 66H88c-10-26-44-32-44-66 0-30 16-58 56-58Z" fill="${f}"/><path d="M90 138h20v50H90Z" fill="#0a1b3d"/><path d="M91 128h18l-9-22Z" fill="#fff"/>${[[70, 48], [90, 40], [110, 40], [130, 48], [80, 92], [100, 96], [120, 92]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4" fill="#fff" stroke-width="1.5"/>`).join('')}${marca(100, 76, 20, l)}` }
];
ROPA.forEach(r => r.talle = '');
function store() {
  pinta($('[data-store]'), ROPA.map((r, i) => `<article class="prenda"><div class="dib"><svg viewBox="0 0 200 200" role="img" aria-label="${r.t}, color ${r.c.toLowerCase()}" stroke="#0a1b3d" stroke-width="3" stroke-linejoin="round" fill="none"><g>${r.d(COL[r.c], linea(r.c)).replaceAll('<text', '<text stroke="none"')}</g></svg></div>
    <h3>${r.t}</h3><p>${pesos(r.p)}</p>
    <div class="fila" role="group" aria-label="Color de ${r.t.toLowerCase()}">${Object.keys(COL).map(c => `<button type="button" class="color" style="background:${COL[c]}" data-k="co${i}${c}" data-color="${i}|${c}" aria-label="${c}" aria-pressed="${c === r.c}"></button>`).join('')}</div>
    <div class="fila" role="group" aria-label="${r.t === 'Paleta' ? 'Tipo de paleta' : 'Talle de ' + r.t.toLowerCase()}">${r.tl.map(t => `<button type="button" class="talle" data-k="ta${i}${t}" data-talle="${i}|${t}" aria-pressed="${t === r.talle}">${t}</button>`).join('')}</div>
    <button type="button" class="b" data-k="ro${i}" data-ropa="${i}">Sumar ${r.t.toLowerCase()}</button></article>`).join(''));
}
function suma1(i) {
  const r = ROPA[i];
  if (r.tl.length > 1 && !r.talle) return nota(r.t === 'Paleta' ? 'Elegí control o potencia' : 'Elegí un talle primero');
  const tl = r.talle || r.tl[0], k = `ropa${i}${r.c}${tl}`, q = (items.find(x => x.k === k)?.n || 0) + 1;
  pon({ k, n: q, t: `${q} x ${r.t}`, s: `${r.c}, ${tl.toLowerCase() === 'único' ? 'talle único' : r.t === 'Paleta' ? tl.toLowerCase() : 'talle ' + tl}`, p: r.p * q }, `Listo: ${r.t.toLowerCase()} en tu visita`);
}

/* ---------- Cumpleaños ---------- */
function cumple() {
  const f = $('[data-cumple]').elements, n = +f.n.value, h = +f.h.value;
  const p = h * 48000 * (n > 20 ? 2 : 1) + (f.profe.checked ? 35000 : 0) + (f.comida.checked ? n * 7500 : 0) + (f.camara.checked ? 28000 : 0);
  $('[data-inv]').textContent = n;
  $('[data-c-total]').textContent = pesos(p);
  $('[data-c-uno]').textContent = `${pesos(p / n)} por invitado, con ${n > 20 ? 'dos canchas' : 'una cancha'}`;
  const extra = [['profe', 'profe'], ['comida', 'comida'], ['camara', 'video']].filter(([c]) => f[c].checked).map(x => x[1]);
  return { k: 'cumple', t: 'Cumpleaños', s: `${n} invitados, ${h} horas${extra.length ? ', con ' + new Intl.ListFormat('es').format(extra) : ''}`, p };
}

/* ---------- Mi visita ---------- */
let nombre = '';
const mensaje = () => `Hola La Meca, soy ${nombre.trim() || '(tu nombre)'}. Quiero reservar:\n${items.map(x => `- ${x.t}: ${x.s.replace(/\.$/, '')}. ${pesos(x.p)}`).join('\n')}\nTotal aproximado: ${pesos(items.reduce((s, x) => s + x.p, 0))}`;
function visita() {
  pinta($('[data-visita]'), items.length ? `<ul class="items">${items.map(x => `<li><span>${esc(x.t)}<small>${esc(x.s)}</small></span><b>${pesos(x.p)}</b><button type="button" class="quitar" data-quita="${esc(x.k)}" aria-label="Quitar ${esc(x.t)}, ${esc(x.s)}">Quitar</button></li>`).join('')}</ul>
    <p class="suma"><span>Total aproximado</span><b>${pesos(items.reduce((s, x) => s + x.p, 0))}</b></p>
    <label class="campo">Tu nombre<input data-k="nombre" data-nombre autocomplete="name" maxlength="40" value="${esc(nombre)}"></label>
    <div class="chat"><pre data-msj tabindex="0" aria-label="Mensaje para el club">${esc(mensaje())}</pre></div>
    <button type="button" class="b" data-k="copiar" data-copiar>Copiar mensaje</button>
    <p>En la página real, este botón abre el WhatsApp del club con el mensaje ya escrito.</p>`
    : '<p>Todavía no sumaste nada. Elegí una cancha, una clase o algo del bar y aparece acá, todo en un solo mensaje.</p><button type="button" class="b" data-cierra data-ir="reservar">Elegir una cancha</button>');
}
async function copiar(b) {
  const t = mensaje(); let ok = true;
  try { await navigator.clipboard.writeText(t); } catch {
    getSelection().selectAllChildren($('[data-msj]')); ok = document.execCommand('copy');
  }
  b.textContent = ok ? 'Mensaje copiado' : 'Quedó seleccionado, copialo';
  setTimeout(() => { if (b.isConnected) b.textContent = 'Copiar mensaje'; }, 2500);
}

/* ---------- Panel del club ---------- */
const pan = { dia: DIAS[0] };
const TODAS = Object.keys(DEP).flatMap(canchas);
function numeros() {
  let oc = 0, plata = 0; const hs = horasDe(pan.dia);
  for (const id of TODAS) for (const h of hs) if (turno(pan.dia, h, id)) { oc++; plata += DEP[depDe(id)].precio; }
  const t = TODAS.length * hs.length;
  $('[data-nums]').innerHTML = `<p><strong>${oc} de ${t}</strong>turnos ocupados</p><p><strong>${Math.round(oc / t * 100)} %</strong>de ocupación</p><p><strong>${pesos(plata)}</strong>en canchas</p>`;
}
const celda = (id, h) => { const t = turno(pan.dia, h, id); return { p: !!t, mia: t === 'mia', l: `${nomDe(id)}, ${hh(h)}, ${t === 'mia' ? 'reservada desde la página' : t ? 'ocupada' : 'libre'}` }; };
function panel() {
  const hs = horasDe(pan.dia);
  pinta($('[data-panel]'), `<div class="horas" role="group" aria-label="Día">${DIAS.map(d => `<button type="button" class="fi" data-k="pd${d}" data-pdia="${d}" aria-pressed="${d === pan.dia}">${diaCorto(d)}</button>`).join('')}</div>
    <div class="nums" data-nums aria-live="polite"></div>
    <p>Tocá un turno para ocuparlo o liberarlo. En amarillo, lo que reservaste vos desde la página.</p>
    <div class="grilla" tabindex="0" role="region" aria-label="Turnos por cancha"><table><thead><tr><th scope="col">Cancha</th>${hs.map(h => `<th scope="col">${hh(h)}</th>`).join('')}</tr></thead><tbody>${TODAS.map(id => `<tr><th scope="row">${DEP[depDe(id)].tit} ${numDe(id)}</th>${hs.map(h => { const c = celda(id, h); return `<td><button type="button" class="cel${c.mia ? ' mia' : ''}" data-cel="${id}|${h}" aria-pressed="${c.p}" aria-label="${c.l}"></button></td>`; }).join('')}</tr>`).join('')}</tbody></table></div>
    <h3>Precio de la cancha por hora</h3><div class="precios">${Object.entries(DEP).map(([k, D]) => `<label class="campo">${D.tit}<input type="number" inputmode="numeric" min="0" max="999999" step="500" value="${D.precio}" data-precio="${k}"></label>`).join('')}</div>`);
  numeros();
}
function tocaCelda(b) {
  const [id, h] = b.dataset.cel.split('|'), k = clave(pan.dia, h, id), t = turno(pan.dia, +h, id);
  if (t === 'mia') quita(k);
  // un partido publicado en esa cancha se baja con el turno
  const p = t && partidos.find(x => x.id !== 'x' + k && clave(x.dia, x.hora, x.cancha) === k);
  if (p) { quita('partido' + p.id); partidos = partidos.filter(x => x !== p); }
  reg.set(k, !t);
  const c = celda(id, +h);
  b.className = 'cel'; b.setAttribute('aria-pressed', c.p); b.setAttribute('aria-label', c.l);
  if (est.sel === id && est.dia === pan.dia && est.hora === +h) est.sel = null;
  numeros(); reservar(); faltaUno();
}

/* ---------- Eventos ---------- */
function ir(id) { document.getElementById(id).scrollIntoView({ behavior: quieto.matches ? 'auto' : 'smooth' }); }
function abre(id) {
  $$('dialog[open]').forEach(d => d.close());
  if (id === 'visita') visita();
  if (id === 'panel') panel();
  const d = document.getElementById(id); d.showModal(); d.scrollTop = 0;
}
const ACC = {
  abre: v => abre(v),
  dia: v => { est.dia = +v; est.sel = null; reservar(); },
  hora: v => { est.hora = +v; est.sel = null; reservar(); },
  cancha: (id, b) => {
    const t = turno(est.dia, est.hora, id);
    if (t) return nota(t === 'mia' ? 'Ya es tuya, está en Mi visita' : 'Esa cancha está ocupada a esa hora');
    est.sel = est.sel === id ? null : id;
    if (est.sel) { est.dep = depDe(id); est.gente = DEP[est.dep].cant; est.publicar = true; }
    reservar();
    if (est.sel && innerWidth <= 900) $('[data-turno]').scrollIntoView({ block: 'nearest', behavior: quieto.matches ? 'auto' : 'smooth' });
  },
  gente: v => { est.gente = Math.min(DEP[est.dep].cant, Math.max(1, est.gente + +v)); tuTurno(); },
  reservar: confirmaTurno, lugar,
  clip: v => { clip = +v; repeticion(!quieto.matches); }, play: () => repeticion(true),
  filtro: v => { filtro = v; clases(); }, clase: v => clase(+v),
  kora: v => { kora.h = +v; kora.c = 0; pilates(); },
  camilla: v => { kora.c = kora.c === +v ? 0 : +v; pilates(); }, koraOk: reservaCamilla,
  plato: (v, b) => pide(+v, +b.dataset.suma),
  color: v => { const [i, c] = v.split('|'); ROPA[i].c = c; store(); },
  talle: v => { const [i, t] = v.split('|'); ROPA[i].talle = t; store(); },
  ropa: v => suma1(+v),
  quita: v => { quita(v); visita(); $('#visita [data-quita], #visita .b')?.focus(); },
  copiar: (_, b) => copiar(b),
  pdia: v => { pan.dia = +v; panel(); }, cel: (_, b) => tocaCelda(b)
};
document.addEventListener('click', e => {
  const b = e.target.closest('button, a, [data-abre]');
  if (!b) return;
  if (b.closest('[data-menu]')) return $('#menu').close();
  if ('cierra' in b.dataset) b.closest('dialog').close();
  if ('ir' in b.dataset) ir(b.dataset.ir);
  for (const k in b.dataset) if (Object.hasOwn(ACC, k)) return ACC[k](b.dataset[k], b);
});
document.addEventListener('change', e => {
  const t = e.target, d = t.dataset;
  if ('publicar' in d) est.publicar = t.checked;
  if (d.precio) {
    const n = t.value === '' ? NaN : Math.round(+t.value);
    if (n >= 0 && n <= 999999) DEP[d.precio].precio = n;
    t.value = DEP[d.precio].precio; numeros(); reservar(); faltaUno();
  }
});
document.addEventListener('input', e => {
  if ('nombre' in e.target.dataset) { nombre = e.target.value; $('[data-msj]').textContent = mensaje(); }
  if (e.target.closest('[data-cumple]')) cumple();
  if (e.target.closest('[data-f-torneo]') && FALTA[e.target.name]) error(e.target, '');
});
$('[data-cumple]').addEventListener('submit', e => { e.preventDefault(); pon(cumple(), 'Listo: el cumple está en tu visita'); });
$('[data-f-torneo]').addEventListener('submit', e => { e.preventDefault(); anotaPareja(e.target); });
$('[data-f-torneo]').addEventListener('focusout', e => { const t = e.target; if (FALTA[t.name] && t.value && !t.value.trim()) error(t, FALTA[t.name]); });

/* Buscador de la portada */
const rap = $('[data-rapido]');
function rapHoras() {
  const s = rap.elements.hora, antes = +s.value || est.hora, hs = horasDe(+rap.elements.dia.value);
  s.innerHTML = hs.map(h => `<option value="${h}"${h === antes ? ' selected' : ''}>${hh(h)}</option>`).join('');
}
rap.elements.dia.innerHTML = DIAS.map(d => `<option value="${d}">${diaCorto(d)} ${fmt(d, { day: 'numeric', month: 'numeric' })}</option>`).join('');
rap.elements.dia.addEventListener('change', rapHoras);
rap.addEventListener('submit', e => {
  e.preventDefault();
  const f = rap.elements; Object.assign(est, { dep: f.dep.value, dia: +f.dia.value, hora: +f.hora.value, sel: null });
  reservar(); ir('reservar');
});

/* Diálogos: respaldo para navegadores sin closedby */
if (!('closedBy' in HTMLDialogElement.prototype)) $$('dialog').forEach(dialog => dialog.addEventListener('click', event => {
  if (event.target !== dialog) return;
  const r = dialog.getBoundingClientRect();
  if (r.top <= event.clientY && event.clientY <= r.bottom && r.left <= event.clientX && event.clientX <= r.right) return;
  dialog.close();
}));
$('[data-menu]').innerHTML = $$('header .nav a').map(a => `<a href="${a.getAttribute('href')}">${a.textContent}</a>`).join('');

setInterval(() => {
  const antes = hoy; hoy = ahora(); estado();
  if (antes.h !== hoy.h) { reservar(); rapHoras(); }
}, 30000);

estado(); rapHoras(); reservar(); faltaUno(); repeticion(false); torneo(); listaParejas(); clases(); pilates(); bar(); store(); cumple(); cuenta();
