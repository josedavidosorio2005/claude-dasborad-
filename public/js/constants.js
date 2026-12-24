// constants.js — InConexion Platform. Extraído de index.html (antes un único <script>).
// Se carga como <script src> global y en orden; todas las funciones son globales
// y se invocan desde manejadores del HTML. No cambiar el orden de carga.

// Fase 139: nombre visible de la plataforma, escrito EXACTO asi (S, I y C
// mayusculas). Unica fuente: lo usan el <title>, la pantalla de ingreso y
// la de bienvenida (todo elemento con data-app-name). El texto que trae
// index.html es solo el respaldo sin JS -- la prueba
// fase139-sinco-nombre.test.js exige que coincida con esta constante.
// La marca de la empresa (InConexion®, navbar y logo) no cambia.
var APP_NAME = 'SInCo';

function aplicarNombreApp() {
  document.title = APP_NAME;
  document.querySelectorAll('[data-app-name]').forEach(function (el) {
    el.textContent = APP_NAME;
  });
}
aplicarNombreApp();

// Fase 134: solo ORLANT y MOBILIZE quedan en produccion (decision del
// usuario, 2026-10-09). Fase 153 (Paso 1): estos valores son solo el
// respaldo inicial; tras el login loadDashboardClientes (dashboards-core.js)
// los reemplaza con las listas del registro de clientes del servidor
// (server/clientes-registro.js). La prueba fase153-registro-clientes exige
// que coincidan con la semilla del registro.
var CLIENTES_LIST = ['ORLANT', 'MOBILIZE'];
var CAMPANAS_CALIDAD = ['ORLANT', 'MOBILIZE'];

// Campanas que tienen plantilla de calificacion de Calidad en el servidor.
// Debe coincidir con server/calidad-plantillas-seed.js. El detalle de cada
// plantilla (items, pesos, motor) se pide por API (GET /api/calidad/plantillas).
var CAMPANAS_CON_PLANTILLA = ['ORLANT', 'MOBILIZE'];
// Fase 262: campañas con Calidad segun el registro (CAMPANAS_CALIDAD, que llega
// del servidor); la lista fija queda solo como respaldo si no llego.
function calidadCampanasRegistro() {
  return (typeof CAMPANAS_CALIDAD !== 'undefined' && CAMPANAS_CALIDAD && CAMPANAS_CALIDAD.length) ? CAMPANAS_CALIDAD.slice() : CAMPANAS_CON_PLANTILLA.slice();
}

// soon:true  -> el módulo aparece en el dashboard pero todavía no está construido.
// Se muestra atenuado con etiqueta "Próximamente" en vez de abrir una pantalla vacía.
var DASH_MODULES = [
  {key:'Calidad',      label:'Calidad',           icon:'<svg class="icono" aria-hidden="true" focusable="false"><use href="img/iconos/lucide.svg?v=2#i-circle-check"></use></svg>', sub:'Control de Calidad',     cls:'mod-calidad'},
  // Fase 383: el módulo «Inventario» (anterior) se retiró; lo reemplaza el «Inventario de sistemas».
  {key:'Gerencia',     label:'Gerencia',           icon:'<svg class="icono" aria-hidden="true" focusable="false"><use href="img/iconos/lucide.svg?v=2#i-chart-column"></use></svg>',sub:'Indicadores Ejecutivos',  cls:'mod-gerencia'},
  // Fase GH7: el módulo «Gestión Humana» (personal por campaña) se retiró; lo reemplaza «Talento humano».
  {key:'ClientesDash', label:'Dashboard Clientes', icon:'<svg class="icono" aria-hidden="true" focusable="false"><use href="img/iconos/lucide.svg?v=2#i-layout-dashboard"></use></svg>',sub:'Seguimiento de Clientes', cls:'mod-clientes'}
];

// Dashboards de cliente que ya están construidos. El resto de CLIENTES_LIST
// se muestra como "Próximamente" hasta que tenga su propio informe. Valor
// inicial (antes de que dashboards-core.js lo reemplace con la lista real
// del servidor) -- hoy los 2 unicos clientes YA estan construidos.
var BUILT_CLIENT_DASHBOARDS = ['ORLANT', 'MOBILIZE'];
// 21/12/2026: tableros que esta persona abre directo desde la tarjeta de la campaña (Infondo y Clínica Bivett,
// orlant-nuevo.js). Lo dice el servidor en GET /dashboard/clientes (`tableros`).
var TABLEROS_DIRECTOS = [];
// 22/12/2026: campañas con el tablero nuevo en piloto (Clínica Aurora) que esta persona puede abrir con «Nuevo» (`piloto` de esa respuesta).
var TABLEROS_PILOTO = [];

var ADMIN_ACTIONS = [
  {key:'crearUsuarios',    label:'Crear usuarios'},
  {key:'editarUsuarios',   label:'Editar usuarios'},
  {key:'cambiarPassword',  label:'Cambiar contrasenas'},
  {key:'suspenderUsuarios',label:'Suspender / Activar'},
  {key:'eliminarUsuarios', label:'Eliminar usuarios'},
  {key:'gestionPermisos',  label:'Gestionar permisos'}
];

var REGULAR_ROLES = [
  {key:'CALIDAD',        label:'CALIDAD',           icon:'&#10003;'},
  {key:'INVENTARIO',     label:'INVENTARIO',         icon:'&#128230;'},
  {key:'GERENCIA',       label:'GERENCIA',           icon:'&#128202;'},
  {key:'GESTION_HUMANA', label:'GESTION HUMANA',     icon:'&#128101;'},
  {key:'CLIENTES_DASH',  label:'DASHBOARD CLIENTES', icon:'&#129309;'},
  {key:'REPORTES',       label:'REPORTES',           icon:'&#128200;'},
  {key:'ASESOR',         label:'ASESOR',             icon:'&#127942;'},
  {key:'SUPERVISOR',     label:'SUPERVISOR',         icon:'&#128737;'},
  {key:'SISTEMAS',       label:'SISTEMAS',           icon:'&#128187;'} // Fase 357
];

var ALL_ROLES = [
  {key:'ADMIN',          label:'ADMINISTRADOR',     icon:'&#9733;'},
  {key:'CALIDAD',        label:'CALIDAD',           icon:'&#10003;'},
  {key:'INVENTARIO',     label:'INVENTARIO',         icon:'&#128230;'},
  {key:'GERENCIA',       label:'GERENCIA',           icon:'&#128202;'},
  {key:'GESTION_HUMANA', label:'GESTION HUMANA',     icon:'&#128101;'},
  {key:'CLIENTES_DASH',  label:'DASHBOARD CLIENTES', icon:'&#129309;'},
  {key:'REPORTES',       label:'REPORTES',           icon:'&#128200;'},
  {key:'ASESOR',         label:'ASESOR',             icon:'&#127942;'},
  {key:'SUPERVISOR',     label:'SUPERVISOR',         icon:'&#128737;'},
  {key:'SISTEMAS',       label:'SISTEMAS',           icon:'&#128187;'}, // Fase 357
  {key:'AUX_ADMIN',     label:'AUXILIAR ADMIN',     icon:'&#128737;'}
];

var ROLE_DEFAULT = {CALIDAD:'Calidad',INVENTARIO:'Inventario',GERENCIA:'Gerencia',GESTION_HUMANA:'GestionHumana',CLIENTES_DASH:'ClientesDash',REPORTES:'Calidad'};
// Fase 253: que hace cada rol, en una linea (formulario de usuario).
var ROL_DESCRIPCION = {
  ADMIN: 'Acceso completo a la plataforma.',
  CALIDAD: 'Califica monitoreos en Calidad, solo en las campañas y plantillas que marques abajo.',
  INVENTARIO: 'Maneja el módulo de Inventario.',
  GERENCIA: 'Ve los dashboards de los clientes que se le marquen y el módulo de Gerencia (solo lectura). Calidad, solo si se le da.',
  GESTION_HUMANA: 'Maneja el módulo de Gestión Humana.',
  CLIENTES_DASH: 'Ve los dashboards de los clientes que marques.',
  REPORTES: 'Ve los reportes de Calidad y puede corregir o eliminar monitoreos.',
  ASESOR: 'Solo ve sus propios resultados de Calidad (Mis resultados).',
  SUPERVISOR: 'Ve los dashboards de sus clientes y también puede calificar monitoreos.',
  SISTEMAS: 'Equipo de sistemas. Ve el Inventario de sistemas y, si se le marcan, los tableros de esos clientes (solo consulta).', // Fase 357; 24/12
  AUX_ADMIN: 'Ayuda a administrar usuarios con los permisos que le des.'
};
var RL = {};
ALL_ROLES.forEach(function(r){ RL[r.key]=r.label; });
