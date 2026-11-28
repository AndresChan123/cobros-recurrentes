/**
 * Ejecutor de migraciones SQL numeradas (up / down) y carga de datos semilla.
 * Uso:
 *   node ../db/migrations/run_migrations.js up
 *   node ../db/migrations/run_migrations.js down
 *   node ../db/migrations/run_migrations.js seed
 */
const fs = require('fs');
const path = require('path');

// Permite resolver dependencias instaladas en /backend
module.paths.push(path.resolve(__dirname, '../../backend/node_modules'));

require('../../backend/src/config/env');
const { query, cerrarPool } = require('../../backend/src/config/db');

async function asegurarTablaMigraciones() {
  await query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version VARCHAR(120) PRIMARY KEY,
      aplicada_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);
}

async function migrarUp() {
  await asegurarTablaMigraciones();
  const archivos = fs
    .readdirSync(__dirname)
    .filter((f) => f.endsWith('.up.sql'))
    .sort();

  for (const archivo of archivos) {
    const version = archivo.replace('.up.sql', '');
    const existe = await query('SELECT version FROM schema_migrations WHERE version = $1', [version]);
    if (existe.rowCount > 0) {
      console.log(`[migraciones] Ya aplicada: ${version}`);
      continue;
    }
    const sql = fs.readFileSync(path.join(__dirname, archivo), 'utf8');
    await query(sql);
    await query('INSERT INTO schema_migrations (version) VALUES ($1)', [version]);
    console.log(`[migraciones] Aplicada con éxito: ${version}`);
  }
}

async function migrarDown() {
  await asegurarTablaMigraciones();
  const res = await query('SELECT version FROM schema_migrations ORDER BY version DESC LIMIT 1');
  if (res.rowCount === 0) {
    console.log('[migraciones] No hay migraciones aplicadas para revertir.');
    return;
  }
  const ultimaVersion = res.rows[0].version;
  const archivoDown = path.join(__dirname, `${ultimaVersion}.down.sql`);
  if (!fs.existsSync(archivoDown)) {
    throw new Error(`No existe script de reversa para ${ultimaVersion}`);
  }
  const sql = fs.readFileSync(archivoDown, 'utf8');
  await query(sql);
  await query('DELETE FROM schema_migrations WHERE version = $1', [ultimaVersion]);
  console.log(`[migraciones] Revertida con éxito: ${ultimaVersion}`);
}

async function ejecutarSeed() {
  const rutaSeed = path.resolve(__dirname, '../seed.sql');
  const sql = fs.readFileSync(rutaSeed, 'utf8');
  await query(sql);
  console.log('[seed] Datos de demostración cargados correctamente.');
}

async function main() {
  const accion = process.argv[2] || 'up';
  try {
    if (accion === 'up') {
      await migrarUp();
    } else if (accion === 'down') {
      await migrarDown();
    } else if (accion === 'seed') {
      await ejecutarSeed();
    } else {
      throw new Error(`Acción no reconocida: ${accion}. Use 'up', 'down' o 'seed'.`);
    }
  } finally {
    await cerrarPool();
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error('[migraciones] Error:', err.message);
    process.exit(1);
  });
}

module.exports = { migrarUp, migrarDown, ejecutarSeed };
