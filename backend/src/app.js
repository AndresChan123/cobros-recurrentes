const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const rateLimit = require('express-rate-limit');

const config = require('./config/env');
const { obtenerFechaHoyMerida } = require('./utils/fechas');

const authRoutes = require('./routes/authRoutes');
const clientesRoutes = require('./routes/clientesRoutes');
const planesRoutes = require('./routes/planesRoutes');
const cobrosRoutes = require('./routes/cobrosRoutes');
const recordatoriosRoutes = require('./routes/recordatoriosRoutes');
const reportesRoutes = require('./routes/reportesRoutes');

const app = express();

// Confía en el primer proxy inverso (ej. Render / Cloudflare)
app.set('trust proxy', 1);

// Cabeceras de seguridad OWASP mediante Helmet
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:'],
        connectSrc: ["'self'", config.frontendUrl]
      }
    },
    crossOriginResourcePolicy: { policy: 'same-site' }
  })
);

// Configuración de CORS restringida al dominio declarado en FRONTEND_URL
const origenesPermitidos = config.frontendUrl
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      // Permite peticiones del mismo origen o sin cabecera Origin (salud / servidor a servidor)
      if (!origin || origenesPermitidos.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error('Origen no autorizado por política CORS'));
    },
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: true
  })
);

// Límite general de peticiones para prevenir abuso de la API
const limitadorGeneral = rateLimit({
  windowMs: 60 * 1000,
  max: config.nodeEnv === 'test' ? 2000 : 300,
  standardHeaders: true,
  legacyHeaders: false
});
app.use('/api', limitadorGeneral);

// Límite de tamaño de carga JSON para mitigar ataques de agotamiento de memoria
app.use(express.json({ limit: '100kb' }));

// Ruta de verificación de salud y estado operativo
app.get('/api/health', (_req, res) => {
  res.json({
    estado: 'ok',
    version: '1.0.0',
    zona_horaria: config.tz,
    fecha_local: obtenerFechaHoyMerida()
  });
});

// Rutas principales de la API REST
app.use('/api/auth', authRoutes);
app.use('/api/clientes', clientesRoutes);
app.use('/api/planes', planesRoutes);
app.use('/api/cobros', cobrosRoutes);
app.use('/api/recordatorios', recordatoriosRoutes);
app.use('/api/reportes', reportesRoutes);

// Servir archivos estáticos del frontend cuando se ejecuta de forma integrada
const rutaFrontend = path.resolve(__dirname, '../../frontend');
app.use(express.static(rutaFrontend));

app.get('/', (_req, res) => {
  res.sendFile(path.join(rutaFrontend, 'index.html'));
});

// Manejador de rutas API inexistentes
app.use('/api/*', (_req, res) => {
  res.status(404).json({ error: 'Ruta de API no encontrada.' });
});

// Manejador centralizado de errores (sin exponer trazas internas en producción)
app.use((err, _req, res, _next) => {
  if (err && err.message === 'Origen no autorizado por política CORS') {
    return res.status(403).json({ error: err.message });
  }
  const codigo = err.status || 500;
  const mensaje =
    config.nodeEnv === 'production' && codigo === 500
      ? 'Error interno del servidor.'
      : err.message || 'Error interno del servidor.';

  return res.status(codigo).json({ error: mensaje });
});

module.exports = app;
