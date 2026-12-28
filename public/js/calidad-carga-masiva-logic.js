// calidad-carga-masiva-logic.js — InConexion Platform.
//
// Logica PURA (sin DOM) del parseo de la hoja "Monitoreos" de la carga
// masiva de Calidad (ver calidad-carga-masiva.js para el flujo con UI).
// Doble modo como trafico-logic.js: global en el navegador y require() en
// Node para las pruebas (server/tests/calidad-carga-masiva-logic.test.js),
// que corren esta MISMA logica contra un fixture real de 3 hojas.
'use strict';

// fecha-limites-logic.js: global en el navegador, require() en Node --
// ver ese archivo para el criterio de "fecha futura".
var _cmFechaLimites = (typeof require === 'function') ? require('./fecha-limites-logic.js') : (typeof window !== 'undefined' ? window : this);
var _cmMesGlobal = (typeof require === 'function') ? require('./mes-global-logic.js') : (typeof window !== 'undefined' ? window : this);

// Fase 130 (Parte 4): la plantilla REAL que manda Edwin cada mes no es el
// archivo plano que genera descargarPlantillaMonitoreos (ASESOR, FECHA,
// ...) -- tiene estilo (filas de titulo/leyenda, encabezados agrupados por
// categoria) y usa textos mas largos/descriptivos para algunas columnas
// fijas. `labelAlt` deja aceptar esas variantes SIN que Edwin tenga que
// editar el archivo cada mes -- mismo patron que labelAlt en
// INASISTENCIA_COLUMNAS (inasistencia-logic.js).
// Fase CM2 (27/11/2026): encabezados de las plantillas nuevas de Edwin (Bivett, Sascha Fitness, Infondo, Cartera)
// y la columna «Codificación», que hasta ahora no se leía en ninguna campaña.
var CM_COLUMNAS_FIJAS = [
  { key: 'asesor', label: 'ASESOR', labelAlt: ['NOMBRE DEL ASESOR', 'NOMBRES Y APELLIDOS'] },
  { key: 'fecha', label: 'FECHA', labelAlt: ['FECHA DE MONITOREO'] },
  { key: 'canal', label: 'CANAL', labelAlt: ['CANAL AUDITADO', 'CANAL (CHAT/CORREO)', 'MEDIO DE COMUNICACION'] }, // 09/12: + «Canal auditado»
  { key: 'idLlamada', label: 'ID LLAMADA', labelAlt: ['ID / LLAMADA - WPP', 'ID/LLAMADA - WPP', 'ID / LLAMADA', 'ID CHAT', 'ENLACE CHAT O IDENTIFICADOR'] },
  { key: 'telefono', label: 'TELEFONO', labelAlt: ['# TELEFONO', 'NUMERO TELEFONO', 'NUMERO DE TELEFONO'] },
  { key: 'codificacion', label: 'CODIFICACION' },
  { key: 'evaluador', label: 'EVALUADOR' },
  { key: 'observaciones', label: 'OBSERVACIONES', labelAlt: ['OBSERVACIONES GENERALES'] },
];
// Canal del Excel → LLAMADA | WPP | CORREO (Fase CM2: «Correo» de Sascha Fitness; antes quedaba como llamada).
function cmCanal(v){
  var s = _cmNorm(v);
  if(s.indexOf('correo')!==-1 || s.indexOf('email')!==-1 || s.indexOf('e-mail')!==-1) return 'CORREO';
  if(s.indexOf('wpp')!==-1 || s.indexOf('whatsapp')!==-1 || s.indexOf('chat')!==-1) return 'WPP';
  return 'LLAMADA';
}
// 09/12/2026: aviso de las filas sin canal auditado (quedan «Sin dato»). '' si no hay.
function cmAvisoSinCanal(n){
  if(!n) return '';
  return n+(n===1?' fila sin':' filas sin')+' canal auditado (columna CANAL vacía o sin la columna): '+(n===1?'queda':'quedan')+' como «Sin dato».';
}
// 15/12/2026: la plantilla tiene ítems que el archivo no trae (Excel de una versión anterior): esos ítems quedan sin responder y la nota sale mal. '' si están todos.
function cmAvisoItemsSinColumna(items){
  if(!items.length) return '';
  return 'Atención: al archivo '+(items.length===1?'le falta la columna de 1 ítem':'le faltan las columnas de '+items.length+' ítems')+' de la plantilla ('+
    items.map(function(it){ return it.label; }).join(', ')+'). Quedan sin responder y la nota de todas las filas saldría mal. Revisa que el Excel sea el de la plantilla vigente antes de guardar.';
}
// 19/12/2026: rechazo del servidor por ítems sin calificar (filasSinCalificar): un aviso general y uno por fila, con sus ítems.
function cmAvisosSinCalificar(filas){
  if(!filas || !filas.length) return [];
  return ['No se guardó ningún monitoreo: la plantilla exige calificar todos los ítems y '+(filas.length===1?'1 fila tiene':filas.length+' filas tienen')+' ítems sin calificar. Corrige el Excel y vuelve a subirlo.']
    .concat(filas.map(function(f){
      return 'Fila '+f.fila+' ('+f.asesor+', '+f.fecha+'): sin calificar '+(f.items||[]).map(function(it){ return it.n+(it.label?'. '+it.label:''); }).join(', ')+'.';
    }));
}
// 19/12/2026 (pendiente #8): rechazo del servidor por el ID de la llamada con letras (filasIdConLetras). Sin el valor.
function cmAvisosIdConLetras(filas){
  if(!filas || !filas.length) return [];
  return ['No se guardó ningún monitoreo: el ID de la llamada no puede llevar letras y '+(filas.length===1?'1 fila lo tiene':filas.length+' filas lo tienen')+' con letras. Deja solo números (con puntos, guiones o espacios), corrige el Excel y vuelve a subirlo.']
    .concat(filas.map(function(f){ return 'Fila '+f.fila+' ('+f.asesor+', '+f.fecha+'): ID de la llamada con letras.'; }));
}
var CM_LABELS_OBLIGATORIAS = ['asesor', 'fecha'];
// Cuantas filas (desde el principio de la hoja) se revisan buscando el
// encabezado real -- suficiente para el layout real (titulo + leyenda +
// encabezado agrupado + encabezado real = 4 filas antes de los datos),
// con margen.
var CM_MAX_FILAS_BUSCAR_ENCABEZADO = 10;

// Trim + minusculas + sin tildes (NFD y quita las marcas diacriticas) --
// asi "Teléfono"/"TELÉFONO"/"telefono" son la misma columna, y los nombres
// de item en español (con o sin tilde, como los escriba quien edite la
// plantilla en Gestion de Usuarios/Calidad) matchean igual.
var CM_DIACRITICOS_RE = /[̀-ͯ]/g;
// 15/12/2026: los saltos de línea y espacios de más cuentan como un espacio («OBSERVACIONES⏎GENERALES» del Excel de Aurora no
// se reconocía y las observaciones se perdían sin aviso).
function _cmNorm(s){
  return String(s==null?'':s).replace(/\s+/g, ' ').trim().toLowerCase().normalize('NFD').replace(CM_DIACRITICOS_RE, '');
}

// Un encabezado de item en el archivo real viene como
// "⚠️ 3. Valida entidad y derechos\r\n(7%)" (criticos llevan el emoji de
// advertencia) o "1. Guion de saludo\r\n(5%)" (no criticos) -- el NUMERO
// al principio es el identificador estable del item (coincide con `n` en
// calidad-plantillas-seed.js); el texto despues del numero puede cambiar
// de redaccion sin que el emparejamiento se rompa. Devuelve el numero o
// null si el encabezado no empieza con uno (ej. las columnas fijas, o
// PUNTAJE/CLASIFICACION/OBSERVACIONES GENERALES al final de la hoja real).
function cmHeaderItemNumero(h){
  var s = String(h==null?'':h).trim();
  var m = /^[^\d]{0,4}(\d{1,2})[.)]/.exec(s);
  return m ? parseInt(m[1], 10) : null;
}

function cmColIndexMap(headerRow, items){
  var map = { fijas: {}, items: {} };
  (headerRow||[]).forEach(function(h, i){
    var n = _cmNorm(h);
    var fija = CM_COLUMNAS_FIJAS.find(function(c){
      if(_cmNorm(c.label)===n) return true;
      return (c.labelAlt||[]).some(function(alt){ return _cmNorm(alt)===n; });
    });
    if(fija && map.fijas[fija.key]===undefined){ map.fijas[fija.key] = i; return; }
    // Primero por NUMERO (robusto al emoji/salto de linea/peso -- ver
    // cmHeaderItemNumero); si el encabezado no trae numero (ej. la
    // plantilla plana que genera esta misma plataforma), cae al nombre
    // exacto del item, igual que antes de la Fase 130.
    var numero = cmHeaderItemNumero(h);
    var item = (numero!=null ? items.find(function(it){ return it.n===numero; }) : null) ||
      items.find(function(it){ return _cmNorm(it.label)===n; });
    if(item && map.items[item.n]===undefined) map.items[item.n] = i;
  });
  return map;
}

// Busca, entre las primeras `CM_MAX_FILAS_BUSCAR_ENCABEZADO` filas de la
// hoja, la primera que resuelva LAS 2 columnas obligatorias (asesor+fecha)
// -- la plantilla plana de esta plataforma la tiene en la fila 0; el
// archivo real de Edwin trae antes 3 filas de titulo/leyenda/encabezado
// agrupado por categoria (Fase 130, Parte 4). Devuelve el indice de fila
// (0 si no hay nada que detectar, ej. hoja vacia) -- nunca null, para que
// el llamador no tenga que manejar un caso aparte.
function cmDetectarFilaEncabezado(aoa, items){
  var limite = Math.min(aoa.length, CM_MAX_FILAS_BUSCAR_ENCABEZADO);
  for(var i=0;i<limite;i++){
    var map = cmColIndexMap(aoa[i], items);
    if(CM_LABELS_OBLIGATORIAS.every(function(k){ return map.fijas[k]!==undefined; })) return i;
  }
  return 0;
}

// Fase 223: fecha nativa, serial de Excel (por si cellDates fallo) o texto
// DD/MM/AAAA / AAAA-MM-DD, con o sin hora, sin pasar por UTC (H2/H3).
function cmParseFecha(v){
  return _cmMesGlobal.gdFechaTextoAIso(v);
}

function cmParseRespuesta(v){
  var s = String(v==null?'':v).trim().toUpperCase();
  if(s==='SI' || s==='SÍ' || s==='S') return 'SI';
  if(s==='NO' || s==='N') return 'NO';
  if(s==='N/A' || s==='NA') return 'N/A';
  return '';
}

// aoa: array-of-arrays de la hoja "Monitoreos" -- el encabezado real NO
// siempre es la fila 0 (Fase 130, Parte 4: el archivo real de Edwin trae
// titulo/leyenda/encabezado agrupado por categoria ANTES del encabezado
// real, ver cmDetectarFilaEncabezado). items: plantilla de calificacion de
// la campana (n, cat, label, weight, critico).
function cmParseRows(aoa, items){
  if(!aoa || !aoa.length) return { error: 'La hoja "Monitoreos" está vacía' };
  var filaEncabezado = cmDetectarFilaEncabezado(aoa, items);
  var map = cmColIndexMap(aoa[filaEncabezado], items);
  var faltantes = CM_LABELS_OBLIGATORIAS.filter(function(k){ return map.fijas[k]===undefined; });
  if(faltantes.length){
    var labels = faltantes.map(function(k){ return CM_COLUMNAS_FIJAS.find(function(c){ return c.key===k; }).label; });
    return { error: 'Faltan columnas obligatorias: '+labels.join(', ')+'. Revisa los encabezados de la hoja Monitoreos.' };
  }
  var itemsConColumna = items.filter(function(it){ return map.items[it.n]!==undefined; });
  if(itemsConColumna.length===0){
    return { error: 'No se reconoció ninguna columna de ítem de la plantilla de calificación. Los encabezados deben coincidir exactamente con los nombres de la hoja Diccionario.' };
  }

  var filas = [];
  var avisos = [];
  var sinCanal = 0; // 09/12/2026: filas sin canal auditado («Sin dato»)
  for(var i=filaEncabezado+1;i<aoa.length;i++){
    var row = aoa[i];
    if(!row || row.every(function(v){ return v===''||v==null; })) continue;
    var fila = i+1;
    // Fase 332: un nombre de asesor nunca es una fecha. Con cellDates, una celda de nombre con
    // formato de fecha llegaba como Date y se guardaba el texto "Invalid Date" (32 monitoreos de
    // ORLANT). Ahora la fila se omite con un aviso para corregir esa celda en el Excel.
    var asesorCelda = row[map.fijas.asesor];
    if(asesorCelda instanceof Date || /^\s*invalid date\s*$/i.test(String(asesorCelda == null ? '' : asesorCelda))){
      avisos.push('Fila '+fila+': el nombre del asesor viene como fecha en el Excel (revisa el formato de esa celda), se omitió.');
      continue;
    }
    var asesor = asesorCelda==null ? '' : String(asesorCelda).trim();
    var fecha = cmParseFecha(row[map.fijas.fecha]);
    if(!asesor){
      // Fase 213: la plantilla trae filas vacias con formulas (puntaje "",
      // "—", "SIN FALLOS CRITICOS"): sin asesor, sin fecha y sin ningun item
      // respondido no es un monitoreo -- se salta sin aviso.
      var algoCargado = fecha || itemsConColumna.some(function(it){ return !!cmParseRespuesta(row[map.items[it.n]]); });
      if(algoCargado) avisos.push('Fila '+fila+': ASESOR vacío, se omitió.');
      continue;
    }
    if(!fecha){ avisos.push('Fila '+fila+' ('+asesor+'): FECHA inválida, se omitió.'); continue; }
    // Fase 86 (tema 2): fecha futura -> se rechaza; fecha anterior a 2020
    // -> solo se advierte, no se omite.
    if(_cmFechaLimites.fechaLimitesEsFutura(fecha)){ avisos.push('Fila '+fila+' ('+asesor+'): FECHA '+fecha+' está en el futuro, se omitió.'); continue; }
    if(_cmFechaLimites.fechaLimitesEsSospechosaAntigua(fecha)){ avisos.push('Fila '+fila+' ('+asesor+'): FECHA '+fecha+' es anterior a 2020, revisa si está bien digitada (no se omitió).'); }

    var canal = map.fijas.canal!==undefined ? cmCanal(row[map.fijas.canal]) : 'LLAMADA';
    // 09/12/2026 (pedido de Edwin): el canal auditado sale de la columna CANAL; una fila sin él queda «Sin dato» (con aviso).
    var celdaCanal = map.fijas.canal!==undefined && row[map.fijas.canal]!=null ? String(row[map.fijas.canal]).trim() : '';
    var canalAuditado = celdaCanal ? canal : undefined;

    var answers = {};
    var respondidos = 0;
    itemsConColumna.forEach(function(it){
      var r = cmParseRespuesta(row[map.items[it.n]]);
      if(r){ answers[it.n] = r; respondidos++; }
    });
    if(respondidos===0){ avisos.push('Fila '+fila+' ('+asesor+', '+fecha+'): ningún ítem respondido (SI/NO/N-A), se omitió.'); continue; }
    if(!canalAuditado) sinCanal++;

    filas.push({
      asesor: asesor,
      fecha: fecha,
      canal: canal,
      canalAuditado: canalAuditado,
      idLlamada: map.fijas.idLlamada!==undefined ? (row[map.fijas.idLlamada]==null?'':String(row[map.fijas.idLlamada]).trim()) : '',
      telefono: map.fijas.telefono!==undefined ? (row[map.fijas.telefono]==null?'':String(row[map.fijas.telefono]).trim()) : '',
      codificacion: map.fijas.codificacion!==undefined ? (row[map.fijas.codificacion]==null?'':String(row[map.fijas.codificacion]).trim().slice(0,120)) : '',
      evaluador: map.fijas.evaluador!==undefined ? (row[map.fijas.evaluador]==null?'':String(row[map.fijas.evaluador]).trim()) : '',
      observaciones: map.fijas.observaciones!==undefined ? (row[map.fijas.observaciones]==null?'':String(row[map.fijas.observaciones]).trim()) : '',
      answers: answers,
      filaExcel: fila, // 19/12/2026: para que el servidor diga en qué fila faltan ítems por calificar
    });
  }
  if(filas.length===0) return { error: 'La hoja "Monitoreos" no tiene filas de datos válidas.' };
  var sinColumna = items.filter(function(it){ return map.items[it.n]===undefined; }); // 15/12/2026: ítems de la plantilla que el archivo no trae
  return { filas: filas, avisos: avisos, sinCanal: sinCanal, sinColumna: sinColumna }; // 09/12/2026: el aviso de las filas sin canal lo arma la pantalla
}

// 28/12/2026: lo que quedó de una carga, en una frase. Las filas omitidas dicen por qué (el detalle, fila por fila, va en los avisos).
function cmTextoResultado(r){
  var t = (r.insertadas||0)+' nueva(s), '+(r.actualizadas||0)+' actualizada(s), '+(r.omitidas||0)+' omitida(s)', de = [];
  if(r.sinPermiso) de.push(r.sinPermiso+' ya '+(r.sinPermiso===1?'guardada y calificada':'guardadas y calificadas')+' por otra persona, o que solo cambia el rol Reportes');
  if(r.sinCupo) de.push(r.sinCupo+' porque ya no te quedan ediciones este mes');
  if(de.length) t += ': '+de.join(' y ');
  if(r.sinCambios) t += '; '+r.sinCambios+(r.sinCambios===1?' ya estaba igual':' ya estaban iguales');
  return t;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    CM_COLUMNAS_FIJAS: CM_COLUMNAS_FIJAS,
    CM_LABELS_OBLIGATORIAS: CM_LABELS_OBLIGATORIAS,
    cmCanal: cmCanal, // Fase CM2
    cmAvisoSinCanal: cmAvisoSinCanal, // 09/12/2026
    cmAvisoItemsSinColumna: cmAvisoItemsSinColumna, // 15/12/2026
    cmAvisosSinCalificar: cmAvisosSinCalificar, // 19/12/2026
    cmAvisosIdConLetras: cmAvisosIdConLetras, // 19/12/2026
    cmHeaderItemNumero: cmHeaderItemNumero,
    cmColIndexMap: cmColIndexMap,
    cmDetectarFilaEncabezado: cmDetectarFilaEncabezado,
    cmParseFecha: cmParseFecha,
    cmParseRespuesta: cmParseRespuesta,
    cmParseRows: cmParseRows,
    cmTextoResultado: cmTextoResultado, // 28/12/2026
  };
}
