process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'memory://empty';
process.env.TZ = 'America/Merida';

const fs = require('fs');
const path = require('path');
const { describe, it, after } = require('node:test');
const assert = require('node:assert/strict');

const config = require('../../src/config/env');
const { cerrarPool } = require('../../src/config/db');
const {
  ejecutarRecordatoriosDiarios,
  enviarCorreoTransaccional,
  construirMensajesParaCobro
} = require('../../src/services/recordatoriosService');
const {
  iniciarCronRecordatorios,
  detenerCronRecordatorios
} = require('../../src/jobs/cronRecordatorios');

describe('Servicios de recordatorios, rollback y pares de migraciones SQL', () => {
  after(async () => {
    config.pausarRecordatorios = false;
    config.cronSchedule = '0 8 * * *';
    detenerCronRecordatorios();
    await cerrarPool();
  });

  it('verifica que todas las migraciones numeradas tengan su script .up.sql y .down.sql', () => {
    const dirMigraciones = path.resolve(__dirname, '../../../db/migrations');
    const archivosUp = fs.readdirSync(dirMigraciones).filter((f) => f.endsWith('.up.sql')).sort();
    assert.ok(archivosUp.length >= 3);

    for (const archivoUp of archivosUp) {
      const archivoDown = archivoUp.replace('.up.sql', '.down.sql');
      const rutaDown = path.join(dirMigraciones, archivoDown);
      assert.ok(fs.existsSync(rutaDown), `Falta script de reversa: ${archivoDown}`);

      const sqlUp = fs.readFileSync(path.join(dirMigraciones, archivoUp), 'utf8');
      const sqlDown = fs.readFileSync(rutaDown, 'utf8');
      assert.match(sqlUp, /CREATE TABLE/i);
      assert.match(sqlDown, /DROP TABLE/i);
    }
  });

  it('respeta la bandera PAUSAR_RECORDATORIOS durante ventanas de rollback', async () => {
    config.pausarRecordatorios = true;
    const res = await ejecutarRecordatoriosDiarios('2026-12-23');
    assert.equal(res.pausado, true);
    assert.equal(res.previos_enviados, 0);
    assert.equal(res.vencidos_enviados, 0);
    config.pausarRecordatorios = false;
  });

  it('maneja envíos sin correo registrado, simulación SMTP y plantillas de respaldo', async () => {
    const sinCorreo = await enviarCorreoTransaccional({
      para: '',
      asunto: 'Prueba',
      texto: 'Cuerpo'
    });
    assert.equal(sinCorreo.enviado, false);
    assert.equal(sinCorreo.estado, 'omitido');

    const simulado = await enviarCorreoTransaccional({
      para: 'cliente@ejemplo.local',
      asunto: 'Aviso',
      texto: 'Hola'
    });
    assert.equal(simulado.enviado, true);
    assert.equal(simulado.estado, 'simulado');

    const msgFallback = construirMensajesParaCobro(
      {
        cliente_nombre: 'Pedro',
        nombre_negocio: 'Purificadora Sur',
        concepto: 'Garrafones',
        monto: 300,
        fecha_vencimiento: '2026-12-01',
        cliente_telefono: '9991112233'
      },
      null,
      '2026-12-05'
    );
    assert.equal(msgFallback.diasAtraso, 4);
    assert.match(msgFallback.enlaceWhatsapp, /^https:\/\/wa\.me\/529991112233\?text=/);
  });

  it('corrige automáticamente una expresión CRON_SCHEDULE inválida al iniciar el planificador', () => {
    detenerCronRecordatorios();
    config.cronSchedule = 'expresion-cron-invalida';
    const tarea = iniciarCronRecordatorios();
    assert.ok(tarea);
    assert.equal(config.cronSchedule, '0 8 * * *');
    detenerCronRecordatorios();
  });
});
