// users.js — InConexion Platform. Extraído de index.html (antes un único <script>).
// Se carga como <script src> global y en orden; todas las funciones son globales
// y se invocan desde manejadores del HTML. No cambiar el orden de carga.

// USERS TABLE
// ═══════════════════════════════════════════════════════════
function renderUsers(filter){
  filter=filter||'';
  var tbody=document.getElementById('users-tbody');
  var noRes=document.getElementById('no-results');
  // Aux only sees accessible roles, not other admins or other aux
  var visibles = isFullAdmin() ? users.slice() : users.filter(function(u){
    return u.rol!=='ADMIN' && u.rol!=='AUX_ADMIN' && canAccessRole(u.rol);
  });
  // Fase 234: buscador + rol + campaña/cliente (usuarios-filtro-logic.js).
  var selRol=document.getElementById('user-filtro-rol');
  var selCamp=document.getElementById('user-filtro-campana');
  _usersPintarOpcionesFiltro(visibles, selRol, selCamp);
  var list=usuariosFiltrar(visibles, { texto: filter, rol: selRol ? selRol.value : '', campana: selCamp ? selCamp.value : '' }, function(r){ return RL[r]||r; });
  var conteo=document.getElementById('users-conteo');
  if(conteo) conteo.textContent = list.length===visibles.length
    ? visibles.length+' usuario'+(visibles.length===1?'':'s')
    : 'Mostrando '+list.length+' de '+visibles.length+' usuarios';
  if(!list.length){
    tbody.innerHTML='';
    noRes.innerHTML = (users.length===0)
      ? '<div class="empty-state"><div class="es-icon">&#128101;</div>'+
        '<div class="es-title">Aún no hay usuarios</div>'+
        '<div class="es-hint">Crea el primero con el botón &laquo;+ Nuevo Usuario&raquo; de arriba.</div></div>'
      : '<div class="empty-state"><div class="es-icon">&#128269;</div>'+
        '<div class="es-title">Sin coincidencias</div>'+
        '<div class="es-hint">Ningún usuario coincide con la búsqueda o los filtros. Prueba con otro nombre, rol o campaña.</div></div>';
    noRes.classList.remove('hidden');
    return;
  }
  noRes.classList.add('hidden');
  tbody.innerHTML=list.map(function(u){
    var canEdit=isFullAdmin()||can('editarUsuarios');
    var canPass=isFullAdmin()||can('cambiarPassword');
    var canSusp=isFullAdmin()||can('suspenderUsuarios');
    var canDel =isFullAdmin()||can('eliminarUsuarios');
    var sl=u.active?'Suspender':'Activar';
    var sc=u.active?'btn-suspend':'btn-activate';
    var extra='';
    if(u.rol==='SUPERVISOR' && supervisorUsaPerfil(u.rol, u.perms)){ // Fase 283: los clientes que supervisa
      var sup=supervisorClientes(u.perms);
      extra='<div style="font-size:var(--fs-note);color:'+(sup.length?'var(--c-success-text)':'var(--c-danger-dark)')+';margin-top:2px">'+
        calEstadoHtml(sup.length? '✅ Supervisa: '+sup.join(', ') : '⚠ No supervisa ningún cliente', { sinColor:true })+'</div>';
    } else if(u.rol==='GERENCIA' || (u.rol==='SISTEMAS' && u.perms.ClientesDash===true)){ // 25/11: sus clientes; 24/12: SISTEMAS, si tiene «Dashboard Clientes»
      var cli=CLIENTES_LIST.filter(function(c){return u.perms['cliente_'+c]===true;});
      extra='<div style="font-size:var(--fs-note);color:'+(cli.length?'var(--c-success-text)':'var(--c-danger-dark)')+';margin-top:2px">'+
        calEstadoHtml(cli.length? '✅ Clientes: '+cli.join(', ') : '⚠ Sin clientes asignados', { sinColor:true })+'</div>';
    } else if(u.rol==='CALIDAD' || u.rol==='REPORTES' || u.rol==='SUPERVISOR'){
      var asignadas=CAMPANAS_CALIDAD.filter(function(c){return u.perms['campana_'+c]===true;});
      extra='<div style="font-size:var(--fs-note);color:'+(asignadas.length?'var(--c-success-text)':'var(--c-danger-dark)')+';margin-top:2px">'+
        calEstadoHtml(asignadas.length? '✅ '+asignadas.join(', ') : '⚠ Sin campañas asignadas', { sinColor:true })+'</div>';
    } else if(u.rol==='ASESOR'){
      extra='<div style="font-size:var(--fs-note);color:'+(u.asesorCampana?'var(--c-success-text)':'var(--c-danger-dark)')+';margin-top:2px">'+
        calEstadoHtml(u.asesorCampana? '✅ '+u.asesorCampana : '⚠ Sin operación asignada', { sinColor:true })+'</div>';
    } else if(u.rol==='ADMIN' && u.perms.mallaSoloCalidad===true){ // 16/12: restricción de esta persona
      extra='<div style="font-size:var(--fs-note);color:var(--c-text-muted);margin-top:2px">Malla de turnos: solo «Equipo Calidad»</div>';
    }
    var mallaSis=[u.perms.mallaEquipoSistemas===true?'es del «Equipo Sistemas»':'', u.perms.mallaAdminSistemas===true?'administra el «Equipo Sistemas»':''].filter(Boolean); // 22/12
    if(mallaSis.length) extra+='<div style="font-size:var(--fs-note);color:var(--c-text-muted);margin-top:2px">Malla de turnos: '+mallaSis.join(' y ')+'</div>';
    // Fase 83 (hallazgo real): estos 4 botones se pintaban SIEMPRE, solo
    // atenuados+"disabled" cuando faltaba el permiso -- el candado real
    // vive en el servidor (editarUsuarios/cambiarPassword/
    // suspenderUsuarios/eliminarUsuarios), asi que un boton visible que
    // solo iba a devolver 403 es puro ruido. Cada boton/item solo se
    // pinta si el actor tiene ESE permiso puntual -- eso NO cambia en la
    // Fase 137 (F07), solo se reorganiza la presentacion.
    //
    // Fase 137 (Parte B, F07): "Editar" queda visible como accion
    // principal (la mas frecuente); Contrasena/Suspender-Activar/
    // Eliminar se agrupan en un menu "kebab" (row-actions.js, patron
    // WAI-ARIA "menu button") -- MISMOS handlers, MISMAS condiciones de
    // permiso que antes, solo el contenedor cambia. Cada item lleva
    // rowActionsCerrarTodos() antes de su accion real para que el menu
    // se cierre al elegir algo (el listener de "clic afuera" de
    // row-actions.js no alcanza a un clic DENTRO del menu). "Eliminar"
    // va aparte visualmente (.danger, separador) por ser la accion mas
    // riesgosa.
    // Fase 357 (D): «Ver como este usuario», solo ADMIN completo, nunca otro ADMIN ni una cuenta suspendida.
    var canVerComo = isFullAdmin() && u.rol!=='ADMIN' && u.active && typeof verComoIniciar==='function';
    var menuId='row-actions-menu-'+u.id;
    var kebabId='row-actions-kebab-'+u.id;
    var itemsMenu=
      (canVerComo?'<button type="button" role="menuitem" class="row-actions-menu-item" tabindex="-1" data-onclick="rowActionsCerrarTodos();verComoIniciar('+u.id+')">Ver como este usuario</button>':'')+
      (canPass?'<button type="button" role="menuitem" class="row-actions-menu-item" tabindex="-1" data-onclick="rowActionsCerrarTodos();openPassModal('+u.id+')">Cambiar contraseña</button>':'')+
      (canSusp?'<button type="button" role="menuitem" class="row-actions-menu-item" tabindex="-1" data-onclick="rowActionsCerrarTodos();toggleActive('+u.id+')">'+sl+'</button>':'')+
      (canDel?'<button type="button" role="menuitem" class="row-actions-menu-item danger" tabindex="-1" data-onclick="rowActionsCerrarTodos();openDeleteModal('+u.id+')">Eliminar</button>':'');
    var kebab=itemsMenu?(
      '<button type="button" class="row-actions-kebab" id="'+kebabId+'" aria-haspopup="true" aria-expanded="false" aria-controls="'+menuId+'" aria-label="Mas acciones para '+esc(u.nombre)+'" data-onclick="rowActionsClickBoton(event,this)" data-onkeydown="rowActionsTecladoBoton(event,this)">'+
      '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="2"></circle><circle cx="12" cy="12" r="2"></circle><circle cx="12" cy="19" r="2"></circle></svg>'+
      '</button>'+
      '<div role="menu" id="'+menuId+'" class="row-actions-menu" aria-labelledby="'+kebabId+'" data-onkeydown="rowActionsTecladoMenu(event,this)">'+
      itemsMenu+
      '</div>'
    ):'';
    var botones=
      (canEdit?'<button class="btn-sm btn-edit" data-onclick="openEditModal('+u.id+')">Editar</button>':'')+
      kebab;
    // Fase 113 (tema A): "Ultimo ingreso", solo admin completo (el servidor
    // ya omite `lastLogin` para cualquier otro rol -- aqui solo se decide si
    // se pinta la celda, en sincronia con el <th> que se esconde en
    // enterAdminPanel). "Sin registro" para una cuenta que no ha iniciado
    // sesion desde que existe este registro (03/10/2026).
    var celdaUltimoIngreso = isFullAdmin()
      ? '<td style="font-size:0.78rem;color:var(--c-text-muted);white-space:nowrap">'+(u.lastLogin?esc(u.lastLogin):'Sin registro (antes del 03/10/2026)')+'</td>'
      : '';
    return '<tr>'+
      '<td><strong style="color:var(--c-primary)">'+esc(u.nombre)+'</strong>'+extra+'</td>'+
      '<td style="color:var(--c-text-muted);font-family:monospace;font-size:0.82rem">'+esc(u.user)+'</td>'+
      '<td><span class="badge badge-'+u.rol+'">'+esc(RL[u.rol]||u.rol)+'</span></td>'+
      '<td><span class="dot '+(u.active?'dot-on':'dot-off')+'"></span>'+(u.active?'Activo':'Suspendido')+'</td>'+
      '<td style="font-size:0.78rem;color:var(--c-text-muted)">'+esc(u.createdAt||'-')+'</td>'+
      celdaUltimoIngreso+
      '<td><div class="row-actions">'+(botones||'<span style="font-size:0.76rem;color:var(--c-text-muted)">Sin acciones disponibles</span>')+'</div></td></tr>';
  }).join('');
  updateStats();
}
function filterUsers(){renderUsers(document.getElementById('user-search').value);}
// Fase 234: opciones de Rol y Campaña con lo que hay en la lista; conserva la elegida.
function _usersPintarOpcionesFiltro(lista, selRol, selCamp){
  var op = usuariosOpcionesFiltro(lista, typeof CLIENTES_LIST !== 'undefined' ? CLIENTES_LIST : []);
  if(selRol){
    var r = selRol.value;
    selRol.innerHTML = '<option value="">Todos los roles</option>' + op.roles.map(function(k){ return '<option value="'+esc(k)+'">'+esc(RL[k]||k)+'</option>'; }).join('');
    selRol.value = op.roles.indexOf(r) !== -1 ? r : '';
  }
  if(selCamp){
    var c = selCamp.value;
    selCamp.innerHTML = '<option value="">Todas las campañas</option>' + op.campanas.map(function(k){ return '<option value="'+esc(k)+'">'+esc(k)+'</option>'; }).join('') +
      '<option value="'+USUARIOS_SIN_CAMPANA+'">Sin campaña ni cliente</option>';
    selCamp.value = (c === USUARIOS_SIN_CAMPANA || op.campanas.indexOf(c) !== -1) ? c : '';
  }
}

// ═══════════════════════════════════════════════════════════
// USER MODAL (create + edit unified)
// ═══════════════════════════════════════════════════════════
function openCreateModal(){
  _muVista=null; _muChoque=null; muAviso('');
  document.getElementById('modal-user-title').textContent='Crear Nuevo Usuario';
  document.getElementById('mu-mode').value='create';
  document.getElementById('mu-id').value='';
  document.getElementById('mu-nombre').value='';
  document.getElementById('mu-user').value='';
  document.getElementById('mu-pass').value='';
  document.getElementById('mu-rol').value='CALIDAD';
  document.getElementById('mu-pass-hint').style.display='none';
  document.getElementById('mu-pass-campo').style.display='';
  document.getElementById('mu-cargar-datos').checked=false;
  document.getElementById('modal-user').classList.add('show');
  onRolChange();
}

// ── Dos administradores con la misma cuenta abierta (2/1/2027, punto 55) ──
// El servidor no guarda sobre una cuenta que ya no es la que se vio (server/cuentas-version.js). _muVista es la cuenta como estaba al abrir la
// ventana: con su `version` se guarda, y contra ella se ve qué cambió la otra persona y qué había escrito esta.
var _muVista=null, _muChoque=null, _muTocada=false;
function _usersNombres(){ // los nombres de los permisos, como salen en las casillas
  var n={roles:RL};
  DASH_MODULES.forEach(function(m){n[m.key]='Módulo '+m.label;});
  ADMIN_ACTIONS.forEach(function(a){n[a.key]=a.label;});
  REGULAR_ROLES.forEach(function(r){n['role_'+r.key]=r.label;});
  CENTRO_MODULOS_PERMISO.forEach(function(m){n['cargar_'+m.id]=m.nombre;});
  (_usersPlantillas||[]).forEach(function(p){n['plantilla_'+(p.familiaId||p.id)]=usersPlantillaEtiqueta(p);});
  return n;
}
function muAviso(html){
  var el=document.getElementById('mu-aviso'); if(!el) return;
  el.innerHTML=html||''; el.hidden=!html;
  if(!html) return;
  var caja=el.closest('.modal'); if(caja) caja.scrollTop=0;
  el.focus({preventScroll:true});
}
// La lista pudo cargarse hace horas. Al abrir la ventana se pide la cuenta como está en ese momento; si había cambiado y todavía no se ha escrito nada,
// la ventana se pone al día sola. Si ya se escribió algo no se toca: el servidor avisa al guardar.
async function muPonerAlDia(id){
  var vista=_muVista, r;
  try{ r=(await apiRequest('GET','/users?id='+id)) || []; }catch(e){ return; }
  if(_muVista!==vista || _muTocada || !document.getElementById('modal-user').classList.contains('show')) return;
  if(!r.length){ muAviso('<p class="mu-aviso-titulo">'+esc(usersPonerAlDia({status:404}, id))+'</p>'); return; }
  if(r[0].version===vista.version) return;
  usersPonerAlDia({status:409, data:{actual:r[0]}}, id);
  openEditModal(id);
}
// La cuenta cambió: no se guardó nada y la ventana sigue como estaba. Se dice quién y cuándo, qué cambió y qué había escrito esta persona.
function muMostrarChoque(d, escrito, vista){
  var nombres=_usersNombres(), mio=usuariosDiferencias(vista, Object.assign({}, vista, escrito), nombres);
  if(escrito.password){ mio.notas=[['Contraseña','la que escribiste sigue en su casilla']]; mio.hay=true; }
  _muChoque={ actual:d.actual, mio:mio };
  muAviso('<p class="mu-aviso-titulo">'+esc(d.error)+'</p>'+
    usuariosDiferenciasHtml('Lo que cambió', usuariosDiferencias(vista, d.actual, nombres), ['Ahora tiene','Ya no tiene'], 'Un dato que no se ve en esta ventana, como la contraseña.', esc)+
    usuariosDiferenciasHtml('Lo que tú escribiste', mio, ['Marcaste','Quitaste'], 'Nada: la cuenta seguía como la abriste.', esc)+
    '<button type="button" class="btn-sm btn-edit" data-onclick="muCargarActual()">Cargar la versión actual</button>');
}
// La ventana pasa a la cuenta como está ahora, y lo que había escrito queda a la vista para volver a ponerlo.
function muCargarActual(){
  if(!_muChoque) return;
  var c=_muChoque, pass=document.getElementById('mu-pass').value;
  openEditModal(c.actual.id);
  _muTocada=true; // con el aviso puesto, la ventana no se vuelve a llenar sola
  document.getElementById('mu-pass').value=pass;
  muAviso('<p class="mu-aviso-titulo">Ya ves la cuenta como está ahora.</p>'+
    usuariosDiferenciasHtml('Lo que habías escrito', c.mio, ['Habías marcado','Habías quitado'], 'Nada: puedes cerrar la ventana.', esc)+
    (c.mio.hay?'<p>Si todavía hace falta, vuelve a ponerlo y guarda.</p>':''));
}
function _usersReemplazar(a){ ensurePerms(a); users=users.map(function(x){return x.id===a.id?a:x;}); }
// Respuesta a un cambio que no se guardó porque la cuenta ya no es la que se veía, o ya no existe: la lista queda con lo que hay ahora.
// Devuelve qué decir, o null si fue otro error.
function usersPonerAlDia(e, id){
  var texto=null;
  if(e.status===409 && e.data && e.data.actual){
    _usersReemplazar(e.data.actual); texto=e.message;
  } else if(e.status===404){
    users=users.filter(function(x){return x.id!==id;}); texto='Esa cuenta ya no existe: otra persona la eliminó. No se guardó nada.';
  } else return null;
  renderUsers(document.getElementById('user-search').value); renderRoles();
  if(currentRole==='AUX_ADMIN') renderAuxPerms(document.getElementById('aux-user-search').value);
  else if(currentRole) renderPermTable(currentRole,document.getElementById('perm-user-search').value);
  return texto;
}

function openEditModal(id){
  var u=users.find(function(x){return x.id===id;}); if(!u) return;
  _muVista=JSON.parse(JSON.stringify(u)); _muChoque=null; _muTocada=false; muAviso('');
  document.getElementById('modal-user-title').textContent='Editar Usuario';
  document.getElementById('mu-mode').value='edit';
  document.getElementById('mu-id').value=id;
  document.getElementById('mu-nombre').value=u.nombre;
  document.getElementById('mu-user').value=u.user;
  document.getElementById('mu-pass').value='';
  document.getElementById('mu-rol').value=u.rol;
  document.getElementById('mu-pass-hint').style.display='block';
  document.getElementById('mu-pass-campo').style.display=(isFullAdmin()||can('cambiarPassword'))?'':'none'; // 28/12: solo para quien puede cambiarla
  syncSupervisa(u.rol, u); // Fase 283
  syncClientesHint(u.rol);
  if (eligeClientes(u.rol)){ // 25/11: GERENCIA también elige clientes; 24/12: SISTEMAS
    buildClientCheckboxes(u.perms);
    document.getElementById('mu-client-perms').style.display='block';
  } else {
    document.getElementById('mu-client-perms').style.display='none';
  }
  if (u.rol==='CALIDAD' || u.rol==='REPORTES' || u.rol==='GERENCIA'){
    buildCampaignCheckboxes(u.perms);
    document.getElementById('mu-campaign-perms').style.display='block';
  } else {
    document.getElementById('mu-campaign-perms').style.display='none';
  }
  var showAsesorEdit=(u.rol==='ASESOR');
  document.getElementById('mu-asesor-note').style.display=showAsesorEdit?'block':'none';
  if(showAsesorEdit) buildAsesorCampanaSelect(u.asesorCampana);
  // Primero el candado y después la marca: si la ventana anterior era de una cuenta REPORTES, el candado desmarca la casilla y al guardar esta
  // cuenta perdía «cargar datos» sin que nadie lo notara.
  syncCargarDatosLock(u.rol);
  if(u.rol!=='REPORTES') document.getElementById('mu-cargar-datos').checked=(u.perms && u.perms.cargarDatos===true);
  buildCargarModulosCheckboxes(u.perms, u.rol);
  buildPlantillaCheckboxes(u.perms, u.rol); // Fase 237
  syncRolDescripcion(u.rol); // Fase 253
  syncMallaSolo(u.rol, u.perms); // 16/12
  syncMallaSistemas(u.rol, u.perms); // 22/12
  document.getElementById('modal-user').classList.add('show');
  muPonerAlDia(id); // 2/1/2027
}

function syncRolDescripcion(rol){ // Fase 253
  var el=document.getElementById('mu-rol-desc');
  if(el) el.textContent=(typeof ROL_DESCRIPCION!=='undefined' && ROL_DESCRIPCION[rol]) || '';
}

function onRolChange(){
  var rol=document.getElementById('mu-rol').value;
  syncRolDescripcion(rol);
  // Fase 283: "Acceso a clientes" es solo de las cuentas de cliente; el SUPERVISOR
  // tiene su lista propia ("Clientes que supervisa").
  var show=eligeClientes(rol); // 25/11: GERENCIA también; 24/12: SISTEMAS
  syncClientesHint(rol);
  document.getElementById('mu-client-perms').style.display=show?'block':'none';
  if(show) buildClientCheckboxes(null);
  syncSupervisa(rol, null);
  var showCal=(rol==='CALIDAD' || rol==='REPORTES' || rol==='GERENCIA');
  document.getElementById('mu-campaign-perms').style.display=showCal?'block':'none';
  if(showCal) buildCampaignCheckboxes(null);
  var showAsesor=(rol==='ASESOR');
  document.getElementById('mu-asesor-note').style.display=showAsesor?'block':'none';
  if(showAsesor) buildAsesorCampanaSelect(null);
  syncCargarDatosLock(rol);
  buildCargarModulosCheckboxes(null, rol);
  buildPlantillaCheckboxes(null, rol); // Fase 237
  syncMallaSolo(rol, null); // 16/12
  syncMallaSistemas(rol, null); // 22/12
}

// 16/12/2026 (pedido del usuario): «Malla de turnos: solo «Equipo Calidad»». Es una restricción de la persona, no del
// rol; solo se ofrece para ADMIN, que es quien hoy ve todas las mallas. El servidor (server/malla.js) es el candado.
function syncMallaSolo(rol, perms){
  var sec=document.getElementById('mu-malla-section'), cb=document.getElementById('mu-malla-solo-calidad');
  if(!sec || !cb) return;
  sec.style.display=(rol==='ADMIN')?'block':'none';
  cb.checked=!!(rol==='ADMIN' && perms && perms.mallaSoloCalidad===true);
}
function aplicarMallaSolo(perms, rol){
  var cb=document.getElementById('mu-malla-solo-calidad');
  if(rol==='ADMIN' && cb && cb.checked) perms.mallaSoloCalidad=true;
  else if(perms.mallaSoloCalidad!==undefined) perms.mallaSoloCalidad=false;
  return perms;
}

// 22/12/2026 (pedido del usuario): «Equipo Sistemas» de la Malla, por persona. Del equipo pueden ser SISTEMAS y ADMIN; lo
// administra una cuenta SISTEMAS marcada (el administrador completo ya puede). Con otro rol las dos quedan apagadas.
var MALLA_SISTEMAS_CASILLAS={ 'mu-malla-sis-equipo':['mallaEquipoSistemas',['SISTEMAS','ADMIN']], 'mu-malla-sis-admin':['mallaAdminSistemas',['SISTEMAS']] };
function syncMallaSistemas(rol, perms){
  var sec=document.getElementById('mu-malla-sis-section'), fila=document.getElementById('mu-malla-sis-admin-fila');
  if(!sec || !fila) return;
  sec.style.display=(rol==='SISTEMAS' || rol==='ADMIN')?'block':'none';
  fila.style.display=(rol==='SISTEMAS')?'flex':'none';
  Object.keys(MALLA_SISTEMAS_CASILLAS).forEach(function(id){
    var c=MALLA_SISTEMAS_CASILLAS[id];
    document.getElementById(id).checked=!!(c[1].indexOf(rol)!==-1 && perms && perms[c[0]]===true);
  });
}
function aplicarMallaSistemas(perms, rol){
  Object.keys(MALLA_SISTEMAS_CASILLAS).forEach(function(id){
    var c=MALLA_SISTEMAS_CASILLAS[id], cb=document.getElementById(id);
    if(c[1].indexOf(rol)!==-1 && cb && cb.checked) perms[c[0]]=true;
    else if(perms[c[0]]!==undefined) perms[c[0]]=false;
  });
  return perms;
}

// Fase 283: "Clientes que supervisa" (solo SUPERVISOR). Al abrir un supervisor que
// todavia no esta en el perfil nuevo, se marcan los clientes a los que hoy tiene
// acceso (cliente_ o campana_); al guardar, queda en el perfil nuevo. El SUPERVISOR
// no usa "Puede cargar datos operativos": carga las bases de los clientes que supervisa.
function syncSupervisa(rol, user){
  var sec=document.getElementById('mu-supervisa-perms');
  var esSup=(rol==='SUPERVISOR');
  if(sec) sec.style.display=esSup?'block':'none';
  var cd=document.getElementById('mu-cargar-datos-section');
  if(cd) cd.style.display=esSup?'none':'block'; // 24/12/2026: con '' quedaba como dice la hoja de estilos, que es «no mostrar»: no se veía en ningún rol
  if(!esSup) return;
  var marcados=user ? supervisorClientesIniciales(user.rol, user.perms, CLIENTES_LIST) : [];
  document.getElementById('mu-supervisa-grid').innerHTML=clientesAsignables(CLIENTES_LIST).map(function(c){ // Fase W1: sin internas
    return '<label class="client-perm-item"><input type="checkbox" data-supervisa="'+esc(c)+'" '+(marcados.indexOf(c)!==-1?'checked':'')+'>'+esc(c)+'</label>';
  }).join('');
}
function getSupervisaChecks(){
  var checks={};
  document.querySelectorAll('#mu-supervisa-grid input[data-supervisa]').forEach(function(inp){ checks[inp.dataset.supervisa]=inp.checked; });
  return checks;
}
// Pone supervisa_<C> (true/false) de TODOS los clientes: con eso la cuenta queda en el perfil nuevo.
function aplicarSupervisa(perms, rol){
  if(rol!=='SUPERVISOR') return perms;
  var ch=getSupervisaChecks();
  CLIENTES_LIST.forEach(function(c){ perms['supervisa_'+c]=ch[c]===true; });
  return perms;
}

// REPORTES siempre puede cargar datos (feedback Edwin 2.1): el backend lo fuerza;
// aqui se refleja marcando y bloqueando el check para que el admin lo entienda.
// 24/12/2026: al pasar de REPORTES a otro rol se desmarca. La marca la puso el formulario, no la persona: antes seguía puesta (y
// escondida), y una cuenta nueva que pasara por REPORTES en la lista de roles quedaba pudiendo cargar datos.
function syncCargarDatosLock(rol){
  var cd=document.getElementById('mu-cargar-datos');
  var note=document.getElementById('mu-cargar-datos-reportes-note');
  if(rol==='REPORTES'){ cd.checked=true; cd.disabled=true; if(note) note.style.display='block'; }
  else { if(cd.disabled) cd.checked=false; cd.disabled=false; if(note) note.style.display='none'; }
}

function buildAsesorCampanaSelect(existingCampana){
  var sel=document.getElementById('mu-asesor-campana');
  var campanas=calidadCampanasRegistro(); // Fase 262: tambien Aurora y Hospital La Maria
  sel.innerHTML=campanas.map(function(c){ return '<option value="'+c+'">'+c+'</option>'; }).join('');
  sel.value = existingCampana && campanas.indexOf(existingCampana)!==-1 ? existingCampana : campanas[0];
}

// Roles a los que se les marcan clientes («Acceso a clientes»). 24/12/2026 (pedido del usuario): también SISTEMAS, por cuenta y no por el
// rol. Antes ninguna pantalla se las ofrecía: «Dashboard Clientes» quedaba encendido y la lista, vacía. Ver un cliente no deja cargar,
// editar ni borrar: eso lo da «Puede cargar datos operativos», aparte, y lo valida el servidor.
var ROLES_ELIGEN_CLIENTES=['CLIENTES_DASH','GERENCIA','SISTEMAS'];
function eligeClientes(rol){ return ROLES_ELIGEN_CLIENTES.indexOf(rol)!==-1; }
function syncClientesHint(rol){
  var h=document.getElementById('mu-client-sis-ayuda');
  if(h) h.style.display=(rol==='SISTEMAS')?'block':'none';
}
// SISTEMAS con algún cliente marcado lleva también la tarjeta «Dashboard Clientes», que es por donde los abre.
function aplicarClientesSistemas(perms, rol){
  if(rol==='SISTEMAS' && CLIENTES_LIST.some(function(c){ return perms['cliente_'+c]===true; })) perms.ClientesDash=true;
  return perms;
}

function buildClientCheckboxes(existingPerms){
  var grid=document.getElementById('mu-client-perm-grid');
  grid.innerHTML=clientesAsignables(CLIENTES_LIST).map(function(c){ // Fase W1: sin internas
    // Fase 222: usuario nuevo o cambio de rol -> nada marcado (antes todo).
    var checked=existingPerms?existingPerms['cliente_'+c]===true:false;
    return '<label class="client-perm-item">'+
      '<input type="checkbox" data-cliente="'+c+'" '+(checked?'checked':'')+'>'+c+'</label>';
  }).join('');
}

function getClientChecks(){
  var checks={};
  var inputs=document.getElementById('mu-client-perm-grid').querySelectorAll('input[data-cliente]');
  inputs.forEach(function(inp){checks[inp.dataset.cliente]=inp.checked;});
  return checks;
}

function buildCampaignCheckboxes(existingPerms){
  var grid=document.getElementById('mu-campaign-perm-grid');
  grid.innerHTML=CAMPANAS_CALIDAD.map(function(c){
    var checked=existingPerms?existingPerms['campana_'+c]===true:false;
    return '<label class="client-perm-item">'+
      '<input type="checkbox" data-campana="'+c+'" '+(checked?'checked':'')+'>'+c+'</label>';
  }).join('');
}

function getCampaignChecks(){
  var checks={};
  var inputs=document.getElementById('mu-campaign-perm-grid').querySelectorAll('input[data-campana]');
  inputs.forEach(function(inp){checks[inp.dataset.campana]=inp.checked;});
  return checks;
}

// Fase 153 (PR 5): cargar_<modulo> por usuario, solo rol CALIDAD (apagado
// por defecto). El servidor (auth.canLoadModule) es el candado real.
function buildCargarModulosCheckboxes(existingPerms, rol){
  var sec=document.getElementById('mu-cargar-modulos-section');
  if(!sec) return;
  sec.style.display=(rol==='CALIDAD')?'block':'none';
  document.getElementById('mu-cargar-modulos-grid').innerHTML=CENTRO_MODULOS_PERMISO.map(function(m){
    var checked=!!(existingPerms && existingPerms['cargar_'+m.id]===true);
    return '<label class="client-perm-item">'+
      '<input type="checkbox" data-cargar-modulo="'+esc(m.id)+'" '+(checked?'checked':'')+'>'+esc(m.nombre)+'</label>';
  }).join('');
}

// Pone en `perms` las claves cargar_<modulo>: las marcadas si el rol es
// CALIDAD; para cualquier otro rol, todas en false.
function aplicarCargarModulos(perms, rol){
  var inputs=document.querySelectorAll('#mu-cargar-modulos-grid input[data-cargar-modulo]');
  var marcadas={};
  inputs.forEach(function(inp){ marcadas[inp.dataset.cargarModulo]=inp.checked; });
  CENTRO_MODULOS_PERMISO.forEach(function(m){
    var on = rol==='CALIDAD' && marcadas[m.id]===true;
    if(on) perms['cargar_'+m.id]=true;
    else if(perms['cargar_'+m.id]!==undefined) perms['cargar_'+m.id]=false;
  });
  return perms;
}

// Fase 237 (plan de Calidad, sec. 3): acceso por plantilla de calificación,
// solo para CALIDAD y SUPERVISOR (los que monitorean). Casillas SIN marcar
// por defecto. Sin ninguna marcada, el usuario sigue como siempre: todas las
// plantillas de sus campañas; con alguna marcada, solo esas. El servidor
// (auth.canUsePlantilla) es el candado real.
var _usersPlantillas = null;
async function _usersCargarPlantillas(){
  if(_usersPlantillas) return _usersPlantillas;
  try{ _usersPlantillas = (await apiRequest('GET','/calidad/plantillas/todas')) || []; }catch(e){ _usersPlantillas = []; }
  return _usersPlantillas;
}
function usersPlantillaEtiqueta(p){ return p.nombre && p.nombre !== p.campana ? p.campana+' — '+p.nombre : p.campana; }
async function buildPlantillaCheckboxes(existingPerms, rol){
  var sec=document.getElementById('mu-plantillas-section');
  if(!sec) return;
  var mostrar=(rol==='CALIDAD' || rol==='SUPERVISOR');
  sec.style.display=mostrar?'block':'none';
  var grid=document.getElementById('mu-plantillas-grid');
  if(!mostrar){ grid.innerHTML=''; return; }
  var lista = await _usersCargarPlantillas();
  grid.innerHTML = lista.length ? lista.map(function(p){
    // Fase 253: el permiso es por familia (sirve para todas las versiones de la plantilla).
    var fam=p.familiaId||p.id;
    var checked=!!(existingPerms && existingPerms['plantilla_'+fam]===true);
    return '<label class="client-perm-item"><input type="checkbox" data-plantilla="'+esc(fam)+'" '+(checked?'checked':'')+'>'+esc(usersPlantillaEtiqueta(p))+'</label>';
  }).join('') : '<p class="hint" style="font-size:0.78rem;color:var(--c-text-muted);margin:0">Todavía no hay plantillas de calificación.</p>';
}
// Pone en `perms` las claves plantilla_<id>: las marcadas si el rol es CALIDAD o
// SUPERVISOR; las demas (y cualquiera de otro rol) en false.
function aplicarPlantillas(perms, rol){
  var monitorea=(rol==='CALIDAD' || rol==='SUPERVISOR');
  document.querySelectorAll('#mu-plantillas-grid input[data-plantilla]').forEach(function(inp){
    var k='plantilla_'+inp.dataset.plantilla;
    if(monitorea && inp.checked) perms[k]=true;
    else if(perms[k]!==undefined) perms[k]=false;
  });
  if(!monitorea) Object.keys(perms).forEach(function(k){ if(/^plantilla_/.test(k)) perms[k]=false; });
  return perms;
}

function closeUserModal(){
  document.getElementById('modal-user').classList.remove('show');
}

async function saveUserModal(){
  var mode=document.getElementById('mu-mode').value;
  var nombre=document.getElementById('mu-nombre').value.trim();
  var user=document.getElementById('mu-user').value.trim();
  var pass=document.getElementById('mu-pass').value;
  var rol=document.getElementById('mu-rol').value;
  if(!nombre||!user){showToast('Complete nombre y usuario');return;}
  // El servidor exige usuario sin espacios/caracteres raros y contrasena de 8+.
  // Fase 280: el aviso dice exactamente que corregir (tilde, espacio, largo...).
  var problemaUsuario = usuarioProblema(user);
  if(problemaUsuario){ showToast(problemaUsuario, 'error'); return; }
  if(pass && pass.length < PASSWORD_MIN){
    showToast('La contraseña debe tener al menos '+PASSWORD_MIN+' caracteres');return;
  }
  if(pass && contrasenaMuyLarga(pass)){ showToast(contrasenaMuyLarga(pass), 'error'); return; }
  // Fase 222: el acceso se marca a mano; sin ninguno no se guarda.
  var algunoMarcado=function(checks){ return Object.keys(checks).some(function(k){ return checks[k]===true; }); };
  if(rol==='CLIENTES_DASH' && !algunoMarcado(getClientChecks())){
    showToast('Marca al menos un cliente');return;
  }
  if(rol==='SUPERVISOR' && !algunoMarcado(getSupervisaChecks())){ // Fase 283
    showToast('Marca al menos un cliente que supervisa');return;
  }
  if((rol==='CALIDAD'||rol==='REPORTES') && !algunoMarcado(getCampaignChecks())){ // 25/11: GERENCIA sin campaña obligatoria
    showToast('Marca al menos una campaña');return;
  }

  if(mode==='create'){
    if(!isFullAdmin()&&!can('crearUsuarios')){showToast('Sin permiso');return;}
    if(!pass || pass.length < PASSWORD_MIN){
      showToast('Define una contraseña de al menos '+PASSWORD_MIN+' caracteres para el nuevo usuario');return;
    }
    var clientChecks=eligeClientes(rol)?getClientChecks():null;
    var campaignChecks=(rol==='CALIDAD'||rol==='REPORTES'||rol==='GERENCIA')?getCampaignChecks():null;
    var payload={ nombre:nombre, user:user, password:pass, rol:rol,
                   perms:buildPerms(rol,clientChecks,campaignChecks) };
    if(rol!=='SUPERVISOR' && document.getElementById('mu-cargar-datos').checked) payload.perms.cargarDatos=true;
    if(rol==='SUPERVISOR') payload.perms.cargarDatos=false; // Fase 291 (#14): carga solo de los clientes que supervisa
    aplicarSupervisa(payload.perms, rol); // Fase 283
    aplicarCargarModulos(payload.perms, rol);
    aplicarPlantillas(payload.perms, rol); // Fase 237
    aplicarMallaSolo(payload.perms, rol); // 16/12
    aplicarMallaSistemas(payload.perms, rol); // 22/12
    aplicarClientesSistemas(payload.perms, rol); // 24/12
    if(rol==='ASESOR') payload.asesorCampana = document.getElementById('mu-asesor-campana').value;
    var btnC=document.querySelector('#modal-user .btn-primary');
    try{
      var nu = await withButtonLoading(btnC,'Guardando...',function(){ return apiRequest('POST','/users',payload); });
      ensurePerms(nu); users.push(nu);
      closeUserModal();
      renderUsers(document.getElementById('user-search').value); renderRoles();
      showToast('Usuario creado correctamente');
    }catch(e){ showToast(e.message, 'error'); }

  } else {
    if(!isFullAdmin()&&!can('editarUsuarios')){showToast('Sin permiso');return;}
    var id=parseInt(document.getElementById('mu-id').value);
    var u=users.find(function(x){return x.id===id;}); if(!u) return;
    var vista=(_muVista && _muVista.id===id)?_muVista:u, prevRol=u.rol;
    var newPerms = (prevRol!==rol) ? buildPerms(rol,null,null) : Object.assign({},u.perms);
    if(eligeClientes(rol)){ // 25/11
      var cc=getClientChecks();
      CLIENTES_LIST.forEach(function(c){newPerms['cliente_'+c]=cc[c]===true;});
    }
    if(rol==='CALIDAD' || rol==='REPORTES' || rol==='GERENCIA'){
      var cac=getCampaignChecks();
      CAMPANAS_CALIDAD.forEach(function(c){newPerms['campana_'+c]=cac[c]===true;});
    }
    // Fase 283: el SUPERVISOR no usa la casilla (carga por supervisa_); se conserva lo guardado.
    // Fase 291 (#14): al guardar un SUPERVISOR se apaga el permiso general (carga solo de los clientes que supervisa).
    newPerms.cargarDatos = rol==='SUPERVISOR' ? false : document.getElementById('mu-cargar-datos').checked;
    aplicarSupervisa(newPerms, rol);
    aplicarCargarModulos(newPerms, rol);
    aplicarPlantillas(newPerms, rol); // Fase 237
    aplicarMallaSolo(newPerms, rol); // 16/12
    aplicarMallaSistemas(newPerms, rol); // 22/12
    aplicarClientesSistemas(newPerms, rol); // 24/12
    payload={ nombre:nombre, user:user, rol:rol, perms:newPerms, version:vista.version }; // Fase 239: sin "var" repetido (ESLint no-redeclare)
    if(pass) payload.password=pass;
    if(rol==='ASESOR') payload.asesorCampana=document.getElementById('mu-asesor-campana').value;
    var btnE=document.querySelector('#modal-user .btn-primary');
    try{
      var updated = await withButtonLoading(btnE,'Guardando...',function(){ return apiRequest('PUT','/users/'+id,payload); });
      ensurePerms(updated);
      var idx=users.findIndex(function(x){return x.id===id;});
      if(idx!==-1) users[idx]=updated;
      closeUserModal();
      renderUsers(document.getElementById('user-search').value); renderRoles();
      showToast('Usuario actualizado');
    }catch(e){
      var dice=usersPonerAlDia(e, id); // 2/1/2027: otra persona la cambió o la eliminó
      if(!dice){ showToast(e.message, 'error'); return; }
      if(e.data && e.data.actual) muMostrarChoque(e.data, payload, vista);
      else muAviso('<p class="mu-aviso-titulo">'+esc(dice)+'</p>');
    }
  }
}

// ═══════════════════════════════════════════════════════════
// MODALS
// ═══════════════════════════════════════════════════════════
function openModal(id){document.getElementById(id).classList.add('show');}
function closeModal(id){document.getElementById(id).classList.remove('show');if(id==='modal-pass')limpiarModalPass();}
// 17/12 (auditoría): la contraseña escrita para un usuario no puede quedar puesta al abrir el cuadro para otro.
function limpiarModalPass(){
  ['pass-new','pass-confirm'].forEach(function(id){
    var inp=document.getElementById(id); inp.value='';
    if(inp.type!=='password') toggleEye(id, inp.parentNode.querySelector('.btn-eye'));
  });
}
['modal-user','modal-pass','modal-delete'].forEach(function(id){
  document.getElementById(id).addEventListener('click',function(e){if(e.target===this)closeModal(id);});
});
// Ya escribió o marcó algo en la ventana: no se vuelve a llenar sola (muPonerAlDia).
document.getElementById('modal-user').addEventListener('input',function(){ _muTocada=true; });
document.getElementById('modal-user').addEventListener('click',function(e){
  if(e.target.closest && e.target.closest('.marcar-todo')) _muTocada=true;
  if(e.target===this) closeUserModal();
});

function openPassModal(id){limpiarModalPass();document.getElementById('pass-id').value=id;openModal('modal-pass');}
function openDeleteModal(id){
  var u=users.find(function(x){return x.id===id;}); if(!u) return;
  document.getElementById('delete-id').value=id;
  document.getElementById('delete-name').textContent=u.nombre;
  openModal('modal-delete');
}

async function savePass(){
  if(!isFullAdmin()&&!can('cambiarPassword')){showToast('Sin permiso');return;}
  var id=parseInt(document.getElementById('pass-id').value);
  var np=document.getElementById('pass-new').value;
  var cp=document.getElementById('pass-confirm').value;
  if(!np){showToast('Ingresa una contraseña');return;}
  if(np.length < PASSWORD_MIN){showToast('La contraseña debe tener al menos '+PASSWORD_MIN+' caracteres');return;}
  if(contrasenaMuyLarga(np)){showToast(contrasenaMuyLarga(np), 'error');return;}
  if(np!==cp){showToast('Las contrasenas no coinciden');return;}
  var btnP=document.querySelector('#modal-pass .btn-primary');
  try{
    var r=await withButtonLoading(btnP,'Cambiando...',function(){ return apiRequest('PUT','/users/'+id+'/password',{password:np}); });
    if(r && r.cuenta) _usersReemplazar(r.cuenta); // la cuenta como quedó: este cambio es propio y no debe avisar después
    closeModal('modal-pass');
    showToast('Contraseña actualizada');
  }catch(e){ showToast(e.message, 'error'); }
}

async function toggleActive(id){
  if(!isFullAdmin()&&!can('suspenderUsuarios')){showToast('Sin permiso');return;}
  var u=users.find(function(x){return x.id===id;}); if(!u) return;
  try{
    var res = await apiRequest('PUT','/users/'+id+'/active',{version:u.version});
    u.active = res.active; u.version = res.version;
    renderUsers(document.getElementById('user-search').value); renderRoles();
    if(currentRole) renderPermTable(currentRole,document.getElementById('perm-user-search').value);
    showToast(u.active?'Usuario activado':'Usuario suspendido');
  }catch(e){ showToast(usersPonerAlDia(e, id)||e.message, 'error'); }
}

async function confirmDelete(){
  if(!isFullAdmin()&&!can('eliminarUsuarios')){showToast('Sin permiso');return;}
  var id=parseInt(document.getElementById('delete-id').value);
  var btnD=document.querySelector('#modal-delete .btn-primary'), cuenta=users.find(function(x){return x.id===id;})||{};
  try{
    await withButtonLoading(btnD,'Eliminando...',function(){ return apiRequest('DELETE','/users/'+id,{version:cuenta.version}); });
    users=users.filter(function(x){return x.id!==id;});
    closeModal('modal-delete');
    renderUsers(document.getElementById('user-search').value); renderRoles();
    showToast('Usuario eliminado');
  }catch(e){
    var dice=usersPonerAlDia(e, id);
    if(dice) closeModal('modal-delete');
    showToast(dice||e.message, 'error');
  }
}

// ═══════════════════════════════════════════════════════════
