const test = require('node:test');
const assert = require('node:assert/strict');

process.env.NODE_ENV = 'test';
process.env.TZ = 'America/Merida';

const {
  normalizarFechaISO,
  obtenerFechaHoyMerida,
  sumarDias,
  sumarMesesCalendario,
  calcularSiguienteFechaCobro,
  calcularDiasAtraso,
  determinarEstadoCobro
} = require('../../src/utils/fechas');

const {
  formatearMontoMXN,
  renderizarPlantilla,
  normalizarTelefonoWhatsApp,
  generarEnlaceWhatsApp
} = require('../../src/utils/plantillas');

const {
  iniciarCronRecordatorios,
  detenerCronRecordatorios
} = require('../../src/jobs/cronRecordatorios');

test('Utilidades de fechas: calcula correctamente frecuencia semanal, quincenal y mensual', () => {
  assert.equal(calcularSiguienteFechaCobro('2026-11-01', 'semanal'), '2026-11-08');
  assert.equal(calcularSiguienteFechaCobro('2026-11-01', 'quincenal'), '2026-11-16');
  assert.equal(calcularSiguienteFechaCobro('2026-11-01', 'mensual'), '2026-12-01');
});

test('Utilidades de fechas: ajusta correctamente fines de mes y años bisiestos', () => {
  assert.equal(sumarMesesCalendario('2026-01-31', 1), '2026-02-28');
  assert.equal(sumarMesesCalendario('2024-01-31', 1), '2024-02-29');
  assert.equal(sumarDias('2026-12-28', 7), '2027-01-04');
});

test('Utilidades de fechas: valida entradas erróneas y frecuencias desconocidas', () => {
  assert.throws(() => normalizarFechaISO('2026-02-30'), /Fecha inválida/);
  assert.throws(() => normalizarFechaISO('texto-invalido'), /Fecha inválida/);
  assert.throws(() => calcularSiguienteFechaCobro('2026-11-01', 'anual'), /no soportada/);
  assert.match(obtenerFechaHoyMerida(new Date('2026-11-28T03:00:00Z')), /^\d{4}-\d{2}-\d{2}$/);
});

test('Utilidades de fechas: calcula días de atraso y determina estado pendiente/vencido/pagado', () => {
  assert.equal(calcularDiasAtraso('2026-11-10', '2026-11-25'), 15);
  assert.equal(calcularDiasAtraso('2026-11-25', '2026-11-25'), 0);
  assert.equal(calcularDiasAtraso('2026-11-30', '2026-11-25'), 0);

  assert.equal(determinarEstadoCobro('2026-11-10', 'pendiente', '2026-11-25'), 'vencido');
  assert.equal(determinarEstadoCobro('2026-11-30', 'pendiente', '2026-11-25'), 'pendiente');
  assert.equal(determinarEstadoCobro('2026-11-10', 'pagado', '2026-11-25'), 'pagado');
});

test('Plantillas y WhatsApp: interpola variables y construye enlace wa.me con lada 52', () => {
  assert.equal(formatearMontoMXN(1250.5), '1,250.50');
  assert.equal(renderizarPlantilla('', {}), '');

  const texto = renderizarPlantilla(
    'Hola {{cliente}}, tu plan {{concepto}} de ${{monto}} en {{negocio}} tiene {{dias_atraso}} días ({{extra}}).',
    {
      cliente: 'Lucía May',
      concepto: 'Inglés B1',
      monto: 950,
      negocio: 'Academia Mérida',
      dias_atraso: 4
    }
  );

  assert.match(texto, /Lucía May/);
  assert.match(texto, /950\.00/);
  assert.match(texto, /\{\{extra\}\}/);

  assert.equal(normalizarTelefonoWhatsApp('999-123-4567'), '529991234567');
  assert.equal(normalizarTelefonoWhatsApp('+52 999 123 4567'), '529991234567');
  assert.equal(normalizarTelefonoWhatsApp(''), '');

  const enlace = generarEnlaceWhatsApp('9991234567', 'Hola Lucía, pago pendiente');
  assert.equal(enlace, 'https://wa.me/529991234567?text=Hola%20Luc%C3%ADa%2C%20pago%20pendiente');
  assert.equal(generarEnlaceWhatsApp('', 'Hola'), '');
});

test('Tarea programada cron: inicia y detiene sin fugas de temporizador', () => {
  const tarea = iniciarCronRecordatorios();
  assert.ok(tarea);
  const mismaTarea = iniciarCronRecordatorios();
  assert.equal(tarea, mismaTarea);
  detenerCronRecordatorios();
});
