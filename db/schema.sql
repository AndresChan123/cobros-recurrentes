-- =============================================================================
-- Sistema de seguimiento de cobros recurrentes para pymes locales (v1.0.0)
-- Motor objetivo: PostgreSQL 16
-- Zona horaria operativa: America/Merida
-- Descripción: Esquema consolidado de base de datos relacional.
-- =============================================================================

SET TIME ZONE 'America/Merida';

-- 1. Tabla: usuarios (dueño o encargado del negocio)
CREATE TABLE IF NOT EXISTS usuarios (
    id SERIAL PRIMARY KEY,
    nombre VARCHAR(120) NOT NULL,
    correo VARCHAR(150) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    rol VARCHAR(30) NOT NULL DEFAULT 'dueno' CHECK (rol IN ('dueno', 'encargado')),
    nombre_negocio VARCHAR(150) NOT NULL DEFAULT 'Negocio Local',
    intentos_fallidos INTEGER NOT NULL DEFAULT 0 CHECK (intentos_fallidos >= 0),
    bloqueado_hasta TIMESTAMPTZ NULL,
    activo BOOLEAN NOT NULL DEFAULT TRUE,
    creado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    actualizado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 2. Tabla: clientes (clientes finales suscritos a cobros periódicos)
CREATE TABLE IF NOT EXISTS clientes (
    id SERIAL PRIMARY KEY,
    usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    nombre VARCHAR(150) NOT NULL,
    telefono VARCHAR(20) NOT NULL,
    correo VARCHAR(150) NULL,
    notas TEXT NOT NULL DEFAULT '',
    aviso_privacidad_aceptado BOOLEAN NOT NULL DEFAULT TRUE,
    fecha_aceptacion_privacidad TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    activo BOOLEAN NOT NULL DEFAULT TRUE,
    creado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    actualizado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 3. Tabla: planes (acuerdos de cobro recurrente asignados por cliente)
CREATE TABLE IF NOT EXISTS planes (
    id SERIAL PRIMARY KEY,
    cliente_id INTEGER NOT NULL REFERENCES clientes(id) ON DELETE CASCADE,
    concepto VARCHAR(150) NOT NULL,
    monto NUMERIC(10, 2) NOT NULL CHECK (monto > 0),
    frecuencia VARCHAR(20) NOT NULL CHECK (frecuencia IN ('semanal', 'quincenal', 'mensual')),
    fecha_inicio DATE NOT NULL,
    siguiente_cobro DATE NOT NULL,
    dias_recordatorio_previo INTEGER NOT NULL DEFAULT 3 CHECK (dias_recordatorio_previo >= 0 AND dias_recordatorio_previo <= 15),
    activo BOOLEAN NOT NULL DEFAULT TRUE,
    creado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    actualizado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 4. Tabla: pagos (cargos periódicos generados e historial de pagos realizados)
CREATE TABLE IF NOT EXISTS pagos (
    id SERIAL PRIMARY KEY,
    plan_id INTEGER NOT NULL REFERENCES planes(id) ON DELETE CASCADE,
    cliente_id INTEGER NOT NULL REFERENCES clientes(id) ON DELETE CASCADE,
    periodo_etiqueta VARCHAR(80) NOT NULL DEFAULT '',
    monto NUMERIC(10, 2) NOT NULL CHECK (monto > 0),
    fecha_vencimiento DATE NOT NULL,
    estado VARCHAR(20) NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'pagado', 'vencido')),
    fecha_pago TIMESTAMPTZ NULL,
    metodo_pago VARCHAR(30) NULL CHECK (metodo_pago IS NULL OR metodo_pago IN ('efectivo', 'transferencia', 'tarjeta', 'otro')),
    referencia VARCHAR(120) NULL,
    notas_pago TEXT NOT NULL DEFAULT '',
    registrado_por INTEGER NULL REFERENCES usuarios(id) ON DELETE SET NULL,
    creado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    actualizado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 5. Tabla: plantillas_mensaje (plantillas editables para correo y WhatsApp)
CREATE TABLE IF NOT EXISTS plantillas_mensaje (
    id SERIAL PRIMARY KEY,
    codigo VARCHAR(40) NOT NULL UNIQUE CHECK (codigo IN ('previo_vencimiento', 'pago_vencido')),
    nombre VARCHAR(100) NOT NULL,
    asunto_correo VARCHAR(200) NOT NULL,
    cuerpo_correo TEXT NOT NULL,
    mensaje_whatsapp TEXT NOT NULL,
    actualizado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 6. Tabla: bitacora_recordatorios (control de envíos para evitar duplicados)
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

-- Índices para consultas frecuentes del panel y reportes
CREATE INDEX IF NOT EXISTS idx_clientes_usuario ON clientes(usuario_id);
CREATE INDEX IF NOT EXISTS idx_planes_cliente ON planes(cliente_id);
CREATE INDEX IF NOT EXISTS idx_planes_siguiente_cobro ON planes(siguiente_cobro);
CREATE INDEX IF NOT EXISTS idx_pagos_estado_vencimiento ON pagos(estado, fecha_vencimiento);
CREATE INDEX IF NOT EXISTS idx_pagos_cliente ON pagos(cliente_id);
CREATE INDEX IF NOT EXISTS idx_pagos_plan ON pagos(plan_id);
CREATE INDEX IF NOT EXISTS idx_bitacora_pago_tipo_fecha ON bitacora_recordatorios(pago_id, tipo, fecha_envio);
