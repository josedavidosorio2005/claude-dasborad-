// dashboards-core.js — InConexion Platform. Extraído de index.html (antes un único <script>).
// Se carga como <script src> global y en orden; todas las funciones son globales
// y se invocan desde manejadores del HTML. No cambiar el orden de carga.

// USER DASHBOARD
// ═══════════════════════════════════════════════════════════
// Fase 83 (hallazgo real: un usuario con acceso a un solo modulo veia
// igual TODOS los demas, atenuados con la etiqueta "Sin acceso" -- el
// candado de verdad ya vive en el servidor (Fases 72/81/82); mostrar un
// boton que al tocarlo no lleva a ningun lado (o el modulo lo rebota con
// un toast) es puro ruido. Ahora solo se pintan las tarjetas de los
// modulos a los que el usuario SI tiene acceso -- misma fuente de verdad
// que ya usaba el codigo viejo (currentUser.perms[m.key], la que manda el
// servidor en el login), nunca una lista aparte. ADMIN/admin maestro
// (isFullAdmin) siguen viendo todo, como antes. "Proximamente" (modulo
// aun no construido) es un caso distinto -- ese SI sigue visible y
// clicable, para explicar el estado en vez de esconder algo que existe.
function renderDashGrid(){
  var grid=document.getElementById('dash-grid');
  var modulos=dashModulosVisibles(DASH_MODULES, currentUser, isFullAdmin());
  grid.innerHTML=modulos.map(function(m){
    var cls='dash-btn '+m.cls;
    var corner='';
    if(m.soon){ cls+=' mod-soon'; corner='<div class="dash-soon">Proximamente</div>'; }
    return '<div class="'+cls+'" role="button" tabindex="0" data-onclick="onDashBtn(\''+m.key+'\')">'+corner+
      '<div class="dash-icon">'+m.icon+'</div>'+
      '<div class="dash-label">'+m.label+'</div>'+
      '<div class="dash-sub">'+m.sub+'</div></div>';
  }).join('');
  // Fase 357 (B): tarjetas de entrada del menú único (Administración, Mi portal, Cargar Datos).
  // Antes «Cargar Datos» no salía para el administrador (él cargaba desde su panel).
  var puedeCargar = typeof canLoadAnyModule==='function' && canLoadAnyModule();
  var rolActual = currentUser ? currentUser.rol : 'ADMIN';
  // Fase STA: el cliente de ORLANT (CLIENTES_DASH) sin Tickets; el servidor también lo niega.
  var pu = (currentUser && currentUser.perms) || {};
  var sinTickets = rolActual==='CLIENTES_DASH' && (pu.campana_ORLANT===true || pu.cliente_ORLANT===true);
  var extra = dashTarjetasEntrada(rolActual, isFullAdmin(), puedeCargar, sinTickets, { administra: pu.mallaAdminSistemas===true, equipo: pu.mallaEquipoSistemas===true });
  var tarjetaEntrada = function(t){
    var esTk = t.key==='tickets', esFir = t.key==='firmas'; // Fase 364: la tarjeta lleva el contador de tickets nuevos; 31/12/2026: el de actas por firmar
    return '<div class="dash-btn mod-clientes dash-entrada-'+t.key+(esTk?' tk-menu-btn':esFir?' fir-menu hidden':'')+'" role="button" tabindex="0" data-entrada="'+t.key+'"'+(esTk||esFir?' aria-haspopup="dialog"':'')+' data-onclick="'+t.accion+'()">'+
      (esTk||esFir?'<span class="tk-badge tk-badge-tarjeta hidden" '+(esTk?'data-tk-badge':'data-fir-badge')+' aria-hidden="true"></span>':'')+
      '<div class="dash-icon"><svg class="icono" aria-hidden="true" focusable="false"><use href="img/iconos/lucide.svg?v=2#'+t.icon+'"></use></svg></div>'+
      '<div class="dash-label">'+t.label+'</div>'+
      (esTk||esFir?'<span class="sr-only" '+(esTk?'data-tk-sr':'data-fir-sr')+'></span>':'')+ // 25/11: los nuevos, para el lector de pantalla (sin aria-label que tape el texto visible)
      '<div class="dash-sub">'+t.sub+'</div></div>';
  };
  // «Administración» y «Mi portal» primero; «Cargar Datos» al final, como antes.
  var antes = extra.filter(function(t){ return t.key!=='cargar' && t.key!=='tickets'; }).map(tarjetaEntrada).join('');
  var despues = extra.filter(function(t){ return t.key==='cargar' || t.key==='tickets'; }).map(tarjetaEntrada).join('');
  grid.innerHTML = antes + grid.innerHTML + despues;
  // Fase STA: «STA y gestiones proactivas» de ORLANT, después de Calidad (supervisor de ORLANT y ADMIN; el servidor revisa cada
  // ruta). Desde el 23/12/2026 (pedido de Edwin) lleva también Gestión correo, que ya no tiene tarjeta aparte. El cliente de ORLANT
  // nunca la ve (ve las gráficas en su Dashboard).
  if (typeof staVeTarjeta === 'function' && staVeTarjeta(currentUser, isFullAdmin())) {
    var staHtml = tarjetaEntrada({ key: 'sta', label: 'STA y gestiones proactivas', sub: 'ORLANT: STA, Inasistencia, Ordenamiento 3P y Gestión correo', icon: 'i-phone', accion: 'openOrlantSta' });
    var cal = grid.querySelector('[data-onclick="onDashBtn(\'Calidad\')"]'); // S8: data-onclick (acciones.js)
    if (cal) cal.insertAdjacentHTML('afterend', staHtml); else grid.insertAdjacentHTML('afterbegin', staHtml);
  }
  // Fase N1: tablero nuevo de ORLANT, en prueba: SOLO el administrador completo (el servidor lo revisa).
  if (typeof orlantTableroVeTarjeta === 'function' && orlantTableroVeTarjeta(isFullAdmin())) {
    var otHtml = tarjetaEntrada({ key: 'orlant_tablero', label: 'ORLANT · Tablero nuevo', sub: 'En prueba: inbound, outbound, back office y asesores', icon: 'i-layout-dashboard', accion: 'openOrlantTablero' });
    var staT = grid.querySelector('[data-entrada="sta"]');
    if (staT) staT.insertAdjacentHTML('afterend', otHtml); else grid.insertAdjacentHTML('beforeend', otHtml);
  }
  // 31/12/2026: «Mis actas por firmar» (firmas.js). Escondida hasta que haya alguna, por firmar o ya firmada.
  if (typeof firmasPintarMenu === 'function') {
    grid.insertAdjacentHTML('beforeend', tarjetaEntrada({ key: 'firmas', label: 'Mis actas por firmar', sub: 'Léelas y fírmalas aquí, y descarga tu copia', icon: 'i-file-text', accion: 'firmasAbrir' }));
    firmasPintarMenu();
  }
  // Fase GH2: «Talento humano» para el rol GESTION_HUMANA, solo si el servidor lo deja (GH_ROL_ACTIVO).
  if (typeof talentoHumanoTarjetaRol === 'function') talentoHumanoTarjetaRol(rolActual, isFullAdmin(), grid, tarjetaEntrada);
  // Sin ningun modulo (ni tarjetas de entrada) -> mensaje claro, sin tarjetas.
  var vacio=document.getElementById('dash-grid-vacio');
  var sinNada = modulos.length===0 && extra.length===0;
  if(vacio) vacio.classList.toggle('hidden', !sinNada);
  grid.classList.toggle('hidden', sinNada);
}

function onDashBtn(key){
  var m=DASH_MODULES.find(function(x){return x.key===key;});
  if(m&&m.soon){
    showToast('El módulo '+m.label+' todavía no está disponible. Te avisaremos cuando esté listo.');
    return;
  }
  if(key==='ClientesDash'){openClientsModal();return;}
  if(key==='Calidad'){openCalidad();return;}
  if(key==='Gerencia'){openGerencia();return;}
  showToast('El módulo '+(m?m.label:key)+' todavía no está disponible.');
}

// Fase 83: mismo criterio que renderDashGrid -- solo se pintan los
// clientes a los que el usuario SI tiene acceso (currentUser.perms
// ['cliente_'+c], la misma fuente que ya usa el servidor). isFullAdmin()
// en vez del `!currentUser` suelto de antes -- ese solo cubria al admin
// maestro, dejando al rol ADMIN (que tambien es isFullAdmin) sujeto a sus
// perms.cliente_* como cualquier otro rol.
function openClientsModal(){
  var grid=document.getElementById('clients-grid');
  var html='';
  // Fase 354: sin las sedes sueltas; el cliente con sedes sale si se ve alguna de ellas.
  var clientesAccesibles=clientesParaTarjetas(CLIENTES_LIST, (typeof REGISTRO_CLIENTES !== 'undefined' ? REGISTRO_CLIENTES : []), currentUser && currentUser.perms, isFullAdmin());
  // 21/12/2026: los tableros que abre directo también tienen tarjeta aunque la campaña no esté marcada en su cuenta (Gerencia
  // ve los de Infondo y Clínica Bivett por su rol).
  TABLEROS_DIRECTOS.forEach(function(c){ if(clientesAccesibles.indexOf(c)===-1) clientesAccesibles.push(c); });
  for(var i=0;i<clientesAccesibles.length;i++){
    var c=clientesAccesibles[i];
    // Fase 215: un cliente con tablero propio (SURA, Televentas) tambien esta listo.
    var built=TABLEROS_DIRECTOS.indexOf(c)!==-1 || dashClienteTieneTablero(c, BUILT_CLIENT_DASHBOARDS, (typeof REGISTRO_CLIENTES !== 'undefined' ? REGISTRO_CLIENTES : [])); // Fase 281: la misma regla que el Portal Supervisor
    var cls='client-card';
    var tag='';
    if(!built){ cls+=' client-soon'; tag='<div class="client-soon-label">Proximamente</div>'; }
    // "Proximamente" se deja clicable para explicar el estado -- ya no hay
    // tarjetas sin acceso que mostrar.
    html+='<div class="'+cls+'" data-cliente="'+c+'" role="button" tabindex="0" data-onclick="openClientByEl(this)">'+
      '<div class="client-name">'+c+'</div>'+tag+'</div>';
  }
  grid.innerHTML=html||'<div class="empty-state"><div class="es-icon">&#128193;</div>'+
    '<div class="es-title">Sin clientes asignados</div>'+
    '<div class="es-hint">Solicita al administrador acceso a los clientes que necesitas consultar.</div></div>';
  document.getElementById('clients-modal-overlay').classList.add('show');
}
function closeClientsModal(){document.getElementById('clients-modal-overlay').classList.remove('show');}
function openClientByEl(el){
  var c = el.dataset.cliente;
  // Fase 215: SURA abre su tablero propio (sura-televentas.js), no el generico.
  if (typeof stvEsTeleventas === 'function' && stvEsTeleventas(c)) { openSuraTeleventas(c); return; }
  // Fase 354: un cliente con sedes (Hospital La Maria) abre primero la pantalla de elegir sede.
  if (typeof sedesDe === 'function' && sedesDe((typeof REGISTRO_CLIENTES !== 'undefined' ? REGISTRO_CLIENTES : []), c).length) { gdAbrirSelectorSede(c); return; }
  // 21/12/2026: Infondo y Clínica Bivett abren directo su tablero de llamadas (orlant-nuevo.js), solo a quien lo puede ver. Como al
  // abrir cualquier tablero, se revisa si la pestaña quedó de un deploy viejo.
  if (TABLEROS_DIRECTOS.indexOf(c) !== -1) {
    if (typeof versionNuevaRevisar === 'function') versionNuevaRevisar();
    openOrlantNuevo(c); return;
  }
  // Fase 3: cualquier cliente con dashboard configurado se abre con el modulo generico.
  if (BUILT_CLIENT_DASHBOARDS.indexOf(c) !== -1) { openGenericDashboard(c); return; }
  showToast('El dashboard de '+c+' está en preparación. Pronto lo verás aquí.');
}

// Lista de clientes con dashboard configurado (Fase 3). Se pide al servidor tras
// el login y reemplaza la lista fija que habia antes en constants.js.
// Fase 153 (Paso 1): tambien CLIENTES_LIST y CAMPANAS_CALIDAD, que ahora
// salen del registro de clientes del servidor. Se llama ANTES de loadData
// (session.js) porque ensurePerms usa esas listas. Si falla, quedan los
// valores de constants.js.
async function loadDashboardClientes(){
  TABLEROS_DIRECTOS = []; TABLEROS_PILOTO = []; // nunca los de la sesión anterior
  try{
    var r = await apiRequest('GET','/dashboard/clientes');
    if(r && Array.isArray(r.clientes)) BUILT_CLIENT_DASHBOARDS = r.clientes;
    if(r && Array.isArray(r.listaClientes)) CLIENTES_LIST = r.listaClientes;
    if(r && Array.isArray(r.campanasCalidad)) CAMPANAS_CALIDAD = r.campanasCalidad;
    if(r && Array.isArray(r.registro)) aplicarRegistroClientes(r.registro); // Fase 153 (Paso 2)
    if(r && Array.isArray(r.tableros)) TABLEROS_DIRECTOS = r.tableros;
    if(r && Array.isArray(r.piloto)) TABLEROS_PILOTO = r.piloto;
  }catch(e){ /* deja la lista por defecto */ }
}
document.getElementById('clients-modal-overlay').addEventListener('click',function(e){if(e.target===this)closeClientsModal();});

// ═══════════════════════════════════════════════════════════
