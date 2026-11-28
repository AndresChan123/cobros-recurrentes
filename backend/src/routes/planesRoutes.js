const express = require('express');
const { body, param } = require('express-validator');
const { query } = require('../config/db');
const { verificarToken } = require('../middlewares/auth');
const { validarCampos } = require('../middlewares/validacion');
const {
  normalizarFechaISO,
  calcularSiguienteFechaCobro,
  determinarEstadoCobro
} = require('../utils/fechas');

const router = express.Router();

router.use(verificarToken);

router.get('/', async (req, res, next) => {
  try {
    const clienteId = req.query.cliente_id ? Number(req.query.cliente_id) : null;
    let sql = `
      SELECT
        pl.id,
        pl.cliente_id,
        cl.nombre AS cliente_nombre,
        cl.telefono AS cliente_telefono,
        pl.concepto,
        pl.monto,
        pl.frecuencia,
        pl.fecha_inicio,
        pl.siguiente_cobro,
        pl.dias_recordatorio_previo,
        pl.activo,
        pl.creado_en
      FROM planes pl
      INNER JOIN clientes cl ON cl.id = pl.cliente_id
      WHERE pl.activo = TRUE AND cl.activo = TRUE
    `;
    const params = [];

    if (clienteId) {
      params.push(clienteId);
      sql += ` AND pl.cliente_id = $1`;
    }

    sql += ` ORDER BY pl.siguiente_cobro ASC, cl.nombre ASC`;

    const resultado = await query(sql, params);
    return res.json({
      planes: resultado.rows.map((p) => ({
        ...p,
        monto: Number(p.monto),
        fecha_inicio: normalizarFechaISO(p.fecha_inicio),
        siguiente_cobro: normalizarFechaISO(p.siguiente_cobro)
      }))
    });
  } catch (err) {
    return next(err);
  }
});

router.post(
  '/',
  [
    body('cliente_id').isInt({ min: 1 }).withMessage('Seleccione un cliente válido.'),
    body('concepto')
      .trim()
      .isLength({ min: 2, max: 150 })
      .withMessage('Indique el concepto del plan (2 a 150 caracteres).'),
    body('monto')
      .isFloat({ gt: 0, max: 9999999 })
      .withMessage('El monto debe ser un número mayor a 0.'),
    body('frecuencia')
      .isIn(['semanal', 'quincenal', 'mensual'])
      .withMessage('La frecuencia debe ser semanal, quincenal o mensual.'),
    body('fecha_inicio')
      .matches(/^\d{4}-\d{2}-\d{2}$/)
      .withMessage('La fecha de inicio debe tener formato YYYY-MM-DD.'),
    body('dias_recordatorio_previo')
      .optional()
      .isInt({ min: 0, max: 15 })
      .withMessage('Los días de recordatorio previo deben estar entre 0 y 15.')
  ],
  validarCampos,
  async (req, res, next) => {
    try {
      const {
        cliente_id,
        concepto,
        monto,
        frecuencia,
        fecha_inicio,
        dias_recordatorio_previo = 3
      } = req.body;

      const clienteRes = await query(
        `SELECT id, nombre FROM clientes WHERE id = $1 AND activo = TRUE`,
        [Number(cliente_id)]
      );
      if (clienteRes.rowCount === 0) {
        return res.status(404).json({ error: 'El cliente seleccionado no existe o está inactivo.' });
      }

      const fechaInicioISO = normalizarFechaISO(fecha_inicio);
      const siguienteCobroISO = calcularSiguienteFechaCobro(fechaInicioISO, frecuencia);
      const montoRedondeado = Number(Number(monto).toFixed(2));

      const planRes = await query(
        `INSERT INTO planes (cliente_id, concepto, monto, frecuencia, fecha_inicio, siguiente_cobro, dias_recordatorio_previo)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING id, cliente_id, concepto, monto, frecuencia, fecha_inicio, siguiente_cobro, dias_recordatorio_previo, creado_en`,
        [
          Number(cliente_id),
          concepto.trim(),
          montoRedondeado,
          frecuencia,
          fechaInicioISO,
          siguienteCobroISO,
          Number(dias_recordatorio_previo)
        ]
      );

      const plan = planRes.rows[0];
      const estadoInicial = determinarEstadoCobro(siguienteCobroISO, 'pendiente');

      const cobroRes = await query(
        `INSERT INTO pagos (plan_id, cliente_id, periodo_etiqueta, monto, fecha_vencimiento, estado)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, fecha_vencimiento, estado, monto`,
        [
          plan.id,
          Number(cliente_id),
          `Ciclo ${frecuencia}`,
          montoRedondeado,
          siguienteCobroISO,
          estadoInicial
        ]
      );

      return res.status(201).json({
        mensaje: 'Plan de cobro asignado y primer cargo programado.',
        plan: {
          ...plan,
          monto: Number(plan.monto),
          fecha_inicio: normalizarFechaISO(plan.fecha_inicio),
          siguiente_cobro: normalizarFechaISO(plan.siguiente_cobro)
        },
        cobro_inicial: {
          ...cobroRes.rows[0],
          monto: Number(cobroRes.rows[0].monto),
          fecha_vencimiento: normalizarFechaISO(cobroRes.rows[0].fecha_vencimiento)
        }
      });
    } catch (err) {
      return next(err);
    }
  }
);

router.put(
  '/:id',
  [
    param('id').isInt({ min: 1 }).withMessage('Identificador de plan inválido.'),
    body('concepto')
      .trim()
      .isLength({ min: 2, max: 150 })
      .withMessage('Indique el concepto del plan.'),
    body('monto')
      .isFloat({ gt: 0, max: 9999999 })
      .withMessage('El monto debe ser mayor a 0.'),
    body('frecuencia')
      .isIn(['semanal', 'quincenal', 'mensual'])
      .withMessage('La frecuencia debe ser semanal, quincenal o mensual.'),
    body('dias_recordatorio_previo')
      .optional()
      .isInt({ min: 0, max: 15 })
      .withMessage('Los días de recordatorio previo deben estar entre 0 y 15.')
  ],
  validarCampos,
  async (req, res, next) => {
    try {
      const planId = Number(req.params.id);
      const { concepto, monto, frecuencia, dias_recordatorio_previo = 3 } = req.body;
      const montoRedondeado = Number(Number(monto).toFixed(2));

      const resultado = await query(
        `UPDATE planes
         SET concepto = $1,
             monto = $2,
             frecuencia = $3,
             dias_recordatorio_previo = $4,
             actualizado_en = CURRENT_TIMESTAMP
         WHERE id = $5 AND activo = TRUE
         RETURNING id, cliente_id, concepto, monto, frecuencia, fecha_inicio, siguiente_cobro, dias_recordatorio_previo`,
        [concepto.trim(), montoRedondeado, frecuencia, Number(dias_recordatorio_previo), planId]
      );

      if (resultado.rowCount === 0) {
        return res.status(404).json({ error: 'Plan no encontrado.' });
      }

      return res.json({
        mensaje: 'Plan actualizado correctamente.',
        plan: {
          ...resultado.rows[0],
          monto: Number(resultado.rows[0].monto),
          fecha_inicio: normalizarFechaISO(resultado.rows[0].fecha_inicio),
          siguiente_cobro: normalizarFechaISO(resultado.rows[0].siguiente_cobro)
        }
      });
    } catch (err) {
      return next(err);
    }
  }
);

module.exports = router;
