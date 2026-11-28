const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const rateLimit = require('express-rate-limit');
const { body } = require('express-validator');

const config = require('../config/env');
const { query } = require('../config/db');
const { validarCampos } = require('../middlewares/validacion');
const { verificarToken } = require('../middlewares/auth');

const router = express.Router();

const limitadorLogin = rateLimit({
  windowMs: config.loginLockMinutes * 60 * 1000,
  max: config.nodeEnv === 'test' ? 100 : 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Demasiados intentos desde esta dirección IP. Espere unos minutos antes de volver a intentar.'
  }
});

router.post(
  '/login',
  limitadorLogin,
  [
    body('correo')
      .trim()
      .isEmail()
      .withMessage('Ingrese un correo electrónico válido.')
      .normalizeEmail({ gmail_remove_dots: false }),
    body('password')
      .isString()
      .isLength({ min: 6, max: 128 })
      .withMessage('La contraseña debe tener al menos 6 caracteres.')
  ],
  validarCampos,
  async (req, res, next) => {
    try {
      const correo = req.body.correo.toLowerCase();
      const { password } = req.body;

      const resultado = await query(
        `SELECT id, nombre, correo, password_hash, rol, nombre_negocio, intentos_fallidos, bloqueado_hasta, activo
         FROM usuarios
         WHERE LOWER(correo) = $1
         LIMIT 1`,
        [correo]
      );

      if (resultado.rowCount === 0) {
        return res.status(401).json({
          error: 'Correo o contraseña incorrectos.'
        });
      }

      const usuario = resultado.rows[0];

      if (!usuario.activo) {
        return res.status(403).json({
          error: 'La cuenta se encuentra desactivada. Contacte al administrador.'
        });
      }

      if (usuario.bloqueado_hasta && new Date(usuario.bloqueado_hasta) > new Date()) {
        return res.status(429).json({
          error: `Cuenta bloqueada temporalmente por exceso de intentos fallidos. Intente nuevamente después de ${config.loginLockMinutes} minutos.`
        });
      }

      const coincide = await bcrypt.compare(password, usuario.password_hash);

      if (!coincide) {
        const nuevosIntentos = Number(usuario.intentos_fallidos || 0) + 1;
        const debeBloquear = nuevosIntentos >= config.loginMaxAttempts;
        const bloqueadoHasta = debeBloquear
          ? new Date(Date.now() + config.loginLockMinutes * 60 * 1000).toISOString()
          : null;

        await query(
          `UPDATE usuarios
           SET intentos_fallidos = $1,
               bloqueado_hasta = $2,
               actualizado_en = CURRENT_TIMESTAMP
           WHERE id = $3`,
          [nuevosIntentos, bloqueadoHasta, usuario.id]
        );

        if (debeBloquear) {
          return res.status(429).json({
            error: `Se alcanzó el límite de ${config.loginMaxAttempts} intentos fallidos. Cuenta bloqueada por ${config.loginLockMinutes} minutos.`
          });
        }

        return res.status(401).json({
          error: 'Correo o contraseña incorrectos.',
          intentos_restantes: Math.max(0, config.loginMaxAttempts - nuevosIntentos)
        });
      }

      await query(
        `UPDATE usuarios
         SET intentos_fallidos = 0,
             bloqueado_hasta = NULL,
             actualizado_en = CURRENT_TIMESTAMP
         WHERE id = $1`,
        [usuario.id]
      );

      const token = jwt.sign(
        {
          sub: usuario.id,
          correo: usuario.correo,
          nombre: usuario.nombre,
          rol: usuario.rol,
          nombre_negocio: usuario.nombre_negocio
        },
        config.jwtSecret,
        { expiresIn: config.jwtExpiresIn }
      );

      return res.json({
        mensaje: 'Sesión iniciada correctamente.',
        token,
        expira_en: config.jwtExpiresIn,
        usuario: {
          id: usuario.id,
          nombre: usuario.nombre,
          correo: usuario.correo,
          rol: usuario.rol,
          nombre_negocio: usuario.nombre_negocio
        }
      });
    } catch (err) {
      return next(err);
    }
  }
);

router.get('/perfil', verificarToken, async (req, res, next) => {
  try {
    const resultado = await query(
      `SELECT id, nombre, correo, rol, nombre_negocio, creado_en
       FROM usuarios
       WHERE id = $1 AND activo = TRUE`,
      [req.usuario.id]
    );
    if (resultado.rowCount === 0) {
      return res.status(404).json({ error: 'Usuario no encontrado.' });
    }
    return res.json({ usuario: resultado.rows[0] });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
