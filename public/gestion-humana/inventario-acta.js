// inventario-acta.js — 30/12/2026 (docs/pendientes.md, punto 68). Escrito a mano (NO lo genera el script). Lo que el navegador y el servidor comparten de un acta del Inventario, para que haya
// una sola versión: su hoja (el PDF) y qué pasa cuando queda firmada.
//   - La hoja es la del HTML de Edwin con lo que se le ha cambiado en SinCo; si en otro HTML cambia, el generador avisa (generar-inventario.js, HOJA). La dibuja el navegador, para imprimirla y firmarla
//     en papel, y el servidor cuando la persona la firma en SinCo (server/inv-firmas.js): esa lleva su firma, la fecha y la hora.
//   - Con la firma pedida, la hoja lleva un código QR: abre esa acta en SinCo, en el celular de la persona. Sin pedirla, es la de siempre.
(function (raiz) {
'use strict';
const TIPOS={
 entrega:{t:'Entrega',T:'ACTA DE ENTREGA DE ELEMENTOS TECNOLÓGICOS',sec:'ELEMENTOS ENTREGADOS',f:[['ENTREGA (TECNOLOGÍA)','tec'],['RECIBE (AGENTE)','ag']],c:'g'},
 devolucion:{t:'Devolución',T:'ACTA DE DEVOLUCIÓN DE ELEMENTOS TECNOLÓGICOS',sec:'ELEMENTOS DEVUELTOS',f:[['DEVUELVE (AGENTE)','ag'],['RECIBE (TECNOLOGÍA)','tec']],c:'s'},
 cambio:{t:'Cambio de equipo',T:'ACTA DE CAMBIO DE EQUIPO',sec:'',f:[['ENTREGA (TECNOLOGÍA)','tec'],['RECIBE (AGENTE)','ag']],c:'s'},
 reparacion:{t:'Envío a reparación',T:'ACTA DE ENVÍO DE EQUIPO A REPARACIÓN',sec:'ELEMENTOS ENVIADOS A REPARACIÓN',f:[['ENTREGA (TECNOLOGÍA)','tec'],['RECIBE (TÉCNICO / PROVEEDOR)','tecn']],c:'w'},
 retorno:{t:'Recibo de reparación',T:'ACTA DE RECIBO DE EQUIPO REPARADO',sec:'ELEMENTOS RECIBIDOS',f:[['ENTREGA (TÉCNICO / PROVEEDOR)','tecn'],['RECIBE (TECNOLOGÍA)','tec']],c:'g'},
 malo:{t:'Equipo malo',T:'ACTA DE REPORTE DE EQUIPO EN MAL ESTADO',sec:'ELEMENTOS REPORTADOS',f:[['REPORTA (TECNOLOGÍA)','tec'],['VO. BO. COORDINACIÓN','vobo']],c:'b'},
 baja:{t:'Baja de equipo',T:'ACTA DE BAJA DE EQUIPO',sec:'ELEMENTOS DADOS DE BAJA',f:[['ELABORA (TECNOLOGÍA)','tec'],['APRUEBA (ADMINISTRACIÓN)','vobo']],c:'m'}};
// El texto que acepta quien firma.
const TEXTOS={entrega:a=>`El agente ${a.nombre}, identificado con cédula ${a.cedula}, declara recibir a satisfacción los elementos relacionados en esta acta, en buen estado de funcionamiento, y se compromete a darles un uso adecuado y exclusivo para las labores asignadas por InConexion, a informar de inmediato cualquier daño, pérdida o falla, y a devolverlos al finalizar su vinculación o cuando la empresa lo requiera.`,
 devolucion:a=>`El agente ${a.nombre}, identificado con cédula ${a.cedula}, hace devolución de los elementos relacionados en esta acta. El área de Tecnología revisa su estado y deja constancia de las observaciones correspondientes.`,
 cambio:a=>`El agente ${a.nombre}, identificado con cédula ${a.cedula}, devuelve los elementos indicados y recibe a satisfacción los nuevos elementos relacionados, comprometiéndose a darles un uso adecuado y exclusivo para las labores asignadas por InConexion.`,
 reparacion:a=>`El área de Tecnología de InConexion entrega los elementos relacionados para su revisión y reparación${a.tecnico?` a ${a.tecnico}`:''}. Quien recibe se compromete a su custodia mientras permanezcan en reparación y a informar el diagnóstico y el tiempo estimado de entrega.`,
 retorno:a=>`Se reciben los elementos relacionados después de su reparación${a.tecnico?` por parte de ${a.tecnico}`:''}. El área de Tecnología verifica su funcionamiento y los deja disponibles en el inventario.`,
 malo:a=>`Se deja constancia de que los elementos relacionados se encuentran en mal estado y no pueden ser entregados a un agente hasta su revisión o reparación.`,
 baja:a=>`Se deja constancia de la baja definitiva de los elementos relacionados, que salen de uso en InConexion por las razones descritas en las observaciones.`};
const fmtDT=s=>{if(!s)return '';const m=String(s).match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/);if(!m)return s;return `${m[3]}/${m[2]}/${m[1]}`+(m[4]?` ${m[4]}:${m[5]}`:'')};

// ── «Una sola acta con todo» (29/12/2026; la ventana, en inventario-acta-unica.js) ──
const pendiente = (a) => a.tipo === 'entrega' && !a.firmada;
// Las actas de entrega que reúne: las que se anotaron al generarla, estén o no firmadas. La hoja dice lo mismo cada vez que se descarga (una que se anuló ya no existe y no sale).
const reune = (actas, u) => (u.cubre || []).map((id) => actas.find((a) => a.id === id)).filter(Boolean);
const cubiertas = (actas, u) => reune(actas, u).filter(pendiente);
// Al quedar firmada: las de `ids` que sigan pendientes quedan firmadas con el mismo archivo y conservan su número.
function cerrar(actas, u, ids) {
  const L = cubiertas(actas, u).filter((a) => ids.includes(a.id));
  L.forEach((a) => { a.firmada = { ...u.firmada, con: u.id, nota: 'Firmada con el acta N.º ' + u.numero }; });
  return L;
}
// Lo que dice un acta, siempre en el mismo orden: es lo que se firma en SinCo (de aquí sale su huella) y lo que ya no cambia en una firmada (server/inv-estado.js).
const CAMPOS = ['id', 'numero', 'tipo', 'todo', 'fecha', 'nombre', 'cedula', 'operacion', 'sede', 'entrega', 'motivo', 'obs', 'cubre', 'generadaEn'], DE_CADA_UNO = ['elem', 'codigo', 'desc', 'serial', 'eqCode', 'comp', 'dir'];
const tomar = (o, campos) => campos.map((c) => [c, o[c] === undefined ? null : o[c]]);
const dice = (a) => Object.fromEntries([...tomar(a, CAMPOS), ['items', (a.items || []).map((i) => Object.fromEntries(tomar(i, DE_CADA_UNO)))]]);
// Los elementos que la persona recibe con su firma: en un cambio, los que recibe.
const firmados = (a) => a.items.filter((i) => a.tipo !== 'cambio' || i.dir !== 'devuelve');

// ── La hoja ──
// Debajo de los elementos: las actas que reúne, con su número y su fecha. En un acta de las de siempre no hay nada de esto. Devuelve a qué altura sigue la hoja.
function lista(d, juntas, y) {
  const L = juntas.slice().sort((a, b) => String(a.numero).localeCompare(String(b.numero))); if (!L.length) return y;
  const letra = (peso, tam, ...color) => { d.setFont('helvetica', peso); d.setFontSize(tam); d.setTextColor(...color); };
  if (y > 235) { d.addPage(); y = 20; }
  letra('bold', 10, 0, 60, 80); d.text('ACTAS DE ENTREGA QUE REÚNE', 16, y + 4);
  letra('normal', 9, 40); d.text(`Con la firma de esta acta ${L.length === 1 ? 'queda firmada también esta' : 'quedan firmadas también estas'}:`, 16, y + 8.6); y += 13.2;
  L.forEach((a, n) => { if (n && n % 4 === 0) { y += 4.6; if (y > 262) { d.addPage(); y = 20; } } d.text(`${a.numero} · ${fmtDT(a.fecha)}`, 16 + (n % 4) * 46, y); });
  return y + 7;
}
// Hasta dónde puede empezar el texto que se firma. En la única, hasta donde quepa con sus firmas: así no quedan solas en otra hoja, y lo de un puesto completo sale en una. En las demás, como siempre.
const hasta = (d, a) => (a.todo ? 224 - d.splitTextToSize(TEXTOS.entrega(a), 183.9).length * 4.6 : 222);

// El código QR (qr.js) en un cuadro blanco de LADO milímetros: cada racha de cuadros negros es un solo rectángulo.
const LADO = 26;
function codigo(d, M, x, y) {
  const n = M.length + 8, u = LADO / n;
  d.setFillColor(255, 255, 255); d.rect(x, y, LADO, LADO, 'F'); d.setFillColor(0, 0, 0);
  M.forEach((fila, f) => { for (let c = 0; c < fila.length; c++) { if (!fila[c]) continue; let k = c; while (fila[k + 1]) k++; d.rect(x + (c + 4) * u, y + (f + 4) * u, (k - c + 1) * u, u, 'F'); c = k; } });
}
// Una firma hecha en SinCo. `firma`: { trazos, usuario, cuando, pidio, pidioCuando }; las fechas, ya en hora de Colombia. Quien entrega no dibuja la suya: dice quién pidió la firma y cuándo.
function enSinCo(d, firma, k, x, y, ancho) {
  const suya = k === 'ag', nota = suya ? 'Firmada en SinCo con el usuario ' + firma.usuario : 'Pidió la firma en SinCo: ' + firma.pidio;
  d.text(`Fecha: ${fmtDT(suya ? firma.cuando : firma.pidioCuando)} (hora de Colombia)`, x, y + 20.5);
  d.setFontSize(7.5); d.setFontSize(Math.min(7.5, 7.5 * ancho / d.getTextWidth(nota))); d.setTextColor(90, 100, 110); d.text(nota, x, y + 24.3);
  if (suya) trazar(d, firma.trazos, x, y, ancho);
}
// Lo que dibujó, centrado sobre la línea y sin deformarlo: cabe en 64 × 16 mm, y una firma pequeña sale del tamaño con que se vio en el celular (0,16 mm por píxel).
function trazar(d, trazos, x, y, ancho) {
  const X = trazos.flatMap((t) => t.filter((_, i) => i % 2 === 0)), Y = trazos.flatMap((t) => t.filter((_, i) => i % 2)), x0 = Math.min(...X), y0 = Math.min(...Y), w = Math.max(...X) - x0, h = Math.max(...Y) - y0;
  const e = Math.min(64 / (w || 1), 16 / (h || 1), 0.16), px = (v) => x + (ancho - w * e) / 2 + (v - x0) * e, py = (v) => y - 1.5 - (h - (v - y0)) * e;
  d.setDrawColor(15, 30, 70); d.setFillColor(15, 30, 70); d.setLineWidth(0.45); d.setLineCap('round'); d.setLineJoin('round');
  for (const t of trazos) {
    if (t.length < 4) { d.circle(px(t[0]), py(t[1]), 0.3, 'F'); continue; } // un punto
    const pasos = []; for (let i = 2; i < t.length; i += 2) pasos.push([(t[i] - t[i - 2]) * e, (t[i + 1] - t[i - 1]) * e]);
    d.lines(pasos, px(t[0]), py(t[1]), [1, 1], 'S');
  }
}
// El dibujo, como salió del HTML de Edwin. `juntas`: las actas que reúne; `qr`: el código, si la firma está pedida; `firma`: la de la persona. Devuelve el documento de jsPDF.
function dibujar(jsPDF,acta,{reune:juntas=[],qr,firma}={}){
  const T=TIPOS[acta.tipo]||TIPOS.entrega,d=new jsPDF({unit:'mm',format:'letter'}),W=215.9,M=16,der=qr?W-M-LADO-3:W-M;let y=0;const teal=[0,60,80],sky=[60,160,220],gray=[90,100,110];
  const fd=s=>{const m=String(s||'').match(/^(\d{4})-(\d{2})-(\d{2})/);return m?`${m[3]}/${m[2]}/${m[1]}`:s};
  const box=(x,yy,w,h)=>{d.setDrawColor(200,212,219);d.setLineWidth(.3);d.rect(x,yy,w,h)};
  d.setFillColor(...teal);d.rect(0,0,W,30,'F');d.setFillColor(...sky);d.rect(0,30,W,1.6,'F');
  d.setTextColor(255);d.setFont('helvetica','bold');d.setFontSize(18);d.text('InConexion',M,13);d.setFont('helvetica','normal');d.setFontSize(9);d.text('Inventario de Activos Tecnológicos · Jericó, Antioquia',M,19.5);
  d.setFont('helvetica','bold');d.setFontSize(10);d.text(acta.numero,der,12,{align:'right'});d.setFont('helvetica','normal');d.setFontSize(9);d.text('Fecha: '+fd(acta.fecha),der,18,{align:'right'});
  if(qr){codigo(d,qr,W-M-LADO,2);d.setFontSize(8);d.text('Fírmela en SinCo con este código',der,24,{align:'right'})}else if(firma)d.text('Firmada en SinCo',der,24,{align:'right'});
  y=44;d.setTextColor(...teal);d.setFont('helvetica','bold');d.setFontSize(13.5);d.text(T.T,W/2,y,{align:'center'});y+=9;
  const block=(title,kv)=>{d.setFillColor(234,245,252);d.rect(M,y,W-2*M,7,'F');d.setTextColor(...teal);d.setFont('helvetica','bold');d.setFontSize(10);d.text(title,M+3,y+4.9);y+=7;const cw=(W-2*M)/2;
    /* SinCo (30/12/2026): el dato sale completo. Si no cabe en un renglón, va en dos más pequeños en la misma fila; solo crece con tres o más. */
    const parte=t=>{d.setFont('helvetica','normal');d.setFontSize(10);const l=d.splitTextToSize(String(t||''),cw-32);if(l.length<2)return{l,s:10};d.setFontSize(8.5);return{l:d.splitTextToSize(String(t),cw-32),s:8.5}},rs=kv.map(p=>parte(p[1]));
    kv.forEach((p,i)=>{const x=M+(i%2)*cw,{l,s}=rs[i],h=Math.max(8,...rs.slice(i-i%2,i-i%2+2).map(r=>r.l.length*3.45+1.1)),c=y+h/2;box(x,y,cw,h);d.setFont('helvetica','bold');d.setFontSize(8.5);d.setTextColor(...gray);d.text(p[0].toUpperCase(),x+3,c+1.2);d.setFont('helvetica','normal');d.setFontSize(s);d.setTextColor(20);d.text(l,x+30,c+s*.13-(l.length-1)*s*.203);if(i%2||i===kv.length-1)y+=h});y+=6};
  if(acta.nombre)block('DATOS DEL AGENTE',[['Nombre',acta.nombre],['Cédula',acta.cedula],['Operación',acta.operacion],['Sede',acta.sede]]);
  if(['reparacion','retorno'].includes(acta.tipo))block('REPARACIÓN',[['Técnico',acta.tecnico],['Motivo',acta.motivo]]);
  const cols=[['#',8],['Elemento',27],['Código',20],['Descripción',62],['Serial',32],['Estado',W-2*M-149]];
  const head=()=>{d.setFillColor(...teal);d.rect(M,y,W-2*M,8,'F');d.setTextColor(255);d.setFont('helvetica','bold');d.setFontSize(9);let x=M;cols.forEach(([t,w])=>{d.text(t,x+2,y+5.4);x+=w});y+=8};
  const table=(title,items)=>{if(!items.length)return;if(y>235){d.addPage();y=20}d.setTextColor(...teal);d.setFont('helvetica','bold');d.setFontSize(10);d.text(title,M,y+4);y+=7;head();d.setFont('helvetica','normal');d.setFontSize(9);
    items.forEach((it,i)=>{const vals=[String(i+1),it.elem,it.codigo,(it.desc||'').replace(' · Pantalla: ','\nPantalla: ')+(it.comp!=='equipo'?` (equipo ${it.eqCode})`:''),it.serial||'—'];
      const lines=vals.map((v,j)=>d.splitTextToSize(String(v||''),cols[j][1]-4));const h=Math.max(8,Math.max(...lines.map(l=>l.length))*4.2+3.5);
      if(y+h>250){d.addPage();y=20;head();d.setFont('helvetica','normal');d.setFontSize(9)}
      if(i%2){d.setFillColor(247,250,251);d.rect(M,y,W-2*M,h,'F')}d.setTextColor(30);let x=M;lines.forEach((l,j)=>{d.text(l,x+2,y+5.2);x+=cols[j][1]});
      d.setDrawColor(150);d.setFontSize(8);d.rect(x+2,y+h/2-2,3.2,3.2);d.text('Bueno',x+6.5,y+h/2+.8);d.rect(x+18,y+h/2-2,3.2,3.2);d.text('Malo',x+22.5,y+h/2+.8);d.setFontSize(9);
      d.setDrawColor(220,228,233);d.line(M,y+h,W-M,y+h);y+=h});y+=6};
  if(acta.tipo==='cambio'){table('ELEMENTOS QUE DEVUELVE',acta.items.filter(i=>i.dir==='devuelve'));table('ELEMENTOS QUE RECIBE',acta.items.filter(i=>i.dir!=='devuelve'))}else table(T.sec,acta.items);
  y=lista(d,juntas,y);/* SinCo (30/12/2026): las actas que reúne */
  if(y>215){d.addPage();y=20}
  d.setTextColor(...teal);d.setFont('helvetica','bold');d.setFontSize(10);d.text('OBSERVACIONES',M,y);y+=3;
  const ob=d.splitTextToSize(acta.obs||'Sin observaciones.',W-2*M-6);const oh=Math.max(22,ob.length*4.6+8);box(M,y,W-2*M,oh);d.setFont('helvetica','normal');d.setFontSize(9.5);d.setTextColor(30);d.text(ob,M+3,y+6);y+=oh+8;
  if(y>hasta(d,acta)){d.addPage();y=20}
  d.setFontSize(9.5);d.setTextColor(40);const tl=d.splitTextToSize((TEXTOS[acta.tipo]||TEXTOS.entrega)(acta),W-2*M);d.text(tl,M,y);y+=tl.length*4.6+20;
  const sigs=T.f.slice();if(acta.nombre&&!sigs.some(s=>s[1]==='ag'))sigs.push(['ENTREGA EL EQUIPO (AGENTE)','ag']);
  const who=k=>k==='ag'?[acta.nombre,acta.cedula]:k==='tec'?[acta.entrega,'']:k==='tecn'?[acta.tecnico,'']:['',''];
  const sw=(W-2*M-20)/2,needH=Math.ceil(sigs.length/2)*34;if(y+needH>(acta.todo?278:262)){d.addPage();y=40}sigs.forEach(([t,k],i)=>{if(i===2)y+=34;const x=i%2?M+sw+20:M,[n,c]=who(k);
    d.setDrawColor(40);d.setLineWidth(.4);d.line(x,y,x+sw,y);d.setFont('helvetica','bold');d.setFontSize(9);d.setTextColor(...teal);d.text(t,x,y+5);
    d.setFont('helvetica','normal');d.setTextColor(40);d.text('Nombre: '+(n||''),x,y+10.5);d.text('C.C.: '+(c||''),x,y+15.5);if(firma)enSinCo(d,firma,k,x,y,sw);else d.text('Fecha: ____ / ____ / ________',x,y+20.5)});
  const pages=d.getNumberOfPages();for(let i=1;i<=pages;i++){d.setPage(i);d.setFontSize(7.5);d.setTextColor(140);d.text(`${acta.numero} · Generado por el Inventario de Activos Tecnológicos de InConexion el ${fmtDT(acta.generadaEn||acta.creada)}`,M,272);d.text(`Página ${i} de ${pages}`,W-M,272,{align:'right'})}
  return d}
const nombre=acta=>`${acta.numero}_${TIPOS[acta.tipo].t.replace(/\s+/g,'_')}_${(acta.nombre||acta.items[0]?.codigo||'').replace(/[^\wÁÉÍÓÚÑáéíóúñ]+/g,'_')}.pdf`;

const INV_ACTA = { TIPOS, TEXTOS, fmtDT, pendiente, reune, cubiertas, cerrar, firmados, dice, hasta, dibujar, nombre };
if (typeof module !== 'undefined' && module.exports) module.exports = INV_ACTA; else raiz.INV_ACTA = INV_ACTA;
})(typeof window !== 'undefined' ? window : globalThis);
