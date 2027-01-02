// roles-perms.js — InConexion Platform. Extraído de index.html (antes un único <script>).
// Se carga como <script src> global y en orden; todas las funciones son globales
// y se invocan desde manejadores del HTML. No cambiar el orden de carga.

// ROLES GRID
// ═══════════════════════════════════════════════════════════
// Fase 83: antes se pintaban TODOS los roles, con "Sin acceso" en los que
// un Auxiliar Admin no puede tocar (ADMIN/AUX_ADMIN siempre, el resto
// segun canAccessRole) -- mismo criterio que ya usaba la tabla de
// Usuarios (renderUsers, users.js) para FILTRAR filas enteras en vez de
// mostrarlas bloqueadas. Aqui se hace igual: solo se pintan los roles que
// el actor puede manejar. isFullAdmin() (master/ADMIN) sigue viendo todos.
function renderRoles(filter){
  filter=filter||'';
  var fl=filter.toLowerCase();
  var grid=document.getElementById('roles-grid');
  var porFiltro=ALL_ROLES.filter(function(r){return r.label.toLowerCase().includes(fl);});
  var visibleRoles=dashRolesVisibles(porFiltro, isFullAdmin(), canAccessRole);
  if(!visibleRoles.length){
    grid.innerHTML='<div class="empty-state"><div class="es-icon">&#128274;</div>'+
      '<div class="es-title">Sin roles asignados</div>'+
      '<div class="es-hint">Pide al administrador que te de acceso a los roles que necesitas gestionar.</div></div>';
    return;
  }
  grid.innerHTML=visibleRoles.map(function(r){
    var count=users.filter(function(u){return u.rol===r.key;}).length;
    if(r.key==='ADMIN') count++; // include master admin
    var isAux=r.key==='AUX_ADMIN';
    var isAdm=r.key==='ADMIN';
    return '<div class="role-card '+(isAux?'aux-card':'')+(isAdm?' admin-card':'')+'" data-onclick="openRoleDetail(\''+r.key+'\')">'+
      '<div class="role-icon">'+r.icon+'</div>'+
      '<div class="role-name">'+r.label+'</div>'+
      '<div class="role-count">'+count+' usuario'+(count!==1?'s':'')+'</div>'+
      '</div>';
  }).join('');
}
function filterRoles(){renderRoles(document.getElementById('role-search').value);}
function showRolesView(){
  document.getElementById('perms-roles-view').classList.remove('hidden');
  document.getElementById('perms-detail-view').classList.add('hidden');
}
function backToRoles(){showRolesView();currentRole=null;}

// ═══════════════════════════════════════════════════════════
// PERMISSIONS — REGULAR ROLES
// ═══════════════════════════════════════════════════════════
function openRoleDetail(roleKey){
  if(!isFullAdmin()&&!can('gestionPermisos')){showToast('Sin permiso para gestionar permisos');return;}
  currentRole=roleKey;
  var role=ALL_ROLES.find(function(r){return r.key===roleKey;});
  var isAux=roleKey==='AUX_ADMIN';
  document.getElementById('perms-roles-view').classList.add('hidden');
  document.getElementById('perms-detail-view').classList.remove('hidden');
  // 2/1/2027: el ícono viene escrito como código HTML (constants.js) y con textContent se veía el código. El lector de pantalla dice solo el nombre del rol.
  document.getElementById('detail-title').innerHTML='<span aria-hidden="true">'+role.icon+'</span> '+esc(role.label);
  document.getElementById('regular-perm-card').classList.toggle('hidden',isAux);
  document.getElementById('aux-perm-card').classList.toggle('hidden',!isAux);
  if(isAux){
    document.getElementById('detail-subtitle').textContent='Configura las acciones y los roles que puede manejar cada Auxiliar Admin.';
    renderAuxPerms('');
  } else {
    document.getElementById('detail-subtitle').textContent='Activa o desactiva el acceso a cada módulo del dashboard.'+
      (roleKey==='SISTEMAS'?' «Dashboard Clientes» abre la lista; en ella salen los clientes que marques en las columnas de la derecha, de cada persona.':'');
    document.getElementById('detail-table-title').textContent='Usuarios con rol '+role.label;
    document.getElementById('perm-user-search').value='';
    document.getElementById('perm-user-search').oninput=filterPermUsers;
    renderPermTable(roleKey,'');
  }
}
function filterPermUsers(){renderPermTable(currentRole,document.getElementById('perm-user-search').value);}

// Roles con una columna por cliente en esta tabla. 24/12/2026: también SISTEMAS; sin ellas, «Dashboard Clientes» abría una lista vacía.
function permsConClientes(roleKey){ return roleKey==='CLIENTES_DASH' || roleKey==='SISTEMAS'; }
function allDashPermsOn(u){
  var ok=DASH_MODULES.every(function(m){return u.perms[m.key]===true;});
  if(!ok||!permsConClientes(u.rol)) return ok;
  return clientesAsignables(CLIENTES_LIST).every(function(c){return u.perms['cliente_'+c]===true;}); // Fase W1
}

function renderPermTable(roleKey,filter){
  filter=filter||'';
  var fl=filter.toLowerCase();
  var ru=users.filter(function(u){
    return u.rol===roleKey&&(u.nombre.toLowerCase().includes(fl)||u.user.toLowerCase().includes(fl));
  });
  var noRes=document.getElementById('perm-no-results');
  var thead=document.getElementById('perm-thead');
  var tbody=document.getElementById('perm-tbody');
  var cols=DASH_MODULES.map(function(m){return {key:m.key,label:m.label};});
  if(permsConClientes(roleKey)) clientesAsignables(CLIENTES_LIST).forEach(function(c){cols.push({key:'cliente_'+c,label:c});}); // Fase W1
  thead.innerHTML='<th class="col-user">Usuario</th><th class="col-all">Acceso total</th>'+
    cols.map(function(c){return '<th>'+c.label+'</th>';}).join('');
  if(!ru.length){tbody.innerHTML='';noRes.classList.remove('hidden');return;}
  noRes.classList.add('hidden');
  tbody.innerHTML=ru.map(function(u){
    var allOn=allDashPermsOn(u);
    return '<tr id="prow-'+u.id+'">'+
      '<td class="col-user"><span class="u-name">'+esc(u.nombre)+'</span><span class="u-login">@'+esc(u.user)+'</span>'+
      '<span class="u-status"><span class="dot '+(u.active?'dot-on':'dot-off')+'"></span>'+(u.active?'Activo':'Suspendido')+'</span></td>'+
      '<td class="col-all"><label class="master-toggle"><input type="checkbox" '+(allOn?'checked':'')+
      ' data-uid="'+u.id+'" data-role="'+roleKey+'" data-onchange="toggleAllPerms(this)">'+
      '<span class="mt-track"></span><span class="mt-thumb"></span></label></td>'+
      cols.map(function(c){
        return '<td><label class="mini-toggle"><input type="checkbox" data-uid="'+u.id+
          '" data-key="'+c.key+'" data-role="'+roleKey+'" '+(u.perms[c.key]===true?'checked':'')+
          ' data-onchange="togglePerm(this)"><span class="mt-track"></span><span class="mt-thumb"></span></label></td>';
      }).join('')+'</tr>';
  }).join('');
}

// Cada interruptor guarda al instante, y cada guardado cambia la versión de la cuenta (2/1/2027, punto 55): los de una misma cuenta van en fila,
// para que el segundo clic no choque con el primero. Si otra persona la cambió, no se guarda ninguno de los que faltaban y la tabla muestra lo actual.
var _permsFila=new WeakMap(); // cuenta -> { turno, faltan: [nombres] }; con la cuenta como llave, al volver a cargar la lista empieza otra
function persistPerms(u, label, action){
  var fila=_permsFila.get(u);
  if(!fila){ fila={ turno:Promise.resolve(), faltan:[] }; _permsFila.set(u, fila); }
  fila.faltan.push(label);
  fila.turno=fila.turno.then(async function(){
    if(!fila.faltan.length) return; // ya se avisó que este no se guardó
    try{
      var r=await apiRequest('PUT','/users/'+u.id+'/perms',{perms:u.perms, version:u.version});
      u.version=r.version; fila.faltan.shift();
      showToast(action+': '+label+' - '+u.nombre);
    }catch(e){
      var faltan=fila.faltan, dice=usersPonerAlDia(e, u.id); fila.faltan=[];
      showToast(dice?dice+' Quedó sin hacer: '+faltan.join(', ')+'.':e.message, 'error');
    }
  });
  return fila.turno;
}

function togglePerm(el){
  var uid=parseInt(el.dataset.uid), key=el.dataset.key, roleKey=el.dataset.role;
  var u=users.find(function(x){return x.id===uid;}); if(!u) return;
  u.perms[key]=el.checked;
  var master=document.querySelector('#prow-'+uid+' .master-toggle input');
  if(master) master.checked=allDashPermsOn(u);
  var label=key.replace('cliente_','');
  persistPerms(u, label, el.checked?'Activado':'Desactivado');
}

function toggleAllPerms(el){
  var uid=parseInt(el.dataset.uid), val=el.checked, roleKey=el.dataset.role;
  var u=users.find(function(x){return x.id===uid;}); if(!u) return;
  var cols=DASH_MODULES.map(function(m){return m.key;});
  if(permsConClientes(roleKey)) clientesAsignables(CLIENTES_LIST).forEach(function(c){cols.push('cliente_'+c);}); // Fase W1
  cols.forEach(function(k){u.perms[k]=val;});
  document.querySelectorAll('#prow-'+uid+' .mini-toggle input').forEach(function(cb){cb.checked=val;});
  persistPerms(u, 'acceso total', val?'Todos activados':'Todos desactivados');
}

// ═══════════════════════════════════════════════════════════
// AUX ADMIN PERMISSIONS — completely rewritten, clean
// ═══════════════════════════════════════════════════════════
function filterAuxUsers(){renderAuxPerms(document.getElementById('aux-user-search').value);}

function renderAuxPerms(filter){
  filter=filter||'';
  var fl=filter.toLowerCase();
  var auxUsers=users.filter(function(u){
    return u.rol==='AUX_ADMIN'&&(u.nombre.toLowerCase().includes(fl)||u.user.toLowerCase().includes(fl));
  });
  var container=document.getElementById('aux-users-container');
  document.getElementById('aux-user-title').textContent='Usuarios Auxiliar Admin';
  if(!auxUsers.length){container.innerHTML='<div class="no-results">No hay usuarios con este rol.</div>';return;}

  var html='';
  for(var i=0;i<auxUsers.length;i++){
    var u=auxUsers[i];
    html+='<div style="border-top:1px solid var(--c-border-soft2);padding:22px 24px">';
    html+='<div style="display:flex;align-items:center;gap:10px;margin-bottom:18px">';
    html+='<strong style="color:var(--c-primary);font-size:0.95rem">'+esc(u.nombre)+'</strong>';
    html+='<span style="font-size:0.76rem;color:var(--c-text-muted)">@'+esc(u.user)+'</span>';
    html+='<span class="dot '+(u.active?'dot-on':'dot-off')+'"></span>';
    html+='<span style="font-size:0.76rem;color:var(--c-text-muted)">'+(u.active?'Activo':'Suspendido')+'</span>';
    html+='</div>';

    // Actions section
    html+='<div class="aux-section-title">Acciones permitidas en el panel</div>';
    html+='<div class="aux-grid" style="margin-bottom:22px">';
    for(var j=0;j<ADMIN_ACTIONS.length;j++){
      var a=ADMIN_ACTIONS[j];
      var checked=(u.perms[a.key]===true)?'checked':'';
      html+='<div class="aux-item"><span>'+a.label+'</span>';
      html+='<label class="mini-toggle">';
      html+='<input type="checkbox" '+checked+' data-uid="'+u.id+'" data-key="'+a.key+'" data-onchange="setAuxPerm(+this.dataset.uid,this.dataset.key,this.checked)">';
      html+='<span class="mt-track"></span><span class="mt-thumb"></span></label></div>';
    }
    html+='</div>';

    // Roles section
    html+='<div class="aux-section-title">Roles a los que puede intervenir</div>';
    html+='<div class="aux-grid">';
    for(var k=0;k<REGULAR_ROLES.length;k++){
      var r=REGULAR_ROLES[k];
      var rchecked=(u.perms['role_'+r.key]===true)?'checked':'';
      html+='<div class="aux-item role-item"><span>'+r.icon+' '+r.label+'</span>';
      html+='<label class="mini-toggle">';
      html+='<input type="checkbox" '+rchecked+' data-uid="'+u.id+'" data-key="role_'+r.key+'" data-onchange="setAuxPerm(+this.dataset.uid,this.dataset.key,this.checked)">';
      html+='<span class="mt-track"></span><span class="mt-thumb"></span></label></div>';
    }
    html+='</div></div>';
  }
  container.innerHTML=html;
}

// Single clean function with explicit parameters — no event object ambiguity
function setAuxPerm(uid, key, val){
  var u=users.find(function(x){return x.id===uid;}); if(!u) return;
  u.perms[key]=val;
  var isRole=key.indexOf('role_')===0;
  var label=isRole?'Acceso a rol '+(RL[key.replace('role_','')]||key):'';
  if(!isRole){for(var i=0;i<ADMIN_ACTIONS.length;i++){if(ADMIN_ACTIONS[i].key===key){label=ADMIN_ACTIONS[i].label;break;}}}
  persistPerms(u, label, val?'Activado':'Desactivado');
}

// ═══════════════════════════════════════════════════════════
