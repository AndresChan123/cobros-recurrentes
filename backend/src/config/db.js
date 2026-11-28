const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');
const bcrypt = require('bcryptjs');
const config = require('./env');
const { obtenerFechaHoyMerida, sumarDias } = require('../utils/fechas');

let pool = null;
let inicializandoPromesa = null;

async function crearPoolMemoria(conSemilla = true) {
  const { newDb } = require('pg-mem');
  const db = newDb({ autoCreateForeignKeyIndices: true });

  db.public.registerFunction({
    name: 'current_database',
    implementation: () => 'cobros_memoria'
  });

  const pgMem = db.adapters.createPg();
  const memPool = new pgMem.Pool();

  const rutaSchema = path.resolve(__dirname, '../../../db/schema.sql');
  const sqlSchema = fs
    .readFileSync(rutaSchema, 'utf8')
    .replace(/SET TIME ZONE[^;]+;/gi, '');
  await memPool.query(sqlSchema);

  if (conSemilla) {
    await poblarDatosDemostracion(memPool);
  }

  return memPool;
}

async function poblarDatosDemostracion(clientePool) {
  const hoy = obtenerFechaHoyMerida();
  const hashDemo = await bcrypt.hash('DemoCobros2026!', 10);

  await clientePool.query(
    `INSERT INTO usuarios (nombre, correo, password_hash, rol, nombre_negocio)
     VALUES
      ($1, $2, $3, 'dueno', $4),
      ($5, $6, $3, 'encargado', $4)
     ON CONFLICT (correo) DO NOTHING`,
    [
      'Carlos Pech Madera',
      'admin@gimnasio-demo.local',
      hashDemo,
      'Centro Deportivo Kukulcán (Demo)',
      'Mariana Balam Tuz',
      'encargada@gimnasio-demo.local'
    ]
  );

  const clientesDemo = [
    ['Roberto Canul Ek', '529991000101', 'roberto.canul@ejemplo-ficticio.local', 'Membresía matutina de gimnasio.'],
    ['Lucía May Cetina', '529991000102', 'lucia.may@ejemplo-ficticio.local', 'Curso sabatino de inglés nivel B1.'],
    ['Purificadora Agua Clara del Sur', '529991000103', 'jorge.hau@ejemplo-ficticio.local', 'Entrega semanal de 15 garrafones.'],
    ['Artesanías Yucatecas (Local #3)', '529991000104', 'sofia.novelo@ejemplo-ficticio.local', 'Renta mensual del Local #3.'],
    ['Fernando Couoh Poot', '529991000105', 'fernando.couoh@ejemplo-ficticio.local', 'Entrenamiento funcional quincenal.'],
    ['Gabriela Tzuc Chí', '529991000106', 'gabriela.tzuc@ejemplo-ficticio.local', 'Clases de francés vespertino.']
  ];

  for (const [nombre, telefono, correo, notas] of clientesDemo) {
    await clientePool.query(
      `INSERT INTO clientes (usuario_id, nombre, telefono, correo, notas, aviso_privacidad_aceptado)
       VALUES (1, $1, $2, $3, $4, TRUE)`,
      [nombre, telefono, correo, notas]
    );
  }

  const planesDemo = [
    [1, 'Membresía Mensual Gimnasio', 650.0, 'mensual', sumarDias(hoy, -28), sumarDias(hoy, 2), 3],
    [2, 'Colegiatura Mensual Inglés B1', 950.0, 'mensual', sumarDias(hoy, -40), sumarDias(hoy, -10), 3],
    [3, 'Dotación Semanal 15 Garrafones', 375.0, 'semanal', sumarDias(hoy, -12), sumarDias(hoy, -5), 2],
    [4, 'Renta Local Comercial #3', 4800.0, 'mensual', sumarDias(hoy, -45), sumarDias(hoy, -15), 5],
    [5, 'Plan Quincenal Funcional', 420.0, 'quincenal', sumarDias(hoy, -7), sumarDias(hoy, 8), 3],
    [6, 'Mensualidad Francés Básico', 890.0, 'mensual', sumarDias(hoy, -30), sumarDias(hoy, 30), 3]
  ];

  for (const p of planesDemo) {
    await clientePool.query(
      `INSERT INTO planes (cliente_id, concepto, monto, frecuencia, fecha_inicio, siguiente_cobro, dias_recordatorio_previo)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      p
    );
  }

  const pagosDemo = [
    [1, 1, 'Ciclo actual', 650.0, sumarDias(hoy, 2), 'pendiente', null, null, null, '', null],
    [2, 2, 'Mensualidad vencida', 950.0, sumarDias(hoy, -10), 'vencido', null, null, null, '', null],
    [3, 3, 'Semana atrasada', 375.0, sumarDias(hoy, -5), 'vencido', null, null, null, '', null],
    [4, 4, 'Renta atrasada', 4800.0, sumarDias(hoy, -15), 'vencido', null, null, null, '', null],
    [5, 5, 'Quincena en curso', 420.0, sumarDias(hoy, 8), 'pendiente', null, null, null, '', null],
    [6, 6, 'Mes anterior liquidado', 890.0, hoy, 'pagado', new Date().toISOString(), 'transferencia', 'SPEI-DEMO-9081', 'Pago puntual', 1],
    [6, 6, 'Siguiente mensualidad', 890.0, sumarDias(hoy, 30), 'pendiente', null, null, null, '', null]
  ];

  for (const pgItem of pagosDemo) {
    await clientePool.query(
      `INSERT INTO pagos (plan_id, cliente_id, periodo_etiqueta, monto, fecha_vencimiento, estado, fecha_pago, metodo_pago, referencia, notas_pago, registrado_por)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      pgItem
    );
  }

  await clientePool.query(
    `INSERT INTO plantillas_mensaje (codigo, nombre, asunto_correo, cuerpo_correo, mensaje_whatsapp)
     VALUES
      ($1, $2, $3, $4, $5),
      ($6, $7, $8, $9, $10)
     ON CONFLICT (codigo) DO NOTHING`,
    [
      'previo_vencimiento',
      'Recordatorio previo al vencimiento',
      'Recordatorio de próximo pago - {{negocio}}',
      'Hola {{cliente}},\n\nTe recordamos amablemente que tu pago de "{{concepto}}" por ${{monto}} MXN en {{negocio}} vence el día {{fecha_vencimiento}}.\n\nSi ya realizaste tu pago, haz caso omiso de este aviso.',
      'Hola {{cliente}}, te saludamos de *{{negocio}}*. Te recordamos que tu pago de *{{concepto}}* por *${{monto}} MXN* vence el *{{fecha_vencimiento}}*. ¡Gracias!',
      'pago_vencido',
      'Aviso de pago vencido',
      'Aviso importante: pago vencido de {{concepto}} - {{negocio}}',
      'Hola {{cliente}},\n\nNotamos que tu pago correspondiente a "{{concepto}}" por ${{monto}} MXN con fecha límite {{fecha_vencimiento}} presenta {{dias_atraso}} día(s) de atraso.\n\nTe invitamos a ponerte al corriente en {{negocio}}.',
      'Hola {{cliente}}, te escribimos de *{{negocio}}*. Tu pago de *{{concepto}}* por *${{monto}} MXN* venció el *{{fecha_vencimiento}}* ({{dias_atraso}} días de atraso). ¿Nos ayudas a confirmar cuándo pasas a liquidarlo?'
    ]
  );
}

async function obtenerPool() {
  if (pool) return pool;
  if (inicializandoPromesa) return inicializandoPromesa;

  inicializandoPromesa = (async () => {
    if (config.databaseUrl.startsWith('memory://')) {
      const conSemilla = !config.databaseUrl.includes('empty');
      pool = await crearPoolMemoria(conSemilla);
    } else {
      const usarSsl =
        config.nodeEnv === 'production' ||
        config.databaseUrl.includes('sslmode=require') ||
        config.databaseUrl.includes('render.com');

      pool = new Pool({
        connectionString: config.databaseUrl,
        ssl: usarSsl ? { rejectUnauthorized: false } : false,
        max: 20,
        idleTimeoutMillis: 30000
      });
    }
    return pool;
  })();

  try {
    return await inicializandoPromesa;
  } finally {
    inicializandoPromesa = null;
  }
}

async function query(texto, parametros = []) {
  const instancia = await obtenerPool();
  return instancia.query(texto, parametros);
}

async function reiniciarBaseMemoria(conSemilla = true) {
  if (pool && typeof pool.end === 'function') {
    await pool.end().catch(() => {});
  }
  pool = await crearPoolMemoria(conSemilla);
  return pool;
}

async function cerrarPool() {
  if (pool && typeof pool.end === 'function') {
    await pool.end();
  }
  pool = null;
}

module.exports = {
  obtenerPool,
  query,
  reiniciarBaseMemoria,
  cerrarPool,
  poblarDatosDemostracion
};
