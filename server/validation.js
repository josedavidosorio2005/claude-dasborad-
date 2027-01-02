// validation.js — Esquemas de validacion de entrada (zod) para cada endpoint.
//
// Regla: nada llega a la base de datos sin pasar por aqui. Si algo no cumple
// (tipo, longitud, formato, rol desconocido, etc.) respondemos 400 con un
// mensaje claro y NO ejecutamos la operacion.
const { z } = require('zod');
const { fechaLimitesEsFutura, fechaLimitesFinDeMesActual } = require('./fecha-limites');

// Fase 86 (tema 2, hallazgo real Fase 85: una fila suelta con fecha
// 2030-06 en la base local corria la ventana por defecto de Trafico/
// Agendas a un mes casi vacio): defensa en el servidor (nunca solo en el
// navegador) contra fechas futuras en CUALQUIER carga por Excel -- nunca
// "posterior a hoy", porque WhatsApp trae periodos cuya FECHA FIN puede
// ser legitimamente el fin del mes en curso.
function mensajeFechaFutura(fechaISO) {
  return `La fecha ${fechaISO} esta en el futuro (posterior al ${fechaLimitesFinDeMesActual()}, fin del mes en curso)`;
}

// zod v4 elimino required_error/invalid_type_error/errorMap (construccion por
// objeto) en favor de un unico parametro `error`. Este helper reproduce el
// mismo comportamiento de zod v3: `required` cuando el campo vino ausente
// (undefined), `invalidType` cuando vino con otro tipo -- si no se pasa
// `invalidType`, se deja el mensaje generico de zod (igual que antes, cuando
// solo se pasaba required_error).
function reqStr(required, invalidType) {
  return {
    error: (iss) => (iss.input === undefined ? required : invalidType),
  };
}

// Roles validos: deben coincidir con ALL_ROLES en public/index.html
const ROLES = [
  'ADMIN',
  'CALIDAD',
  'INVENTARIO',
  'GERENCIA',
  'GESTION_HUMANA',
  'SISTEMAS', // Fase 357 (pedido de Edwin, 17/11): por ahora sin módulos; luego el inventario de sistemas
  'CLIENTES_DASH',
  'REPORTES',
  'ASESOR',
  'SUPERVISOR',
  'AUX_ADMIN',
];

// Politica minima de contrasena: longitud. (No forzamos clases de caracteres
// para no bloquear frases-contrasena largas, que son mas seguras.)
const PASSWORD_MIN = 8;
// 72 (antes 128, 05/12/2026): bcrypt solo usa los primeros 72 bytes, asi que
// una contrasena mas larga se rechaza en vez de cortarse sin avisar.
const PASSWORD_MAX = 72;

const passwordSchema = z
  .string(reqStr('La contraseña es obligatoria', 'La contraseña debe ser texto'))
  .min(PASSWORD_MIN, `La contraseña debe tener al menos ${PASSWORD_MIN} caracteres`)
  .max(PASSWORD_MAX, `La contraseña no puede superar ${PASSWORD_MAX} caracteres`)
  // Con tildes, ñ o emojis, 72 caracteres pueden ser mas de 72 bytes.
  .refine((s) => Buffer.byteLength(s, 'utf8') <= PASSWORD_MAX, {
    message: `La contraseña es demasiado larga: máximo ${PASSWORD_MAX} bytes (las letras con tilde, la ñ y los emojis cuentan como 2 o más)`,
  });

const userSchema = z
  .string(reqStr('El usuario es obligatorio', 'El usuario debe ser texto'))
  .trim()
  .min(3, 'El usuario debe tener al menos 3 caracteres')
  .max(32, 'El usuario no puede superar 32 caracteres')
  .regex(
    /^[a-zA-Z0-9._-]+$/,
    'El usuario solo puede tener letras sin tilde ni ñ, numeros, punto, guion y guion bajo (sin espacios)'
  );

const nombreSchema = z
  .string(reqStr('El nombre es obligatorio', 'El nombre debe ser texto'))
  .trim()
  .min(1, 'El nombre es obligatorio')
  .max(120, 'El nombre no puede superar 120 caracteres');

const rolSchema = z.enum(ROLES, {
  error: `Rol invalido. Debe ser uno de: ${ROLES.join(', ')}`,
});

const asesorCampanaSchema = z
  .string()
  .trim()
  .max(120, 'asesorCampana no puede superar 120 caracteres')
  .nullish();

// perms: objeto plano de claves conocidas/dinamicas -> booleano.
// Las claves dinamicas (role_*, cliente_*, campana_*) las genera el frontend a
// partir de nombres de cliente/campana, que pueden tener espacios y signos
// (ej. "campana_CLINICA AURORA", "cliente_HOSPITAL LA MARIA").
const permsSchema = z
  .record(
    z
      .string()
      .min(1)
      .max(80)
      .regex(/^[a-zA-Z0-9_ .\-/]+$/, 'Clave de permiso invalida'),
    z.boolean({ error: 'Los permisos deben ser true/false' })
  )
  .refine((obj) => Object.keys(obj).length <= 200, {
    message: 'Demasiadas claves de permisos',
  });

const idParamSchema = z.object({
  id: z.coerce
    .number({ error: 'id invalido' })
    .int('id invalido')
    .positive('id invalido'),
});

// ── Esquemas por endpoint ───────────────────────────────────

const loginBody = z.object({
  user: z.string(reqStr('Usuario y contrasena requeridos')).min(1, 'Usuario y contrasena requeridos'),
  password: z.string(reqStr('Usuario y contrasena requeridos')).min(1, 'Usuario y contrasena requeridos'),
});

const createUserBody = z.object({
  nombre: nombreSchema,
  user: userSchema,
  password: passwordSchema,
  rol: rolSchema,
  perms: permsSchema.optional().default({}),
  asesorCampana: asesorCampanaSchema,
});

// 2/1/2027 (punto 55): la versión de la cuenta que vio quien la cambia (cuentas-version.js). Aquí es opcional para que el permiso se revise antes;
// sin ella, routes/usuarios.js no guarda.
const versionCuentaSchema = z.string().max(80).optional();
const versionCuentaBody = z.object({ version: versionCuentaSchema }).default({});

const updateUserBody = z
  .object({
    version: versionCuentaSchema,
    nombre: nombreSchema.optional(),
    user: userSchema.optional(),
    rol: rolSchema.optional(),
    password: passwordSchema.optional(),
    perms: permsSchema.optional(),
    asesorCampana: asesorCampanaSchema,
  })
  .refine((b) => Object.keys(b).some((k) => k !== 'version'), { message: 'Nada que actualizar' });

const changePasswordBody = z.object({
  password: passwordSchema,
});

// Fase 113 (tema B): "Cambiar mi contrasena" -- mismas reglas de largo que
// ya usa el reseteo de admin (passwordSchema); la regla extra de "no igual
// al nombre de usuario" se aplica en el handler (routes/auth.js), porque
// necesita el usuario de la sesion, no solo el body.
const changeOwnPasswordBody = z.object({
  currentPassword: z.string(reqStr('La contraseña actual es obligatoria')).min(1, 'La contraseña actual es obligatoria'),
  newPassword: passwordSchema,
});

const updatePermsBody = z.object({
  version: versionCuentaSchema,
  perms: permsSchema,
});

// ── Modulo de Calidad ───────────────────────────────────────

// Nombre de campana: letras/numeros/espacios y algunos signos, 1..120.
// (Las campanas no son un enum fijo: se pueden agregar. El servidor igual
// valida contra la lista de plantillas existentes en el handler.)
const campanaSchema = z
  .string(reqStr('La campana es obligatoria'))
  .trim()
  .min(1, 'La campana es obligatoria')
  .max(120, 'Nombre de campana demasiado largo')
  .regex(/^[A-Za-z0-9ÁÉÍÓÚÑáéíóúñ .\-/]+$/, 'Nombre de campana con caracteres no permitidos');

// Fase 102 (bug real, hallazgo de la auditoria): el regex solo exigia el
// FORMATO AAAA-MM-DD, nunca que la fecha existiera en el calendario -- un
// "2026-02-30" o "2026-13-01" pasaba la validacion y quedaba guardado tal
// cual (ej. mes calculado por texto a partir de una fecha que nunca
// existio). El refine recalcula la fecha con Date.UTC y exige que
// year/month/day se lean exactamente igual de vuelta -- JS normaliza
// desbordes (30 de febrero -> 2 de marzo) en vez de fallar, asi que
// comparar round-trip es la unica forma de atraparlo.
const fechaSchema = z
  .string(reqStr('La fecha es obligatoria'))
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'La fecha debe tener formato AAAA-MM-DD')
  .refine((s) => {
    const [y, m, d] = s.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
  }, 'La fecha no existe en el calendario');

// Fase 177 (auditoria): el mes tiene que existir (01-12); antes pasaba
// '2026-13' o '2026-00'. Mismo patron que el Centro de cargas.
const MES_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const mesSchema = z
  .string()
  .regex(MES_RE, 'El mes debe tener formato AAAA-MM');
// Fase 203: `meses` (opcional) = los meses de MESES, 'AAAA-MM' separados por
// coma (hasta 24): solo esos meses, aunque el Desde/Hasta cubra otros.
const mesesListaSchema = z.string().trim().regex(/^\d{4}-(0[1-9]|1[0-2])(,\d{4}-(0[1-9]|1[0-2])){0,23}$/, 'meses invalidos (AAAA-MM separados por coma)');

// Fase 126 (pedido de Edwin: quitar los meses de prueba, dejar solo
// ago-sep/2026 real): borrado de produccion por base + rango de meses.
// `base` es un enum FIJO (nunca texto libre -- ver admin-borrado-rango.js,
// TABLAS, para por que eso evita inyeccion SQL). `campana` es SIEMPRE
// 'ORLANT' por ahora -- candado explicito para que este camino nunca
// pueda tocar Aurora/HLM/otro cliente, aunque alguien lo intente a mano
// contra la API. `filasEsperadas` es obligatorio: el servidor aborta sin
// borrar nada si el conteo real no coincide (ver routes/admin.js).
// `confirmar` por defecto false -- sin eso, la peticion es un dry-run
// (cuenta, no borra).
const borradoRangoBody = z
  .object({
    base: z.enum([
      'agendas', 'tipificacion_llamadas', 'tipificacion_whatsapp',
      'trafico_llamadas', 'trafico_whatsapp', 'inasistencia',
      'efectividad_agendamiento', 'efectividad_citas', 'salida',
      // Fase 128 (Parte 3, pedido explicito de Edwin confirmado en la
      // reunion de validacion de hoy: los 37 monitoreos de Calidad de
      // ORLANT en produccion son de prueba, entrega los datos reales
      // mañana): mismo candado de siempre (solo ORLANT, dry-run +
      // filasEsperadas obligatorio) -- `cronograma_metas` (metas/
      // cumplimiento) NO se toca por este camino, es una tabla
      // independiente sin fila por monitoreo (ver admin-borrado-rango.js).
      'monitoreos',
    ], { error: 'base invalida' }),
    campana: z.literal('ORLANT', { error: 'Este borrado solo esta habilitado para ORLANT' }),
    mesDesde: mesSchema,
    mesHasta: mesSchema,
    filasEsperadas: z.number().int().min(0),
    confirmar: z.boolean().optional().default(false),
  })
  .refine((b) => b.mesDesde <= b.mesHasta, { message: 'mesDesde debe ser <= mesHasta', path: ['mesDesde'] });

// Fase 322: OP1..OP3 = opciones de descuento parcial (motor descuento); el servidor
// revisa que el item tenga esa opcion (camposLib.respuestasInvalidas).
const respuestaSchema = z.enum(['SI', 'NO', 'N/A', '', 'OP1', 'OP2', 'OP3']);

// answers: { "1": "SI", "2": "NO", ... } — claves numericas, valores acotados.
const answersSchema = z
  .record(
    z.string().regex(/^\d{1,3}$/, 'Clave de item invalida'),
    respuestaSchema
  )
  .refine((o) => Object.keys(o).length >= 1 && Object.keys(o).length <= 100, {
    message: 'Cantidad de respuestas fuera de rango',
  });

const textoCortoOpt = z.string().trim().max(200).optional().default('');
// Fase 130 (hallazgo real): el archivo real de Calidad de Edwin trae notas
// de evaluador en prosa -- 4 de 95 filas reales superaron el limite viejo de
// 200 caracteres (maximo real: 235). Mismo limite ya usado para el campo
// "observaciones" de Inventario (inventarioItemBody, mas abajo) -- no un
// numero inventado para esta fase.
// Fase 352 (reunion con Edwin del 13/11): retroalimentacion larga en Calidad. Observaciones,
// Estrategia, Motivo de afectacion y Causa: hasta 2000 caracteres (antes 500 / 200 / 300 / 300).
// La base ya guarda TEXT sin limite: no hay migracion ni se toca nada guardado.
const TEXTO_LARGO_CALIDAD_MAX = require('./calidad-campos').TEXTO_LARGO_CALIDAD_MAX;
const textoObservacionesOpt = z.string().trim().max(TEXTO_LARGO_CALIDAD_MAX).optional().default('');

const extrasMonitoreoSchema = z
  .record(z.string().max(40), z.union([z.string().max(TEXTO_LARGO_CALIDAD_MAX), z.null()])) // Fase 352: el tope de cada campo lo pone calidad-campos.js
  .refine((o) => Object.keys(o).length <= 20, { message: 'Demasiados campos extra' })
  .optional();

// El puntaje/clasificacion/fallos NO se aceptan del cliente: los calcula el servidor.
const createMonitoreoBody = z.object({
  campana: campanaSchema,
  asesor: z.string(reqStr('El asesor es obligatorio')).trim().min(1).max(120),
  // Fase 95 (tema A): id del usuario ASESOR elegido en el desplegable, para
  // que /monitoreos/mios pueda identificarlo sin depender solo del nombre
  // (texto libre, colisiona con nombres duplicados). El servidor lo valida
  // contra la campana/nombre antes de guardarlo -- ver routes/calidad.js.
  asesorUserId: z.coerce.number().int().positive().optional(),
  // Fase 95 (tema A): el servidor ignora esta fecha salvo que el actor sea
  // administrador completo (correcciones) -- ver routes/calidad.js. Sigue
  // siendo obligatoria en el body porque el formulario la sigue mostrando
  // (bloqueada, con hoy ya puesto) y la carga masiva reusa este schema.
  fecha: fechaSchema,
  canal: z.enum(['LLAMADA', 'WPP', 'CORREO']).default('LLAMADA'), // Fase CM2: + CORREO (Sascha Fitness)
  // 09/12/2026 (pedido de Edwin): «Canal auditado» (Llamada, WhatsApp o Correo) en todas las plantillas. Opcional desde el
  // 11/12/2026 (pedido de Calidad): sin él, «Sin dato», como los monitoreos viejos.
  canalAuditado: z.enum(['LLAMADA', 'WPP', 'CORREO']).optional(),
  idLlamada: textoCortoOpt,
  telefono: textoCortoOpt,
  codificacion: textoCortoOpt,
  // Fase 95 (tema A): el servidor ignora este campo al crear (usa el nombre
  // de la sesion) -- sigue en el schema porque la carga masiva historica
  // (POST /monitoreos/bulk) SI necesita el evaluador real de cada fila.
  evaluador: z.string().trim().max(120).optional().default(''),
  observaciones: textoObservacionesOpt,
  answers: answersSchema,
  // Fase 237: plantilla elegida (si la campaña tiene varias); sin ella, la principal.
  plantillaId: z.coerce.number().int().positive().optional(),
  // Fase 252: campos extra de la plantilla (placa, tipo de llamada, ID de
  // agente). La lista cerrada y los limites los aplica calidad-campos.js.
  extras: extrasMonitoreoSchema,
  // Fase 331: CONN_ID de la llamada de "Calidad de encuestas" (monitoreo originado
  // en una encuesta mal calificada). Sin el, es un monitoreo de siempre.
  encuestaConnId: z.string().trim().min(1).max(100).optional(),
});

// Carga masiva de monitoreos (Excel de 3 hojas: Monitoreos + Diccionario +
// Resumen por Asesor de apoyo — solo "Monitoreos" se parsea). Cada fila es
// el mismo shape que createMonitoreoBody sin "campana" (va una sola vez a
// nivel de carga, no por fila).
const monitoreoBulkFila = createMonitoreoBody.omit({ campana: true, encuestaConnId: true }) // Fase 331: la carga masiva no viene de encuestas
  // 19/12/2026: la fila del Excel (la pone el navegador), para que el rechazo por ítems sin calificar diga cuál es.
  .extend({ filaExcel: z.number().int().positive().max(1000000).optional() });
const monitoreoBulkBody = z.object({
  campana: campanaSchema,
  archivoNombre: z.string().trim().max(300).optional().default(''),
  plantillaId: z.coerce.number().int().positive().optional(), // Fase CM1: sin ella, la principal de la campaña
  filas: z
    .array(monitoreoBulkFila)
    .min(1, 'El archivo no tiene filas validas')
    .max(2000, 'Demasiadas filas en un solo archivo (maximo 2000)')
    .superRefine((filas, ctx) => {
      filas.forEach((fila, i) => {
        if (fechaLimitesEsFutura(fila.fecha)) {
          ctx.addIssue({ code: 'custom', message: mensajeFechaFutura(fila.fecha), path: [i, 'fecha'] });
        }
      });
    }),
});

// Fase 353: enlazar monitoreos a su usuario ASESOR. El texto del asesor va tal cual esta
// guardado (sin recortar), porque se busca con igualdad exacta.
const textoAsesorGuardado = z.string(reqStr('El asesor es obligatorio')).min(1).max(200).refine((v) => v.trim().length > 0, 'El asesor es obligatorio');
const revisarNombresBody = z.strictObject({
  campana: campanaSchema,
  asesores: z.array(z.string().max(200)).max(2000, 'Demasiadas filas en un solo archivo (maximo 2000)'),
});
const enlaceQuery = z.object({ campana: campanaSchema });
const enlazarBody = z.strictObject({
  campana: campanaSchema,
  asesor: textoAsesorGuardado,
  userId: z.number({ error: 'Elige el usuario' }).int().positive('Elige el usuario'),
});
const deshacerEnlaceBody = z.strictObject({
  campana: campanaSchema,
  asesor: textoAsesorGuardado,
  ids: z.array(z.number().int().positive()).min(1).max(5000),
});

// Fase 337: cambiar solo la fecha de un monitoreo (PUT /monitoreos/:id/fecha). El servidor ademas
// revisa que no sea futura ni anterior a 2020 (errorFechaMonitoreo, routes/calidad.js).
const cambiarFechaMonitoreoBody = z.object({ fecha: fechaSchema }).strict();

// Fase 333: corregir solo el asesor de un monitoreo "Invalid Date" (PUT /monitoreos/:id/asesor).
const corregirAsesorBody = z.object({
  asesor: z.string(reqStr('El asesor es obligatorio')).trim().min(1).max(120),
}).strict();

const updateMonitoreoBody = z
  .object({
    asesor: z.string().trim().min(1).max(120).optional(),
    asesorUserId: z.coerce.number().int().positive().optional(),
    // Fase 95 (tema A): el servidor solo aplica un cambio de fecha si el
    // actor es administrador completo (correcciones) -- ver routes/calidad.js.
    fecha: fechaSchema.optional(),
    canal: z.enum(['LLAMADA', 'WPP', 'CORREO']).optional(),
    canalAuditado: z.enum(['LLAMADA', 'WPP', 'CORREO']).nullable().optional(), // 09/12/2026: «Canal auditado»; null = «Sin dato» (11/12)
    idLlamada: z.string().trim().max(200).optional(),
    telefono: z.string().trim().max(200).optional(),
    codificacion: z.string().trim().max(200).optional(),
    // Fase 95 (tema A): el servidor ya NO aplica este campo al editar (el
    // evaluador original nunca cambia) -- se deja en el schema solo para
    // no romper un body viejo que todavia lo mande; se ignora en la ruta.
    evaluador: z.string().trim().max(120).optional(),
    observaciones: z.string().trim().max(TEXTO_LARGO_CALIDAD_MAX).optional(), // Fase 352
    extras: extrasMonitoreoSchema, // Fase 252
    answers: answersSchema.optional(),
  })
  .refine((b) => Object.keys(b).length > 0, { message: 'Nada que actualizar' });

// Fase 253: importar una plantilla de calidad (archivo JSON ya leido en el
// navegador). El contenido lo valida calidad-plantilla-import.js.
// Fase 316: editar SOLO la descripcion de los items de una plantilla existente.
const plantillaDescripcionesBody = z.object({
  descripciones: z.array(z.strictObject({
    n: z.number().int().min(1).max(500),
    descripcion: z.string().trim().max(1000, 'Descripción demasiado larga (máx. 1000)'),
  })).min(1, 'No hay descripciones').max(500),
});
const importarPlantillaBody = z.object({
  archivo: z.looseObject({}),
  principal: z.boolean().optional().default(false),
  confirmar: z.boolean().optional().default(false),
  // Fase 324: reemplazar EN SU LUGAR (misma id) una plantilla que todavia no tiene monitoreos.
  reemplazarId: z.number().int().positive().optional(),
});

// Fase 95 (tema B): catalogo de codificaciones validas por campana.
const codificacionValorSchema = z
  .string(reqStr('La codificacion es obligatoria'))
  .trim()
  .min(1, 'La codificacion no puede estar vacia')
  .max(120, 'La codificacion no puede superar 120 caracteres');

const codificacionBulkBody = z.object({
  campana: campanaSchema,
  valores: z
    .array(codificacionValorSchema)
    .min(1, 'Pegue al menos una codificacion')
    .max(500, 'Demasiadas codificaciones de una vez (maximo 500)'),
});

const updateCodificacionBody = z.object({
  activo: z.boolean({ error: 'activo es obligatorio' }),
});

const metaBody = z.object({
  campana: campanaSchema,
  mes: mesSchema,
  liderId: z.coerce.number().int().positive({ message: 'liderId invalido' }),
  metaGrupal: z.coerce.number().int().min(1, 'La meta debe ser al menos 1').max(100000),
  asesores: z.coerce.number().int().min(1, 'Cantidad de asesores invalida').max(1000),
  diasLaborales: z.coerce.number().int().min(1, 'Dias laborales invalidos').max(31),
  whatsapp: z
    .preprocess(
      (v) => (typeof v === 'string' ? v === 'SI' || v === 'true' : v),
      z.boolean()
    )
    .optional()
    .default(false),
  pctWhatsapp: z.coerce.number().int().min(0).max(100).optional().default(0),
});

const updateMetaBody = metaBody.partial().refine((b) => Object.keys(b).length > 0, {
  message: 'Nada que actualizar',
});

// 09/12/2026 (decisión de Edwin): meta de NOTA de Calidad por asesor (server/calidad-meta-nota.js). De 1 a 100 (se
// guarda con un decimal); acepta coma decimal ("87,5").
const metaNotaPctSchema = z.preprocess(
  (v) => (typeof v === 'string' ? Number(v.trim().replace(',', '.')) : typeof v === 'number' ? v : NaN),
  z.number({ error: 'La meta debe ser un numero' })
    .refine((n) => Number.isFinite(n), 'La meta debe ser un numero')
    .refine((n) => n >= 1, 'La meta debe ser de 1 a 100')
    .refine((n) => n <= 100, 'La meta debe ser de 1 a 100')
);
const metaNotaCampanaBody = z.object({ campana: campanaSchema, metaPct: metaNotaPctSchema });
const metaNotaAsesorBody = z.object({
  campana: campanaSchema,
  asesor: z.string(reqStr('El asesor es obligatorio')).trim().min(1, 'El asesor es obligatorio').max(120, 'Nombre de asesor demasiado largo'),
  metaPct: metaNotaPctSchema,
});

// Umbrales de semaforo: campana vacia/omitida = umbral GLOBAL para esa
// metrica (ver server/db.js). verde/amarillo son numeros libres (pueden
// ser %, segundos, etc. segun la metrica) — no se acotan a 0-100 aqui.
const umbralBody = z.object({
  metrica: z
    .string(reqStr('La metrica es obligatoria'))
    .trim()
    .min(1, 'La metrica es obligatoria')
    .max(100),
  campana: z.string().trim().max(120).optional().default(''),
  verde: z.coerce.number({ error: 'Valor verde invalido' }),
  amarillo: z.coerce.number({ error: 'Valor amarillo invalido' }),
  direccion: z.enum(['mayor_es_mejor', 'menor_es_mejor'], {
    error: 'Direccion invalida',
  }),
});

const updateUmbralBody = umbralBody.partial().refine((b) => Object.keys(b).length > 0, {
  message: 'Nada que actualizar',
});

// Nivel de servicio: llamadas contestadas en <=20s sobre el total, por campana/mes.
const nivelServicioBody = z
  .object({
    campana: campanaSchema,
    mes: mesSchema,
    contestadas20s: z.coerce.number().int().min(0, 'Valor invalido').max(10000000),
    llamadasTotales: z.coerce.number().int().min(0, 'Valor invalido').max(10000000),
  })
  .refine((b) => b.contestadas20s <= b.llamadasTotales, {
    message: 'Las llamadas contestadas no pueden superar el total',
    path: ['contestadas20s'],
  });

const updateNivelServicioBody = z
  .object({
    campana: campanaSchema.optional(),
    mes: mesSchema.optional(),
    contestadas20s: z.coerce.number().int().min(0, 'Valor invalido').max(10000000).optional(),
    llamadasTotales: z.coerce.number().int().min(0, 'Valor invalido').max(10000000).optional(),
  })
  .refine((b) => Object.keys(b).length > 0, { message: 'Nada que actualizar' });

// Nivel de servicio DIARIO (Fase 1, carga real del conmutador): una fila por
// (fecha, skillName), agrupadas por campana en el body. serviceLevel20secPct
// es opcional/null a proposito — un dia sin ese dato no es 0% de servicio.
const nivelServicioDiarioFilaSchema = z
  .object({
    fecha: fechaSchema,
    skillName: z.string(reqStr('El skill es obligatorio')).trim().min(1).max(200),
    totalLlamadas: z.coerce.number().int().min(0, 'Valor invalido').max(1000000),
    contestadas: z.coerce.number().int().min(0, 'Valor invalido').max(1000000),
    serviceLevel20secPct: z.number().min(0).max(100).nullable().optional(),
  })
  .refine((f) => f.contestadas <= f.totalLlamadas, {
    message: 'Las llamadas contestadas no pueden superar el total',
    path: ['contestadas'],
  });

const nivelServicioCargaDiariaBody = z.object({
  campana: campanaSchema,
  archivoNombre: z.string().trim().max(200).optional().default(''),
  filas: z
    .array(nivelServicioDiarioFilaSchema)
    .min(1, 'El archivo no tiene filas de datos')
    .max(2000, 'Demasiadas filas en un solo archivo'),
});

// ── Trafico de llamadas (export real de Volvox, hoja DATA) ─────────────
// A diferencia de nivelServicioCargaDiariaBody (arriba), NO trae `campana`:
// un mismo archivo puede traer varias skills de campanas distintas, y la
// campana de cada fila se resuelve server-side por el mapeo skill->campana
// (server/trafico-skills.js), nunca por lo que mande el cliente. Todo lo
// que no sea SKILL_NAME/DATE/TOTAL LLAMADAS/LLAMADAS CONTESTADAS es
// opcional: si no vino en el archivo, la metrica queda ausente (no 0).
const pctOpcional = z.number().min(0).max(100).optional();
// Fase 156 (B2): mensaje en espanol (antes salia el de Zod en ingles).
const segundosOpcional = z.coerce.number().min(0, 'Un tiempo (ASA, ATA, AHT o WAIT_TIME) no puede ser negativo').max(1000000, 'Un tiempo (ASA, ATA, AHT o WAIT_TIME) es demasiado grande: revisa el formato de esa columna en el archivo').optional();

const traficoFilaSchema = z
  .object({
    fecha: fechaSchema,
    skillName: z.string(reqStr('SKILL_NAME es obligatorio')).trim().min(1).max(200),
    totalLlamadas: z.coerce.number().int().min(0).max(1000000),
    contestadas: z.coerce.number().int().min(0).max(1000000),
    llamadasAbandonadas: z.coerce.number().int().min(0).max(1000000).optional(),
    serviceLevel10secPct: pctOpcional,
    serviceLevel20secPct: pctOpcional,
    serviceLevel30secPct: pctOpcional,
    abandonPct: pctOpcional,
    nivelAtencionPct: pctOpcional,
    tasaAbandonoPct: pctOpcional,
    asaSegundos: segundosOpcional,
    ataSegundos: segundosOpcional,
    ahtSegundos: segundosOpcional,
    waitTimeSegundos: segundosOpcional,
  })
  .refine((f) => f.contestadas <= f.totalLlamadas, {
    message: 'Las llamadas contestadas no pueden superar el total',
    path: ['contestadas'],
  })
  .superRefine((f, ctx) => {
    if (fechaLimitesEsFutura(f.fecha)) {
      ctx.addIssue({ code: 'custom', message: mensajeFechaFutura(f.fecha), path: ['fecha'] });
    }
  });

// Fase 163: `campana` opcional: desde el Centro de cargas de un cliente,
// todas las filas son de ese cliente (sus skills nuevas se registran solas
// para el). Sin `campana`, la pantalla de Trafico de siempre.
const traficoCargaBody = z.object({
  campana: campanaSchema.optional(),
  archivoNombre: z.string().trim().max(200).optional().default(''),
  filas: z
    .array(traficoFilaSchema)
    .min(1, 'El archivo no tiene filas de datos')
    .max(5000, 'Demasiadas filas en un solo archivo'),
});

const sedeSchema = z.string().trim().min(1).max(60);

// Fase 163: la skill es por cliente. campanaActual = cual mapeo se cambia
// (null = el sin asignar); nuevo = solo registrar (skill + cliente).
const traficoSkillMapeoBody = z.object({
  campana: campanaSchema.nullable(),
  sede: sedeSchema.nullable().optional(),
  campanaActual: campanaSchema.nullable().optional(),
  nuevo: z.boolean().optional(),
});

// Trafico de WhatsApp (Fase 50, plantilla real confirmada por Edwin): mismo
// criterio que traficoFilaSchema de arriba, adaptado a que cada fila es una
// COLA por un PERIODO (fechaInicio..fechaFin), no un dia. Solo 5 obligatorias
// (colaWhatsapp + las 2 fechas + total + contestados); el resto opcional.
const traficoWppFilaSchema = z
  .object({
    colaWhatsapp: z.string(reqStr('NOMBRE_COLA_WHATSAPP es obligatorio')).trim().min(1).max(200),
    fechaInicio: fechaSchema,
    fechaFin: fechaSchema,
    totalWhatsapp: z.coerce.number().int().min(0).max(1000000),
    contestados: z.coerce.number().int().min(0).max(1000000),
    abandonados: z.coerce.number().int().min(0).max(1000000).optional(),
    serviceLevel10secPct: pctOpcional,
    serviceLevel20secPct: pctOpcional,
    serviceLevel30secPct: pctOpcional,
    serviceLevel5minPct: pctOpcional,
    asaSegundos: segundosOpcional,
    ataSegundos: segundosOpcional,
    ahtSegundos: segundosOpcional,
  })
  .refine((f) => f.contestados <= f.totalWhatsapp, {
    message: 'Los WhatsApp contestados no pueden superar el total',
    path: ['contestados'],
  })
  .refine((f) => f.fechaFin >= f.fechaInicio, {
    message: 'FECHA FIN no puede ser anterior a FECHA INICIO',
    path: ['fechaFin'],
  })
  // Solo FECHA FIN se compara contra el limite -- un periodo puede
  // legitimamente terminar el ultimo dia del mes en curso (ver
  // fecha-limites.js); FECHA INICIO nunca es mas tardia que FECHA FIN
  // (ya lo exige el refine de arriba), asi que queda cubierta sola.
  .superRefine((f, ctx) => {
    if (fechaLimitesEsFutura(f.fechaFin)) {
      ctx.addIssue({ code: 'custom', message: mensajeFechaFutura(f.fechaFin), path: ['fechaFin'] });
    }
  });

const traficoWppCargaBody = z.object({
  campana: campanaSchema,
  archivoNombre: z.string().trim().max(200).optional().default(''),
  filas: z
    .array(traficoWppFilaSchema)
    .min(1, 'El archivo no tiene filas de datos')
    .max(5000, 'Demasiadas filas en un solo archivo'),
});

// Query params ?campana=&mes= (mes opcional).
const calidadQuery = z.object({
  campana: campanaSchema,
  mes: mesSchema.optional(),
  // Fase 334: 'propios' = lo que pide el Modulo de Calidad (el SUPERVISOR ve ahi solo lo que el
  // califico; el rol CALIDAD siempre solo lo suyo). Sin el, el consolidado del dashboard.
  vista: z.enum(['propios']).optional(),
});

// ── Agendas de ORLANT (Fase 78) ──────────────────────────────
// Filas como ARRAY (no objeto con las 8 claves repetidas) -- a ~7.500
// filas/mes, el formato de objeto se acerca al limite de express.json
// (2mb, ver config.js); en arrays el mismo archivo pesa ~35% menos.
// Orden FIJO, debe coincidir con AGENDAS_ORDEN_ARRAY (agendas-logic.js) y
// con el orden en que server/agendas.js los vuelve a mapear por nombre:
//   [asesor, sede, examen, especialidad, profesional, fechaSolicitud, tipoLinea, entidad]
const agendasTextoObligatorio = z.string().trim().min(1).max(200);
const agendasFechaHoraSchema = z
  .string(reqStr('FECHA_SOLICITUD es obligatoria'))
  .regex(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/, 'FECHA_SOLICITUD debe tener formato AAAA-MM-DD HH:MM:SS');
const agendasFilaArraySchema = z.tuple([
  agendasTextoObligatorio, // asesor
  agendasTextoObligatorio, // sede
  agendasTextoObligatorio, // examen
  agendasTextoObligatorio, // especialidad
  agendasTextoObligatorio, // profesional
  agendasFechaHoraSchema, // fechaSolicitud
  z.enum(['3P', 'GENERAL'], { error: 'TIPO DE LINEA debe ser 3P o GENERAL' }), // tipoLinea
  agendasTextoObligatorio, // entidad (ya anonimizada en el navegador -- nunca vacia: "SIN ENTIDAD" si no habia dato)
]);

// Fase 210: base CRUDA del aplicativo (formato 'cruda'), mismo orden que
// CAMPOS_FILA_CRUDA (server/agendas.js) y AGENDAS_ORDEN_ARRAY_CRUDA
// (agendas-logic.js):
//   [usuario, sede, examen, especialidad, profesional, fechaSolicitud, codigoEntidad, entidad]
// codigoEntidad ya viene protegido del navegador (fuera de la lista -> "PARTICULAR / OTRA").
const agendasFilaCrudaSchema = z.tuple([
  z.string().trim().min(1).max(60), // usuario
  agendasTextoObligatorio, // sede
  agendasTextoObligatorio, // examen
  agendasTextoObligatorio, // especialidad
  agendasTextoObligatorio, // profesional
  agendasFechaHoraSchema, // fechaSolicitud
  z.string().trim().max(60), // codigoEntidad ('' = sin codigo, suma a 3P)
  agendasTextoObligatorio, // entidad
]);

const agendasCargaBody = z.object({
  campana: campanaSchema,
  archivoNombre: z.string().trim().max(200).optional().default(''),
  formato: z.enum(['consolidado', 'cruda']).optional().default('consolidado'),
  filas: z
    .array(z.array(z.unknown()))
    .min(1, 'El archivo no tiene filas de datos')
    // Fase 122 (hallazgo real en produccion): el archivo real de agosto-
    // septiembre/2026 (2 meses juntos) trae 24.186 filas, por encima del
    // limite viejo de 20.000 -- subido a 50.000 (igual que Tipificacion,
    // tipificacionCargaBody) para dar margen a varios meses juntos o mas
    // volumen por mes.
    .max(50000, 'Demasiadas filas en un solo archivo')
    // fechaSolicitud = indice 5 de la tupla (AAAA-MM-DD HH:MM:SS -- solo
    // se compara la parte de fecha, los primeros 10 caracteres).
    .superRefine((filas, ctx) => {
      filas.forEach((fila, i) => {
        const fechaParte = String(fila[5]).slice(0, 10);
        if (fechaLimitesEsFutura(fechaParte)) {
          ctx.addIssue({ code: 'custom', message: mensajeFechaFutura(fechaParte), path: [i, 5] });
        }
      });
    }),
})
  // Fase 210: cada fila se valida con la tupla de SU formato (las dos tienen 8
  // posiciones; el formato lo dice el cuerpo, nunca se adivina por la fila).
  // Se reportan como mucho 20 filas malas, y las filas salen ya recortadas.
  .superRefine((b, ctx) => {
    const tupla = b.formato === 'cruda' ? agendasFilaCrudaSchema : agendasFilaArraySchema;
    let malas = 0;
    for (let i = 0; i < b.filas.length && malas < 20; i++) {
      const r = tupla.safeParse(b.filas[i]);
      if (!r.success) {
        malas++;
        r.error.issues.forEach((iss) => ctx.addIssue({ code: 'custom', message: iss.message, path: ['filas', i, ...iss.path] }));
      }
    }
  })
  .transform((b) => {
    const tupla = b.formato === 'cruda' ? agendasFilaCrudaSchema : agendasFilaArraySchema;
    return { ...b, filas: b.filas.map((f) => tupla.parse(f)) };
  });

// Filtros compartidos por los 3 endpoints de lectura (opciones/especialidad/
// mensual) -- todos opcionales salvo `campana`; un filtro vacio/ausente
// significa "Todos" (sin restringir por esa columna), igual que el resto
// de desplegables "Todos + seleccion" de la plataforma.
const agendasFiltrosQuery = z.object({
  campana: campanaSchema,
  mes: mesSchema.optional(),
  meses: mesesListaSchema.optional(), // Fase 207: los meses de MESES
  desde: fechaSchema.optional(),
  hasta: fechaSchema.optional(),
  asesor: z.string().trim().max(200).optional(),
  sede: z.string().trim().max(120).optional(),
  especialidad: z.string().trim().max(120).optional(),
  examen: z.string().trim().max(200).optional(),
  profesional: z.string().trim().max(200).optional(),
  tipoLinea: z.enum(['3P', 'GENERAL']).optional(),
  entidad: z.string().trim().max(200).optional(),
});

// ── Tipificacion de ORLANT (Fase 77) ─────────────────────────
// Filas como ARRAY, mismo motivo que Agendas -- aqui el volumen es
// aproximadamente el DOBLE (~15.000 filas/mes solo Llamadas), ver el
// limite de tamano especifico de esta ruta en server.js. Orden FIJO, debe
// coincidir con TIPIFICACION_ORDEN_ARRAY (tipificacion-logic.js) y con
// CAMPOS_FILA (server/tipificaciones.js):
//   [agente, fecha, hora, duracionMin, tipificacion, skill,
//    duracionSeg, codAct, tipoInteraccion, hungUp, skillId]
// hora/duracionMin son OPCIONALES (null si el archivo no trae un valor
// valido -- no todas las filas del archivo real de Edwin tienen HORA
// legible, y TIME_MIN no bloquea nada, se guarda para uso futuro).
// Las 5 ULTIMAS (Fase 131, Parte 3, Tipificacion CDR de Mobilize) son
// TODAS opcionales -- ORLANT nunca las trae, llegan null.
const tipificacionTextoObligatorio = z.string().trim().min(1).max(200);
const tipificacionHoraSchema = z
  .string()
  .regex(/^\d{2}:\d{2}:\d{2}$/, 'HORA debe tener formato HH:MM:SS')
  .nullable();
// codAct/hungUp/skillId: texto libre corto (nunca numero -- COD_ACT trae al
// menos un valor real no numerico, "TIMEOUTACW"). tipoInteraccion: solo los
// 3 valores que produce tipificacionParseFilas (nunca el texto crudo del
// archivo -- esa normalizacion ya ocurre en el navegador).
const tipificacionCdrTextoOpcional = z.string().trim().min(1).max(100).nullable();
const tipificacionTipoInteraccionSchema = z.enum(['inbound', 'outbound_ma', 'otro']).nullable();
const tipificacionFilaArraySchema = z.tuple([
  tipificacionTextoObligatorio, // agente
  fechaSchema, // fecha
  tipificacionHoraSchema, // hora
  z.number().int().min(0).max(100000).nullable(), // duracionMin
  tipificacionTextoObligatorio, // tipificacion (valor original, incluido "-")
  tipificacionTextoObligatorio, // skill
  z.number().int().min(0).max(100000).nullable(), // duracionSeg
  tipificacionCdrTextoOpcional, // codAct
  tipificacionTipoInteraccionSchema, // tipoInteraccion
  tipificacionCdrTextoOpcional, // hungUp
  tipificacionCdrTextoOpcional, // skillId
  // Fase 191: unicaDia (0/1) -- opcional para que un navegador con el JS
  // anterior (11 columnas) siga pudiendo cargar.
  z.union([z.literal(0), z.literal(1)]).nullable().optional(), // unicaDia
]);

const tipificacionCanalSchema = z.enum(['LLAMADAS', 'WHATSAPP'], { error: 'canal debe ser LLAMADAS o WHATSAPP' });

// Fase 172: "Calidad: resumen por asesor" (Mobilize). Tupla = CAMPOS_FILA
// (calidad-resumen.js) y CALIDAD_RESUMEN_ORDEN_ARRAY (calidad-resumen-logic.js).
const calidadResumenFilaArraySchema = z.tuple([
  z.string().trim().min(1).max(200), // agente
  z.number().int().min(0).max(100000), // monitoreos
  z.number().min(0).max(100), // puntaje promedio (%)
  z.number().int().min(0).max(100000), // fallos criticos
]);
const calidadResumenQuery = z.object({ campana: campanaSchema });

// ── Fase 196: Flujo por hora (Mobilize) ── fila = [fecha, hora, skill,
// ingresadas, contestadas, abandonadas] (= CAMPOS_FILA de flujo-hora.js).
const flujoHoraCantidad = z.number().int().min(0).max(1000000);
const flujoHoraCargaBody = z.object({
  campana: campanaSchema,
  archivoNombre: z.string().trim().max(200).optional().default(''),
  filas: z
    .array(z.tuple([fechaSchema, z.number().int().min(0).max(23), tipificacionTextoObligatorio, flujoHoraCantidad, flujoHoraCantidad, flujoHoraCantidad]))
    .min(1, 'El archivo no tiene filas de datos')
    .max(50000, 'Demasiadas filas en un solo archivo')
    .superRefine((filas, ctx) => {
      filas.forEach((fila, i) => {
        if (fechaLimitesEsFutura(fila[0])) ctx.addIssue({ code: 'custom', message: mensajeFechaFutura(fila[0]), path: [i, 0] });
      });
    }),
});
const flujoHoraOpcionesQuery = z.object({ campana: campanaSchema });
const flujoHoraMesQuery = z.object({
  campana: campanaSchema,
  // Sin mes: el ultimo mes con datos (asi el acceso se revisa antes que el formato).
  mes: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'mes debe ser AAAA-MM').optional(),
  skill: z.string().trim().max(200).optional(),
});
const calidadResumenCargaBody = z.object({
  campana: campanaSchema,
  mes: mesSchema,
  archivoNombre: z.string().trim().max(200).optional().default(''),
  filas: z.array(calidadResumenFilaArraySchema).min(1, 'El archivo no tiene asesores').max(2000, 'Demasiadas filas en un solo archivo'),
});

// Fase 259: "Agendas por usuaria" (Clinica Aurora). Solo conteos agregados
// del reporte de citas; strictObject: cualquier campo de mas (documento,
// nombre del paciente, telefono...) se rechaza, nunca se guarda.
const agendasUsuariaQuery = z.object({ campana: campanaSchema });
const auTexto = (max) => z.string().trim().max(max);
// Fase 265: conteos por fecha de cita, fecha de solicitud, sede, usuario y especialidad.
const auDia = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha invalida');
// Fase 301: `base` (opcional) = de cual de las 3 bases vino (ids de AU_TIPOS_BASE).
const AU_BASES_IDS = require('../public/js/agendas-usuaria-logic.js').AU_TIPOS_BASE.map((b) => b.id);
const agendasUsuariaFila = z.strictObject({
  mes: mesSchema,
  fechaCita: auDia,
  fechaSolicitud: z.union([z.literal(''), auDia]),
  // Fase 302: '' = esa base no trae la columna (la cita no suma en esa dimension).
  sede: auTexto(120),
  usuario: auTexto(60),
  especialidad: auTexto(120),
  entidad: auTexto(120).optional(),
  prof: auTexto(120).optional(),
  n: z.number().int().min(1).max(100000),
  base: z.enum(AU_BASES_IDS, { error: 'Base desconocida' }).optional(),
});
// Fase 306 (Aurora): conteos de las bases de Inasistencia y de Encuestas. Nada de
// pacientes: solo especialidad / entidad, fechas y cantidades.
const auroraInasistenciaFila = z.strictObject({
  mes: mesSchema,
  especialidad: z.string().trim().min(1).max(160),
  total: z.number().int().min(1).max(1000000),
  noAsistio: z.number().int().min(0).max(1000000),
}).refine((f) => f.noAsistio <= f.total, { message: 'Las inasistencias no pueden superar el total de citas' });
const auroraInasistenciaCargaBody = z.object({
  campana: campanaSchema,
  archivoNombre: z.string().trim().max(200).optional().default(''),
  filas: z.array(auroraInasistenciaFila).min(1, 'El archivo no tiene citas').max(5000, 'Demasiadas filas en un solo archivo'),
});
const auroraEncuestasFila = z.strictObject({
  mes: mesSchema,
  fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha invalida'),
  entidad: z.string().trim().min(1).max(160),
  n: z.number().int().min(1).max(1000000),
});
const auroraEncuestasCargaBody = z.object({
  campana: campanaSchema,
  archivoNombre: z.string().trim().max(200).optional().default(''),
  filas: z.array(auroraEncuestasFila).min(1, 'El archivo no tiene encuestas con entidad').max(20000, 'Demasiadas filas en un solo archivo'),
});
// Fase 311 (Aurora, «Gestión líneas internas»): solo conteos por dia/skill y por
// agente/skill/tipo/tipificacion. Nada de telefonos, cedulas ni comentarios.
const auroraLiFlujoFila = z.strictObject({
  mes: mesSchema,
  fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha invalida'),
  skill: z.string().trim().min(1).max(160),
  total: z.number().int().min(0).max(1000000),
  contestadas: z.number().int().min(0).max(1000000),
  abandonadas: z.number().int().min(0).max(1000000),
  nivelServicio: z.number().min(0).max(100).nullable(),
});
const auroraLiFlujoCargaBody = z.object({
  campana: campanaSchema,
  archivoNombre: z.string().trim().max(200).optional().default(''),
  filas: z.array(auroraLiFlujoFila).min(1, 'El archivo no tiene filas de flujo').max(20000, 'Demasiadas filas en un solo archivo'),
});
const auroraLiTipifFila = z.strictObject({
  mes: mesSchema,
  agente: z.string().trim().min(1).max(160),
  skill: z.string().trim().min(1).max(160),
  tipo: z.enum(['entrada', 'salida']),
  tipificacion: z.string().trim().min(1).max(160),
  n: z.number().int().min(1).max(1000000),
});
const auroraLiTipifCargaBody = z.object({
  campana: campanaSchema,
  archivoNombre: z.string().trim().max(200).optional().default(''),
  filas: z.array(auroraLiTipifFila).min(1, 'El archivo no tiene registros').max(50000, 'Demasiadas filas en un solo archivo'),
});
const agendasUsuariaCargaBody = z.object({
  campana: campanaSchema,
  archivoNombre: z.string().trim().max(200).optional().default(''),
  filas: z.array(agendasUsuariaFila).min(1, 'El archivo no tiene citas').max(20000, 'Demasiadas filas en un solo archivo'),
});

// Fase 170: linea (3P/General) de cada asesor por mes, para la salida del CDR.
const salidaAsesoresQuery = z.object({ campana: campanaSchema, mes: mesSchema });
const salidaAsesoresBody = z.object({
  campana: campanaSchema,
  mes: mesSchema,
  asignaciones: z
    .array(z.object({
      agente: z.string().trim().min(1).max(200),
      linea: z.enum(['3P', 'GENERAL']).nullable(),
    }))
    .max(500, 'Demasiados asesores')
    .superRefine((lista, ctx) => {
      const vistos = {};
      lista.forEach((a, i) => {
        if (vistos[a.agente]) ctx.addIssue({ code: 'custom', message: 'El asesor ' + a.agente + ' está repetido', path: [i, 'agente'] });
        vistos[a.agente] = true;
      });
    }),
});

// Fase 168: mapa codigo -> nombre de los skills de WhatsApp de un cliente
// (HistChat por SKILL_ID). Codigos de solo digitos y sin repetir.
const skillsWhatsappQuery = z.object({ campana: campanaSchema });
const skillsWhatsappBody = z.object({
  campana: campanaSchema,
  skills: z
    .array(z.object({
      codigo: z.string().trim().regex(/^\d{1,10}$/, 'El código del skill debe ser un número'),
      nombre: z.string().trim().min(1, 'Falta el nombre del skill').max(100),
    }))
    .max(200, 'Demasiados skills')
    .superRefine((lista, ctx) => {
      const vistos = {};
      lista.forEach((s, i) => {
        if (vistos[s.codigo]) ctx.addIssue({ code: 'custom', message: 'El código ' + s.codigo + ' está repetido', path: [i, 'codigo'] });
        vistos[s.codigo] = true;
      });
    }),
});

const tipificacionCargaBody = z.object({
  campana: campanaSchema,
  canal: tipificacionCanalSchema,
  archivoNombre: z.string().trim().max(200).optional().default(''),
  filas: z
    .array(tipificacionFilaArraySchema)
    .min(1, 'El archivo no tiene filas de datos')
    .max(50000, 'Demasiadas filas en un solo archivo')
    // fecha = indice 1 de la tupla (ver el comentario de arriba).
    .superRefine((filas, ctx) => {
      filas.forEach((fila, i) => {
        if (fechaLimitesEsFutura(fila[1])) {
          ctx.addIssue({ code: 'custom', message: mensajeFechaFutura(fila[1]), path: [i, 1] });
        }
      });
    }),
});

// Filtros compartidos (Mes/rango) + independientes (Agente/Skill) por
// mitad -- ver public/js/tipificacion.js. `canal` siempre obligatorio: el
// dashboard SIEMPRE pide un canal a la vez (las 2 mitades del panel hacen
// 2 llamadas independientes), nunca "ambos" en una sola consulta.
// `tipoInteraccion` (Fase 131, Parte 3, opcional): filtro Entrante/Saliente
// del panel de Mobilize -- ORLANT nunca lo manda (su archivo no trae esta
// columna), queda sin filtrar por tipo de interaccion, igual que siempre.
const tipificacionFiltrosQuery = z.object({
  campana: campanaSchema,
  canal: tipificacionCanalSchema,
  mes: mesSchema.optional(),
  desde: fechaSchema.optional(),
  hasta: fechaSchema.optional(),
  agente: z.string().trim().max(200).optional(),
  skill: z.string().trim().max(200).optional(),
  tipoInteraccion: z.enum(['inbound', 'outbound_ma', 'otro']).optional(),
  // Fase 219 (ORLANT): "Entrada o salida" con la regla de las tarjetas (condSalidaCanalSql).
  sentido: z.enum(['entrada', 'salida']).optional(),
  // Fase 186 (solo ORLANT): "Línea de salida" -- GENERAL, 3P o SIN (sin clasificar).
  linea: z.enum(['GENERAL', '3P', 'SIN']).optional(),
});

// Fase 267: totales de una mitad en un solo pedido (mismos filtros + los meses
// de MESES cuando son varios, y si se piden las tarjetas de salida / de linea).
const tipificacionTotalesQuery = tipificacionFiltrosQuery.extend({
  meses: mesesListaSchema.optional(),
  salida: z.enum(['1']).optional(),
  lineas: z.enum(['1']).optional(),
});
const tipificacionMesesQuery = z.object({ campana: campanaSchema });

// Fase 186: clasificacion (General/3P) de los asesores de un cliente.
const clasificacionAsesoresQuery = z.object({ campana: campanaSchema });
const clasificacionAsesoresBody = z.object({
  campana: campanaSchema,
  asignaciones: z
    .array(z.object({
      agente: z.string().trim().min(1).max(200),
      linea: z.enum(['3P', 'GENERAL']).nullable(),
    }))
    .max(2000, 'Demasiados asesores')
    .superRefine((lista, ctx) => {
      const vistos = {};
      lista.forEach((a, i) => {
        if (vistos[a.agente]) ctx.addIssue({ code: 'custom', message: 'El asesor ' + a.agente + ' está repetido', path: [i, 'agente'] });
        vistos[a.agente] = true;
      });
    }),
});

// Fase 210 (solo ORLANT): las 2 listas de Agendamiento. Los repetidos con
// sentido (usuario que paso a otra persona) los revisa agendas-clasificacion.js.
const agendasClasificacionQuery = z.object({ campana: campanaSchema });
const agendasUsuariosBody = z.object({
  campana: campanaSchema,
  usuarios: z
    .array(z.object({
      usuario: z.string().trim().min(1, 'Falta el usuario').max(60),
      asesor: z.string().trim().min(1, 'Falta el nombre del asesor').max(200),
      fechaCambio: fechaSchema.nullable().optional().default(null),
    }))
    .max(500, 'Demasiados usuarios'),
});
const agendasCodigosBody = z.object({
  campana: campanaSchema,
  codigos: z
    .array(z.object({
      codigo: z.string().trim().min(1, 'Falta el código').max(60),
      linea: z.enum(['3P', 'GENERAL'], { error: 'La línea debe ser 3P o GENERAL' }),
    }))
    .max(2000, 'Demasiados códigos'),
});

// Fase 198: Eficacia por mes (Mobilize).
const eficaciaQuery = z.object({
  campana: campanaSchema,
  desde: fechaSchema.optional(),
  hasta: fechaSchema.optional(),
});

const tipificacionOpcionesQuery = z.object({
  campana: campanaSchema,
  canal: tipificacionCanalSchema,
});

// Tarjetas de SALIDA (Fase 131, Parte 3, Mobilize): mismos filtros que
// tipificacionFiltrosQuery MENOS tipoInteraccion (siempre implicito
// 'outbound_ma' -- es la tarjeta de salida, no tiene sentido pedirle otro
// tipo) y MENOS canal (siempre LLAMADAS -- Mobilize no tiene WhatsApp).
const tipificacionSalidaResumenQuery = z.object({
  campana: campanaSchema,
  mes: mesSchema.optional(),
  desde: fechaSchema.optional(),
  hasta: fechaSchema.optional(),
  agente: z.string().trim().max(200).optional(),
  skill: z.string().trim().max(200).optional(),
});

// ── Llamadas Unicas de Mobilize (Fase 138, PR3, pedido de Edwin 09/10/2026) ──
// Filas como ARRAY, mismo patron que Tipificacion -- orden FIJO, debe
// coincidir con LLAMADAS_UNICAS_ORDEN_ARRAY (llamadas-unicas-logic.js) y con
// CAMPOS_FILA (llamadas-unicas.js). A proposito, el telefono NUNCA aparece
// en esta tupla -- el navegador lo usa solo en memoria para deduplicar
// (dia, telefono) y nunca lo incluye en la fila que manda al servidor.
const llamadasUnicasTipoSchema = z.enum(['CONTESTADA', 'ABANDONADA'], { error: 'tipo debe ser CONTESTADA o ABANDONADA' });
const llamadasUnicasFilaArraySchema = z.tuple([
  z.string().trim().max(200), // agente (Fase 163: vacio en las abandonadas)
  fechaSchema, // fecha
  llamadasUnicasTipoSchema, // tipo
  tipificacionTextoObligatorio, // skill
]);

const llamadasUnicasCargaBody = z.object({
  campana: campanaSchema,
  archivoNombre: z.string().trim().max(200).optional().default(''),
  filas: z
    .array(llamadasUnicasFilaArraySchema)
    .min(1, 'El archivo no tiene filas de datos')
    .max(50000, 'Demasiadas filas en un solo archivo')
    // fecha = indice 1 de la tupla.
    .superRefine((filas, ctx) => {
      filas.forEach((fila, i) => {
        if (fechaLimitesEsFutura(fila[1])) {
          ctx.addIssue({ code: 'custom', message: mensajeFechaFutura(fila[1]), path: [i, 1] });
        }
      });
    }),
});

// Fase 191: "Detalle de llamadas abandonadas" de Wolkvox -- [fecha, skill],
// ya deduplicadas por (dia, telefono) en el navegador. Debe coincidir con
// LLAMADAS_ABANDONADAS_ORDEN_ARRAY (llamadas-unicas-logic.js) y con
// CAMPOS_FILA_ABANDONADAS (llamadas-unicas.js). Sin telefono, a proposito.
const llamadasAbandonadasCargaBody = z.object({
  campana: campanaSchema,
  archivoNombre: z.string().trim().max(200).optional().default(''),
  filas: z
    .array(z.tuple([fechaSchema, tipificacionTextoObligatorio]))
    .min(1, 'El archivo no tiene filas de datos')
    .max(50000, 'Demasiadas filas en un solo archivo')
    .superRefine((filas, ctx) => {
      filas.forEach((fila, i) => {
        if (fechaLimitesEsFutura(fila[0])) {
          ctx.addIssue({ code: 'custom', message: mensajeFechaFutura(fila[0]), path: [i, 0] });
        }
      });
    }),
});

// Fase 194: "5. Detalle de las llamadas para las no conectadas" -- [fecha,
// agente, resultado, segundos de timbre], una fila por llamada (los dos
// ultimos desde el 15/12/2026; una pagina abierta de antes manda solo 2). Debe coincidir con
// LLAMADAS_NO_CONECTADAS_ORDEN_ARRAY (llamadas-salida-logic.js) y con
// CAMPOS_FILA_NO_CONECTADAS (llamadas-salida.js). Sin telefono, a proposito.
const llamadasNoConectadasCargaBody = z.object({
  campana: campanaSchema,
  archivoNombre: z.string().trim().max(200).optional().default(''),
  filas: z
    .array(z.union([
      z.tuple([fechaSchema, tipificacionTextoObligatorio]),
      z.tuple([fechaSchema, tipificacionTextoObligatorio, z.string().trim().max(40).nullable(), z.number().int().min(0).max(86400).nullable()]),
    ]))
    .min(1, 'El archivo no tiene filas de datos')
    .max(50000, 'Demasiadas filas en un solo archivo')
    .superRefine((filas, ctx) => {
      filas.forEach((fila, i) => {
        if (fechaLimitesEsFutura(fila[0])) {
          ctx.addIssue({ code: 'custom', message: mensajeFechaFutura(fila[0]), path: [i, 0] });
        }
      });
    }),
});

const llamadasUnicasFiltrosQuery = z.object({
  campana: campanaSchema,
  desde: fechaSchema.optional(),
  hasta: fechaSchema.optional(),
  agente: z.string().trim().max(200).optional(),
  skill: z.string().trim().max(200).optional(),
});

const llamadasUnicasOpcionesQuery = z.object({
  campana: campanaSchema,
});

// ── Llamadas de salida de Mobilize (Fase 141, Parte C) ──────────────────
// Mismo patron que Llamadas Unicas: filas como ARRAY con orden FIJO, debe
// coincidir con LLAMADAS_SALIDA_ORDEN_ARRAY (llamadas-salida-logic.js) y con
// CAMPOS_FILA (llamadas-salida.js). El telefono NUNCA aparece en la tupla.
const llamadasSalidaTipoSchema = z.enum(['CONECTADA', 'NO_CONECTADA'], { error: 'tipo debe ser CONECTADA o NO_CONECTADA' });
const llamadasSalidaFilaArraySchema = z.tuple([
  tipificacionTextoObligatorio, // agente
  fechaSchema, // fecha
  llamadasSalidaTipoSchema, // tipo
  tipificacionTextoObligatorio, // tipificacion (DESCRIPTION_COD_ACT)
]);

const llamadasSalidaCargaBody = z.object({
  campana: campanaSchema,
  archivoNombre: z.string().trim().max(200).optional().default(''),
  filas: z
    .array(llamadasSalidaFilaArraySchema)
    .min(1, 'El archivo no tiene filas de datos')
    .max(50000, 'Demasiadas filas en un solo archivo')
    .superRefine((filas, ctx) => {
      filas.forEach((fila, i) => {
        if (fechaLimitesEsFutura(fila[1])) {
          ctx.addIssue({ code: 'custom', message: mensajeFechaFutura(fila[1]), path: [i, 1] });
        }
      });
    }),
});

const llamadasSalidaFiltrosQuery = z.object({
  campana: campanaSchema,
  desde: fechaSchema.optional(),
  hasta: fechaSchema.optional(),
  agente: z.string().trim().max(200).optional(),
  // Fase 147: el archivo de salida no trae skill real (SKILL_ID dice
  // "LLAMADAS DE SALIDA CONECTADAS/NO CONECTADAS" = el tipo), asi que el
  // filtro pedido como "Skill" es por Tipo.
  tipo: llamadasSalidaTipoSchema.optional(),
});

const llamadasSalidaOpcionesQuery = z.object({
  campana: campanaSchema,
});

// ── ORLANT WhatsApp: tiempos de respuesta por conversacion (Fase 142) ────
// Tupla de orden FIJO = WPP_TIEMPOS_ORDEN_ARRAY (whatsapp-tiempos-logic.js)
// y CAMPOS_FILA (whatsapp-tiempos.js). Sin telefonos ni nombres.
const whatsappTiemposFilaArraySchema = z.tuple([
  z.string().trim().min(1).max(200).regex(/^WHATSAPP/i, { message: 'solo colas de WhatsApp' }), // skill
  fechaSchema, // fecha
  z.number().int().min(0).max(23), // hora
  z.number().int().min(0).max(10000000), // segundos (ANSWER_TIME)
]);

const whatsappTiemposCargaBody = z.object({
  campana: campanaSchema,
  archivoNombre: z.string().trim().max(200).optional().default(''),
  filas: z
    .array(whatsappTiemposFilaArraySchema)
    .min(1, 'El archivo no tiene filas de datos')
    .max(100000, 'Demasiadas filas en un solo archivo')
    .superRefine((filas, ctx) => {
      filas.forEach((fila, i) => {
        if (fechaLimitesEsFutura(fila[1])) {
          ctx.addIssue({ code: 'custom', message: mensajeFechaFutura(fila[1]), path: [i, 1] });
        }
      });
    }),
});

const whatsappTiemposOpcionesQuery = z.object({
  campana: campanaSchema,
});

// Fase 207: `meses` (los de MESES) suma esos meses; `mes` sigue igual. Uno de los dos.
const whatsappTiemposRangosQuery = z.object({
  campana: campanaSchema,
  mes: z.string().regex(MES_RE, { message: 'mes debe ser AAAA-MM' }).optional(),
  meses: mesesListaSchema.optional(),
  skill: z.string().trim().max(200).optional(),
}).refine((q) => q.mes || q.meses, { message: 'mes o meses requerido' });

// ── Mobilize Encuesta de satisfaccion (Fase 147, Parte B) ───────────────
// Tupla de orden FIJO = ENCUESTA_ORDEN_ARRAY (encuesta-logic.js) y
// CAMPOS_FILA (encuestas.js). null = sin respuesta. Sin telefonos.
const encuestaRespuesta = (min, max) => z.number().int().min(min).max(max).nullable();
const encuestaFilaArraySchema = z.tuple([
  fechaSchema, // fecha
  z.string().trim().max(200), // agente ('' si no vino)
  z.string().trim().max(200), // skill ('' si no vino)
  encuestaRespuesta(0, 10), // q1
  encuestaRespuesta(1, 5), // q2
  encuestaRespuesta(1, 2), // q3 (1 = Si, 2 = No)
  encuestaRespuesta(1, 5), // q4
  z.string().trim().max(1000), // comentario ('' si no hay)
  // Fase 184: CONN_ID (ID de la llamada, '' si el archivo no lo trae).
  // Opcional al final: una carga con la forma de antes (8 campos) sigue valida.
  z.string().trim().max(100).optional(),
  // Fase 331: hora de la llamada (HH:MM, '' si no se pudo leer). Opcional al final.
  z.string().trim().regex(/^(?:(?:[01]\d|2[0-3]):[0-5]\d)?$/, { message: 'hora debe ser HH:MM' }).optional(),
  // Fase 344: telefono (ANI, '' si no vino). Opcional al final. Solo lo ven quienes califican.
  z.string().trim().max(40).optional(),
]);

const encuestasCargaBody = z.object({
  campana: campanaSchema,
  archivoNombre: z.string().trim().max(200).optional().default(''),
  filas: z
    .array(encuestaFilaArraySchema)
    .min(1, 'El archivo no tiene filas de datos')
    .max(100000, 'Demasiadas filas en un solo archivo')
    .superRefine((filas, ctx) => {
      filas.forEach((fila, i) => {
        if (fechaLimitesEsFutura(fila[0])) {
          ctx.addIssue({ code: 'custom', message: mensajeFechaFutura(fila[0]), path: [i, 0] });
        }
      });
    }),
});

const encuestasOpcionesQuery = z.object({
  campana: campanaSchema,
});

const encuestasFiltrosQuery = z.object({
  campana: campanaSchema,
  desde: fechaSchema.optional(),
  hasta: fechaSchema.optional(),
  skill: z.string().trim().max(200).optional(),
  agente: z.string().trim().max(200).optional(),
  meses: mesesListaSchema.optional(),
});

// Parte C: la base del FCR la decide la config del panel (fcrBase).
const encuestasFcrQuery = z.object({
  campana: campanaSchema,
  desde: fechaSchema.optional(),
  hasta: fechaSchema.optional(),
  base: z.enum(['total', 'respondieron', 'empezaron']).optional(), // Fase 200: + empezaron
});

// Fase 331: Calidad de encuestas (Mobilize).
const encuestaMonitoreoQuery = z.object({
  campana: campanaSchema,
  estado: z.enum(['pendientes', 'resueltas', 'todas']).optional().default('pendientes'),
  pregunta: z.enum(['q1', 'q2', 'q3', 'q4']).optional(),
  // Fase 331 (PR 4): mismos filtros del panel Encuesta del dashboard.
  skill: z.string().trim().max(200).optional(),
  agente: z.string().trim().max(200).optional(),
  desde: fechaSchema.optional(),
  hasta: fechaSchema.optional(),
  meses: mesesListaSchema.optional(),
});
const encuestaMonitoreoBloqueoBody = z.object({
  campana: campanaSchema,
  connId: z.string().trim().min(1, 'Falta el ID de la llamada').max(100),
});

// ── "Ultima actualizacion" por cliente (Fase 131, Parte 4) ──────────────
// `campana` (no `cliente`, por consistencia con el resto de endpoints de
// solo lectura -- GET /calidad/.../opciones etc. -- aunque aqui el valor
// real sea el `cliente` de dashboards_config, mismo campo).
const ultimaActualizacionQuery = z.object({
  campana: campanaSchema,
});

// ── Inasistencia de ORLANT (Fase 98, pedido urgente de Edwin) ───────────
// Filas como ARRAY, mismo motivo que Agendas/Tipificacion. Orden FIJO, debe
// coincidir con INASISTENCIA_ORDEN_ARRAY (inasistencia-logic.js) y con
// CAMPOS_FILA (server/inasistencia.js):
//   [mes, sede, especialidad, entidad, cancelada, inasistencia, pendiente, atendidas, total]
// Fase 108 (pedido de InCo: filtrar por sede/especialidad/entidad): el
// archivo real trae una fila por CITA (SEDE/ESPECIALIDAD/FECHA_CITA/NOMBRE
// ENTIDAD/CITEST) -- el navegador la agrega a (mes, sede, especialidad,
// entidad) ANTES de mandar el payload. Medido contra el archivo real de
// InCo (83.006 filas crudas, ene-ago 2026): agrega a 2.664 filas, payload
// de ~225kb en este formato de array compacto -- MUY por debajo de 2mb, asi
// que esta ruta NO necesita el grupo de limite mayor (8mb) de server.js,
// a diferencia de Tipificacion (~15.000 filas/mes SIN agregar). El limite
// de filas sube de 2.000 a 10.000 (con ese tamaño promedio por fila,
// ~850kb en el peor caso, sigue holgado dentro de 2mb) para dar margen a
// mas meses/sedes/campañas sin tener que volver a tocar esto. El mes ya
// viene resuelto a 'AAAA-MM' (de FECHA_CITA, ver inasistencia-logic.js).
// Los 5 conteos son enteros no negativos; TOTAL = la suma de los otros 4
// SIEMPRE (se calcula en el navegador al agregar, nunca viene de una
// columna TOTAL del archivo como en el formato viejo).
const inasistenciaEnteroNoNegativo = z.number().int().min(0).max(1000000);
const inasistenciaTextoObligatorio = z.string().trim().min(1).max(200);
const inasistenciaFilaArraySchema = z.tuple([
  mesSchema, // mes
  inasistenciaTextoObligatorio, // sede ("SIN SEDE" si el archivo no la traia)
  z.string(reqStr('ESPECIALIDAD es obligatoria')).trim().min(1).max(120), // especialidad ("SIN ESPECIALIDAD" si el archivo no la traia)
  inasistenciaTextoObligatorio, // entidad (ya anonimizada en el navegador -- nunca vacia: "SIN ENTIDAD" si no habia dato)
  inasistenciaEnteroNoNegativo, // cancelada
  inasistenciaEnteroNoNegativo, // inasistencia
  inasistenciaEnteroNoNegativo, // pendiente
  inasistenciaEnteroNoNegativo, // atendidas
  inasistenciaEnteroNoNegativo, // total
]);

const inasistenciaCargaBody = z.object({
  campana: campanaSchema,
  archivoNombre: z.string().trim().max(200).optional().default(''),
  filas: z
    .array(inasistenciaFilaArraySchema)
    .min(1, 'El archivo no tiene filas de datos')
    .max(10000, 'Demasiadas filas en un solo archivo')
    // mes = indice 0 de la tupla ('AAAA-MM') -- se compara el PRIMER dia de
    // ese mes contra el fin del mes en curso (mismo helper que Agendas/
    // Tipificacion, ver fecha-limites.js).
    .superRefine((filas, ctx) => {
      filas.forEach((fila, i) => {
        if (fechaLimitesEsFutura(fila[0] + '-01')) {
          ctx.addIssue({ code: 'custom', message: mensajeFechaFutura(fila[0] + '-01'), path: [i, 0] });
        }
      });
    }),
});

// ── Efectividad de Agendamiento (Fase 111, ORLANT, pedido textual de
// Edwin: "el ranking va a ser efectividad por agendamiento") ───────────
// El mes ya viene resuelto a 'AAAA-MM' en el navegador (nombre de mes sin
// año, inferido -- ver public/js/mes-nombre-logic.js). Gestiones/agendas
// son enteros no negativos; EFECTIVIDAD nunca viaja en el payload (se
// recalcula siempre, servidor y navegador coinciden en nunca confiar en un
// derivado ya calculado del archivo).
const efectividadAgendamientoTextoObligatorio = z.string().trim().min(1).max(200);
const efectividadAgendamientoEnteroNoNegativo = z.number().int().min(0).max(1000000);
const efectividadAgendamientoFilaArraySchema = z.tuple([
  mesSchema, // mes
  efectividadAgendamientoTextoObligatorio, // asesor (NOMBRE DE AGENTE, tal cual viene -- incluye casos como "_falla")
  efectividadAgendamientoEnteroNoNegativo, // gestiones
  efectividadAgendamientoEnteroNoNegativo, // agendas
]);

const efectividadAgendamientoCargaBody = z.object({
  campana: campanaSchema,
  archivoNombre: z.string().trim().max(200).optional().default(''),
  filas: z
    .array(efectividadAgendamientoFilaArraySchema)
    .min(1, 'El archivo no tiene filas de datos')
    .max(10000, 'Demasiadas filas en un solo archivo')
    // mes = indice 0 de la tupla ('AAAA-MM') -- nunca un mes futuro, mismo
    // criterio que Inasistencia/Agendas/Tipificacion.
    .superRefine((filas, ctx) => {
      filas.forEach((fila, i) => {
        if (fechaLimitesEsFutura(fila[0] + '-01')) {
          ctx.addIssue({ code: 'custom', message: mensajeFechaFutura(fila[0] + '-01'), path: [i, 0] });
        }
      });
    }),
});

const efectividadAgendamientoOpcionesQuery = z.object({
  campana: campanaSchema,
});

// ── Alias de nombre de asesor (Fase 122, reunion con Edwin 2026-10-05) ──
// La misma persona real puede llegar con mas de un nombre entre archivos
// (ej. "LAURA EJEMPLO TORRES" en Efectividad == "MARCELA EJEMPLO RUIZ" en
// Agendas, nombres ficticios) o con una errata de tipeo puntual -- nunca se
// escribe un nombre real de asesor en este archivo (son solo los patrones
// de validacion).
const nombreAsesorSchema = z
  .string(reqStr('El nombre es obligatorio'))
  .trim()
  .min(1, 'El nombre es obligatorio')
  .max(120, 'Nombre demasiado largo')
  .regex(/^[A-Za-z0-9ÁÉÍÓÚÑáéíóúñ .\-_]+$/, 'Nombre con caracteres no permitidos');

const aliasAsesorQuery = z.object({
  campana: campanaSchema,
});

const aliasAsesorBody = z.object({
  campana: campanaSchema,
  alias: nombreAsesorSchema,
  canonico: nombreAsesorSchema,
});
// Fase 259: editar un alias (el nombre al que apunta y, si hace falta, el alias).
const aliasAsesorEditBody = z.object({
  alias: nombreAsesorSchema,
  canonico: nombreAsesorSchema,
});

// Fase 207: `meses` (los de MESES, AAAA-MM separados por coma) suma por
// asesor; `mes` (uno solo) sigue igual. Uno de los dos.
const efectividadAgendamientoRankingQuery = z.object({
  campana: campanaSchema,
  mes: mesSchema.optional(),
  meses: mesesListaSchema.optional(),
  // Fase 214 (solo ORLANT): filtro de las agendas por tipo de linea.
  linea: z.enum(['GENERAL', '3P']).optional(),
}).refine((q) => q.mes || q.meses, { message: 'mes o meses requerido' });

// ── Efectividad de Citas Atendidas (Fase 111, ORLANT, pedido textual de
// InCo) ────────────────────────────────────────────────────────────────
// El mes ya viene resuelto a 'AAAA-MM' en el navegador (nombre de mes sin
// año, inferido -- mismo mesNombreAAAAMM que Efectividad de Agendamiento).
// agendas/atendidas son enteros no negativos; EFECTIVIDAD CITAS ATENDIDAS
// nunca viaja en el payload (se recalcula siempre).
const efectividadCitasEnteroNoNegativo = z.number().int().min(0).max(10000000);
const efectividadCitasFilaArraySchema = z.tuple([
  mesSchema, // mes
  efectividadCitasEnteroNoNegativo, // agendas
  efectividadCitasEnteroNoNegativo, // atendidas
]);

const efectividadCitasCargaBody = z.object({
  campana: campanaSchema,
  archivoNombre: z.string().trim().max(200).optional().default(''),
  filas: z
    .array(efectividadCitasFilaArraySchema)
    .min(1, 'El archivo no tiene filas de datos')
    .max(1000, 'Demasiadas filas en un solo archivo')
    .superRefine((filas, ctx) => {
      filas.forEach((fila, i) => {
        if (fechaLimitesEsFutura(fila[0] + '-01')) {
          ctx.addIssue({ code: 'custom', message: mensajeFechaFutura(fila[0] + '-01'), path: [i, 0] });
        }
      });
    }),
});

const efectividadCitasQuery = z.object({
  campana: campanaSchema,
});

// Fase 127 (pedido de Edwin): Llamadas y WhatsApp de Salida. `mes`
// SIEMPRE llega ya resuelto a 'AAAA-MM' (el navegador le agrega el año
// que el usuario confirmo en el modal de impacto -- el archivo real de
// Edwin, FLUJO_LLAMADAS_Y_WPP_DE_SALIDA_POR_MES.xlsx, nunca trae año) --
// mesSchema ya exige ese formato, asi que un mes sin año resuelto nunca
// pasa de aqui.
const salidaEnteroNoNegativo = z.number().int().min(0).max(10000000);
const salidaFilaArraySchema = z.tuple([
  mesSchema, // mes
  salidaEnteroNoNegativo, // llamadas3p
  salidaEnteroNoNegativo, // llamadasGeneral
  salidaEnteroNoNegativo, // wpp3p
  salidaEnteroNoNegativo, // wppGeneral
]);

const salidaCargaBody = z.object({
  campana: campanaSchema,
  archivoNombre: z.string().trim().max(200).optional().default(''),
  filas: z
    .array(salidaFilaArraySchema)
    .min(1, 'El archivo no tiene filas de datos')
    .max(1000, 'Demasiadas filas en un solo archivo')
    .superRefine((filas, ctx) => {
      filas.forEach((fila, i) => {
        if (fechaLimitesEsFutura(fila[0] + '-01')) {
          ctx.addIssue({ code: 'custom', message: mensajeFechaFutura(fila[0] + '-01'), path: [i, 0] });
        }
      });
    }),
});

const salidaQuery = z.object({
  campana: campanaSchema,
});

const inasistenciaFiltrosQuery = z.object({
  campana: campanaSchema,
  mes: mesSchema.optional(),
  meses: mesesListaSchema.optional(), // Fase 207: los meses de MESES
  desde: mesSchema.optional(),
  hasta: mesSchema.optional(),
  sede: z.string().trim().max(120).optional(),
  especialidad: z.string().trim().max(120).optional(),
  entidad: z.string().trim().max(200).optional(),
});

// ── Dashboards de cliente: cargas de Excel (Fase 2) ─────────
const nombreClienteSeccionSchema = z
  .string()
  .trim()
  .min(1)
  .max(60)
  .regex(/^[A-Za-z0-9ÁÉÍÓÚÑáéíóúñ _.\-/]+$/, 'Nombre con caracteres no permitidos');

const celdaSchema = z.union([z.string().max(200), z.number(), z.boolean(), z.null()]);

const cargaBody = z.object({
  cliente: nombreClienteSeccionSchema,
  seccion: nombreClienteSeccionSchema,
  cadencia: z.enum(['diaria', 'semanal', 'mensual']),
  periodo: z.string().trim().min(4).max(10),
  archivoNombre: z.string().trim().max(200).optional().default(''),
  // Si ya existe una carga para (cliente, seccion, periodo), el POST responde 409
  // y NO sobrescribe salvo que se reenvie con reemplazar:true (feedback Edwin 3.1).
  reemplazar: z.boolean().optional().default(false),
  filas: z
    .array(z.record(z.string().min(1).max(60), celdaSchema))
    .min(1, 'El archivo no tiene filas de datos')
    .max(500, 'Demasiadas filas en un solo archivo'),
});

// ── Configuracion de dashboards (Fase 3) ───────────────────
// Fase 84 (hallazgo real): faltaban aqui autoTrafico (columnaSchema) y
// notasExtra (seccionSpecSchema, mas abajo) -- mismo patron exacto que el
// hallazgo de la Fase 75 con oculta/subtabs (ver el comentario de
// dashboardConfigBody.layout.tabs mas abajo): Zod descarta por defecto
// cualquier campo no declarado, asi que CUALQUIER PUT /dashboards/config/
// :cliente (ej. guardar la pantalla "Dashboards" del panel admin, aunque
// sea sin tocar la seccion "resumen") borraba en silencio el
// autoTrafico:true de las 7 metricas de trafico y el notasExtra que la
// Migracion dashboards_config_orlant_resumen_trafico_opcional_v1 (Fase 71)
// ya habia puesto -- confirmado que asi paso en la base local (la
// migracion SI corrio, pero un PUT posterior volvio a dejar la config sin
// esos 2 campos). Ver la migracion _v2 mas abajo que repara el estado
// actual; con este fix, un futuro PUT ya no lo vuelve a borrar.
// ocultaEnPlantilla (Fase 98, mismo hallazgo de la Fase 84 -- se declara
// aqui desde el primer commit que la usa, para no repetir el bug de un PUT
// borrandola en silencio): columna superada por otra fuente real (ej.
// inasist_* -> tabla `inasistencias`) que el servidor sigue aceptando por
// compatibilidad pero que cargas.js ya no pide en la plantilla descargable.
const columnaSchema = z.object({
  key: z.string().trim().min(1).max(60).regex(/^[a-z0-9_]+$/, 'key: solo minusculas, numeros y _'),
  label: z.string().trim().min(1).max(120),
  tipo: z.enum(['entero', 'decimal', 'porcentaje', 'texto', 'fecha']),
  opcional: z.boolean().optional(),
  autoTrafico: z.boolean().optional(),
  ocultaEnPlantilla: z.boolean().optional(),
});

// ── Modulo de Inventario ───────────────────────────────────

const inventarioItemBody = z.object({
  nombre: z.string().trim().min(1, 'El nombre es obligatorio').max(200),
  categoria: z.string().trim().min(1).max(100).default('General'),
  descripcion: z.string().trim().max(500).optional().default(''),
  cantidad: z.coerce.number().int().min(0, 'La cantidad no puede ser negativa').max(999999),
  unidad: z.string().trim().min(1).max(30).default('un'),
  ubicacion: z.string().trim().max(200).optional().default(''),
  estado: z.enum(['Disponible', 'En Uso', 'Mantenimiento', 'Dado de Baja']).default('Disponible'),
  proveedor: z.string().trim().max(200).optional().default(''),
  costoUnitario: z.coerce.number().min(0).max(999999999).optional().default(0),
  observaciones: z.string().trim().max(500).optional().default(''),
});

const inventarioItemUpdate = inventarioItemBody.partial().refine(
  (b) => Object.keys(b).length > 0,
  { message: 'Nada que actualizar' }
);

const inventarioMovimientoBody = z.object({
  itemId: z.coerce.number().int().positive({ message: 'itemId invalido' }),
  tipo: z.enum(['Entrada', 'Salida', 'Ajuste', 'Transferencia']),
  cantidad: z.coerce.number().int().min(1, 'La cantidad debe ser al menos 1').max(999999),
  fecha: fechaSchema,
  motivo: z.string().trim().max(300).optional().default(''),
  destino: z.string().trim().max(200).optional().default(''),
});

const inventarioCargaBody = z.object({
  items: z
    .array(inventarioItemBody)
    .min(1, 'El archivo no tiene items')
    .max(500, 'Demasiados items en un solo archivo'),
});

const inventarioMovCargaBody = z.object({
  movimientos: z
    .array(inventarioMovimientoBody)
    .min(1, 'El archivo no tiene movimientos')
    .max(500, 'Demasiados movimientos en un solo archivo'),
});

// ── Modulo de Gerencia ─────────────────────────────────────

const gerenciaKpiBody = z.object({
  periodo: z.string().trim().regex(MES_RE, 'El periodo debe tener formato AAAA-MM'),
  nombre: z.string().trim().min(1, 'El nombre del KPI es obligatorio').max(200),
  categoria: z.string().trim().min(1).max(100).default('General'),
  valor: z.coerce.number(),
  unidad: z.string().trim().max(30).optional().default(''),
  meta: z.coerce.number().nullable().optional().default(null),
  observaciones: z.string().trim().max(500).optional().default(''),
});

const gerenciaKpiUpdate = gerenciaKpiBody.partial().refine(
  (b) => Object.keys(b).length > 0,
  { message: 'Nada que actualizar' }
);

const gerenciaCargaBody = z.object({
  periodo: z.string().trim().regex(MES_RE, 'El periodo debe tener formato AAAA-MM'),
  kpis: z
    .array(
      z.object({
        nombre: z.string().trim().min(1).max(200),
        categoria: z.string().trim().min(1).max(100).default('General'),
        valor: z.coerce.number(),
        unidad: z.string().trim().max(30).optional().default(''),
        meta: z.coerce.number().nullable().optional().default(null),
        observaciones: z.string().trim().max(500).optional().default(''),
      })
    )
    .min(1, 'El archivo no tiene indicadores')
    .max(200, 'Demasiados indicadores en un solo archivo'),
});

// ── Modulo de Gestion Humana (Fase 10) ─────────────────────

const ghPersonalBody = z.object({
  nombre: z.string().trim().min(1, 'El nombre es obligatorio').max(200),
  documento: z.string().trim().max(40).optional().default(''),
  cargo: z.string().trim().max(120).optional().default(''),
  campana: z.string().trim().min(1).max(100).default('General'),
  supervisor: z.string().trim().max(200).optional().default(''),
  fecha_ingreso: fechaSchema,
  fecha_salida: z.union([fechaSchema, z.literal(''), z.null()]).optional().default(null),
  motivo_salida: z.string().trim().max(300).optional().default(''),
  costo_hora: z.coerce.number().min(0).max(9999999).optional().default(0),
  horas_mes: z.coerce.number().min(0).max(744).optional().default(192),
  salario: z.coerce.number().min(0).max(999999999).nullable().optional().default(null),
  observaciones: z.string().trim().max(500).optional().default(''),
}).refine(
  (b) => !b.fecha_salida || b.fecha_salida >= b.fecha_ingreso,
  { message: 'La fecha de salida no puede ser anterior a la de ingreso', path: ['fecha_salida'] }
);

const ghPersonalUpdate = z.object({
  nombre: z.string().trim().min(1).max(200).optional(),
  documento: z.string().trim().max(40).optional(),
  cargo: z.string().trim().max(120).optional(),
  campana: z.string().trim().min(1).max(100).optional(),
  supervisor: z.string().trim().max(200).optional(),
  fecha_ingreso: fechaSchema.optional(),
  fecha_salida: z.union([fechaSchema, z.literal(''), z.null()]).optional(),
  motivo_salida: z.string().trim().max(300).optional(),
  costo_hora: z.coerce.number().min(0).max(9999999).optional(),
  horas_mes: z.coerce.number().min(0).max(744).optional(),
  salario: z.coerce.number().min(0).max(999999999).nullable().optional(),
  observaciones: z.string().trim().max(500).optional(),
}).refine((b) => Object.keys(b).length > 0, { message: 'Nada que actualizar' });

const seccionSpecSchema = z.object({
  titulo: z.string().trim().min(1).max(160),
  descripcion: z.string().trim().max(400).optional().default(''),
  cadencia: z.enum(['diaria', 'semanal', 'mensual']),
  periodo: z.enum(['dia', 'semana', 'mes']),
  filaUnica: z.boolean(),
  columnas: z.array(columnaSchema).min(1, 'La seccion necesita al menos una columna').max(60),
  notasExtra: z.array(z.string().max(600)).max(20).optional(),
});

const dashboardConfigBody = z.object({
  cliente: nombreClienteSeccionSchema,
  titulo: z.string().trim().min(1).max(160),
  vista: z
    .object({
      campo: z.string().trim().min(1).max(60),
      label: z.string().trim().min(1).max(60),
      opciones: z
        .array(z.object({ valor: z.string().trim().min(1).max(60), label: z.string().trim().min(1).max(60) }))
        .min(1)
        .max(12),
    })
    .nullish(),
  secciones: z.record(z.string().min(1).max(60), seccionSpecSchema).refine(
    (o) => Object.keys(o).length >= 1 && Object.keys(o).length <= 30,
    { message: 'El dashboard necesita entre 1 y 30 secciones' }
  ),
  layout: z.object({
    kpis: z.array(z.record(z.string(), z.any())).max(30).optional().default([]),
    tabs: z
      .array(
        z.object({
          key: z.string().trim().min(1).max(40),
          label: z.string().trim().min(1).max(60),
          panels: z.array(z.record(z.string(), z.any())).max(30),
          // Fase 75 (hallazgo Fase 74): faltaban aqui -- Zod descarta por
          // defecto cualquier campo no declarado del objeto, asi que un PUT
          // real de config perdia `oculta`/`subtabs` de TODAS las pestanas
          // (ver dashboard-config-seed.js, p.ej. ORLANT: 7 pestanas ocultas
          // + subtabs en flujo/salida/agendamiento/inasistencia/sta).
          oculta: z.boolean().optional(),
          subtabs: z
            .array(
              z.object({
                key: z.string().trim().min(1).max(40),
                label: z.string().trim().min(1).max(60),
                indices: z.array(z.number().int().min(0)).min(1).max(30),
              })
            )
            .max(10)
            .optional(),
        })
      )
      .min(1, 'El dashboard necesita al menos una pestana')
      .max(20),
  }),
});

// Middleware factory: valida req[part] contra el schema; si falla -> 400.
// Fase 284: pestaña «Errores» (errores de agendamiento). La forma; las reglas de
// contenido (alias, sin datos de pacientes, topes) estan en server/errores.js.
const mesSchemaErrores = z.string().trim().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'El mes debe ser AAAA-MM');
const erroresQuery = z.object({ campana: campanaSchema });
const errorCrearBody = z.strictObject({
  campana: campanaSchema,
  mes: mesSchemaErrores,
  asesor: z.string().trim().min(1, 'Elige la asesora').max(120),
  cantidad: z.number().int().min(1).max(500).optional(),
  observacion: z.string().max(1000).optional(),
});
const errorEditarBody = z.strictObject({
  mes: mesSchemaErrores.optional(),
  asesor: z.string().trim().min(1).max(120).optional(),
  cantidad: z.number().int().min(1).max(500).optional(),
  observacion: z.string().max(1000).optional(),
});
const errorPlanBody = z.strictObject({ campana: campanaSchema, mes: mesSchemaErrores, texto: z.string().max(4000) });
// Fase 352 (D): borrar el plan de accion de un mes (solo administrador y Reportes).
const errorPlanBorrarQuery = z.strictObject({ campana: campanaSchema, mes: mesSchemaErrores });
// Fase 286: un solo «Guardar» (error y plan de accion del mes, juntos).
const errorGuardarBody = z.strictObject({
  campana: campanaSchema,
  mes: mesSchemaErrores,
  error: z.strictObject({
    id: z.number().int().positive().optional(),
    asesor: z.string().trim().min(1, 'Elige la asesora').max(120),
    cantidad: z.number().int().min(1).max(500).optional(),
    observacion: z.string().max(1000).optional(),
  }).optional(),
  plan: z.string().max(4000).optional(),
});

// Fase 356: «Sugerencias / Tickets». Texto de 1 a 2.000 caracteres (sin adjuntos).
const TICKET_TEXTO_MAX = 2000;
const TICKET_RUTA_MAX = 200; // Pedido 7 de Edwin (23/11/2026)
const TICKET_ADJUNTO_B64_MAX = Math.ceil((3 * 1024 * 1024) / 3) * 4 + 4; // 3 MB en base64
const TICKET_TIPOS = ['SUGERENCIA', 'PROBLEMA', 'PREGUNTA'];
const TICKET_ESTADOS = ['NUEVO', 'EN_REVISION', 'RESUELTO'];
const ticketTexto = z.string().trim()
  .min(1, 'Escribe la descripción')
  .max(TICKET_TEXTO_MAX, 'La descripción puede tener hasta ' + TICKET_TEXTO_MAX + ' caracteres');
const ticketCrearBody = z.strictObject({
  tipo: z.string({ message: 'Elige el tipo' }).trim().regex(/^[A-Z0-9_]{1,40}$/, 'Elige el tipo'), // Fase 364: lista editable (el servidor revisa que esté activo)
  campana: z.string().trim().min(1, 'Elige la campaña').max(120),
  descripcion: ticketTexto,
  // Pedido 7 de Edwin (23/11/2026): ambos opcionales. El contenido del adjunto lo revisa
  // server/tickets.js (leerAdjunto: PNG, JPG o PDF reales, hasta 3 MB).
  rutaIngreso: z.string().trim().max(TICKET_RUTA_MAX, 'La ruta de ingreso puede tener hasta ' + TICKET_RUTA_MAX + ' caracteres').optional(),
  adjunto: z.strictObject({
    nombre: z.string().trim().min(1).max(200),
    datos: z.string().min(1).max(TICKET_ADJUNTO_B64_MAX, 'El adjunto pesa más de 3 MB'),
  }, { message: 'Adjunto no válido' }).optional(),
});
const ticketRespuestaBody = z.strictObject({
  texto: z.string().trim()
    .min(1, 'Escribe la respuesta')
    .max(TICKET_TEXTO_MAX, 'La respuesta puede tener hasta ' + TICKET_TEXTO_MAX + ' caracteres'),
});
const ticketEstadoBody = z.strictObject({ estado: z.enum(TICKET_ESTADOS, { message: 'Estado no válido' }) });
const ticketsListaQuery = z.strictObject({
  alcance: z.enum(['mios', 'todos']).optional(),
  estado: z.enum(TICKET_ESTADOS).optional(),
  tipo: z.string().trim().regex(/^[A-Z0-9_]{1,40}$/).optional(), // Fase 364
  campana: z.string().trim().min(1).max(120).optional(),
});

// 30/12/2026: pedidos de soporte a Sistemas (server/tickets-soporte.js). Las listas son las mismas del navegador. Al crear no se acepta una prioridad.
const SOPORTE = require('../public/js/tickets-soporte-logic.js');
const { firmaProblema } = require('../public/js/firmas-logic.js'); // 31/12/2026
const _valores = (l) => l.map((x) => x.valor);
const _fallas = _valores(SOPORTE.SOPORTE_PROBLEMAS), _fallasConAntes = _fallas.concat(_valores(SOPORTE.SOPORTE_PROBLEMAS_ANTES));
const soporteCrearBody = z.strictObject({
  problema: z.enum(_fallasConAntes, { message: 'Elige qué pasa' }), // las de antes, por las páginas que ya estaban abiertas
  puede: z.enum(_valores(SOPORTE.SOPORTE_PUEDE), { message: 'Contesta si puedes seguir trabajando' }),
  varios: z.boolean({ message: 'Contesta si le pasa a más personas' }),
  descripcion: ticketTexto,
  paraId: z.number().int().positive().optional(),
  equipo: z.string().trim().min(1).max(200).optional(), // lo revisa tickets-soporte.js (equiposDe)
});
// 30/12/2026: qué cuenta es de cada persona del Inventario (server/inv-enlace.js).
const invEnlaceBody = z.strictObject({ cuentaId: z.number({ message: 'Elige una cuenta' }).int().positive() });
const motivoDe = (falta) => z.strictObject({ motivo: z.string({ message: falta }).trim().min(1, falta).max(500, 'El motivo puede tener hasta 500 caracteres') });
const firmaDesacuerdoBody = motivoDe('Escribe por qué no estás de acuerdo');
const firmaAnularBody = motivoDe('Escribe por qué se anula');
const firmaFirmarBody = z.strictObject({
  leido: z.literal(true, { message: 'Marca la casilla para decir que la leíste' }),
  intento: z.string().regex(/^[A-Za-z0-9_-]{16,64}$/, 'Esa firma no se puede guardar. Cierra y vuelve a abrir el documento.'),
  trazos: z.array(z.array(z.number())).superRefine((t, ctx) => { const no = firmaProblema(t); if (no) ctx.addIssue({ code: 'custom', message: no }); }),
});
const invEnlaceQuitarBody = z.strictObject({ motivo: z.string({ message: 'Escribe por qué se quita' }).trim().min(1, 'Escribe por qué se quita').max(300, 'El motivo puede tener hasta 300 caracteres') });
const soporteFotoBody = z.strictObject({ // el contenido lo revisa tickets-soporte-foto.js: JPG, PNG o WEBP, hasta 5 MB
  nombre: z.string().trim().min(1).max(200),
  datos: z.string().min(1).max(Math.ceil((5 * 1024 * 1024) / 3) * 4 + 4, 'La foto pesa más de 5 MB'),
});
const soporteCambiarBody = z.strictObject({
  version: z.number().int().positive(),
  estado: z.enum(_valores(SOPORTE.SOPORTE_ESTADOS), { message: 'Estado no válido' }).optional(),
  responsable: z.union([z.literal('YO'), z.number().int().positive(), z.null()], { message: 'Responsable no válido' }).optional(),
  prioridad: z.enum(_valores(SOPORTE.SOPORTE_PRIORIDADES), { message: 'Prioridad no válida' }).optional(),
  problema: z.enum(_fallas, { message: 'Falla no válida' }).optional(),
  motivo: z.string().trim().max(SOPORTE.SOPORTE_MOTIVO_MAX, 'El motivo puede tener hasta ' + SOPORTE.SOPORTE_MOTIVO_MAX + ' caracteres').optional(),
});
const soporteListaQuery = z.strictObject({
  alcance: z.enum(['mios']).optional(),
  estado: z.enum(['ABIERTOS', 'TODOS'].concat(_valores(SOPORTE.SOPORTE_ESTADOS))).optional(),
  prioridad: z.enum(_valores(SOPORTE.SOPORTE_PRIORIDADES)).optional(),
  problema: z.enum(_fallasConAntes).optional(),
  responsable: z.enum(['YO', 'NADIE']).optional(),
});
const soportePersonasQuery = z.strictObject({ q: z.string().trim().max(60) });

function validate(schema, part = 'body') {
  return (req, res, next) => {
    const result = schema.safeParse(req[part]);
    if (!result.success) {
      const detalles = result.error.issues.map((i) => ({
        campo: i.path.join('.') || part,
        mensaje: i.message,
      }));
      return res.status(400).json({
        error: detalles[0] ? detalles[0].mensaje : 'Datos invalidos',
        detalles,
      });
    }
    // Reemplaza con la version parseada/normalizada (trim, defaults, coercion).
    // Fase 151: en Express 5 `req.query` es un getter del prototipo y una
    // asignacion simple no tiene efecto -- se define la propiedad en el
    // propio req para que el handler lea la query ya validada.
    Object.defineProperty(req, part, { value: result.data, writable: true, configurable: true, enumerable: true });
    next();
  };
}

module.exports = {
  ROLES,
  PASSWORD_MIN,
  validate,
  TICKET_TEXTO_MAX, TICKET_TIPOS, TICKET_ESTADOS, // Fase 356
  schemas: {
    ticketCrearBody, ticketRespuestaBody, ticketEstadoBody, ticketsListaQuery, // Fase 356
    invEnlaceBody, invEnlaceQuitarBody, firmaDesacuerdoBody, firmaAnularBody, firmaFirmarBody, soporteCrearBody, soporteFotoBody, soporteCambiarBody, soporteListaQuery, soportePersonasQuery, // 30/12/2026
    erroresQuery,
    errorCrearBody,
    errorEditarBody,
    errorPlanBody,
    errorPlanBorrarQuery, // Fase 352 (D)
    errorGuardarBody,
    loginBody,
    createUserBody,
    updateUserBody,
    changePasswordBody,
    changeOwnPasswordBody,
    updatePermsBody,
    versionCuentaBody,
    idParamSchema,
    createMonitoreoBody,
    updateMonitoreoBody,
    corregirAsesorBody, // Fase 333
    revisarNombresBody, enlaceQuery, enlazarBody, deshacerEnlaceBody, // Fase 353
    cambiarFechaMonitoreoBody, // Fase 337
    importarPlantillaBody,
    plantillaDescripcionesBody, // Fase 316
    monitoreoBulkBody,
    codificacionBulkBody,
    updateCodificacionBody,
    metaBody,
    updateMetaBody,
    metaNotaCampanaBody, metaNotaAsesorBody, // 09/12/2026
    umbralBody,
    updateUmbralBody,
    nivelServicioBody,
    updateNivelServicioBody,
    nivelServicioCargaDiariaBody,
    traficoCargaBody,
    traficoSkillMapeoBody,
    traficoWppCargaBody,
    agendasCargaBody,
    agendasFiltrosQuery,
    agendasClasificacionQuery, // Fase 210
    agendasUsuariosBody,
    agendasCodigosBody,
    tipificacionCargaBody,
    tipificacionFiltrosQuery,
    tipificacionTotalesQuery, // Fase 267
    tipificacionMesesQuery, // Fase 267
    tipificacionOpcionesQuery,
    tipificacionSalidaResumenQuery,
    clasificacionAsesoresQuery,
    clasificacionAsesoresBody,
    llamadasUnicasCargaBody,
    llamadasAbandonadasCargaBody, // Fase 191
    llamadasNoConectadasCargaBody, // Fase 194
    llamadasUnicasFiltrosQuery,
    llamadasUnicasOpcionesQuery,
    llamadasSalidaCargaBody,
    llamadasSalidaFiltrosQuery,
    llamadasSalidaOpcionesQuery,
    whatsappTiemposCargaBody,
    whatsappTiemposOpcionesQuery,
    whatsappTiemposRangosQuery,
    skillsWhatsappQuery,
    salidaAsesoresQuery,
    calidadResumenQuery,
    flujoHoraCargaBody, flujoHoraOpcionesQuery, flujoHoraMesQuery, // Fase 196
    eficaciaQuery, // Fase 198
    calidadResumenCargaBody,
    agendasUsuariaQuery, agendasUsuariaCargaBody, // Fase 259
    auroraInasistenciaCargaBody, auroraEncuestasCargaBody, // Fase 306
    auroraLiFlujoCargaBody, auroraLiTipifCargaBody, // Fase 311
    salidaAsesoresBody,
    skillsWhatsappBody,
    encuestasCargaBody,
    encuestasOpcionesQuery,
    encuestasFiltrosQuery,
    encuestasFcrQuery,
    encuestaMonitoreoQuery, // Fase 331
    encuestaMonitoreoBloqueoBody, // Fase 331
    ultimaActualizacionQuery,
    inasistenciaCargaBody,
    inasistenciaFiltrosQuery,
    efectividadAgendamientoCargaBody,
    efectividadAgendamientoOpcionesQuery,
    efectividadAgendamientoRankingQuery,
    aliasAsesorQuery,
    aliasAsesorBody,
    aliasAsesorEditBody,
    efectividadCitasCargaBody,
    efectividadCitasQuery,
    salidaCargaBody,
    salidaQuery,
    calidadQuery,
    cargaBody,
    dashboardConfigBody,
    inventarioItemBody,
    inventarioItemUpdate,
    inventarioMovimientoBody,
    inventarioCargaBody,
    inventarioMovCargaBody,
    gerenciaKpiBody,
    gerenciaKpiUpdate,
    gerenciaCargaBody,
    ghPersonalBody,
    ghPersonalUpdate,
    borradoRangoBody,
  },
};
