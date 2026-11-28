/**
 * Empaquetador oficial del entregable final v1.0.0
 * Construye el archivo Entregable_Cobros_Recurrentes_v1.0.0.zip en Node.js puro (fs + zlib)
 * con la estructura obligatoria:
 *   - 01_Codigo/
 *   - 02_Manuales/
 *   - 03_BaseDeDatos/
 *   - 04_Pruebas/
 *   - 05_Gestion/
 *
 * Excluye estrictamente node_modules, .git, archivos .env reales y artefactos temporales.
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const RAIZ = path.resolve(__dirname, '..');
const DIR_TEMPORAL = path.join(RAIZ, '.tmp_empaquetado');
const ARCHIVO_ZIP = path.join(RAIZ, 'Entregable_Cobros_Recurrentes_v1.0.0.zip');

const EXCLUSIONES_CODIGO = new Set([
  'node_modules',
  '.git',
  '.tmp_empaquetado',
  'coverage',
  '.nyc_output',
  '.env',
  '.env.local',
  '.env.production'
]);

// Tabla precalculada CRC-32 estándar IEEE 802.3 para formato ZIP
const TABLA_CRC32 = (() => {
  const tabla = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    tabla[i] = c >>> 0;
  }
  return tabla;
})();

function calcularCrc32(buffer) {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i += 1) {
    crc = TABLA_CRC32[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function limpiarDirectorio(ruta) {
  if (fs.existsSync(ruta)) {
    fs.rmSync(ruta, { recursive: true, force: true });
  }
  fs.mkdirSync(ruta, { recursive: true });
}

function copiarArchivoSeguro(origen, destino) {
  if (!fs.existsSync(origen)) return;
  fs.mkdirSync(path.dirname(destino), { recursive: true });
  fs.copyFileSync(origen, destino);
}

function copiarArbolFiltrado(origen, destino) {
  if (!fs.existsSync(origen)) return;
  const entradas = fs.readdirSync(origen, { withFileTypes: true });
  fs.mkdirSync(destino, { recursive: true });

  for (const entrada of entradas) {
    if (EXCLUSIONES_CODIGO.has(entrada.name)) continue;
    if (entrada.name.startsWith('.env') && entrada.name !== '.env.example') continue;
    if (entrada.name.endsWith('.zip') || entrada.name.endsWith('.log')) continue;

    const rutaOrigen = path.join(origen, entrada.name);
    const rutaDestino = path.join(destino, entrada.name);

    if (entrada.isDirectory()) {
      copiarArbolFiltrado(rutaOrigen, rutaDestino);
    } else if (entrada.isFile()) {
      fs.copyFileSync(rutaOrigen, rutaDestino);
    }
  }
}

function listarArchivosRecursivo(dirBase, prefijoRelativo = '') {
  const resultado = [];
  const entradas = fs.readdirSync(dirBase, { withFileTypes: true });
  for (const entrada of entradas) {
    const rel = prefijoRelativo ? `${prefijoRelativo}/${entrada.name}` : entrada.name;
    const abs = path.join(dirBase, entrada.name);
    if (entrada.isDirectory()) {
      resultado.push(...listarArchivosRecursivo(abs, rel));
    } else if (entrada.isFile()) {
      resultado.push({ rutaRelativaZip: rel, rutaAbsoluta: abs });
    }
  }
  return resultado;
}

function crearArchivoZipDesdeDirectorio(dirOrigen, rutaSalidaZip) {
  const archivos = listarArchivosRecursivo(dirOrigen);
  const partesLocales = [];
  const partesCentrales = [];
  let desplazamientoActual = 0;

  for (const item of archivos) {
    const datosCrudos = fs.readFileSync(item.rutaAbsoluta);
    const datosComprimidos = zlib.deflateRawSync(datosCrudos, { level: 9 });
    const crc = calcularCrc32(datosCrudos);
    const nombreBuf = Buffer.from(item.rutaRelativaZip, 'utf8');

    // Cabecera local de archivo (30 bytes + nombre)
    const cabLocal = Buffer.alloc(30);
    cabLocal.writeUInt32LE(0x04034b50, 0); // Firma Local File Header
    cabLocal.writeUInt16LE(20, 4);         // Versión mínima 2.0
    cabLocal.writeUInt16LE(0x0800, 6);     // Bandera UTF-8
    cabLocal.writeUInt16LE(8, 8);          // Método 8 = Deflate
    cabLocal.writeUInt16LE(0, 10);         // Hora MS-DOS
    cabLocal.writeUInt16LE(0x597b, 12);    // Fecha MS-DOS
    cabLocal.writeUInt32LE(crc, 14);
    cabLocal.writeUInt32LE(datosComprimidos.length, 18);
    cabLocal.writeUInt32LE(datosCrudos.length, 22);
    cabLocal.writeUInt16LE(nombreBuf.length, 26);
    cabLocal.writeUInt16LE(0, 28);

    partesLocales.push(cabLocal, nombreBuf, datosComprimidos);

    // Entrada del directorio central (46 bytes + nombre)
    const cabCentral = Buffer.alloc(46);
    cabCentral.writeUInt32LE(0x02014b50, 0); // Firma Central Directory
    cabCentral.writeUInt16LE(20, 4);
    cabCentral.writeUInt16LE(20, 6);
    cabCentral.writeUInt16LE(0x0800, 8);     // UTF-8
    cabCentral.writeUInt16LE(8, 10);         // Deflate
    cabCentral.writeUInt16LE(0, 12);
    cabCentral.writeUInt16LE(0x597b, 14);
    cabCentral.writeUInt32LE(crc, 16);
    cabCentral.writeUInt32LE(datosComprimidos.length, 20);
    cabCentral.writeUInt32LE(datosCrudos.length, 24);
    cabCentral.writeUInt16LE(nombreBuf.length, 28);
    cabCentral.writeUInt16LE(0, 30);
    cabCentral.writeUInt16LE(0, 32);
    cabCentral.writeUInt16LE(0, 34);
    cabCentral.writeUInt16LE(0, 36);
    cabCentral.writeUInt32LE(0, 38);
    cabCentral.writeUInt32LE(desplazamientoActual, 42);

    partesCentrales.push(cabCentral, nombreBuf);
    desplazamientoActual += cabLocal.length + nombreBuf.length + datosComprimidos.length;
  }

  const tamanoCentral = partesCentrales.reduce((acc, b) => acc + b.length, 0);
  const finCentral = Buffer.alloc(22);
  finCentral.writeUInt32LE(0x06054b50, 0); // End of Central Directory
  finCentral.writeUInt16LE(0, 4);
  finCentral.writeUInt16LE(0, 6);
  finCentral.writeUInt16LE(archivos.length, 8);
  finCentral.writeUInt16LE(archivos.length, 10);
  finCentral.writeUInt32LE(tamanoCentral, 12);
  finCentral.writeUInt32LE(desplazamientoActual, 16);
  finCentral.writeUInt16LE(0, 20);

  const zipBuffer = Buffer.concat([...partesLocales, ...partesCentrales, finCentral]);
  fs.writeFileSync(rutaSalidaZip, zipBuffer);
  return archivos.length;
}

function prepararCarpetasEntregable() {
  limpiarDirectorio(DIR_TEMPORAL);

  const c01 = path.join(DIR_TEMPORAL, '01_Codigo');
  const c02 = path.join(DIR_TEMPORAL, '02_Manuales');
  const c03 = path.join(DIR_TEMPORAL, '03_BaseDeDatos');
  const c04 = path.join(DIR_TEMPORAL, '04_Pruebas');
  const c05 = path.join(DIR_TEMPORAL, '05_Gestion');

  [c01, c02, c03, c04, c05].forEach((dir) => fs.mkdirSync(dir, { recursive: true }));

  // 01_Codigo: copia limpia del repositorio v1.0.0
  copiarArbolFiltrado(path.join(RAIZ, 'backend'), path.join(c01, 'backend'));
  copiarArbolFiltrado(path.join(RAIZ, 'frontend'), path.join(c01, 'frontend'));
  copiarArbolFiltrado(path.join(RAIZ, 'db'), path.join(c01, 'db'));
  copiarArbolFiltrado(path.join(RAIZ, 'scripts'), path.join(c01, 'scripts'));
  copiarArchivoSeguro(path.join(RAIZ, '.env.example'), path.join(c01, '.env.example'));
  copiarArchivoSeguro(path.join(RAIZ, '.gitignore'), path.join(c01, '.gitignore'));
  copiarArchivoSeguro(path.join(RAIZ, 'README.md'), path.join(c01, 'README.md'));
  copiarArchivoSeguro(path.join(RAIZ, 'DEPLOY.md'), path.join(c01, 'DEPLOY.md'));
  copiarArchivoSeguro(path.join(RAIZ, 'render.yaml'), path.join(c01, 'render.yaml'));

  // 02_Manuales: compilación/despliegue, manual técnico y manual de usuario final
  copiarArchivoSeguro(path.join(RAIZ, 'README.md'), path.join(c02, 'README.md'));
  copiarArchivoSeguro(path.join(RAIZ, 'DEPLOY.md'), path.join(c02, 'DEPLOY.md'));
  copiarArchivoSeguro(
    path.join(RAIZ, 'docs', 'manual_tecnico.md'),
    path.join(c02, 'manual_tecnico.md')
  );
  copiarArchivoSeguro(
    path.join(RAIZ, 'docs', 'manual_usuario.md'),
    path.join(c02, 'manual_usuario.md')
  );

  // 03_BaseDeDatos: schema.sql, migraciones, seed.sql y diccionario de datos
  copiarArbolFiltrado(path.join(RAIZ, 'db'), c03);
  copiarArchivoSeguro(
    path.join(RAIZ, 'docs', 'diccionario_datos.md'),
    path.join(c03, 'diccionario_datos.md')
  );

  // 04_Pruebas: UAT y reportes de cobertura, API, carga y seguridad
  copiarArbolFiltrado(path.join(RAIZ, 'docs', 'pruebas'), c04);

  // 05_Gestion: Route Map y Gantt, calidad, matriz de riesgos y plantillas de mensaje
  copiarArbolFiltrado(path.join(RAIZ, 'docs', 'gestion'), c05);
}

function main() {
  console.log('[empaquetador] Preparando estructura oficial de entrega v1.0.0...');
  prepararCarpetasEntregable();
  if (fs.existsSync(ARCHIVO_ZIP)) {
    fs.unlinkSync(ARCHIVO_ZIP);
  }
  const totalArchivos = crearArchivoZipDesdeDirectorio(DIR_TEMPORAL, ARCHIVO_ZIP);
  fs.rmSync(DIR_TEMPORAL, { recursive: true, force: true });

  const stats = fs.statSync(ARCHIVO_ZIP);
  const tamanoKB = (stats.size / 1024).toFixed(1);
  console.log(
    `[empaquetador] Archivo generado con éxito: ${ARCHIVO_ZIP} (${totalArchivos} archivos, ${tamanoKB} KB)`
  );
}

main();
