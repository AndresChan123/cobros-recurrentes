-- Migración 003 (DOWN): Revertir tablas bitacora_recordatorios y plantillas_mensaje
DROP INDEX IF EXISTS idx_bitacora_pago_tipo_fecha;
DROP TABLE IF EXISTS bitacora_recordatorios;
DROP TABLE IF EXISTS plantillas_mensaje;
