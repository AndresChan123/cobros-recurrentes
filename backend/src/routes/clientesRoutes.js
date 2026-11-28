const express = require('express');
const { body, param } = require('express-validator');
const { query } = require('../config/db');
const { verificarToken } = require('../middlewares/auth');
const { validarCampos } = require('../middlewares/validacion');

const router = express.Router();

router.use(verificarToken);

router.get('/', async (req, res, next) => {
  try {
    const busqueda = (req.query.q || '').trim().toLowerCase();
    let sql = `
      SELECT
        c.id,
        c.nombre,
        c.telefono,
        c.correo,
        c.notas,
        c.aviso_privacidad_aceptado,
        c.creado_en,
        COUNT(p.id) AS total_planes
      FROM clientes c
      LEFT JOIN planes p ON p.cliente_id = c.id AND p.activo = TRUE
      WHERE c.activo = TRUE
    `;
    const params = [];

    if (busqueda) {
      params.push(`%${busqueda}%`);
      sql += ` AND (LOWER(c.nombre) LIKE $1 OR LOWER(COALESCE(c.correo, '')) LIKE $1 OR c.telefono LIKE $1)`;
    }

    sql += ` GROUP BY c.id ORDER BY c.nombre ASC`;

    const resultado = await query(sql, params);
    return res.json({
      clientes: resultado.rows.map((fila) => ({
        ...fila,
        total_planes: Number(fila.total_planes || 0)
      }))
    });
  } catch (err) {
    return next(err);
  }
});

router.post(
  '/',
  [
    body('nombre')
      .trim()
      .isLength({ min: 2, max: 150 })
      .withMessage('El nombre del cliente debe tener entre 2 y 150 caracteres.'),
    body('telefono')
      .trim()
      .matches(/^[0-9+\-\s()]{10,20}$/)
      .withMessage('Ingrese un teléfono válido de 10 a 15 dígitos.'),
    body('correo')
      .optional({ values: 'falsy' })
      .trim()
      .isEmail()
      .withMessage('El correo electrónico del cliente no tiene un formato válido.'),
    body('notas')
      .optional()
      .isString()
      .isLength({ max: 1000 })
      .withMessage('Las notas no pueden exceder 1000 caracteres.'),
    body('aviso_privacidad_aceptado')
      .optional()
      .isBoolean()
      .withMessage('El campo de aviso de privacidad debe ser booleano.')
  ],
  validarCampos,
  async (req, res, next) => {
    try {
      const {
        nombre,
        telefono,
        correo = null,
        notas = '',
        aviso_privacidad_aceptado = true
      } = req.body;

      if (aviso_privacidad_aceptado === false) {
        return res.status(400).json({
          error: 'Es obligatorio confirmar la aceptación del aviso de privacidad para registrar al cliente.'
        });
      }

      const telefonoLimpio = telefono.replace(/[^\d+]/g, '');
      const resultado = await query(
        `INSERT INTO clientes (usuario_id, nombre, telefono, correo, notas, aviso_privacidad_aceptado)
         VALUES ($1, $2, $3, $4, $5, TRUE)
         RETURNING id, usuario_id, nombre, telefono, correo, notas, aviso_privacidad_aceptado, creado_en`,
        [req.usuario.id, nombre.trim(), telefonoLimpio, correo ? correo.trim().toLowerCase() : null, notas.trim()]
      );

      return res.status(201).json({
        mensaje: 'Cliente registrado correctamente.',
        cliente: resultado.rows[0]
      });
    } catch (err) {
      return next(err);
    }
  }
);

router.put(
  '/:id',
  [
    param('id').isInt({ min: 1 }).withMessage('Identificador de cliente inválido.'),
    body('nombre')
      .trim()
      .isLength({ min: 2, max: 150 })
      .withMessage('El nombre del cliente debe tener entre 2 y 150 caracteres.'),
    body('telefono')
      .trim()
      .matches(/^[0-9+\-\s()]{10,20}$/)
      .withMessage('Ingrese un teléfono válido de 10 a 15 dígitos.'),
    body('correo')
      .optional({ values: 'falsy' })
      .trim()
      .isEmail()
      .withMessage('El correo electrónico del cliente no tiene un formato válido.'),
    body('notas')
      .optional()
      .isString()
      .isLength({ max: 1000 })
      .withMessage('Las notas no pueden exceder 1000 caracteres.')
  ],
  validarCampos,
  async (req, res, next) => {
    try {
      const clienteId = Number(req.params.id);
      const { nombre, telefono, correo = null, notas = '' } = req.body;
      const telefonoLimpio = telefono.replace(/[^\d+]/g, '');

      const resultado = await query(
        `UPDATE clientes
         SET nombre = $1,
             telefono = $2,
             correo = $3,
             notas = $4,
             actualizado_en = CURRENT_TIMESTAMP
         WHERE id = $5 AND activo = TRUE
         RETURNING id, nombre, telefono, correo, notas, actualizado_en`,
        [nombre.trim(), telefonoLimpio, correo ? correo.trim().toLowerCase() : null, notas.trim(), clienteId]
      );

      if (resultado.rowCount === 0) {
        return res.status(404).json({ error: 'Cliente no encontrado.' });
      }

      return res.json({
        mensaje: 'Datos del cliente actualizados.',
        cliente: resultado.rows[0]
      });
    } catch (err) {
      return next(err);
    }
  }
);

router.delete(
  '/:id',
  [param('id').isInt({ min: 1 }).withMessage('Identificador de cliente inválido.')],
  validarCampos,
  async (req, res, next) => {
    try {
      const clienteId = Number(req.params.id);
      const resultado = await query(
        `UPDATE clientes
         SET activo = FALSE, actualizado_en = CURRENT_TIMESTAMP
         WHERE id = $1 AND activo = TRUE
         RETURNING id`,
        [clienteId]
      );

      if (resultado.rowCount === 0) {
        return res.status(404).json({ error: 'Cliente no encontrado.' });
      }

      await query(
        `UPDATE planes SET activo = FALSE, actualizado_en = CURRENT_TIMESTAMP WHERE cliente_id = $1`,
        [clienteId]
      );

      return res.json({ mensaje: 'Cliente dado de baja correctamente.' });
    } catch (err) {
      return next(err);
    }
  }
);

module.exports = router;
