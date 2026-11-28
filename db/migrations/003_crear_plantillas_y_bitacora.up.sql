-- Migración 003 (UP): Crear tablas plantillas_mensaje y bitacora_recordatorios
CREATE TABLE IF NOT EXISTS plantillas_mensaje (
    id SERIAL PRIMARY KEY,
    codigo VARCHAR(40) NOT NULL UNIQUE CHECK (codigo IN ('previo_vencimiento', 'pago_vencido')),
    nombre VARCHAR(100) NOT NULL,
    asunto_correo VARCHAR(200) NOT NULL,
    cuerpo_correo TEXT NOT NULL,
    mensaje_whatsapp TEXT NOT NULL,
    actualizado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS bitacora_recordatorios (
    id SERIAL PRIMARY KEY,
    pago_id INTEGER NOT NULL REFERENCES pagos(id) ON DELETE CASCADE,
    tipo VARCHAR(30) NOT NULL CHECK (tipo IN ('previo_vencimiento', 'pago_vencido')),
    canal VARCHAR(20) NOT NULL CHECK (canal IN ('correo', 'whatsapp')),
    destinatario VARCHAR(150) NOT NULL,
    estado_envio VARCHAR(20) NOT NULL DEFAULT 'enviado' CHECK (estado_envio IN ('enviado', 'simulado', 'error')),
    detalle TEXT NOT NULL DEFAULT '',
    fecha_envio DATE NOT NULL DEFAULT CURRENT_DATE,
    creado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_bitacora_pago_tipo_fecha ON bitacora_recordatorios(pago_id, tipo, fecha_envio);
