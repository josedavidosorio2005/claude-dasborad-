// inventario-api.js — P1 de docs/plan-gh-sistemas-desde-cero.md (07/12/2026). Escrito a mano (NO lo genera el script):
// lo que el Inventario de Edwin (inventario-app.js e inventario-gh.js, generados) necesita de SinCo.
//   - INV_STORE: lo que su código guardaba en localStorage. En P1, solo en memoria (en prueba: al cerrar se pierde);
//   - SINCO_INV.archivos(): lo que guardaba en IndexedDB (los PDF firmados). En P1, también en memoria;
//   - SINCO_INV.revisarCopia(): antes de «Restaurar», que los códigos internos de la copia .json sean códigos;
//   - SINCO_INV.CONFIRMAR: la confirmación de más de «Restaurar» y «Reemplazar todo» (Edwin, 07/12/2026).
// Va dentro de una función: su código usa muchos nombres globales (inv…, INV…) y no se pueden repetir.
(function () {
  'use strict';

  var LLAVE = 'inventario_activos_inconexion_v1';
  var PREFERENCIA = LLAVE + '_navc'; // secciones del menú plegadas: es de cada navegador

  var CONFIRMAR = {
    copia: '<b>Confirma otra vez.</b> Se cambia el Inventario completo para <b>todas</b> las personas de Sistemas, también el historial y las actas, y no se puede deshacer. ¿Restaurar la copia?',
    plantilla: '<b>Confirma otra vez.</b> En SinCo la plantilla está vacía: se borran los elementos, los agentes, las actas y el historial, para <b>todas</b> las personas de Sistemas, y no se puede deshacer. ¿Restaurar?',
    excel: '<b>Confirma otra vez.</b> Se borra el inventario actual para <b>todas</b> las personas de Sistemas y queda solo lo que trae el Excel. No se puede deshacer. ¿Reemplazar todo?',
  };

  // Su código pinta sin esc() los códigos internos (los crea él mismo). Una copia .json alterada podría traer ahí código
  // que se ejecute: si un código no es de letras, números y _ . : -, la copia no se restaura.
  var CODIGO = /^[\w.:-]{0,80}$/;
  var ES_CODIGO = ['id', 'key', 'k', 'o', 't', 'sk', 'agenteId', 'equipoId', 'itemKey', 'fileId', 'actaId', 'ghId', 'comp', 'icon', 'dir', 'gen'];
  function codigosMalos(v, nombre) {
    if (Array.isArray(v)) return v.some(function (x) { return codigosMalos(x, nombre); });
    if (v && typeof v === 'object') return Object.keys(v).some(function (k) { return !CODIGO.test(k) || codigosMalos(v[k], k); });
    return ES_CODIGO.indexOf(nombre) !== -1 && v !== null && v !== undefined && !CODIGO.test(String(v));
  }
  function revisarCopia(d) {
    if (codigosMalos(d, '')) throw new Error('la copia tiene códigos internos que no son válidos.');
  }

  // «data:…;base64,…» (los PDF firmados de una copia .json) → archivo. Siempre PDF: así un archivo de la copia que
  // diga ser una página web no se abre como página, con la sesión de SinCo.
  function dataABlob(d) {
    var s = String(d), coma = s.indexOf(',');
    if (s.slice(0, 5) !== 'data:' || coma < 0 || !/;base64$/.test(s.slice(0, coma))) return Promise.reject(new Error('archivo no válido'));
    var bin = atob(s.slice(coma + 1)), u = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return Promise.resolve(new Blob([u], { type: 'application/pdf' }));
  }

  // Misma forma que localStorage. `local`: el localStorage del navegador, solo para la preferencia del menú.
  function crearAlmacen(local) {
    var datos = {};
    return {
      getItem: function (k) {
        if (k === PREFERENCIA) { try { return local.getItem(k); } catch (e) { return null; } }
        return Object.prototype.hasOwnProperty.call(datos, k) ? datos[k] : null;
      },
      setItem: function (k, v) {
        if (k === PREFERENCIA) { try { local.setItem(k, v); } catch (e) { /* nada */ } return; }
        if (k === LLAVE) datos[k] = String(v); // nada más: el Inventario no escribe en Gestión humana
      },
    };
  }

  // Misma forma que su IDB: put(id, archivo), get(id) → archivo | undefined, del(id).
  function crearArchivos() {
    var m = {};
    return {
      put: function (id, b) { m[id] = b; return Promise.resolve(); },
      get: function (id) { return Promise.resolve(m[id] && new Blob([m[id]], { type: 'application/pdf' })); },
      del: function (id) { delete m[id]; return Promise.resolve(); },
    };
  }

  // ── En el navegador: preparar y cargar la app de Edwin, en orden ──
  function mensaje(texto) {
    var v = document.getElementById('view');
    if (!v) return;
    v.innerHTML = '<div class="card" style="padding:24px" role="alert"></div>';
    v.firstChild.textContent = texto;
  }
  function cargar(nombres) {
    return nombres.reduce(function (antes, n) {
      return antes.then(function () {
        return new Promise(function (ok, ko) {
          var s = document.createElement('script');
          s.src = n + (location.search || '');
          s.onload = ok;
          s.onerror = function () { ko(new Error('no se pudo cargar ' + n)); };
          document.body.appendChild(s);
        });
      });
    }, Promise.resolve());
  }
  function arrancar() {
    var enSinco = false;
    try { enSinco = window.parent !== window && typeof window.parent.apiRequest === 'function'; } catch (e) { enSinco = false; }
    if (!enSinco) { mensaje('Abre el Inventario desde SinCo (menú principal).'); return; }
    window.INV_STORE = crearAlmacen(window.localStorage);
    window.SINCO_INV = { CONFIRMAR: CONFIRMAR, revisarCopia: revisarCopia, dataABlob: dataABlob, archivos: crearArchivos };
    cargar(['inventario-app.js', 'inventario-gh.js']).catch(function (e) {
      mensaje('No se pudo abrir el Inventario: ' + e.message + '. Cierra y vuelve a intentarlo.');
    });
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { LLAVE: LLAVE, PREFERENCIA: PREFERENCIA, CONFIRMAR: CONFIRMAR, revisarCopia: revisarCopia, dataABlob: dataABlob, crearAlmacen: crearAlmacen, crearArchivos: crearArchivos };
  } else {
    arrancar();
  }
})();
