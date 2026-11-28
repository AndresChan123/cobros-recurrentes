const express = require('express');
const { body, param, query: checkQuery } = require('express-validator');
const { query } = require('../config/db');
const { verificarToken } = require('../middlewares/auth');
const { validarCampos } = require('../middlewares/validacion');
const {
  obtenerFechaHoyMerida,
  normalizarFechaISO,
  calcularSiguienteFechaCobro,
  calcularDiasAtraso,
  determinarEstadoCobro
} = require('../utils/fechas');
const {
  sincronizarCobrosVencidos,
  obtenerMapaPlantillas,
  construirMensajesParaCobro
} = require('../services/recordatoriosService');

const router = express.Router();

router.use(verificarToken);

router.get(
  '/',
  [
    checkQuery('estado')
      .optional()
      .isIn(['todos', 'pendiente', 'pagado', 'vencido'])
      .withMessage('Filtro de estado inválido.')
  ],
  validarCampos,
  async (req, res, next) => {
    try {
      const hoyISO = obtenerFechaHoyMerida();
      await sincronizarCobrosVencidos(hoyISO);
      const plantillas = await obtenerMapaPlantillas();

      const filtroEstado = req.query.estado || 'todos';
      const busqueda = (req.query.q || '').trim().toLowerCase();

      const params = [];
      let sql = `
        SELECT
          pg.id,
          pg.plan_id,
          pg.cliente_id,
          pg.periodo_etiqueta,
          pg.monto,
          pg.fecha_vencimiento,
          pg.estado,
          pg.fecha_pago,
          pg.metodo_pago,
          pg.referencia,
          pg.notas_pago,
          pl.concepto,
          pl.frecuencia,
          cl.nombre AS cliente_nombre,
          cl.telefono AS cliente_telefono,
          cl.correo AS cliente_correo,
          us.nombre_negocio
        FROM pagos pg
        INNER JOIN planes pl ON pl.id = pg.plan_id
        INNER JOIN clientes cl ON cl.id = pg.cliente_id
        INNER JOIN usuarios us ON us.id = cl.usuario_id
        WHERE cl.activo = TRUE
      `;

      if (filtroEstado !== 'todos') {
        params.push(filtroEstado);
        sql += ` AND pg.estado = $${params.length}`;
      }

      if (busqueda) {
        params.push(`%${busqueda}%`);
        sql += ` AND (LOWER(cl.nombre) LIKE $${params.length} OR LOWER(pl.concepto) LIKE $${params.length})`;
      }

      sql += ` ORDER BY CASE pg.estado WHEN 'vencido' THEN 1 WHEN 'pendiente' THEN 2 ELSE 3 END, pg.fecha_vencimiento ASC, pg.id DESC`;

      const resultado = await query(sql, params);

      // Totales generales del negocio para las tarjetas del panel
      const resTotales = await query(`
        SELECT pg.estado, pg.monto
        FROM pagos pg
        INNER JOIN clientes cl ON cl.id = pg.cliente_id
        WHERE cl.activo = TRUE
      `);

      const resumen = {
        pendientes: 0,
        vencidos: 0,
        pagados: 0,
        monto_pendiente: 0,
        monto_vencido: 0,
        monto_pagado: 0
      };

      for (const r of resTotales.rows) {
        const m = Number(r.monto || 0);
        if (r.estado === 'pendiente') {
          resumen.pendientes += 1;
          resumen.monto_pendiente = Number((resumen.monto_pendiente + m).toFixed(2));
        } else if (r.estado === 'vencido') {
          resumen.vencidos += 1;
          resumen.monto_vencido = Number((resumen.monto_vencido + m).toFixed(2));
        } else if (r.estado === 'pagado') {
          resumen.pagados += 1;
          resumen.monto_pagado = Number((resumen.monto_pagado + m).toFixed(2));
        }
      }

      const cobros = resultado.rows.map((fila) => {
        const fechaVenc = normalizarFechaISO(fila.fecha_vencimiento);
        const diasAtraso = fila.estado === 'vencido' ? calcularDiasAtraso(fechaVenc, hoyISO) : 0;
        const tipoPlantilla = fila.estado === 'vencido' ? 'pago_vencido' : 'previo_vencimiento';
        const mensajes = construirMensajesParaCobro(fila, plantillas[tipoPlantilla], hoyISO);

        return {
          id: fila.id,
          plan_id: fila.plan_id,
          cliente_id: fila.cliente_id,
          cliente_nombre: fila.cliente_nombre,
          cliente_telefono: fila.cliente_telefono,
          cliente_correo: fila.cliente_correo,
          concepto: fila.concepto,
          frecuencia: fila.frecuencia,
          periodo_etiqueta: fila.periodo_etiqueta,
          monto: Number(fila.monto),
          fecha_vencimiento: fechaVenc,
          estado: fila.estado,
          dias_atraso: diasAtraso,
          fecha_pago: fila.fecha_pago,
          metodo_pago: fila.metodo_pago,
          referencia: fila.referencia,
          notas_pago: fila.notas_pago,
          enlace_whatsapp: mensajes.enlaceWhatsapp
        };
      });

      return res.json({
        fecha_corte: hoyISO,
        resumen,
        cobros
      });
    } catch (err) {
      return next(err);
    }
  }
);

router.get('/historial', async (_req, res, next) => {
  try {
    const resultado = await query(`
      SELECT
        pg.id,
        pg.monto,
        pg.fecha_vencimiento,
        pg.fecha_pago,
        pg.metodo_pago,
        pg.referencia,
        pg.notas_pago,
        pl.concepto,
        pl.frecuencia,
        cl.nombre AS cliente_nombre
      FROM pagos pg
      INNER JOIN planes pl ON pl.id = pg.plan_id
      INNER JOIN clientes cl ON cl.id = pg.cliente_id
      WHERE pg.estado = 'pagado'
      ORDER BY pg.fecha_pago DESC, pg.id DESC
    `);

    return res.json({
      historial: resultado.rows.map((h) => ({
        ...h,
        monto: Number(h.monto),
        fecha_vencimiento: normalizarFechaISO(h.fecha_vencimiento)
      }))
    });
  } catch (err) {
    return next(err);
  }
});

router.post(
  '/:id/pagar',
  [
    param('id').isInt({ min: 1 }).withMessage('Identificador de cobro inválido.'),
    body('metodo_pago')
      .optional()
      .isIn(['efectivo', 'transferencia', 'tarjeta', 'otro'])
      .withMessage('Método de pago no válido.'),
    body('referencia')
      .optional()
      .isString()
      .isLength({ max: 120 })
      .withMessage('La referencia no puede superar 120 caracteres.'),
    body('notas_pago')
      .optional()
      .isString()
      .isLength({ max: 500 })
      .withMessage('Las notas del pago no pueden superar 500 caracteres.')
  ],
  validarCampos,
  async (req, res, next) => {
    try {
      const cobroId = Number(req.params.id);
      const { metodo_pago = 'efectivo', referencia = '', notas_pago = '' } = req.body;

      const cobroExistenteRes = await query(
        `SELECT pg.id, pg.plan_id, pg.cliente_id, pg.monto, pg.fecha_vencimiento, pg.estado,
                pl.frecuencia, pl.concepto, pl.activo AS plan_activo
         FROM pagos pg
         INNER JOIN planes pl ON pl.id = pg.plan_id
         WHERE pg.id = $1`,
        [cobroId]
      );

      if (cobroExistenteRes.rowCount === 0) {
        return res.status(404).json({ error: 'El cobro indicado no existe.' });
      }

      const cobroActual = cobroExistenteRes.rows[0];
      if (cobroActual.estado === 'pagado') {
        return res.status(400).json({ error: 'Este cobro ya fue registrado como pagado anteriormente.' });
      }

      const pagoActualizadoRes = await query(
        `UPDATE pagos
         SET estado = 'pagado',
             fecha_pago = CURRENT_TIMESTAMP,
             metodo_pago = $1,
             referencia = $2,
             notas_pago = $3,
             registrado_por = $4,
             actualizado_en = CURRENT_TIMESTAMP
         WHERE id = $5
         RETURNING id, plan_id, cliente_id, monto, fecha_vencimiento, estado, fecha_pago, metodo_pago, referencia, notas_pago`,
        [metodo_pago, referencia.trim() || null, notas_pago.trim(), req.usuario.id, cobroId]
      );

      let siguienteCobroGenerado = null;

      if (cobroActual.plan_activo) {
        const fechaBase = normalizarFechaISO(cobroActual.fecha_vencimiento);
        const nuevaFechaSiguiente = calcularSiguienteFechaCobro(fechaBase, cobroActual.frecuencia);

        await query(
          `UPDATE planes
           SET siguiente_cobro = $1, actualizado_en = CURRENT_TIMESTAMP
           WHERE id = $2`,
          [nuevaFechaSiguiente, cobroActual.plan_id]
        );

        // Verifica si ya existe un cargo pendiente o vencido para esa misma fecha en el plan
        const duplicadoRes = await query(
          `SELECT id FROM pagos
           WHERE plan_id = $1 AND fecha_vencimiento = $2 AND estado IN ('pendiente', 'vencido')
           LIMIT 1`,
          [cobroActual.plan_id, nuevaFechaSiguiente]
        );

        if (duplicadoRes.rowCount === 0) {
          const estadoNuevo = determinarEstadoCobro(nuevaFechaSiguiente, 'pendiente');
          const nuevoCobroRes = await query(
            `INSERT INTO pagos (plan_id, cliente_id, periodo_etiqueta, monto, fecha_vencimiento, estado)
             VALUES ($1, $2, $3, $4, $5, $6)
             RETURNING id, plan_id, cliente_id, monto, fecha_vencimiento, estado`,
            [
              cobroActual.plan_id,
              cobroActual.cliente_id,
              `Siguiente ciclo (${cobroActual.frecuencia})`,
              Number(cobroActual.monto),
              nuevaFechaSiguiente,
              estadoNuevo
            ]
          );
          siguienteCobroGenerado = {
            ...nuevoCobroRes.rows[0],
            monto: Number(nuevoCobroRes.rows[0].monto),
            fecha_vencimiento: normalizarFechaISO(nuevoCobroRes.rows[0].fecha_vencimiento)
          };
        }
      }

      const pagoFinal = pagoActualizadoRes.rows[0];
      return res.json({
        mensaje: 'Pago registrado en el historial y siguiente fecha actualizada.',
        pago: {
          ...pagoFinal,
          monto: Number(pagoFinal.monto),
          fecha_vencimiento: normalizarFechaISO(pagoFinal.fecha_vencimiento)
        },
        siguiente_cobro: siguienteCobroGenerado
      });
    } catch (err) {
      return next(err);
    }
  }
);

module.exports = router;
