/**
 * Utilidades de cálculo de fechas en zona horaria America/Merida.
 * Todas las fechas de cobro se manejan en formato ISO local 'YYYY-MM-DD'
 * para evitar desplazamientos por cambio de huso horario UTC.
 */

const ZONA_MERIDA = 'America/Merida';

function normalizarFechaISO(entrada) {
  if (!entrada) {
    return obtenerFechaHoyMerida();
  }
  if (typeof entrada === 'string') {
    const coincidencia = entrada.trim().match(/^(\d{4}-\d{2}-\d{2})/);
    if (coincidencia) {
      const fechaStr = coincidencia[1];
      const [anio, mes, dia] = fechaStr.split('-').map(Number);
      const prueba = new Date(Date.UTC(anio, mes - 1, dia));
      if (
        prueba.getUTCFullYear() === anio &&
        prueba.getUTCMonth() === mes - 1 &&
        prueba.getUTCDate() === dia
      ) {
        return fechaStr;
      }
    }
  }
  if (entrada instanceof Date && !Number.isNaN(entrada.getTime())) {
    if (
      entrada.getUTCHours() === 0 &&
      entrada.getUTCMinutes() === 0 &&
      entrada.getUTCSeconds() === 0 &&
      entrada.getUTCMilliseconds() === 0
    ) {
      return entrada.toISOString().slice(0, 10);
    }
    return formatearEnZonaMerida(entrada);
  }
  throw new Error(`Fecha inválida: ${entrada}`);
}

function formatearEnZonaMerida(dateObj) {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: ZONA_MERIDA,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(dateObj);

  const mapa = {};
  for (const p of partes) {
    mapa[p.type] = p.value;
  }
  return `${mapa.year}-${mapa.month}-${mapa.day}`;
}

function obtenerFechaHoyMerida(referencia = new Date()) {
  return formatearEnZonaMerida(referencia);
}

function sumarDias(fechaISO, dias) {
  const limpia = normalizarFechaISO(fechaISO);
  const [anio, mes, dia] = limpia.split('-').map(Number);
  const fechaUTC = new Date(Date.UTC(anio, mes - 1, dia + Number(dias)));
  return fechaUTC.toISOString().slice(0, 10);
}

function sumarMesesCalendario(fechaISO, meses) {
  const limpia = normalizarFechaISO(fechaISO);
  const [anio, mes, dia] = limpia.split('-').map(Number);
  const indiceMesDestino = mes - 1 + Number(meses);
  const anioDestino = anio + Math.floor(indiceMesDestino / 12);
  const mesDestino = ((indiceMesDestino % 12) + 12) % 12;

  // Último día del mes destino (día 0 del mes siguiente)
  const ultimoDiaMesDestino = new Date(Date.UTC(anioDestino, mesDestino + 1, 0)).getUTCDate();
  const diaAjustado = Math.min(dia, ultimoDiaMesDestino);

  const fechaFinal = new Date(Date.UTC(anioDestino, mesDestino, diaAjustado));
  return fechaFinal.toISOString().slice(0, 10);
}

function calcularSiguienteFechaCobro(fechaBase, frecuencia) {
  const base = normalizarFechaISO(fechaBase);
  switch (frecuencia) {
    case 'semanal':
      return sumarDias(base, 7);
    case 'quincenal':
      return sumarDias(base, 15);
    case 'mensual':
      return sumarMesesCalendario(base, 1);
    default:
      throw new Error(`Frecuencia de cobro no soportada: ${frecuencia}`);
  }
}

function diferenciaEnDias(fechaDestinoISO, fechaOrigenISO) {
  const destino = normalizarFechaISO(fechaDestinoISO);
  const origen = normalizarFechaISO(fechaOrigenISO);
  const [a1, m1, d1] = destino.split('-').map(Number);
  const [a2, m2, d2] = origen.split('-').map(Number);
  const msPorDia = 24 * 60 * 60 * 1000;
  return Math.round((Date.UTC(a1, m1 - 1, d1) - Date.UTC(a2, m2 - 1, d2)) / msPorDia);
}

function calcularDiasAtraso(fechaVencimiento, fechaHoy = obtenerFechaHoyMerida()) {
  const diff = diferenciaEnDias(fechaHoy, fechaVencimiento);
  return diff > 0 ? diff : 0;
}

function determinarEstadoCobro(fechaVencimiento, estadoActual, fechaHoy = obtenerFechaHoyMerida()) {
  if (estadoActual === 'pagado') {
    return 'pagado';
  }
  const venc = normalizarFechaISO(fechaVencimiento);
  const hoy = normalizarFechaISO(fechaHoy);
  return venc < hoy ? 'vencido' : 'pendiente';
}

module.exports = {
  ZONA_MERIDA,
  normalizarFechaISO,
  obtenerFechaHoyMerida,
  sumarDias,
  sumarMesesCalendario,
  calcularSiguienteFechaCobro,
  diferenciaEnDias,
  calcularDiasAtraso,
  determinarEstadoCobro
};
