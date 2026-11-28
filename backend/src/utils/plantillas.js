/**
 * Utilidades para interpolar plantillas editables de recordatorios
 * y construir enlaces prellenados de WhatsApp (wa.me).
 */

function formatearMontoMXN(monto) {
  const numero = Number(monto || 0);
  return numero.toLocaleString('es-MX', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

function renderizarPlantilla(plantillaTexto, datos = {}) {
  if (!plantillaTexto || typeof plantillaTexto !== 'string') {
    return '';
  }
  const valores = {
    cliente: datos.cliente || 'Cliente',
    negocio: datos.negocio || 'Nuestro negocio',
    concepto: datos.concepto || 'Servicio recurrente',
    monto: datos.monto !== undefined ? formatearMontoMXN(datos.monto) : '0.00',
    fecha_vencimiento: datos.fecha_vencimiento || '',
    dias_atraso: datos.dias_atraso !== undefined ? String(datos.dias_atraso) : '0'
  };

  return plantillaTexto.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (coincidencia, llave) => {
    return Object.prototype.hasOwnProperty.call(valores, llave) ? valores[llave] : coincidencia;
  });
}

function normalizarTelefonoWhatsApp(telefono) {
  const soloDigitos = String(telefono || '').replace(/\D+/g, '');
  if (!soloDigitos) {
    return '';
  }
  // Si el teléfono tiene 10 dígitos nacionales de México, antepone código de país 52
  if (soloDigitos.length === 10) {
    return `52${soloDigitos}`;
  }
  return soloDigitos;
}

function generarEnlaceWhatsApp(telefono, mensaje) {
  const numero = normalizarTelefonoWhatsApp(telefono);
  if (!numero) {
    return '';
  }
  const textoCodificado = encodeURIComponent(mensaje || '');
  return `https://wa.me/${numero}?text=${textoCodificado}`;
}

module.exports = {
  formatearMontoMXN,
  renderizarPlantilla,
  normalizarTelefonoWhatsApp,
  generarEnlaceWhatsApp
};
