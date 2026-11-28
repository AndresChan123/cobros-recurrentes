const express = require('express');
const { body, param } = require('express-validator');
const { query } = require('../config/db');
const { verificarToken } = require('../middlewares/auth');
const { validarCampos } = require('../middlewares/validacion');
const { obtenerFechaHoyMerida, normalizarFechaISO } = require('../utils/fechas');
const {
  ejecutarRecordatoriosDiarios,
  obtenerMapaPlantillas,
  construirMensajesParaCobro,
  enviarCorreoTransaccional,
  registrarBitacora
} = require('../services/recordatoriosService');

const router = express.Router();

router.use(verificarToken);

router.get('/plantillas', async (_req, res, next) => {
  try {
    const resultado = await query(
      `SELECT id, codigo, nombre, asunto_correo, cuerpo_correo, mensaje_whatsapp, actualizado_en
       FROM plantillas_mensaje
       ORDER BY id ASC`
    );
    return res.json({ plantillas: resultado.rows });
  } catch (err) {
    return next(err);
  }
});

router.put(
  '/plantillas/:codigo',
  [
    param('codigo')
      .isIn(['previo_vencimiento', 'pago_vencido'])
      .withMessage('Código de plantilla no válido.'),
    body('asunto_correo')
      .trim()
      .isLength({ min: 3, max: 200 })
      .withMessage('El asunto del correo debe tener entre 3 y 200 caracteres.'),
    body('cuerpo_correo')
      .trim()
      .isLength({ min: 10, max: 3000 })
      .withMessage('El cuerpo del correo debe tener entre 10 y 3000 caracteres.'),
    body('mensaje_whatsapp')
      .trim()
      .isLength({ min: 10, max: 1500 })
      .withMessage('El mensaje de WhatsApp debe tener entre 10 y 1500 caracteres.')
  ],
  validarCampos,
  async (req, res, next) => {
    try {
      const { codigo } = req.params;
      const { asunto_correo, cuerpo_correo, mensaje_whatsapp } = req.body;

      const resultado = await query(
        `UPDATE plantillas_mensaje
         SET asunto_correo = $1,
             cuerpo_correo = $2,
             mensaje_whatsapp = $3,
             actualizado_en = CURRENT_TIMESTAMP
         WHERE codigo = $4
         RETURNING id, codigo, nombre, asunto_correo, cuerpo_correo, mensaje_whatsapp, actualizado_en`,
        [asunto_correo.trim(), cuerpo_correo.trim(), mensaje_whatsapp.trim(), codigo]
      );

      if (resultado.rowCount === 0) {
        return res.status(404).json({ error: 'Plantilla no encontrada.' });
      }

      return res.json({
        mensaje: 'Plantilla actualizada correctamente.',
        plantilla: resultado.rows[0]
      });
    } catch (err) {
      return next(err);
    }
  }
);

router.post('/ejecutar', async (_req, res, next) => {
  try {
    const resumen = await ejecutarRecordatoriosDiarios();
    return res.json({
      mensaje: 'Proceso diario de recordatorios ejecutado.',
      resultado: resumen
    });
  } catch (err) {
    return next(err);
  }
});

router.post(
  '/:pagoId/enviar',
  [param('pagoId').isInt({ min: 1 }).withMessage('Identificador de cobro inválido.')],
  validarCampos,
  async (req, res, next) => {
    try {
      const pagoId = Number(req.params.pagoId);
      const hoyISO = obtenerFechaHoyMerida();

      const cobroRes = await query(
        `SELECT
           pg.id,
           pg.monto,
           pg.fecha_vencimiento,
           pg.estado,
           pl.concepto,
           cl.nombre AS cliente_nombre,
           cl.telefono AS cliente_telefono,
           cl.correo AS cliente_correo,
           us.nombre_negocio
         FROM pagos pg
         INNER JOIN planes pl ON pl.id = pg.plan_id
         INNER JOIN clientes cl ON cl.id = pg.cliente_id
         INNER JOIN usuarios us ON us.id = cl.usuario_id
         WHERE pg.id = $1`,
        [pagoId]
      );

      if (cobroRes.rowCount === 0) {
        return res.status(404).json({ error: 'Cobro no encontrado.' });
      }

      const cobro = cobroRes.rows[0];
      if (cobro.estado === 'pagado') {
        return res.status(400).json({ error: 'No se envían recordatorios de un cobro ya pagado.' });
      }

      const fechaVencISO = normalizarFechaISO(cobro.fecha_vencimiento);
      const tipoAviso = fechaVencISO < hoyISO || cobro.estado === 'vencido' ? 'pago_vencido' : 'previo_vencimiento';

      const plantillas = await obtenerMapaPlantillas();
      const mensajes = construirMensajesParaCobro(cobro, plantillas[tipoAviso], hoyISO);

      let resultadoCorreo = { enviado: false, estado: 'sin_correo', detalle: 'El cliente no tiene correo capturado.' };
      if (cobro.cliente_correo) {
        resultadoCorreo = await enviarCorreoTransaccional({
          para: cobro.cliente_correo,
          asunto: mensajes.asuntoCorreo,
          texto: mensajes.cuerpoCorreo
        });

        await registrarBitacora({
          pagoId: cobro.id,
          tipo: tipoAviso,
          canal: 'correo',
          destinatario: cobro.cliente_correo,
          estadoEnvio: resultadoCorreo.estado,
          detalle: resultadoCorreo.detalle,
          fechaHoyISO: hoyISO
        });
      }

      return res.json({
        mensaje: cobro.cliente_correo
          ? 'Recordatorio procesado por correo y enlace de WhatsApp listo.'
          : 'Enlace de WhatsApp generado (el cliente no cuenta con correo).',
        tipo: tipoAviso,
        correo: resultadoCorreo,
        enlace_whatsapp: mensajes.enlaceWhatsapp,
        vista_previa: {
          asunto: mensajes.asuntoCorreo,
          cuerpo_correo: mensajes.cuerpoCorreo,
          mensaje_whatsapp: mensajes.mensajeWhatsapp
        }
      });
    } catch (err) {
      return next(err);
    }
  }
);

router.get('/bitacora', async (_req, res, next) => {
  try {
    const resultado = await query(`
      SELECT
        b.id,
        b.pago_id,
        b.tipo,
        b.canal,
        b.destinatario,
        b.estado_envio,
        b.detalle,
        b.fecha_envio,
        b.creado_en,
        cl.nombre AS cliente_nombre,
        pl.concepto
      FROM bitacora_recordatorios b
      INNER JOIN pagos pg ON pg.id = b.pago_id
      INNER JOIN clientes cl ON cl.id = pg.cliente_id
      INNER JOIN planes pl ON pl.id = pg.plan_id
      ORDER BY b.creado_en DESC, b.id DESC
      LIMIT 100
    `);

    return res.json({
      bitacora: resultado.rows.map((b) => ({
        ...b,
        fecha_envio: normalizarFechaISO(b.fecha_envio)
      }))
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
