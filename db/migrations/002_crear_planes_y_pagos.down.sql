-- Migración 002 (DOWN): Revertir tablas pagos y planes
DROP INDEX IF EXISTS idx_pagos_plan;
DROP INDEX IF EXISTS idx_pagos_cliente;
DROP INDEX IF EXISTS idx_pagos_estado_vencimiento;
DROP INDEX IF EXISTS idx_planes_siguiente_cobro;
DROP INDEX IF EXISTS idx_planes_cliente;
DROP TABLE IF EXISTS pagos;
DROP TABLE IF EXISTS planes;
