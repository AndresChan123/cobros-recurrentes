-- Migración 001 (DOWN): Revertir tablas clientes y usuarios
DROP INDEX IF EXISTS idx_clientes_usuario;
DROP TABLE IF EXISTS clientes;
DROP TABLE IF EXISTS usuarios;
