const cron = require('node-cron');
const config = require('../config/env');
const { ejecutarRecordatoriosDiarios } = require('../services/recordatoriosService');

let tareaActiva = null;

function iniciarCronRecordatorios() {
  if (tareaActiva) {
    return tareaActiva;
  }

  if (!cron.validate(config.cronSchedule)) {
    console.warn(`[cron] Expresión inválida "${config.cronSchedule}", usando "0 8 * * *".`);
    config.cronSchedule = '0 8 * * *';
  }

  tareaActiva = cron.schedule(
    config.cronSchedule,
    async () => {
      try {
        const res = await ejecutarRecordatoriosDiarios();
        console.log(
          `[cron] Recordatorios ejecutados (${res.fecha}): previos=${res.previos_enviados}, vencidos=${res.vencidos_enviados}`
        );
      } catch (err) {
        console.error('[cron] Error en ejecución diaria de recordatorios:', err.message);
      }
    },
    {
      scheduled: true,
      timezone: config.tz || 'America/Merida'
    }
  );

  return tareaActiva;
}

function detenerCronRecordatorios() {
  if (tareaActiva) {
    tareaActiva.stop();
    tareaActiva = null;
  }
}

module.exports = {
  iniciarCronRecordatorios,
  detenerCronRecordatorios
};
