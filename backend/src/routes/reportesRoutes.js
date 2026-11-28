const express = require('express');
const ExcelJS = require('exceljs');
const PDFDocument = require('pdfkit');
const { query } = require('../config/db');
const { verificarToken } = require('../middlewares/auth');
const {
  obtenerFechaHoyMerida,
  normalizarFechaISO,
  calcularDiasAtraso
} = require('../utils/fechas');
const { sincronizarCobrosVencidos } = require('../services/recordatoriosService');
const { formatearMontoMXN } = require('../utils/plantillas');

const router = express.Router();

router.use(verificarToken);

async function consultarCarteraVencida() {
  const hoyISO = obtenerFechaHoyMerida();
  await sincronizarCobrosVencidos(hoyISO);

  const resultado = await query(`
    SELECT
      pg.id AS pago_id,
      cl.id AS cliente_id,
      cl.nombre AS cliente_nombre,
      cl.telefono AS cliente_telefono,
      cl.correo AS cliente_correo,
      pl.concepto,
      pl.frecuencia,
      pg.fecha_vencimiento,
      pg.monto
    FROM pagos pg
    INNER JOIN clientes cl ON cl.id = pg.cliente_id
    INNER JOIN planes pl ON pl.id = pg.plan_id
    WHERE pg.estado = 'vencido'
      AND cl.activo = TRUE
    ORDER BY pg.fecha_vencimiento ASC, pg.id ASC
  `);

  let totalAdeudado = 0;
  let sumaDiasAtraso = 0;
  const clientesSet = new Set();

  const registros = resultado.rows.map((fila) => {
    const fechaVenc = normalizarFechaISO(fila.fecha_vencimiento);
    const diasAtraso = calcularDiasAtraso(fechaVenc, hoyISO);
    const montoNum = Number(fila.monto);

    totalAdeudado = Number((totalAdeudado + montoNum).toFixed(2));
    sumaDiasAtraso += diasAtraso;
    clientesSet.add(fila.cliente_id);

    return {
      pago_id: fila.pago_id,
      cliente_id: fila.cliente_id,
      cliente_nombre: fila.cliente_nombre,
      cliente_telefono: fila.cliente_telefono,
      cliente_correo: fila.cliente_correo || 'Sin correo',
      concepto: fila.concepto,
      frecuencia: fila.frecuencia,
      fecha_vencimiento: fechaVenc,
      dias_atraso: diasAtraso,
      monto: montoNum
    };
  });

  const promedioDiasAtraso =
    registros.length > 0 ? Math.round(sumaDiasAtraso / registros.length) : 0;

  return {
    fecha_corte: hoyISO,
    resumen: {
      total_adeudado: totalAdeudado,
      total_cobros_vencidos: registros.length,
      clientes_con_adeudo: clientesSet.size,
      promedio_dias_atraso: promedioDiasAtraso
    },
    deudores: registros
  };
}

router.get('/cartera-vencida', async (_req, res, next) => {
  try {
    const reporte = await consultarCarteraVencida();
    return res.json(reporte);
  } catch (err) {
    return next(err);
  }
});

router.get('/cartera-vencida/excel', async (req, res, next) => {
  try {
    const reporte = await consultarCarteraVencida();
    const workbook = new ExcelJS.Workbook();
    workbook.creator = req.usuario.nombre || 'Sistema Cobros Recurrentes';
    workbook.created = new Date();

    const hoja = workbook.addWorksheet('Cartera Vencida');

    hoja.mergeCells('A1:H1');
    const celdaTitulo = hoja.getCell('A1');
    celdaTitulo.value = `Reporte de Cartera Vencida - ${req.usuario.nombre_negocio || 'PyME Local'}`;
    celdaTitulo.font = { size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
    celdaTitulo.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF0F5132' }
    };
    celdaTitulo.alignment = { vertical: 'middle', horizontal: 'center' };
    hoja.getRow(1).height = 28;

    hoja.mergeCells('A2:H2');
    hoja.getCell('A2').value = `Fecha de corte (America/Merida): ${reporte.fecha_corte} | Cobros vencidos: ${reporte.resumen.total_cobros_vencidos} | Total adeudado: $${formatearMontoMXN(reporte.resumen.total_adeudado)} MXN`;
    hoja.getCell('A2').font = { italic: true, size: 10 };

    hoja.addRow([]);

    const encabezados = [
      'Folio',
      'Cliente',
      'Teléfono',
      'Correo',
      'Concepto / Plan',
      'Fecha Vencimiento',
      'Días de Atraso',
      'Monto Adeudado (MXN)'
    ];
    const filaEncabezado = hoja.addRow(encabezados);
    filaEncabezado.font = { bold: true };
    filaEncabezado.eachCell((cell) => {
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFE9ECEF' }
      };
    });

    for (const item of reporte.deudores) {
      const fila = hoja.addRow([
        item.pago_id,
        item.cliente_nombre,
        item.cliente_telefono,
        item.cliente_correo,
        `${item.concepto} (${item.frecuencia})`,
        item.fecha_vencimiento,
        item.dias_atraso,
        item.monto
      ]);
      fila.getCell(8).numFmt = '$#,##0.00';
    }

    const filaTotal = hoja.addRow([
      '',
      '',
      '',
      '',
      '',
      '',
      'TOTAL ADEUDADO:',
      reporte.resumen.total_adeudado
    ]);
    filaTotal.font = { bold: true };
    filaTotal.getCell(8).numFmt = '$#,##0.00';

    hoja.columns = [
      { width: 10 },
      { width: 30 },
      { width: 18 },
      { width: 28 },
      { width: 32 },
      { width: 18 },
      { width: 16 },
      { width: 22 }
    ];

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="cartera_vencida_${reporte.fecha_corte}.xlsx"`
    );

    await workbook.xlsx.write(res);
    return res.end();
  } catch (err) {
    return next(err);
  }
});

router.get('/cartera-vencida/pdf', async (req, res, next) => {
  try {
    const reporte = await consultarCarteraVencida();

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="cartera_vencida_${reporte.fecha_corte}.pdf"`
    );

    const doc = new PDFDocument({ margin: 40, size: 'LETTER' });
    doc.pipe(res);

    doc
      .fontSize(16)
      .fillColor('#0F5132')
      .text('Reporte de Cartera Vencida', { align: 'left' });

    doc
      .fontSize(11)
      .fillColor('#333333')
      .text(`Negocio: ${req.usuario.nombre_negocio || 'PyME Local'}`)
      .text(`Fecha de corte (America/Merida): ${reporte.fecha_corte}`)
      .moveDown(0.8);

    doc
      .fontSize(11)
      .fillColor('#000000')
      .text(
        `Resumen: ${reporte.resumen.total_cobros_vencidos} cobro(s) vencido(s) | ${reporte.resumen.clientes_con_adeudo} cliente(s) con adeudo | Total adeudado: $${formatearMontoMXN(reporte.resumen.total_adeudado)} MXN`
      )
      .moveDown(1);

    if (reporte.deudores.length === 0) {
      doc.fontSize(11).text('No existen cobros vencidos a la fecha de corte.');
    } else {
      doc.fontSize(9).fillColor('#111111');
      reporte.deudores.forEach((item, idx) => {
        doc
          .font('Helvetica-Bold')
          .text(
            `${idx + 1}. ${item.cliente_nombre} — $${formatearMontoMXN(item.monto)} MXN (${item.dias_atraso} días de atraso)`
          );
        doc
          .font('Helvetica')
          .fillColor('#444444')
          .text(
            `   Concepto: ${item.concepto} (${item.frecuencia}) | Venció: ${item.fecha_vencimiento} | Tel: ${item.cliente_telefono}`
          )
          .moveDown(0.4);
        doc.fillColor('#111111');
      });

      doc
        .moveDown(0.8)
        .font('Helvetica-Bold')
        .fontSize(12)
        .fillColor('#842029')
        .text(`TOTAL CARTERA VENCIDA: $${formatearMontoMXN(reporte.resumen.total_adeudado)} MXN`, {
          align: 'right'
        });
    }

    doc.end();
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
