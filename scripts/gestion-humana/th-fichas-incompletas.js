// scripts/gestion-humana/th-fichas-incompletas.js — pedido del usuario (17/12/2026): en Talento humano, «Alertas › Fichas
// incompletas» revisa EXACTAMENTE lo que la ficha exige para guardar, y dice en cada empleado qué le falta.
//
// Por qué: la app tenía dos listas. La ficha se valida con `validate()` (todos sus campos), pero la alerta usaba otra
// (`CLAVE` / `CFG.clave`, 18 campos editables en «Administrativo › Ficha completa»), que no miraba cesantías, talla,
// parentesco, RH, correo, dirección, cuenta ni fin del periodo de prueba. Ahora la única regla es `validate()`: de ella
// salen la alerta, el modo «Completar» de la ficha y la pantalla «Ficha completa», que queda solo para consultar (sus
// casillas no cambiaban lo que la ficha exige). El `clave` ya guardado en la configuración no se borra: nadie lo lee.
//
// Lo aplica scripts/gestion-humana/generar-talento-humano.js. Prueba: server/tests/th-fichas-incompletas-17dic.test.js.
'use strict';

const FICHAS_INCOMPLETAS = [
  // 1) La segunda lista sale; en su lugar, lo que validate() encuentra en un empleado, en el orden de la ficha.
  ["// campos que se revisan como \"ficha incompleta\"\nconst CLAVE=['tipoContrato','fIngresoSS','fInicio','sede','cargo','nombre','tipoId','numId','fNac','genero','arl','eps','pension','ccf','celular','salario','contactoNombre','contactoTel'];",
    "// campos que se revisan como «ficha incompleta» (SinCo, 17/12/2026): los que validate() exige para guardar, sin otra lista.\n" +
    "const faltantes=e=>{const er=validate(e);return F.filter(f=>er[f[0]]).map(f=>({k:f[0],vacio:!String(e[f[0]]??'').trim(),msg:er[f[0]]}))};\n" +
    "/* vacío: el nombre del campo; lleno pero no válido: el nombre y por qué */\n" +
    "const txtFalta=x=>FK[x.k][1].trim()+(x.vacio?'':': '+x.msg);"],
  ['meses:2,clave:[...CLAVE]};', 'meses:2};'],
  // 2) La ficha abierta con «Completar».
  ["const isPend=k=>PEND&&PEND.includes(k)&&!String(EDIT[k]??'').trim();",
    "const pendDe=k=>PEND&&PEND.includes(k)?faltantes(EDIT).find(x=>x.k===k):null;\n" +
    "const isPend=k=>!!pendDe(k),pendTxt=k=>{const x=pendDe(k);return !x?'':x.vacio?'Pendiente por completar':x.msg};"],
  ["PEND=pend?CFG.clave.filter(k=>!String(EDIT[k]??'').trim()):null;", 'PEND=pend?faltantes(EDIT).map(x=>x.k):null;'],
  ['const left=PEND.filter(isPend);', 'const left=faltantes(EDIT).filter(x=>PEND.includes(x.k));'],
  ["campo(s) por completar: ${left.map(k=>`<button class=\"pchip\" onclick=\"goPend('${k}')\">${esc(FK[k][1].trim())}</button>`).join('')}</div>`;",
    "campo(s) por completar o corregir: ${left.map(x=>`<button class=\"pchip\" onclick=\"goPend('${x.k}')\">${esc(txtFalta(x))}</button>`).join('')}</div>`;"],
  ["const p=isPend(k);d.classList.toggle('pend',p);", "const p=isPend(k),antes=d.classList.contains('pend');d.classList.toggle('pend',p);"],
  ["if(p)h.textContent='Pendiente por completar';else if(h.textContent==='Pendiente por completar')h.textContent='✓ Completado'",
    "if(p)h.textContent=pendTxt(k);else if(antes)h.textContent='✓ Completado'"],
  ["if(isPend(k))hint='Pendiente por completar';", 'if(isPend(k))hint=pendTxt(k);'],
  // 3) La alerta.
  ["const incompletos=A.map(e=>({e,m:CFG.clave.filter(k=>!String(e[k]??'').trim())}))", 'const incompletos=A.map(e=>({e,m:faltantes(e)}))'],
  ['<th class="ns">Faltan</th><th class="ns">Campos pendientes</th>', '<th class="ns">Campos</th><th class="ns">Qué le falta</th>'],
  ["${m.map(k=>`<button class=\"pchip\" title=\"Abrir este campo\" onclick=\"openEmp('${e.id}',true,'${k}')\">${esc(FK[k][1].trim())}</button>`).join('')}",
    "${m.map(x=>`<button class=\"pchip\" title=\"Abrir este campo\" onclick=\"openEmp('${e.id}',true,'${x.k}')\">${esc(txtFalta(x))}</button>`).join('')}"],
  ['Todas las fichas activas tienen la información clave completa.', 'Todas las fichas activas tienen todos los campos que pide la ficha.'],
  // 4) «Administrativo › Ficha completa»: lo que exige la ficha, para consultar.
  ["  const n=CFG.clave.length;\n", "  const req=F.filter(f=>f[5]),inc=alertas().incompletos.length;\n"],
  ['Si a un empleado activo le falta alguno de los campos marcados, aparece en <b>Alertas → Fichas incompletas</b>.',
    'La ficha pide todos estos campos para guardar. Si a un empleado activo le falta alguno, o está mal, aparece en <b>Alertas → Fichas incompletas</b> con lo que le falta.'],
  ['<span class="adm-tot">${n} campos marcados</span><button class="btn sm" onclick="CFG.clave=[...CLAVE];saveCfg();vAdmin();render0()">Restablecer</button>',
    '<span class="adm-tot">${req.length} campos obligatorios</span><button class="btn sm" onclick="go(\'alertas\')">Fichas incompletas: ${inc}</button>'],
  ["const fs=F.filter(f=>f[3]===tk&&f[2]!=='calc');const on=fs.filter(f=>CFG.clave.includes(f[0])).length;", 'const fs=req.filter(f=>f[3]===tk);'],
  ["<span>${on}/${fs.length}</span><button class=\"lnk\" onclick=\"setGrupo('${tk}',${on<fs.length})\">${on<fs.length?'Marcar todos':'Desmarcar todos'}</button></div>", '<span>${fs.length}</span></div>'],
  ["${fs.map(f=>`<label class=\"chk\"><input type=\"checkbox\" ${CFG.clave.includes(f[0])?'checked':''} onchange=\"setClave('${f[0]}',this.checked)\"><span>${esc(f[1].trim())}${f[5]?' <i class=\"req\">obligatorio al guardar</i>':''}</span></label>`).join('')}",
    "${fs.map(f=>`<div class=\"chk\" style=\"cursor:default\"><span>✓ ${esc(f[1].trim())}</span></div>`).join('')}"],
  ["function setGrupo(tk,on){F.filter(f=>f[3]===tk&&f[2]!=='calc').forEach(f=>{CFG.clave=on?[...new Set([...CFG.clave,f[0]])]:CFG.clave.filter(x=>x!==f[0])});CFG.clave=F.map(f=>f[0]).filter(x=>CFG.clave.includes(x));saveCfg();vAdmin();render0()}\n", ''],
  ["function setClave(k,on){CFG.clave=on?[...new Set([...CFG.clave,k])]:CFG.clave.filter(x=>x!==k);CFG.clave=F.map(f=>f[0]).filter(x=>CFG.clave.includes(x));saveCfg();vAdmin();render0()}\n", ''],
];

module.exports = { FICHAS_INCOMPLETAS };
