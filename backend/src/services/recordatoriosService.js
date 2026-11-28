const nodemailer = require('nodemailer');
const config = require('../config/env');
const { query } = require('../config/db');
const {
  obtenerFechaHoyMerida,
  normalizarFechaISO,
  diferenciaEnDias,
  calcularDiasAtraso
} = require('../utils/fechas');
const {
  renderizarPlantilla,
  generarEnlaceWhatsApp
} = require('../utils/plantillas');

let transportePersonalizado = null;

function configurarTransporteCorreo(transporte) {
  transportePersonalizado = transporte;
}

function esSmtpSimulado() {
  return (
    config.nodeEnv === 'test' ||
    !config.smtp.host ||
    config.smtp.host.endsWith('.local') ||
    config.smtp.host === 'localhost-simulado'
  );
}

async function enviarCorreoTransaccional({ para, asunto, texto }) {
  if (!para) {
    return { enviado: false, estado: 'omitido', detalle: 'Cliente sin correo registrado' };
  }

  if (transportePersonalizado) {
    const info = await transportePersonalizado.sendMail({
      from: config.smtp.from,
      to: para,
      subject: asunto,
      text: texto
    });
    return { enviado: true, estado: 'enviado', detalle: info.messageId || 'OK' };
  }

  if (esSmtpSimulado()) {
    return {
      enviado: true,
      estado: 'simulado',
      detalle: `Envío simulado a ${para} (${asunto})`
    };
  }

  const transporter = nodemailer.createTransport({
    host: config.smtp.host,
    port: config.smtp.port,
    secure: config.smtp.port === 465,
    auth: {
      user: config.smtp.user,
      pass: config.smtp.pass
    }
  });

  const info = await transporter.sendMail({
    from: config.smtp.from,
    to: para,
    subject: asunto,
    text: texto
  });

  return {
    enviado: true,
    estado: 'enviado',
    detalle: info.messageId || 'Enviado por SMTP'
  };
}

async function sincronizarCobrosVencidos(fechaHoy = obtenerFechaHoyMerida()) {
  const hoyISO = normalizarFechaISO(fechaHoy);
  const res = await query(
    `UPDATE pagos
     SET estado = 'vencido', actualizado_en = CURRENT_TIMESTAMP
     WHERE estado = 'pendiente' AND fecha_vencimiento < $1
     RETURNING id`,
    [hoyISO]
  );
  return res.rowCount;
}

async function obtenerMapaPlantillas() {
  const res = await query(
    `SELECT codigo, nombre, asunto_correo, cuerpo_correo, mensaje_whatsapp
     FROM plantillas_mensaje`
  );
  const mapa = {};
  for (const fila of res.rows) {
    mapa[fila.codigo] = fila;
  }
  return mapa;
}

function construirMensajesParaCobro(cobro, plantilla, fechaHoy = obtenerFechaHoyMerida()) {
  const fechaVenc = normalizarFechaISO(cobro.fecha_vencimiento);
  const diasAtraso = calcularDiasAtraso(fechaVenc, fechaHoy);
  const variables = {
    cliente: cobro.cliente_nombre,
    negocio: cobro.nombre_negocio || 'Mi Negocio Local',
    concepto: cobro.concepto,
    monto: cobro.monto,
    fecha_vencimiento: fechaVenc,
    dias_atraso: diasAtraso
  };

  const asuntoCorreo = renderizarPlantilla(
    plantilla ? plantilla.asunto_correo : 'Aviso de cobro - {{negocio}}',
    variables
  );
  const cuerpoCorreo = renderizarPlantilla(
    plantilla
      ? plantilla.cuerpo_correo
      : 'Hola {{cliente}}, tu pago de {{concepto}} por ${{monto}} vence el {{fecha_vencimiento}}.',
    variables
  );
  const mensajeWhatsapp = renderizarPlantilla(
    plantilla
      ? plantilla.mensaje_whatsapp
      : 'Hola {{cliente}}, recordatorio de {{concepto}} por ${{monto}} ({{fecha_vencimiento}}).',
    variables
  );
  const enlaceWhatsapp = generarEnlaceWhatsApp(cobro.cliente_telefono, mensajeWhatsapp);

  return {
    asuntoCorreo,
    cuerpoCorreo,
    mensajeWhatsapp,
    enlaceWhatsapp,
    diasAtraso
  };
}

async function yaFueNotificadoHoy(pagoId, tipo, fechaHoyISO) {
  const res = await query(
    `SELECT id FROM bitacora_recordatorios
     WHERE pago_id = $1 AND tipo = $2 AND canal = 'correo' AND fecha_envio = $3
     LIMIT 1`,
    [pagoId, tipo, fechaHoyISO]
  );
  return res.rowCount > 0;
}

async function registrarBitacora({ pagoId, tipo, canal, destinatario, estadoEnvio, detalle, fechaHoyISO }) {
  await query(
    `INSERT INTO bitacora_recordatorios (pago_id, tipo, canal, destinatario, estado_envio, detalle, fecha_envio)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [pagoId, tipo, canal, destinatario, estadoEnvio, detalle, fechaHoyISO]
  );
}

async function ejecutarRecordatoriosDiarios(fechaReferencia = obtenerFechaHoyMerida()) {
  if (config.pausarRecordatorios) {
    return {
      pausado: true,
      fecha: normalizarFechaISO(fechaReferencia),
      actualizados_a_vencido: 0,
      previos_enviados: 0,
      vencidos_enviados: 0,
      detalles: []
    };
  }

  const hoyISO = normalizarFechaISO(fechaReferencia);
  const actualizadosAVencido = await sincronizarCobrosVencidos(hoyISO);
  const plantillas = await obtenerMapaPlantillas();

  const resCobros = await query(
    `SELECT
       pg.id,
       pg.monto,
       pg.fecha_vencimiento,
       pg.estado,
       pl.concepto,
       pl.dias_recordatorio_previo,
       cl.nombre AS cliente_nombre,
       cl.telefono AS cliente_telefono,
       cl.correo AS cliente_correo,
       us.nombre_negocio
     FROM pagos pg
     INNER JOIN planes pl ON pl.id = pg.plan_id
     INNER JOIN clientes cl ON cl.id = pg.cliente_id
     INNER JOIN usuarios us ON us.id = cl.usuario_id
     WHERE pg.estado IN ('pendiente', 'vencido')
       AND cl.activo = TRUE
       AND pl.activo = TRUE
     ORDER BY pg.fecha_vencimiento ASC`
  );

  let previosEnviados = 0;
  let vencidosEnviados = 0;
  const detalles = [];

  for (const cobro of resCobros.rows) {
    const fechaVencISO = normalizarFechaISO(cobro.fecha_vencimiento);
    const diasRestantes = diferenciaEnDias(fechaVencISO, hoyISO);

    let tipoAviso = null;
    if (cobro.estado === 'vencido' || diasRestantes < 0) {
      tipoAviso = 'pago_vencido';
    } else if (diasRestantes >= 0 && diasRestantes <= Number(cobro.dias_recordatorio_previo ?? 3)) {
      tipoAviso = 'previo_vencimiento';
    }

    if (!tipoAviso) {
      continue;
    }

    const duplicado = await yaFueNotificadoHoy(cobro.id, tipoAviso, hoyISO);
    if (duplicado) {
      continue;
    }

    const plantilla = plantillas[tipoAviso];
    const mensajes = construirMensajesParaCobro(cobro, plantilla, hoyISO);

    if (cobro.cliente_correo) {
      try {
        const resultadoSmtp = await enviarCorreoTransaccional({
          para: cobro.cliente_correo,
          asunto: mensajes.asuntoCorreo,
          texto: mensajes.cuerpoCorreo
        });

        await registrarBitacora({
          pagoId: cobro.id,
          tipo: tipoAviso,
          canal: 'correo',
          destinatario: cobro.cliente_correo,
          estadoEnvio: resultadoSmtp.estado,
          detalle: resultadoSmtp.detalle,
          fechaHoyISO: hoyISO
        });

        if (tipoAviso === 'previo_vencimiento') {
          previosEnviados += 1;
        } else {
          vencidosEnviados += 1;
        }

        detalles.push({
          pago_id: cobro.id,
          cliente: cobro.cliente_nombre,
          tipo: tipoAviso,
          correo: cobro.cliente_correo,
          estado_correo: resultadoSmtp.estado,
          enlace_whatsapp: mensajes.enlaceWhatsapp
        });
      } catch (err) {
        await registrarBitacora({
          pagoId: cobro.id,
          tipo: tipoAviso,
          canal: 'correo',
          destinatario: cobro.cliente_correo,
          estadoEnvio: 'error',
          detalle: err.message,
          fechaHoyISO: hoyISO
        });
      }
    }
  }

  return {
    pausado: false,
    fecha: hoyISO,
    actualizados_a_vencido: actualizadosAVencido,
    previos_enviados: previosEnviados,
    vencidos_enviados: vencidosEnviados,
    detalles
  };
}

module.exports = {
  configurarTransporteCorreo,
  sincronizarCobrosVencidos,
  obtenerMapaPlantillas,
  construirMensajesParaCobro,
  enviarCorreoTransaccional,
  registrarBitacora,
  ejecutarRecordatoriosDiarios
};
