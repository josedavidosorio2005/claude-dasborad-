// scripts/orlant/generador-comun.js — 22/12/2026. Lo que comparten los generadores que pasan el HTML de Edwin a pantallas de la
// plataforma con los estilos de public/css/orlant-gestion-app.css (generar-inaord.js y generar-correo.js): reemplazar fallando
// si el texto no es el esperado, recortar y poner funciones, pasar los manejadores a data-on… y revisar lo que quedó.
'use strict';
const fs = require('fs');
const path = require('path');

module.exports = function comun(nombre) {
  const falla = (m) => { throw new Error(nombre + ': ' + m); };
  function una(s, a, b) {
    const n = s.split(a).length - 1;
    if (n !== 1) falla(`«${a.slice(0, 80)}» aparece ${n} veces`);
    return s.replace(a, () => b);
  }
  function todas(s, a, b, cuantas) {
    const n = s.split(a).length - 1;
    if (n !== cuantas) falla(`«${a.slice(0, 80)}» aparece ${n} veces y se esperaban ${cuantas}`);
    return s.split(a).join(b);
  }
  function entre(s, a, b) {
    const i = s.indexOf(a), j = s.indexOf(b, i + 1);
    if (i < 0 || j < 0 || s.indexOf(a, i + 1) > -1) falla(`no encontré el tramo que empieza en «${a.slice(0, 60)}»`);
    return s.slice(i, j);
  }
  const icono = (n) => `<svg class="ico" aria-hidden="true" focusable="false"><use href="img/iconos/lucide.svg?v=2#i-${n}"></use></svg>`;

  // El texto de una función de nivel superior: su línea y las que siguen, hasta la próxima que empiece en la columna 0 y no sea «}».
  function trozo(s, funcion) {
    const m = new RegExp('(^|\\n)(async )?function ' + funcion + '\\(').exec(s);
    if (!m) falla('no encontré la función ' + funcion);
    const ini = m.index + m[1].length, lineas = s.slice(ini).split('\n');
    let fin = 1;
    while (fin < lineas.length && (lineas[fin] === '' || /^[\s}]/.test(lineas[fin]))) fin++;
    while (fin > 1 && lineas[fin - 1] === '') fin--;
    const t = lineas.slice(0, fin).join('\n');
    if (/\n(async )?function /.test(t)) falla('el bloque de ' + funcion + ' se comió otra función');
    return t;
  }
  const funciones = (s) => new Set([...s.matchAll(/(?:^|\n)(?:async )?function (\w+)\(/g)].map((m) => m[1]));

  // Las funciones de «…-funciones.js» (después de la marca //# FUNCIONES): cada una en el lugar de la que tiene el mismo nombre;
  // las nuevas se devuelven aparte, para que el generador diga dónde van.
  function ponerPropias(js, propio, archivo) {
    const bloques = [], nuevas = [];
    let com = [], act = null;
    for (const linea of propio.slice(propio.indexOf('//# FUNCIONES\n') + '//# FUNCIONES\n'.length).split('\n')) {
      const m = /^(?:async )?function (\w+)\(/.exec(linea);
      if (m) { act = { nombre: m[1], lineas: com.concat(linea) }; bloques.push(act); com = []; }
      else if (linea.startsWith('//')) { act = null; if (/──/.test(linea)) com = []; else com.push(linea); }
      else if (act && (linea === '' || /^[\s}]/.test(linea))) act.lineas.push(linea);
      else if (linea.trim()) falla(archivo + ': texto suelto «' + linea.slice(0, 60) + '»');
    }
    const suyas = funciones(js);
    for (const f of bloques) {
      const texto = f.lineas.join('\n').trimEnd();
      if (suyas.has(f.nombre)) js = js.replace(trozo(js, f.nombre), () => texto); else nuevas.push(texto);
    }
    return { js, nuevas };
  }

  // Los porcentajes, con coma decimal como los demás números (fmt): en el HTML unos salían «55.3 %» y otros «55,3 %».
  const porcentajes = (js) => js.replace(/\$\{(pct\([^{}]*\)|p)\} %/g, (t, v) => '${fmt(' + v + ')} %');

  // Lo que ya nadie llama se quita solo, pero la lista queda escrita: un cambio del HTML no quita algo sin avisar.
  function quitarSinUso(js, markup, esperadas, deLaVentana) {
    const sobran = [];
    for (let otra = true; otra;) {
      otra = false;
      for (const n of funciones(js)) {
        const usos = (js + markup).match(new RegExp('(?<![\\w$.])' + n + '(?![\\w$])', 'g')).length;
        if (usos === 1 && !deLaVentana.includes(n)) { js = js.replace(trozo(js, n) + '\n', () => ''); sobran.push(n); otra = true; }
      }
    }
    if (sobran.sort().join() !== esperadas.join()) falla('funciones sin uso: ' + sobran.join(', ') + ' (se esperaban ' + esperadas.join(', ') + ')');
    return js;
  }

  // Manejadores: data-on…="<app>.<función>(…)", los atiende acciones.js (la CSP no deja correr código en atributos).
  function manejadores(markup, js, app, nombres) {
    const re = new RegExp('(^|[^.\\w$])(' + nombres.join('|') + ')\\(', 'g');
    const pasar = (s) => s.replace(/ on(click|change|input|keydown)="([^"]*)"/g, (t, ev, code) => ` data-on${ev}="${code.replace(re, '$1' + app + '.$2(')}"`);
    markup = pasar(markup); js = pasar(js);
    const todo = markup + js, acciones = require(path.join(__dirname, '..', '..', 'public/js/acciones.js'));
    const enLinea = todo.match(/[\s"'`]on(?:click|change|input|keydown|submit|load|error|focus|blur)\s*=\s*\\?["']/g);
    if (enLinea) falla('quedó un manejador en línea: ' + enLinea.slice(0, 3).join(' | '));
    for (const m of todo.matchAll(/ data-on(?:click|change|input|keydown)="([^"]*)"/g)) {
      const muestra = m[1].replace(/'\$\{[^}]*\}'/g, "'x'").replace(/\$\{[^}]*\}/g, '1');
      let prog; try { prog = acciones.analizar(muestra); } catch (e) { falla('acciones.js no entiende «' + m[1] + '»: ' + e.message); }
      (function ver(l) { l.forEach((s) => { if (s.t === 'si') ver(s.s); else if (s.t === 'llamar' && s.r[0] !== 'event' && (s.r[0] !== app || !nombres.includes(s.r[1]))) falla('manejador sin función de la app: ' + m[1]); }); })(prog);
    }
    return { markup, js };
  }

  // prohibido: lo que no puede quedar del HTML; emojis: cuántas veces se admite cada uno; sinEstilo: clases que solo usa el código.
  function revisar(repo, markup, js, { prohibido, emojis = {}, sinEstilo }) {
    const todo = markup + '\n' + js, css = fs.readFileSync(path.join(repo, 'public/css/orlant-gestion-app.css'), 'utf8');
    const mal = (re, que) => { const m = todo.match(re); if (m) falla(que + ': ' + [...new Set(m)].slice(0, 5).join(' | ').slice(0, 200)); };
    mal(prohibido, 'quedó algo del guardado local, los ejemplos u otra pantalla');
    mal(/document\.(?!title\b|createElement\b)\w+/g, 'quedó una referencia a document');
    mal(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b(?=["';)])|rgba?\(/g, 'quedó un color fijo');
    mal(/font-weight:\s*[89]00|font-size:\s*(?:\d|1[01])(?:\.\d+)?px/g, 'letra de menos de 12 px o peso mayor a 700');
    const hay = {}; (todo.match(/\p{Extended_Pictographic}/gu) || []).forEach((x) => { hay[x] = (hay[x] || 0) + 1; });
    if (JSON.stringify(hay) !== JSON.stringify(emojis)) falla('emoji: ' + JSON.stringify(hay));
    const usadas = new Set();
    for (const m of todo.matchAll(/class="([^"]*)"/g)) m[1].replace(/\$\{(?:[^{}]|\{[^{}]*\})*\}/g, (e) => ' ' + [...e.matchAll(/'([a-z][\w -]*)'/g)].map((x) => x[1]).join(' ') + ' ').split(/\s+/).filter(Boolean).forEach((c) => usadas.add(c));
    for (const m of todo.matchAll(/classList\.(?:add|toggle)\('([\w-]+)'/g)) usadas.add(m[1]);
    const faltan = [...usadas].filter((c) => !sinEstilo.includes(c) && !new RegExp('\\.' + c + '(?![\\w-])').test(css));
    if (faltan.length) falla('clases sin estilo en orlant-gestion-app.css: ' + faltan.join(', '));
    const plataforma = fs.readFileSync(path.join(repo, 'public/css/styles.css'), 'utf8') + fs.readFileSync(path.join(repo, 'public/css/paleta.css'), 'utf8') + css;
    const sinToken = [...new Set([...(todo + css).matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]))].filter((v) => v !== '--serie-' && v !== '--version-nueva-alto' && !plataforma.includes(v + ':'));
    if (sinToken.length) falla('variables sin definir: ' + sinToken.join(', '));
  }

  return { falla, una, todas, entre, icono, trozo, funciones, ponerPropias, porcentajes, quitarSinUso, manejadores, revisar };
};
