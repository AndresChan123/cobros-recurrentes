const config = require('./config/env');
const app = require('./app');
const { obtenerPool, cerrarPool } = require('./config/db');
const {
  iniciarCronRecordatorios,
  detenerCronRecordatorios
} = require('./jobs/cronRecordatorios');

async function iniciarServidor() {
  await obtenerPool();
  iniciarCronRecordatorios();

  const servidor = app.listen(config.port, () => {
    console.log(
      `[servidor] API Cobros Recurrentes v1.0.0 activa en puerto ${config.port} (TZ=${config.tz}, entorno=${config.nodeEnv})`
    );
  });

  const apagarOrdenadamente = async (senal) => {
    console.log(`[servidor] Señal ${senal} recibida. Cerrando servicios...`);
    detenerCronRecordatorios();
    servidor.close(async () => {
      await cerrarPool();
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => apagarOrdenadamente('SIGTERM'));
  process.on('SIGINT', () => apagarOrdenadamente('SIGINT'));

  return servidor;
}

if (require.main === module) {
  iniciarServidor().catch((err) => {
    console.error('[servidor] No fue posible iniciar la aplicación:', err);
    process.exit(1);
  });
}

module.exports = { iniciarServidor };
