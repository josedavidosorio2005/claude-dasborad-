// session.js — InConexion Platform. Extraído de index.html (antes un único <script>).
// Se carga como <script src> global y en orden; todas las funciones son globales
// y se invocan desde manejadores del HTML. No cambiar el orden de carga.

// HISTORIAL — append-only, never deletable
// ═══════════════════════════════════════════════════════════
function nowStr() {
  var d=new Date();
  var pad=function(n){return n<10?'0'+n:n;};
  return pad(d.getDate())+'/'+pad(d.getMonth()+1)+'/'+d.getFullYear()
       +' '+pad(d.getHours())+':'+pad(d.getMinutes())+':'+pad(d.getSeconds());
}

function actorName() {
  if (currentUser===null) return 'Administrador (admin)';
  return currentUser.nombre + ' (@' + currentUser.user + ')';
}

// ═══════════════════════════════════════════════════════════
// AUTH
// ═══════════════════════════════════════════════════════════
async function doLogin() {
  var u=document.getElementById('username').value.trim();
  var p=document.getElementById('password').value;
  var err=document.getElementById('login-error');
  err.style.display='none';
  var btn=document.querySelector('.btn-login');
  if(btn){ btn.disabled=true; btn.textContent='Ingresando...'; }

  try {
    // 30/12/2026: con Enter se alcanza a entrar antes de que lleguen todos los archivos de la página, y fallaba.
    if(document.readyState==='loading') await new Promise(function(r){ document.addEventListener('DOMContentLoaded', r, {once:true}); });
    var data = await apiRequest('POST', '/auth/login', { user: u, password: p });
    authToken = data.token;
    _loginDatos = data; // Fase 357 (D): para volver de «ver como» a esta sesión (solo en memoria)

    // Fase 151: contrasena asignada por un administrador -> cambiarla antes
    // de entrar (el servidor no deja hacer nada mas mientras tanto).
    if (data.user && data.user.debeCambiarPassword) {
      pedirCambioObligatorioPassword(p, function () { return _entrarTrasLogin(data); });
      return;
    }
    await _entrarTrasLogin(data);
  } catch(e) {
    err.textContent = e.message || 'Usuario o contraseña incorrectos';
    err.style.display='block';
  } finally {
    if(btn){ btn.disabled=false; btn.textContent='Ingresar'; }
  }
}

// Resto de la entrada (cargar datos y abrir la pagina del rol), separado de
// doLogin en la Fase 151 para poder correrlo DESPUES del cambio obligatorio
// de contrasena.
async function _entrarTrasLogin(data) {
  if (data.user.isMasterAdmin) {
    currentUser = null; // null = admin maestro
    await loadDashboardClientes(); await loadData(); await loadHistTotal(); await loadSeedDemoEstado(); // 25/11: el Historial se pide al abrir su pestaña
    if(typeof cargarAlertasSeguridad==='function') await cargarAlertasSeguridad();
    enterUserDashboard(); // Fase 357 (B): menú único de tarjetas («Administración» lleva al panel)
    if(typeof calReiniciarSesion === 'function') calReiniciarSesion(); // Fase 365: Calidad sin datos del usuario anterior
    if (typeof ticketsAlEntrar === 'function') ticketsAlEntrar(); // Fase 356
    if (typeof firmasAlEntrar === 'function') firmasAlEntrar(); // 31/12/2026: «Mis actas por firmar»
    return;
  }

  // GET /historial exige isFullAdmin en el servidor (routes/historial.js) --
  // cualquier rol que no sea ADMIN (AUX_ADMIN, CLIENTES_DASH, ASESOR,
  // SUPERVISOR, CALIDAD, etc.) recibia 403 aqui en CADA login, siempre
  // ignorado en silencio (loadHist ya cae a historial=[] con try/catch,
  // Fase 68/67: el mismo 403 aparecia en las verificaciones de produccion
  // con el usuario temporal AUX_ADMIN). El resultado final para esos roles
  // no cambia (la pestana Historial ya estaba oculta para ellos, ver
  // enterAdminPanel abajo) -- esto solo evita la peticion que de todas
  // formas iba a fallar.
  var puedeVerHistorial = data.user.rol === 'ADMIN';
  await loadDashboardClientes(); await loadData(); if (puedeVerHistorial) await loadHistTotal(); await loadSeedDemoEstado(); // 25/11: el Historial se pide al abrir su pestaña
  if (puedeVerHistorial && typeof cargarAlertasSeguridad==='function') await cargarAlertasSeguridad();
  var found = users.find(function(x){ return x.id === data.user.id; });
  // GET /users filtra perms a {} para quien no administra usuarios/permisos
  // (para no exponer la matriz de permisos ajena) — pero eso NUNCA debe
  // pisar los permisos DEL PROPIO usuario logueado: los que ya trajo el
  // login (data.user, vía toPublicUser) son siempre los reales y completos.
  // Sin este merge, ensurePerms() (state.js) rellena los cliente_*/campana_*
  // que llegan undefined con `false` por defecto, y un usuario con acceso
  // real a sus clientes/campañas se queda sin ver ninguno tras iniciar sesión.
  currentUser = found ? Object.assign({}, found, { perms: data.user.perms }) : data.user;

  // Fase 357 (B): menú único de tarjetas para los internos (ADMIN, SUPERVISOR, GERENCIA, REPORTES,
  // CALIDAD...). El Auxiliar Admin sigue entrando a su panel y la asesora a su portal.
  var pantalla = dashPantallaDeEntrada(currentUser.rol, false);
  if (pantalla==='admin') { enterAdminPanel(); }
  else if (pantalla==='asesor') { enterAsesorPage(); }
  else { enterUserDashboard(); }
  if(typeof calReiniciarSesion === 'function') calReiniciarSesion(); // Fase 365: Calidad sin datos del usuario anterior
  if (typeof ticketsAlEntrar === 'function') ticketsAlEntrar(); // Fase 356
  if (typeof firmasAlEntrar === 'function') firmasAlEntrar(); // 31/12/2026
}
document.getElementById('password').addEventListener('keydown',function(e){if(e.key==='Enter')doLogin();});
// 30/12/2026: el botón viene apagado en la página, y se prende cuando llegaron todos los archivos. Antes, con internet lento, pulsarlo no hacía nada.
document.addEventListener('DOMContentLoaded', function(){
  var btn=document.querySelector('.btn-login');
  if(btn && btn.textContent==='Cargando…'){ btn.disabled=false; btn.textContent='Ingresar'; }
});

// 31/12/2026 (pedido del usuario): si la página viene de «Recargar ahora», entra con la misma sesión (sesion-pase.js). Si esa sesión ya no vale, pide la
// contraseña, como siempre.
async function _sesionRetomar(enCamino){
  var data = await enCamino, err = document.getElementById('login-error');
  if(data){
    authToken = data.token;
    _loginDatos = data;
    try{ await _entrarTrasLogin(data); }catch(e){ doLogout(); } // si la entrada falla a la mitad, la sesión no queda abierta
  } else {
    err.textContent = 'No se pudo conservar tu sesión al recargar. Ingresa de nuevo.';
    err.style.display = 'block';
  }
  document.documentElement.classList.remove('sesion-retomando');
}
document.addEventListener('DOMContentLoaded', function(){ if(_sesionRetomando) _sesionRetomar(_sesionRetomando); });

function hideAllPages(){
  ['login-page','admin-page','user-page','asesor-page','supervisor-page'].forEach(function(id){
    document.getElementById(id).style.display='none';
  });
}

function enterAdminPanel(){
  hideAllPages();
  document.getElementById('admin-page').style.display='block';
  var isMaster = (currentUser===null);
  var isAdminRole = currentUser && currentUser.rol==='ADMIN';
  var isAux = currentUser && currentUser.rol==='AUX_ADMIN';

  // Navbar
  document.getElementById('nb-user-admin').textContent = isMaster ? 'Administrador' : currentUser.nombre;
  var rEl=document.getElementById('nb-role-admin');
  if (isMaster||isAdminRole) { rEl.textContent='ADMIN'; rEl.className='navbar-role admin-role'; }
  else { rEl.textContent='AUXILIAR ADMIN'; rEl.className='navbar-role aux'; }

  // Aux banner
  document.getElementById('aux-banner').classList.toggle('hidden',!isAux);
  // Reset button only for master
  document.getElementById('btn-reset').classList.toggle('hidden',!isMaster);
  // Historial tab only for master admin and ADMIN role users
  var histLi=document.getElementById('menu-hist-li');
  var metasLi=document.getElementById('menu-metas-li');
  var umbralesLi=document.getElementById('menu-umbrales-li');
  var aliasesLi=document.getElementById('menu-aliases-li'); // Fase 259: solo admin completo (las rutas lo exigen)
  if(aliasesLi) aliasesLi.classList.toggle('hidden', !(isMaster||isAdminRole));
  var reportesRoleLi=document.getElementById('menu-reportesrole-li');
  if (isMaster||isAdminRole) {
    histLi.classList.remove('hidden');
    metasLi.classList.remove('hidden');
    if(umbralesLi) umbralesLi.classList.remove('hidden');
    reportesRoleLi.classList.remove('hidden');
  } else {
    histLi.classList.add('hidden');
    metasLi.classList.add('hidden');
    if(umbralesLi) umbralesLi.classList.add('hidden');
    reportesRoleLi.classList.add('hidden');
  }

  // Fase 113 (tema A): "Ultimo ingreso" solo para admin completo (mismo
  // criterio que el Historial -- el servidor ya omite el campo para
  // cualquier otro rol, esto solo esconde la columna vacia).
  var thUltimoIngreso=document.getElementById('th-ultimo-ingreso');
  if(thUltimoIngreso) thUltimoIngreso.classList.toggle('hidden',!(isMaster||isAdminRole));

  var cargasLi=document.getElementById('menu-cargas-li');
  // Fase 153 (PR 5): tambien CALIDAD con algun cargar_<modulo> (Centro de cargas).
  if(cargasLi) cargasLi.classList.toggle('hidden', !(isMaster||isAdminRole||canLoadAnyModule()));
  var dashboardsLi=document.getElementById('menu-dashboards-li');
  if(dashboardsLi) dashboardsLi.classList.toggle('hidden', !(isMaster||isAdminRole));
  // Fase 253: el administrador entra a Calidad desde su menu (antes solo desde
  // la pantalla de un usuario con el modulo Calidad; Edwin no la encontraba).
  var calLi=document.getElementById('menu-calidad-li');
  if(calLi) calLi.classList.toggle('hidden', !(isMaster||isAdminRole||(currentUser&&currentUser.perms&&currentUser.perms.Calidad)));
  var gerLi=document.getElementById('menu-gerencia-li');
  if(gerLi) gerLi.classList.toggle('hidden', !(isMaster||isAdminRole||(currentUser&&currentUser.perms&&currentUser.perms.Gerencia)));
  // Fase 83 (hallazgo real): "Permisos" no tenia ningun gate -- un
  // Auxiliar Admin SIN gestionPermisos igual veia la pestana, y cada
  // tarjeta de rol terminaba en un toast "Sin permiso" al tocarla
  // (openRoleDetail ya lo exige). Si no puede gestionar NINGUN permiso,
  // la pestana entera no aporta nada -- se esconde, igual que las demas.
  var permsLi=document.getElementById('menu-perms-li');
  if(permsLi) permsLi.classList.toggle('hidden', !(isMaster||isAdminRole||can('gestionPermisos')));

  applyCreateBtn();
  showSection('users');
  renderUsers(); renderRoles(); updateStats();
}

function enterUserDashboard(){
  hideAllPages();
  document.getElementById('user-page').style.display='block';
  // Fase 357 (B): también el administrador maestro (currentUser === null) entra aquí.
  var nombreEntrada = currentUser ? currentUser.nombre : 'Administrador';
  var rolEntrada = currentUser ? currentUser.rol : 'ADMIN';
  document.getElementById('nb-user-dash').textContent = nombreEntrada;
  var rEl=document.getElementById('nb-role-dash');
  rEl.textContent=RL[rolEntrada]||rolEntrada;
  rEl.className='navbar-role'+(rolEntrada==='ADMIN'?' admin-role':'');
  var fn=nombreEntrada.split(' ')[0];
  document.getElementById('welcome-name').textContent='Bienvenido, '+fn;
  renderDashGrid();
  // Fase 254 (pedido de Edwin): el rol CALIDAD entra directo a Calificar. Al
  // cerrar el modulo vuelve a su pantalla de inicio de siempre.
  if(currentUser && currentUser.rol==='CALIDAD' && currentUser.perms && currentUser.perms.Calidad===true && typeof openCalidad==='function'){
    openCalidad();
  }
}

function enterAsesorPage(){
  hideAllPages();
  document.getElementById('asesor-page').style.display='block';
  document.getElementById('nb-user-asesor').textContent = currentUser.nombre;
  // Fase 95 (tema C): aviso de monitoreo(s) nuevo(s) de calidad, solo para
  // el rol ASESOR (quien tiene "Mis Resultados"). No para admin ni Calidad.
  if(typeof calCargarAlertaNuevos === 'function') calCargarAlertaNuevos();
  // Fase STA: «STA y gestiones proactivas» en el portal del asesor, solo si es ASESOR de ORLANT (el servidor lo revisa, pestaña por pestaña).
  var sta=document.getElementById('asesor-menu-sta-li');
  if(sta) sta.classList.toggle('hidden', !(typeof staVeTarjeta==='function' && staVeTarjeta(currentUser,false)));
  showAsesorSection('calidad');
}

function showAsesorSection(sec){
  // Fase 357 (C): cada vez que la asesora abre su Calidad queda la hora (pestaña «Vistos»).
  if(sec==='calidad' && typeof vistosRegistrarApertura === 'function') vistosRegistrarApertura();
  if(sec==='malla' && typeof mallaMiaRender === 'function') mallaMiaRender(); // Fase 358
  ['calidad','malla'].forEach(function(s){
    var el=document.getElementById('asesor-section-'+s);
    var mel=document.getElementById('asesor-menu-'+s);
    if(el) el.style.display = (s===sec) ? 'block' : 'none';
    if(mel){ mel.classList.toggle('active', s===sec); if(s===sec) mel.setAttribute('aria-current','page'); else mel.removeAttribute('aria-current'); }
  });
  if(sec==='calidad') renderMisResultados();
}

function enterSupervisorPage(){
  hideAllPages();
  document.getElementById('supervisor-page').style.display='block';
  document.getElementById('nb-user-supervisor').textContent = currentUser.nombre;
  // Fase 283: "Cargar bases" (Centro de cargas, solo de sus clientes) si puede cargar.
  var cargasSup = document.getElementById('supervisor-menu-cargas-li');
  if(cargasSup) cargasSup.classList.toggle('hidden', !(typeof canLoadAnyModule === 'function' && canLoadAnyModule()));
  showSupervisorSection('dashboards');
}

function showSupervisorSection(sec){
  ['dashboards','calidad'].forEach(function(s){
    var el=document.getElementById('supervisor-section-'+s);
    var mel=document.getElementById('supervisor-menu-'+s);
    if(el) el.style.display = (s===sec) ? 'block' : 'none';
    if(mel){ mel.classList.toggle('active', s===sec); if(s===sec) mel.setAttribute('aria-current','page'); else mel.removeAttribute('aria-current'); }
  });
  if(sec==='dashboards') renderSupervisorClientsGrid();
  if(sec==='calidad') renderSupervisorMetaTable();
}

function renderSupervisorClientsGrid(){
  var grid=document.getElementById('supervisor-clients-grid');
  if(!grid) return;
  var html='';
  // Fase 354: sin las sedes sueltas; el cliente con sedes sale si supervisa alguna de ellas.
  var visiblesSup = clientesParaTarjetas(CLIENTES_LIST, (typeof REGISTRO_CLIENTES !== 'undefined' ? REGISTRO_CLIENTES : []), currentUser && currentUser.perms, false);
  CLIENTES_LIST.forEach(function(c){
    if(visiblesSup.indexOf(c)===-1) return;
    // Fase 281: tambien los tableros propios (SURA), igual que el selector de clientes.
    var built = dashClienteTieneTablero(c, BUILT_CLIENT_DASHBOARDS, (typeof REGISTRO_CLIENTES !== 'undefined' ? REGISTRO_CLIENTES : []));
    html+='<div class="client-card'+(built?'':' client-soon')+'" data-cliente="'+c+'" role="button" tabindex="0" data-onclick="openClientByEl(this)">'+
      '<div class="client-name">'+c+'</div>'+
      (built?'':'<div class="client-soon-label">Proximamente</div>')+'</div>';
  });
  grid.innerHTML = html || '<div class="empty-state"><div class="es-icon">&#129309;</div>'+
    '<div class="es-title">Sin dashboards asignados</div>'+
    '<div class="es-hint">Solicita al administrador acceso a las campañas o clientes que supervisas.</div></div>';
}

// Fase 352 (C, pedido de Edwin): un recuadro por campaña (las mismas de antes: las que tiene con
// campana_<X>) con la meta y el avance del mes; al tocarlo, o con Enter o Espacio, se abre directo
// la Calidad de esa campaña. El modulo vuelve a revisar el acceso (openCalidad).
function supervisorCampanaCardHtml(camp, mia, sinPlantilla){
  var c = esc(camp);
  // Fase 361: una campaña del registro sin plantilla principal activa no se puede abrir en el
  // módulo (solo ofrece las que tienen plantilla): antes el recuadro abría la PRIMERA campaña de la
  // persona, no la suya. Ahora se ve, pero sin enlace y diciendo por qué.
  if(sinPlantilla){
    return '<div class="cal-camp-card cal-camp-sin-plantilla" aria-disabled="true">'+
      '<div class="cal-camp-nombre">'+c+'</div><p class="cal-camp-sin">Sin plantilla de Calidad: pídele al administrador que active una.</p></div>';
  }
  var cuerpo;
  if(!mia){
    cuerpo = '<p class="cal-camp-sin">Sin meta individual asignada este mes</p>';
  } else {
    var pct = Math.max(0, Math.min(100, Number(mia.pct) || 0));
    cuerpo = '<div class="cal-camp-cifra"><b>'+esc(mia.realizados)+' / '+esc(mia.meta)+'</b><span class="'+(mia.pct>=100?'peak':'')+'">'+esc(mia.pct)+'%</span></div>'+
      '<div class="cal-camp-barra" aria-hidden="true"><span style="width:'+pct+'%"></span></div>'+
      '<dl class="cal-camp-det"><dt>Llamada</dt><dd>'+esc(mia.realizadosLlamada)+'/'+esc(mia.metaLlamada)+(mia.pctLlamadaCompl!==null?' ('+esc(mia.pctLlamadaCompl)+'%)':'')+'</dd>'+
      '<dt>WhatsApp</dt><dd>'+(mia.auditaWpp ? esc(mia.realizadosWpp)+'/'+esc(mia.metaWpp)+(mia.pctWppCompl!==null?' ('+esc(mia.pctWppCompl)+'%)':'') : '-')+'</dd></dl>';
  }
  return '<div class="cal-camp-card" role="button" tabindex="0" data-campana="'+c+'" aria-label="Abrir la Calidad de '+c+'"'+
    ' data-onclick="supervisorAbrirCalidad(this.dataset.campana)" data-onkeydown="if(event.key===\'Enter\'||event.key===\' \'){event.preventDefault();supervisorAbrirCalidad(this.dataset.campana)}">'+
    '<div class="cal-camp-nombre">'+c+'</div>'+cuerpo+'<span class="cal-camp-ir" aria-hidden="true">Abrir Calidad ›</span></div>';
}
function supervisorAbrirCalidad(camp){ if(typeof openCalidad === 'function') openCalidad(camp); }
async function renderSupervisorMetaTable(){
  var grid = document.getElementById('supervisor-meta-cards');
  if(!grid || !currentUser) return;
  await calLoadPlantillas();
  var curMonth = gdHoyLocal().slice(0,7);
  var campanas = calidadCampanasRegistro().filter(function(c){ return currentUser.perms['campana_'+c]===true; }); // Fase 262
  for(var i=0;i<campanas.length;i++){ try{ await loadCalData(campanas[i], curMonth); }catch(e){} }
  if(campanas.length===0){
    grid.innerHTML = '<p class="cal-camp-sin">No tienes campañas de Calidad asignadas.</p>';
    return;
  }
  var conPlantilla = (typeof calCampanas === 'function') ? calCampanas() : campanas; // Fase 361
  grid.innerHTML = campanas.map(function(camp){
    if(conPlantilla.indexOf(camp)===-1) return supervisorCampanaCardHtml(camp, null, true);
    var lideres = calLideresCumplimiento(camp, curMonth);
    var mia = lideres.find(function(l){ return String(l.liderId)===String(currentUser.id); });
    return supervisorCampanaCardHtml(camp, mia);
  }).join('');
}

function doLogout(){
  // Fase 357 (D): si se estaba viendo como otro usuario, se termina y se cierra la sesión del administrador.
  if(typeof verComoAntesDeSalir === 'function') verComoAntesDeSalir();
  _loginDatos = null;
  if(typeof sesionPaseBorrar === 'function') sesionPaseBorrar(); // 31/12/2026: el de «Recargar ahora», si quedó sin usar
  var token = authToken; // con él, _salirPaginaNueva cierra la sesión en el servidor y queda en el Historial (Fase 113)
  if(typeof apiSesionNueva === 'function') apiSesionNueva(); // lo que esta sesión pidió y no ha llegado ya no le llega a nadie
  // Fase 171: el tablero vuelve a arrancar sin filtros para la proxima persona.
  try{ if(typeof closeGenericDashboard === 'function' && _gd && _gd.cliente) closeGenericDashboard(); }catch(e){}
  // Y cualquier ventana de carga que haya quedado abierta (el Centro se reabre solo tras guardar).
  try{ if(typeof closeCargas === 'function') closeCargas(); }catch(e){}
  try{ if(typeof closeCentroCargas === 'function') closeCentroCargas(); }catch(e){}
  if(typeof gdReiniciarFiltros === 'function') gdReiniciarFiltros();
  if(typeof calSondeoReiniciar === 'function') calSondeoReiniciar(); // Fase 236
  if(typeof calReiniciarSesion === 'function') calReiniciarSesion(); // Fase 365: plantillas de Calidad del usuario anterior
  if(typeof ticketsAlSalir === 'function') ticketsAlSalir(); // Fase 356
  if(typeof firmasAlSalir === 'function') firmasAlSalir(); // 31/12/2026: el acta abierta y lo que se estuviera dibujando
  if(typeof notifAlSalir === 'function') notifAlSalir(); // 29/12/2026: campana y sonido
  if(typeof inaordAlSalir === 'function') inaordAlSalir(); // 22/12: STA y gestiones proactivas (datos de pacientes)
  if(typeof cerrarVentanasAbiertas === 'function') cerrarVentanasAbiertas(); // Fase 362: toda ventana abierta (Calidad, etc.)
  if(typeof mrAlSalir === 'function') mrAlSalir(); // 30/12/2026: portal de la asesora
  if(typeof stvAlSalir === 'function') stvAlSalir(); // 30/12/2026: Televentas (SURA)
  currentUser=null; authToken=null; users=[]; historial=[]; historialTotal=null; historialInfo={ total: 0, totalFiltrado: 0, limite: 1000, recortado: false };
  seedDemoActivo=false; renderSeedDemoBanner();
  hideAllPages();
  document.getElementById('login-page').style.display='flex';
  ['username','password'].forEach(function(id){document.getElementById(id).value='';});
  document.getElementById('login-error').style.display='none';
  _salirPaginaNueva(token);
}

// 30/12/2026 (pedido del usuario): al cerrar sesión la página se recarga, y quien entra después la encuentra como recién abierta. Antes seguía siendo la
// misma página: lo que un módulo no borrara (un texto a medio escribir, la foto elegida, una lista que llegara tarde) lo veía la persona siguiente. Este
// es el único lugar que lo asegura, para todos los módulos y para los que vengan; lo de arriba solo hace que se vea limpia de una vez.
//  - Recargar cuesta una consulta pequeña: los archivos ya están en el navegador (server.js, ?v= del deploy).
//  - Primero contesta el servidor (es el mismo aviso que cierra la sesión): sin conexión, recargar dejaría la pantalla de error del navegador. Mientras
//    tanto el ingreso no recibe nada: lo escrito se perdería y, sin conexión, tampoco serviría.
//  - Antes se deja terminar lo que se estaba guardando (hasta SALIR_GUARDANDO_MS), con su sesión todavía abierta.
// location.replace, y no reload: el navegador no repone lo que había escrito en las casillas, ni se vuelve a la página anterior con «Atrás».
var SALIR_ESPERA_MS = 10000, SALIR_GUARDANDO_MS = 15000;
async function _salirPaginaNueva(token){
  var btn = document.querySelector('.btn-login'), guardando = typeof _apiGuardando !== 'undefined' ? Array.from(_apiGuardando) : [];
  var pausa = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };
  [btn, document.getElementById('username'), document.getElementById('password')].forEach(function(x){ x.disabled = true; });
  btn.textContent = 'Cerrando la sesión…';
  await Promise.race([Promise.allSettled(guardando), pausa(SALIR_GUARDANDO_MS)]);
  for(var i = 1; ; i++){
    var corte = new AbortController(), reloj = setTimeout(corte.abort.bind(corte), SALIR_ESPERA_MS);
    try {
      var r = await fetch(API_BASE + '/auth/logout', { method: 'POST', headers: token ? { Authorization: 'Bearer ' + token } : {}, keepalive: true, signal: corte.signal });
      if(r.status < 500) break; // también 401: si la respuesta anterior se perdió, esa sesión ya quedó cerrada
    } catch(e) { /* sin conexión, o demasiado lenta */ } finally { clearTimeout(reloj); }
    btn.textContent = 'Sin conexión. Reintentando…';
    await pausa(Math.min(i * 1000, 5000));
  }
  location.replace(location.pathname + location.search);
}

// ═══════════════════════════════════════════════════════════
