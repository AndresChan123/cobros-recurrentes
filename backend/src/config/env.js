const path = require('path');
const fs = require('fs');
const dotenv = require('dotenv');

// Carga primero variables desde la raíz del proyecto o carpeta backend si existen
const rutaEnvRaiz = path.resolve(__dirname, '../../../.env');
const rutaEnvBackend = path.resolve(__dirname, '../../.env');

if (fs.existsSync(rutaEnvRaiz)) {
  dotenv.config({ path: rutaEnvRaiz });
} else if (fs.existsSync(rutaEnvBackend)) {
  dotenv.config({ path: rutaEnvBackend });
}

process.env.TZ = process.env.TZ || 'America/Merida';

const entorno = process.env.NODE_ENV || 'development';

const config = {
  nodeEnv: entorno,
  port: Number(process.env.PORT || 4000),
  tz: process.env.TZ,
  databaseUrl:
    process.env.DATABASE_URL ||
    (entorno === 'test' ? 'memory://test' : 'memory://demo'),
  jwtSecret:
    process.env.JWT_SECRET ||
    (entorno === 'production'
      ? ''
      : 'secreto_desarrollo_local_ficticio_no_usar_en_produccion_2026'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '8h',
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:4000',
  smtp: {
    host: process.env.SMTP_HOST || 'smtp.ejemplo-proveedor.local',
    port: Number(process.env.SMTP_PORT || 587),
    user: process.env.SMTP_USER || 'notificaciones@ejemplo-negocio.local',
    pass: process.env.SMTP_PASS || 'clave_smtp_ficticia',
    from:
      process.env.SMTP_FROM ||
      'Cobros PyME Local <notificaciones@ejemplo-negocio.local>'
  },
  cronSchedule: process.env.CRON_SCHEDULE || '0 8 * * *',
  pausarRecordatorios: process.env.PAUSAR_RECORDATORIOS === 'true',
  diasAvisoPrevioDefault: Number(process.env.DIAS_AVISO_PREVIO || 3),
  loginMaxAttempts: Number(process.env.LOGIN_MAX_ATTEMPTS || 5),
  loginLockMinutes: Number(process.env.LOGIN_LOCK_MINUTES || 15)
};

if (config.nodeEnv === 'production' && !config.jwtSecret) {
  throw new Error('Falta configurar JWT_SECRET en entorno de producción.');
}

module.exports = config;
