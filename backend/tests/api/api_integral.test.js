process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'memory://test';
process.env.TZ = 'America/Merida';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');

const app = require('../../src/app');
const { reiniciarBaseMemoria, cerrarPool } = require('../../src/config/db');
const { configurarTransporteCorreo } = require('../../src/services/recordatoriosService');
const { obtenerFechaHoyMerida, sumarDias } = require('../../src/utils/fechas');

describe('Pruebas integrales de API REST — Cobros Recurrentes v1.0.0', () => {
  let tokenDueno = '';
  let clienteNuevoId = null;
  let cobroInicialId = null;

  before(async () => {
    await reiniciarBaseMemoria(true);
  });

  after(async () => {
    configurarTransporteCorreo(null);
    await cerrarPool();
  });

  it('GET /api/health responde estado ok y zona America/Merida', async () => {
    const res = await request(app).get('/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.estado, 'ok');
    assert.equal(res.body.version, '1.0.0');
    assert.equal(res.body.zona_horaria, 'America/Merida');
    assert.ok(res.headers['x-content-type-options']);
  });

  it('bloquea orígenes no autorizados por CORS y devuelve 404 en rutas inexistentes', async () => {
    const resCors = await request(app)
      .get('/api/health')
      .set('Origin', 'https://sitio-malicioso.ejemplo');
    assert.equal(resCors.status, 403);

    const res404 = await request(app).get('/api/ruta-que-no-existe');
    assert.equal(res404.status, 404);
  });

  it('POST /api/auth/login autentica dueño válido y consulta /api/auth/perfil', async () => {
    const res = await request(app).post('/api/auth/login').send({
      correo: 'admin@gimnasio-demo.local',
      password: 'DemoCobros2026!'
    });

    assert.equal(res.status, 200);
    assert.ok(res.body.token);
    assert.equal(res.body.usuario.rol, 'dueno');
    tokenDueno = res.body.token;

    const resPerfil = await request(app)
      .get('/api/auth/perfil')
      .set('Authorization', `Bearer ${tokenDueno}`);
    assert.equal(resPerfil.status, 200);
    assert.equal(resPerfil.body.usuario.correo, 'admin@gimnasio-demo.local');
  });

  it('aplica límite de intentos fallidos y bloqueo temporal en /api/auth/login', async () => {
    // Usamos la cuenta de encargada para probar 5 intentos fallidos consecutivos
    for (let intento = 1; intento <= 4; intento += 1) {
      const fallo = await request(app).post('/api/auth/login').send({
        correo: 'encargada@gimnasio-demo.local',
        password: 'ClaveIncorrecta999'
      });
      assert.equal(fallo.status, 401);
      assert.equal(fallo.body.intentos_restantes, 5 - intento);
    }

    const bloqueo = await request(app).post('/api/auth/login').send({
      correo: 'encargada@gimnasio-demo.local',
      password: 'ClaveIncorrecta999'
    });
    assert.equal(bloqueo.status, 429);

    // Incluso con contraseña válida sigue bloqueada durante la ventana
    const aunBloqueada = await request(app).post('/api/auth/login').send({
      correo: 'encargada@gimnasio-demo.local',
      password: 'DemoCobros2026!'
    });
    assert.equal(aunBloqueada.status, 429);
  });

  it('rechaza acceso sin JWT o con JWT inválido', async () => {
    const sinToken = await request(app).get('/api/clientes');
    assert.equal(sinToken.status, 401);

    const tokenInvalido = await request(app)
      .get('/api/clientes')
      .set('Authorization', 'Bearer token.falso.invalido');
    assert.equal(tokenInvalido.status, 401);
  });

  it('CRUD de clientes (/api/clientes) con validación y aviso de privacidad', async () => {
    const rechazoPrivacidad = await request(app)
      .post('/api/clientes')
      .set('Authorization', `Bearer ${tokenDueno}`)
      .send({
        nombre: 'Cliente Sin Privacidad',
        telefono: '9994445566',
        aviso_privacidad_aceptado: false
      });
    assert.equal(rechazoPrivacidad.status, 400);

    const invalido = await request(app)
      .post('/api/clientes')
      .set('Authorization', `Bearer ${tokenDueno}`)
      .send({ nombre: 'A', telefono: '123' });
    assert.equal(invalido.status, 400);

    const alta = await request(app)
      .post('/api/clientes')
      .set('Authorization', `Bearer ${tokenDueno}`)
      .send({
        nombre: 'Academia Danza Mérida',
        telefono: '9992223344',
        correo: 'danza@ejemplo-ficticio.local',
        notas: 'Renta salón matutino',
        aviso_privacidad_aceptado: true
      });
    assert.equal(alta.status, 201);
    clienteNuevoId = alta.body.cliente.id;

    const edicion = await request(app)
      .put(`/api/clientes/${clienteNuevoId}`)
      .set('Authorization', `Bearer ${tokenDueno}`)
      .send({
        nombre: 'Academia Danza Mérida Sur',
        telefono: '9992223344',
        correo: 'danza@ejemplo-ficticio.local',
        notas: 'Renta salón matutino actualizada'
      });
    assert.equal(edicion.status, 200);
    assert.equal(edicion.body.cliente.nombre, 'Academia Danza Mérida Sur');

    const busqueda = await request(app)
      .get('/api/clientes?q=danza')
      .set('Authorization', `Bearer ${tokenDueno}`);
    assert.equal(busqueda.status, 200);
    assert.equal(busqueda.body.clientes.length, 1);
  });

  it('asigna plan (/api/planes), calcula siguiente cobro y genera cargo inicial', async () => {
    const fechaInicio = obtenerFechaHoyMerida();
    const resPlan = await request(app)
      .post('/api/planes')
      .set('Authorization', `Bearer ${tokenDueno}`)
      .send({
        cliente_id: clienteNuevoId,
        concepto: 'Renta Quincenal Salón',
        monto: 1500,
        frecuencia: 'quincenal',
        fecha_inicio: fechaInicio,
        dias_recordatorio_previo: 3
      });

    assert.equal(resPlan.status, 201);
    assert.equal(resPlan.body.plan.siguiente_cobro, sumarDias(fechaInicio, 15));
    cobroInicialId = resPlan.body.cobro_inicial.id;

    const planId = resPlan.body.plan.id;
    const upd = await request(app)
      .put(`/api/planes/${planId}`)
      .set('Authorization', `Bearer ${tokenDueno}`)
      .send({
        concepto: 'Renta Quincenal Salón Espejos',
        monto: 1550,
        frecuencia: 'quincenal',
        dias_recordatorio_previo: 4
      });
    assert.equal(upd.status, 200);

    const lista = await request(app)
      .get(`/api/planes?cliente_id=${clienteNuevoId}`)
      .set('Authorization', `Bearer ${tokenDueno}`);
    assert.equal(lista.status, 200);
    assert.equal(lista.body.planes.length, 1);
  });

  it('filtra panel de cobros (/api/cobros) y registra un pago generando el siguiente ciclo', async () => {
    const resVencidos = await request(app)
      .get('/api/cobros?estado=vencido')
      .set('Authorization', `Bearer ${tokenDueno}`);
    assert.equal(resVencidos.status, 200);
    assert.ok(resVencidos.body.cobros.length >= 3);
    assert.ok(resVencidos.body.cobros.every((c) => c.estado === 'vencido'));

    const resPago = await request(app)
      .post(`/api/cobros/${cobroInicialId}/pagar`)
      .set('Authorization', `Bearer ${tokenDueno}`)
      .send({
        metodo_pago: 'transferencia',
        referencia: 'SPEI-PRUEBA-01',
        notas_pago: 'Liquidado en prueba API'
      });
    assert.equal(resPago.status, 200);
    assert.equal(resPago.body.pago.estado, 'pagado');
    assert.ok(resPago.body.siguiente_cobro);

    // Segundo intento de pagar el mismo cobro debe rechazarse
    const doblePago = await request(app)
      .post(`/api/cobros/${cobroInicialId}/pagar`)
      .set('Authorization', `Bearer ${tokenDueno}`)
      .send({ metodo_pago: 'efectivo' });
    assert.equal(doblePago.status, 400);

    const resHistorial = await request(app)
      .get('/api/cobros/historial')
      .set('Authorization', `Bearer ${tokenDueno}`);
    assert.equal(resHistorial.status, 200);
    assert.ok(resHistorial.body.historial.some((h) => h.referencia === 'SPEI-PRUEBA-01'));
  });

  it('edita plantillas, ejecuta recordatorios diarios sin duplicar y envía aviso manual', async () => {
    const correosEnviados = [];
    configurarTransporteCorreo({
      async sendMail(opciones) {
        correosEnviados.push(opciones);
        return { messageId: `<mock-${correosEnviados.length}@local>` };
      }
    });

    const getPlantillas = await request(app)
      .get('/api/recordatorios/plantillas')
      .set('Authorization', `Bearer ${tokenDueno}`);
    assert.equal(getPlantillas.status, 200);
    assert.equal(getPlantillas.body.plantillas.length, 2);

    const putPlantilla = await request(app)
      .put('/api/recordatorios/plantillas/previo_vencimiento')
      .set('Authorization', `Bearer ${tokenDueno}`)
      .send({
        asunto_correo: 'Próximo vencimiento en {{negocio}}',
        cuerpo_correo: 'Estimado {{cliente}}, tu {{concepto}} por ${{monto}} vence el {{fecha_vencimiento}}.',
        mensaje_whatsapp: 'Hola {{cliente}}, tu {{concepto}} de ${{monto}} vence el {{fecha_vencimiento}}.'
      });
    assert.equal(putPlantilla.status, 200);

    const ejecucion1 = await request(app)
      .post('/api/recordatorios/ejecutar')
      .set('Authorization', `Bearer ${tokenDueno}`);
    assert.equal(ejecucion1.status, 200);
    assert.ok(ejecucion1.body.resultado.previos_enviados >= 1);
    assert.ok(ejecucion1.body.resultado.vencidos_enviados >= 3);

    // Segunda ejecución el mismo día no reenvía duplicados
    const ejecucion2 = await request(app)
      .post('/api/recordatorios/ejecutar')
      .set('Authorization', `Bearer ${tokenDueno}`);
    assert.equal(ejecucion2.status, 200);
    assert.equal(ejecucion2.body.resultado.previos_enviados, 0);
    assert.equal(ejecucion2.body.resultado.vencidos_enviados, 0);

    // Envío manual de cobro #1 y enlace wa.me
    const manual = await request(app)
      .post('/api/recordatorios/1/enviar')
      .set('Authorization', `Bearer ${tokenDueno}`);
    assert.equal(manual.status, 200);
    assert.match(manual.body.enlace_whatsapp, /^https:\/\/wa\.me\/529991000101\?text=/);

    const bitacora = await request(app)
      .get('/api/recordatorios/bitacora')
      .set('Authorization', `Bearer ${tokenDueno}`);
    assert.equal(bitacora.status, 200);
    assert.ok(bitacora.body.bitacora.length >= 4);
  });

  it('genera reporte de cartera vencida cuadrando con el panel y exporta Excel y PDF', async () => {
    const [panel, reporte] = await Promise.all([
      request(app).get('/api/cobros?estado=vencido').set('Authorization', `Bearer ${tokenDueno}`),
      request(app).get('/api/reportes/cartera-vencida').set('Authorization', `Bearer ${tokenDueno}`)
    ]);

    assert.equal(reporte.status, 200);
    assert.equal(reporte.body.resumen.total_adeudado, panel.body.resumen.monto_vencido);
    assert.ok(reporte.body.deudores.every((d) => d.dias_atraso > 0));

    const excel = await request(app)
      .get('/api/reportes/cartera-vencida/excel')
      .set('Authorization', `Bearer ${tokenDueno}`)
      .buffer(true)
      .parse((res, cb) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    assert.equal(excel.status, 200);
    assert.match(excel.headers['content-type'], /spreadsheetml/);
    assert.ok(excel.body.length > 1000);

    const pdf = await request(app)
      .get('/api/reportes/cartera-vencida/pdf')
      .set('Authorization', `Bearer ${tokenDueno}`)
      .buffer(true)
      .parse((res, cb) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    assert.equal(pdf.status, 200);
    assert.match(pdf.headers['content-type'], /application\/pdf/);
    assert.equal(pdf.body.subarray(0, 4).toString('utf8'), '%PDF');
  });

  it('permite dar de baja lógica a un cliente', async () => {
    const baja = await request(app)
      .delete(`/api/clientes/${clienteNuevoId}`)
      .set('Authorization', `Bearer ${tokenDueno}`);
    assert.equal(baja.status, 200);
  });
});
