// auditoria-admin-17dic.test.js — Auditoría del 17/12/2026 (Usuarios): el cuadro «Cambiar contraseña» abre y cierra vacío, y el
// menú de acciones de la fila se abre hacia arriba cuando no cabe debajo del botón.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const JS = path.join(__dirname, '..', '..', 'public', 'js');

test('«Cambiar contraseña»: ni al abrirlo para otro usuario ni al cerrarlo queda la clave anterior', () => {
  const texto = fs.readFileSync(path.join(JS, 'users.js'), 'utf8');
  const desde = texto.indexOf('function openModal(id)');
  const bloque = texto.slice(desde, texto.indexOf("['modal-user','modal-pass'", desde)) + texto.match(/function openPassModal\(id\)\{.*\}/)[0];
  const el = {};
  const campo = (id) => (el[id] ??= { value: '', type: 'password', classList: { add() {}, remove() {} }, parentNode: { querySelector: () => 'ojo' } });
  const ojos = [];
  const ctx = vm.createContext({ document: { getElementById: campo }, toggleEye: (id) => { ojos.push(id); campo(id).type = 'password'; } });
  vm.runInContext(bloque, ctx);

  const escribir = () => { campo('pass-new').value = campo('pass-confirm').value = 'clave-inventada-1'; };
  escribir(); campo('pass-new').type = 'text';
  ctx.openPassModal(7);
  assert.equal(campo('pass-id').value, 7);
  assert.deepEqual([campo('pass-new').value, campo('pass-confirm').value], ['', '']);
  assert.deepEqual(ojos, ['pass-new'], 'el ojo abierto vuelve a ocultar');
  escribir();
  ctx.closeModal('modal-delete');
  assert.equal(campo('pass-new').value, 'clave-inventada-1', 'cerrar otro cuadro no lo toca');
  ctx.closeModal('modal-pass');
  assert.deepEqual([campo('pass-new').value, campo('pass-confirm').value], ['', '']);
});

test('menú de la fila: debajo si cabe, arriba si no cabe, y nunca por encima de la pantalla', () => {
  const abrir = (top, alto, ventana) => {
    const clases = { add() {}, remove() {} };
    const menu = { style: {}, offsetWidth: 180, offsetHeight: alto, classList: clases };
    const boton = { getAttribute: () => 'm', setAttribute() {}, getBoundingClientRect: () => ({ top, bottom: top + 44, right: 360 }) };
    const ctx = vm.createContext({ document: { getElementById: () => menu, addEventListener() {} }, window: { innerWidth: 375, innerHeight: ventana, addEventListener() {} } });
    vm.runInContext(fs.readFileSync(path.join(JS, 'row-actions.js'), 'utf8'), ctx);
    ctx.rowActionsAbrir(boton);
    return menu.style.top;
  };
  assert.equal(abrir(100, 178, 812), '148px');
  assert.equal(abrir(675, 178, 812), '493px', 'antes quedaba en 723 y terminaba en 901, fuera de los 812');
  assert.equal(abrir(60, 178, 200), '8px');
});
