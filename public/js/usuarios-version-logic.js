// usuarios-version-logic.js — 2/1/2027 (punto 55, pedido del usuario). Cuando otra persona cambió la cuenta que este administrador tiene abierta, el
// servidor no guarda (server/cuentas-version.js). Aquí se arma lo que muestra la ventana: qué cambió la otra persona y qué había escrito él.
// Lógica pura, sin tocar la página; la usan users.js y roles-perms.js, y la prueba usuarios-dos-administradores-2ene.
'use strict';

// Lo que se marca en la cuenta, con el nombre que tiene en pantalla. `nombres` trae los que se cargan de otros archivos.
var USUARIOS_PERMISO_NOMBRES = {
  isAdmin: 'Administrador completo', cargarDatos: 'Puede cargar datos operativos', mallaSoloCalidad: 'Malla: solo «Equipo Calidad»',
  mallaEquipoSistemas: 'Malla: es del «Equipo Sistemas»', mallaAdminSistemas: 'Malla: administra el «Equipo Sistemas»'
};
var USUARIOS_PERMISO_GRUPOS = { cliente: 'Cliente ', campana: 'Calidad de ', supervisa: 'Supervisa ', cargar: 'Cargar ', plantilla: 'Plantilla ', role: 'Maneja el rol ' };
function usuariosPermisoNombre(clave, nombres) {
  var m = /^(cliente|campana|supervisa|cargar|plantilla|role)_(.+)$/.exec(clave), puesto = (nombres || {})[clave];
  if (m) return USUARIOS_PERMISO_GRUPOS[m[1]] + (puesto || m[2]);
  return puesto || USUARIOS_PERMISO_NOMBRES[clave] || clave;
}

// Qué hay en `despues` que no estaba en `antes`: los datos que cambiaron y los permisos que se dieron o se quitaron.
function usuariosDiferencias(antes, despues, nombres) {
  var rol = function (r) { return ((nombres || {}).roles || {})[r] || r || ''; }, estado = function (a) { return a ? 'Activo' : 'Suspendido'; }, igual = function (v) { return v || ''; };
  var campos = [['nombre', 'Nombre', igual], ['user', 'Usuario', igual], ['rol', 'Rol', rol], ['asesorCampana', 'Campaña', igual], ['active', 'Estado', estado]]
    .map(function (c) { return { dato: c[1], antes: c[2](antes[c[0]]), despues: c[2](despues[c[0]]) }; })
    .filter(function (c) { return c.antes !== c.despues; });
  var a = antes.perms || {}, d = despues.perms || {}, dio = [], quito = [];
  Object.keys(Object.assign({}, a, d)).forEach(function (k) {
    if ((a[k] === true) === (d[k] === true)) return;
    (d[k] === true ? dio : quito).push(usuariosPermisoNombre(k, nombres));
  });
  return { campos: campos, dio: dio.sort(), quito: quito.sort(), hay: !!(campos.length || dio.length || quito.length) };
}

// «A, B y 3 más»: un cambio de rol mueve todos los permisos de una vez.
function usuariosLista(l) {
  var tope = 8;
  return l.length > tope + 1 ? l.slice(0, tope).join(', ') + ' y ' + (l.length - tope) + ' más' : l.join(', ');
}

// Un bloque del aviso. `verbos` = [los que se dieron, los que se quitaron]; `vacio`, qué decir si no hay nada que mostrar.
function usuariosDiferenciasHtml(titulo, d, verbos, vacio, esc) {
  var li = d.campos.map(function (c) { return [c.dato, c.despues || '(vacío)']; });
  if (d.dio.length) li.push([verbos[0], usuariosLista(d.dio)]);
  if (d.quito.length) li.push([verbos[1], usuariosLista(d.quito)]);
  (d.notas || []).forEach(function (n) { li.push(n); });
  return '<p class="mu-aviso-sub">' + esc(titulo) + '</p>' + (li.length
    ? '<ul>' + li.map(function (x) { return '<li>' + esc(x[0]) + ': <strong>' + esc(x[1]) + '</strong></li>'; }).join('') + '</ul>'
    : '<p>' + esc(vacio) + '</p>');
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { usuariosPermisoNombre: usuariosPermisoNombre, usuariosDiferencias: usuariosDiferencias, usuariosLista: usuariosLista, usuariosDiferenciasHtml: usuariosDiferenciasHtml };
}
