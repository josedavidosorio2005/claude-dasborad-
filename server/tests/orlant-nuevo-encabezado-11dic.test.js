// orlant-nuevo-encabezado-11dic.test.js — pedido de Edwin (11/12/2026): el encabezado del ORLANT nuevo se organiza como
// el del tablero de siempre (a la izquierda el logo del cliente, su nombre y la «Última actualización»; a la derecha el
// logo de InConexion arriba y los botones debajo). El chip de «Última actualización» va en el azul corporativo de
// paleta.css (relleno, letra blanca), no en el naranja del tablero de siempre.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const C = require('../../public/js/contraste-logic.js');
const PAL = require('./helpers-paleta');

const PUB = path.join(__dirname, '..', '..', 'public');
const HTML = fs.readFileSync(path.join(PUB, 'index.html'), 'utf8');
const CSS = fs.readFileSync(path.join(PUB, 'css', 'orlant-nuevo.css'), 'utf8');
const JS = fs.readFileSync(path.join(PUB, 'js', 'orlant-nuevo.js'), 'utf8');
const CAB = HTML.slice(HTML.indexOf('id="on-modal"'), HTML.indexOf('id="on-host"'));

test('el encabezado tiene los mismos bloques y en el mismo orden que el del tablero de siempre', () => {
  const izq = CAB.indexOf('class="on-cab-izq"'), der = CAB.indexOf('class="gd-header-derecha"');
  assert.ok(izq > 0 && der > izq, 'bloque izquierdo y luego el derecho');
  const enIzq = CAB.slice(izq, der);
  const orden = ['id="on-cliente-logo"', 'id="on-title"', 'id="on-ultima-act"'].map((x) => enIzq.indexOf(x));
  assert.ok(orden.every((i) => i > 0) && orden[0] < orden[1] && orden[1] < orden[2], 'logo del cliente, nombre y «Última actualización»');
  assert.match(enIzq, /src="img\/clientes\/orlant-logo\.png"/);
  const enDer = CAB.slice(der);
  assert.ok(enDer.indexOf('gd-marca-logo') > 0 && enDer.indexOf('gd-marca-logo') < enDer.indexOf('on-acciones'), 'el logo de InConexion va arriba de los botones');
  assert.doesNotMatch(CAB, /Plataforma de llamadas|class="mod-logo"/, 'ni el subtítulo ni el logo pequeño de antes');
  assert.match(CAB, /id="on-ultima-act" class="gd-ultima-act on-ultima-act" hidden/, 'oculto hasta tener una fecha');
});

test('«Última actualización»: la misma ruta y el mismo texto del tablero de siempre; sin fecha no se muestra', () => {
  assert.match(JS, /apiRequest\('GET', '\/dashboard\/ultima-actualizacion\?campana=' \+ encodeURIComponent\(onCampanaActual\(\)\)\)\.catch/);
  global.gdUltimaActTexto = (f, corto) => (corto ? f.slice(0, 5) + ' ' + f.slice(11, 16) : 'Última actualización: ' + f.slice(0, 16));
  const ON = require(path.join(PUB, 'js', 'orlant-nuevo.js'));
  const h = ON.onUltimaActHtml({ fechaColombia: '11/12/2026 07:05:33' });
  assert.match(h, /<span class="gd-ua-largo">Última actualización: 11\/12\/2026 07:05<\/span>/);
  assert.match(h, /<span class="gd-ua-corto"><abbr title="Última actualización">Act\.<\/abbr> 11\/12 07:05<\/span>/);
  assert.equal(ON.onUltimaActHtml(null), '');
  assert.equal(ON.onUltimaActHtml({ fechaColombia: null }), '');
  assert.doesNotMatch(ON.onUltimaActHtml({ fechaColombia: '<img src=x>' }), /<img/, 'se escapa');
  delete global.gdUltimaActTexto;
});

test('el chip va en el azul corporativo de paleta.css (fijo en los dos temas), con letra blanca ≥ 4,5:1', () => {
  for (const t of [PAL.claro, PAL.oscuro]) {
    assert.equal(t.tokens['azul-corporativo'], '#0072B2');
    assert.equal(t.tokens['azul-corporativo-fg'], '#ffffff');
  }
  assert.equal(PAL.claro.tokens['azul-corporativo'], PAL.claro.series[0], 'es el azul de la serie 1');
  assert.ok(C.contrasteRazon('#ffffff', '#0072B2') >= 4.5);
  assert.match(CSS, /#on-modal \.on-ultima-act\{color:var\(--azul-corporativo-fg\);background:var\(--azul-corporativo\);/);
  assert.doesNotMatch(CSS, /c-actualizacion/, 'ya no el naranja');
});

test('en el teléfono se acomoda como el de siempre: InConexion arriba y la fecha corta', () => {
  const m768 = CSS.slice(CSS.indexOf('@media (max-width:768px){\n  #on-modal .aurora-header'));
  assert.match(m768, /#on-modal \.gd-header-derecha\{display:contents;\}/);
  assert.match(m768, /#on-modal \.gd-marca-inconexion\{order:0;flex:1 1 100%;\}/);
  assert.match(CSS, /#on-modal \.gd-ua-largo\{display:none;\}\s*#on-modal \.gd-ua-corto\{display:inline;\}/);
});
