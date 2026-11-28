-- Migración 002 (UP): Crear tablas planes y pagos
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

CREATE INDEX IF NOT EXISTS idx_planes_cliente ON planes(cliente_id);
CREATE INDEX IF NOT EXISTS idx_planes_siguiente_cobro ON planes(siguiente_cobro);
CREATE INDEX IF NOT EXISTS idx_pagos_estado_vencimiento ON pagos(estado, fecha_vencimiento);
CREATE INDEX IF NOT EXISTS idx_pagos_cliente ON pagos(cliente_id);
CREATE INDEX IF NOT EXISTS idx_pagos_plan ON pagos(plan_id);
