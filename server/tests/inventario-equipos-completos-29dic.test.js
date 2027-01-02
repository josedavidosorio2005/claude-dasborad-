// inventario-equipos-completos-29dic.test.js — pedido de Sistemas (29/12/2026): la tarjeta «Equipos asignados» cuenta equipos completos (una persona, un equipo), ya no elementos, y
// al pulsarla se ve quiénes lo tienen completo y qué les falta a los demás. Corre lo que se sirve, con una pantalla simulada (inventario-pantalla.js). Datos INVENTADOS.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { PUB, abrir: pantalla } = require('./inventario-pantalla.js');
const G = require('../../scripts/gestion-humana/generar-inventario.js');

const AIO = { key: 'taio1', label: 'Equipos Todo en Uno (AIO)', one: 'Equipo Todo en Uno (AIO)', rango: 'torres', asig: true, fields: [] };
const CEL = { key: 'tcel1', label: 'Celulares', one: 'celular', rango: 'telefonia', asig: true, fields: [] };
const LLAVE = { monitor: 'codigom', teclado: 'codigotcd', mouse: 'codigomouse', diadema: 'codigodiadema' };
const texto = (h) => h.replace(/<br>|<\/(div|small|li|b|span|h3|button)>/g, ' ').replace(/<[^>]*>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

// Un Inventario con esas personas: { 'Nombre': 'torre monitor mouse', … }. Un elemento con algo más: ['torre', { serialpan: 'X' }].
function datos(gente, mas = {}) {
  const D = { agentes: [], tipos: [AIO, CEL], torre: [], monitor: [], teclado: [], mouse: [], diadema: [], portatil: [], taio1: [], tcel1: [], actas: [{ id: 'ac1', numero: 'ACT-2026-0001', tipo: 'entrega', nombre: 'Ana Inventada', cedula: '1', creada: '2026-12-01T08:00', items: [], generada: true }], ...mas };
  let n = 0;
  Object.entries(gente).forEach(([nombre, cosas], i) => {
    const a = { id: 'g' + i, nombre, cedula: '90000' + i, operacion: 'Infondo', sede: 'Jerico', estado: 'Activo' }; D.agentes.push(a);
    (typeof cosas === 'string' ? cosas.split(' ').filter(Boolean) : cosas).forEach((c) => { const [sk, x] = Array.isArray(c) ? c : [c, {}]; n += 1;
      D[sk].push({ id: 'e' + n, [LLAVE[sk] || 'codigo']: 'C' + n, estado: 'Asignado', propiedad: 'InConexion', agenteId: a.id, persona: nombre, identificacion: a.cedula, fechaasig: '2026-12-01T08:00', ...x }); });
  });
  return D;
}
const abrir = (D) => pantalla(D, async () => ({ soportes: [], tipos: [] }));
// Las tarjetas del Panel: { nombre: 'número lo de debajo' }.
const tarjetas = (a) => { a.run("go('panel')"); return Object.fromEntries(a.el('#view').innerHTML.split('<div class="card kpi"').slice(1).map((c) => { const t = c.split('<div class="l">')[1].split('</div>'); return [texto(t[0]), texto(t.slice(1, 3).join('</div>'))]; })); };
// Lo que se ve al pulsar la tarjeta: { incompletos: { nombre: 'le falta… Tiene…' }, completos: { … }, dice }.
function lista(a) {
  a.run("go('panel')"); const t = a.el('#view').innerHTML.split('<div class="card kpi"').find((c) => c.includes('Equipos asignados')), [, act, arg] = /data-act="(\w+)" data-a="([^"]*)"/.exec(t); a.run(`ACT.${act}('${arg}')`);
  const h = a.el('#view').innerHTML, [, mal, bien] = h.split('<section'), de = (s) => Object.fromEntries(s.split('<li>').slice(1).map((l) => [texto(l.split('</b>')[0]), texto(l.split('<div class="eqp-q">')[1])]));
  return { incompletos: de(mal), completos: de(bien), titulos: [mal, bien].map((s) => texto(s.split('</h3>')[0].split('<h3 class="enth">')[1])), dice: texto(h.split('<section')[0]), html: h };
}
const falta = (cosas) => { const a = abrir(datos({ Ana: cosas })), l = lista(a); return l.completos.Ana ? 'completo' : l.incompletos.Ana ? l.incompletos.Ana.split(' Tiene:')[0].replace('Le falta: ', '') : 'no sale'; };

test('la regla: con torre se piden monitor, teclado, mouse y diadema; con portátil, el mouse; un «Todo en uno» vale por torre y monitor', () => {
  for (const [cosas, dice] of [
    ['torre monitor teclado mouse diadema', 'completo'], ['torre monitor teclado mouse', 'diadema'], ['torre monitor', 'teclado mouse diadema'], ['torre', 'monitor teclado mouse diadema'],
    // Con portátil, la diadema es opcional.
    ['portatil mouse', 'completo'], ['portatil mouse diadema', 'completo'], ['portatil', 'mouse'], ['portatil diadema', 'mouse'], ['portatil monitor teclado diadema', 'mouse'],
    // «Todo en uno»: el tipo que creó Sistemas, una torre con el serial de su pantalla o una que lo dice en el modelo.
    ['taio1 teclado mouse diadema', 'completo'], ['taio1', 'teclado mouse diadema'], ['taio1 teclado mouse', 'diadema'],
    [[['torre', { serialpan: 'PAN-1' }], 'teclado', 'mouse', 'diadema'], 'completo'], [[['torre', { modelot: 'OptiPlex AIO 24' }], 'teclado', 'mouse', 'diadema'], 'completo'],
    ...['', 'N/A', 'PENDIENTE', '  '].map((serialpan) => [[['torre', { serialpan }], 'teclado', 'mouse', 'diadema'], 'monitor']),
    // Dos de lo mismo no reemplazan lo que falta, ni suman otro equipo.
    ['torre monitor monitor teclado diadema', 'mouse'], ['torre torre monitor monitor teclado mouse diadema', 'completo'],
    // Con torre y portátil, basta con uno de los dos completo.
    ['torre portatil mouse', 'completo'], ['torre portatil', 'mouse'], ['torre monitor teclado mouse diadema portatil', 'completo'],
    // Sin computador: eso es lo que falta, y el mouse si no lo tiene.
    ['monitor teclado mouse diadema', 'torre o portátil'], ['diadema', 'torre o portátil mouse'],
    // Un celular no es parte del equipo: ni suma ni hace falta.
    ['tcel1', 'no sale'], ['tcel1 portatil mouse', 'completo'], ['', 'no sale'],
  ]) assert.equal(falta(cosas), dice, JSON.stringify(cosas));
});

test('la regla está en un solo lugar: si la diadema deja de pedirse con torre, cambian la cuenta, la lista y el texto que la explica', () => {
  const G2 = { Ana: 'torre monitor teclado mouse', Beto: 'taio1 teclado mouse', Caro: 'torre monitor teclado mouse diadema', Dora: 'portatil', Eva: 'torre teclado mouse' };
  const a = abrir(datos(G2)); assert.match(tarjetas(a)['Equipos asignados'], /^1 completo 4 personas/); assert.match(lista(a).dice, /una torre con monitor, teclado, mouse y diadema\./);
  a.run("INV_EQUIPOS.REGLA.torre=INV_EQUIPOS.REGLA.torre.filter((p)=>p!=='diadema')");
  assert.match(tarjetas(a)['Equipos asignados'], /^3 completos 2 personas/); const l = lista(a);
  assert.deepEqual(Object.keys(l.completos), ['Ana', 'Beto', 'Caro']); assert.equal(l.completos.Caro, 'Tiene: torre, monitor, teclado, mouse, diadema', 'si la tiene, se sigue viendo');
  assert.match(l.dice, /Completo es un portátil con mouse, o una torre con monitor, teclado y mouse\. /); assert.doesNotMatch(l.html, /iadema\s*<\/span>|diadema \(/);
  // Y no está repetida en otro archivo.
  const otros = ['inventario-app.js', 'inventario-gh.js', 'inventario-codigos.js', 'inventario-soportes.js'].map((f) => fs.readFileSync(path.join(PUB, f), 'utf8')).join('\n');
  assert.doesNotMatch(otros, /REGLA|equipo incompleto|INV_EQUIPOS\.(vale|falta)/); assert.deepEqual([...new Set(otros.match(/INV_EQUIPOS\.\w+/g))].sort(), ['INV_EQUIPOS.esTodoEnUno', 'INV_EQUIPOS.tarjeta', 'INV_EQUIPOS.vista'], 'la app solo pide la tarjeta, la vista y si un tipo es «Todo en uno» (30/12/2026)');
});

const GENTE = { 'Ana Inventada': 'torre monitor monitor teclado mouse diadema', 'Beto Inventado': 'portatil', 'Caro Inventada': 'portatil mouse diadema', 'Dora Inventada': 'taio1 teclado', 'Eva Inventada': 'tcel1' };
const SUELTOS = (D) => { D.torre.push({ id: 's1', codigo: 'S1', estado: 'Libre', propiedad: 'InConexion' }, { id: 's2', codigo: 'S2', estado: 'Asignado', propiedad: 'InConexion' }); D.mouse.push({ id: 's3', codigomouse: 'S3', estado: 'Malo', propiedad: 'InConexion' }); D.portatil.push({ id: 's4', codigo: 'S4', estado: 'En reparación', propiedad: 'Alcom' }); return D; };

test('la tarjeta: equipos completos, personas con el equipo incompleto y el total de elementos; las otras tarjetas, el menú y «Asignados» no cambian', () => {
  const a = abrir(SUELTOS(datos(GENTE))), t = tarjetas(a);
  assert.deepEqual(t, {
    'Equipos asignados': '2 completos 2 personas con el equipo incompleto 14 elementos asignados',
    // Lo mismo que decían antes del cambio con estos datos.
    Libres: '1 Equipos y elementos disponibles', 'En reparación': '1 Pendientes por arreglo', Malos: '1 No se pueden entregar', Torres: '3 2 asignados · 1 libres', 'Portátiles': '3 2 propios · 1 alquilados', Agentes: '0 0 con equipo asignado', 'Actas pendientes': '1 Por completar o firmar' });
  assert.match(a.el('#menu').innerHTML, /Asignados<\/span><span class="n">14</); a.run("go('asignados')"); assert.equal(a.el('#cw').innerHTML.split('<tr data-sk').length - 1, 14);
  assert.match(a.el('#ccount').textContent, /^14 elemento\(s\) con estos filtros \(de 14\)/);
  // En singular, y sin nadie.
  assert.equal(tarjetas(abrir(datos({ Ana: 'portatil mouse', Beto: 'torre' })))['Equipos asignados'], '1 completo 1 persona con el equipo incompleto 3 elementos asignados');
  assert.equal(tarjetas(abrir(datos({ Ana: 'tcel1' })))['Equipos asignados'], '0 completos 0 personas con el equipo incompleto 1 elemento asignado');
  assert.equal(tarjetas(abrir(datos({})))['Equipos asignados'], '0 completos 0 personas con el equipo incompleto 0 elementos asignados');
});

test('al pulsarla: quiénes están completos, qué les falta a los demás y qué tiene cada uno; y desde ahí se abre a la persona o la lista de elementos', () => {
  const a = abrir(SUELTOS(datos(GENTE))), l = lista(a);
  assert.deepEqual(l.titulos, ['Equipo incompleto (2)', 'Equipo completo (2)']);
  assert.deepEqual(l.incompletos, { 'Beto Inventado': 'Le falta: mouse Tiene: portátil', 'Dora Inventada': 'Le falta: mouse diadema Tiene: Equipo Todo en Uno (AIO), teclado' });
  // Dos monitores: un solo equipo, y se ve que tiene dos. Con portátil, la diadema se ve si la tiene; a Beto, que no la tiene, no le falta.
  assert.deepEqual(l.completos, { 'Ana Inventada': 'Tiene: torre, monitor (2), teclado, mouse, diadema', 'Caro Inventada': 'Tiene: portátil, mouse, diadema' });
  assert.match(l.dice, /4 personas con equipo: 2 completos y 2 incompletos\. Lo que falta: mouse \(2\) y diadema \(1\)\. Fuera de esta cuenta: 2 elementos asignados sin persona, o de alguien que solo tiene algo que no es parte del equipo\./);
  assert.match(l.dice, /Ver los elementos asignados \(14\)/); assert.match(l.html, /<small>Infondo · Jerico<\/small>/);
  assert.match(l.html, /data-act="go" data-a="\*asignados"/); a.run("CUI.asignados.q='zz';ACT.go('*asignados')"); assert.equal(a.el('#cw').innerHTML.split('<tr data-sk').length - 1, 14, 'completa, sin filtros de antes');
  assert.match(l.html, /data-act="openAgente" data-a="g1" aria-label="Abrir a Beto Inventado"/); a.run("ACT.openAgente('g1')"); assert.equal(a.el('#mtitle').textContent, 'Agente · Beto Inventado');
  // Al entregarle lo que le faltaba, la lista (que sigue abierta detrás) y la tarjeta cambian.
  a.run("go('equipos');DB.mouse.push({id:'m9',codigomouse:'M9',estado:'Asignado',propiedad:'InConexion',agenteId:'g1',persona:'Beto Inventado'});render()"); assert.match(texto(a.el('#view').innerHTML), /3 completos y 1 incompleto\./); assert.match(tarjetas(a)['Equipos asignados'], /^3 completos 1 persona con/);
  // Sin nadie en un grupo, lo dice.
  assert.match(texto(lista(abrir(datos({}))).html), /0 personas con equipo: 0 completos y 0 incompletos\. .*Nadie tiene el equipo incompleto\..*Todavía nadie tiene el equipo completo\./);
});

test('quien se retiró y aún tiene elementos sigue en la cuenta, marcado; un nombre con signos raros sale como texto, y sin nombre se avisa', () => {
  const D = datos({ 'Ana <b>x</b>': 'portatil', 'Beto Inventado': 'portatil mouse' }); D.agentes[1].ghId = 'e1'; D.agentes.push({ id: 'g9', nombre: '', cedula: '77', estado: 'Activo' }); D.portatil.push({ id: 'p9', codigo: 'P9', estado: 'Asignado', agenteId: 'g9', identificacion: '77' });
  const a = abrir(D); a.run("GH.deAgente=(x)=>x.id==='g1'?{estado:'Retirado'}:{estado:'Activo'}"); const l = lista(a);
  assert.deepEqual(l.titulos, ['Equipo incompleto (2)', 'Equipo completo (1)']); assert.equal(l.html.split('>Retirado<').length - 1, 1); assert.match(l.html, /Beto Inventado<\/b> <span class="pill m">Retirado</);
  assert.match(l.html, /<b>Ana &lt;b&gt;x&lt;\/b&gt;<\/b>/); assert.match(l.html, /FALTA NOMBRE/);
});

test('solo lee: abrir el Panel y la lista no cambia ningún dato ni ningún acta, y no guarda nada', () => {
  const D = SUELTOS(datos(GENTE)), a = abrir(D), antes = a.run('JSON.stringify(DB)'), guardado = JSON.stringify(a.dato()); tarjetas(a); lista(a); tarjetas(a);
  assert.equal(a.run('JSON.stringify(DB)'), antes); assert.equal(JSON.stringify(a.dato()), guardado); assert.equal(a.run('JSON.stringify(DB.actas)'), JSON.stringify(D.actas));
  assert.deepEqual(a.orden.filter((x) => !/^GET /.test(x)), []);
  assert.doesNotMatch(fs.readFileSync(path.join(PUB, 'inventario-equipos.js'), 'utf8').replace(/\/\/.*$/gm, ''), /\bsave\(|\blog\(|INV_STORE|SINCO_INV|\.agenteId\s*=|\.estado\s*=[^=]/, 'no hay con qué escribir');
});

test('el generador: cada cambio está una sola vez en lo que se sirve; si Edwin manda otro HTML, vuelven solos', () => {
  for (const [f, L] of [['inventario-app.js', G.EQUIPOS_APP], ['inventario-gh.js', G.EQUIPOS_GH]]) {
    const hoy = fs.readFileSync(path.join(PUB, f), 'utf8').replace(/\r\n/g, '\n'); let antes = hoy;
    for (const [a, b] of L.slice().reverse()) { assert.equal(antes.split(b).length, 2, b.slice(0, 80)); antes = antes.replace(b, () => a); }
    assert.ok(G.conRevision(antes, L) === hoy, f);
  }
  const lee = (f) => fs.readFileSync(path.join(PUB, f), 'utf8').replace(/\r\n/g, '\n');
  assert.ok(lee('inventario.css').includes('\n' + G.CSS_EQUIPOS.trim() + '\n' + G.CSS_REVISION.trim()), 'la hoja de la revisión sigue de última'); assert.ok(lee('inventario.html').includes(G.GUIONES));
  assert.match(lee('inventario-api.js'), /cargarApp\(\['inventario-equipos\.js', 'inventario-acta\.js', 'inventario-acta-unica\.js', 'inventario-app\.js',/, 'antes de la app, que lo usa al pintar por primera vez');
});
