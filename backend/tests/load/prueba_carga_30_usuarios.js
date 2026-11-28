/**
 * Prueba de carga concurrente — 30 usuarios simultáneos
 * Objetivo de calidad:
 *  - 30 usuarios concurrentes consultando pantallas principales
 *  - Tiempo de respuesta menor a 3,000 ms (< 3 s)
 *  - 0 % de errores HTTP 5xx
 */
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'memory://loadtest';
process.env.TZ = 'America/Merida';

const fs = require('fs');
const path = require('path');
const { performance } = require('perf_hooks');

const app = require('../../src/app');
const { reiniciarBaseMemoria, cerrarPool } = require('../../src/config/db');

const USUARIOS_SIMULTANEOS = 30;
const UMBRAL_MAXIMO_MS = 3000;

async function medirPeticion(baseUrl, ruta, opciones = {}) {
  const inicio = performance.now();
  const res = await fetch(`${baseUrl}${ruta}`, opciones);
  await res.arrayBuffer();
  const duracionMs = performance.now() - inicio;
  return {
    ruta,
    status: res.status,
    ok: res.ok,
    duracionMs: Number(duracionMs.toFixed(2))
  };
}

async function simularFlujoUsuario(indiceUsuario, baseUrl, tokenCompartido) {
  const cabecerasAuth = {
    Authorization: `Bearer ${tokenCompartido}`,
    'Content-Type': 'application/json'
  };

  const resultadosUsuario = [];

  // 1. Verificación de salud / carga inicial
  resultadosUsuario.push(await medirPeticion(baseUrl, '/api/health'));

  // 2. Consulta del panel principal de cobros
  resultadosUsuario.push(
    await medirPeticion(baseUrl, '/api/cobros?estado=todos', { headers: cabecerasAuth })
  );

  // 3. Filtro de cobros vencidos
  resultadosUsuario.push(
    await medirPeticion(baseUrl, '/api/cobros?estado=vencido', { headers: cabecerasAuth })
  );

  // 4. Directorio de clientes y planes
  resultadosUsuario.push(
    await medirPeticion(baseUrl, '/api/clientes', { headers: cabecerasAuth })
  );
  resultadosUsuario.push(
    await medirPeticion(baseUrl, '/api/planes', { headers: cabecerasAuth })
  );

  // 5. Reporte de cartera vencida
  resultadosUsuario.push(
    await medirPeticion(baseUrl, '/api/reportes/cartera-vencida', { headers: cabecerasAuth })
  );

  return { usuario: indiceUsuario + 1, peticiones: resultadosUsuario };
}

async function ejecutarPruebaCarga() {
  await reiniciarBaseMemoria(true);

  const servidor = await new Promise((resolve) => {
    const srv = app.listen(0, '127.0.0.1', () => resolve(srv));
  });

  const { port } = servidor.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // Obtiene token válido de sesión para las sesiones simultáneas
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        correo: 'admin@gimnasio-demo.local',
        password: 'DemoCobros2026!'
      })
    });
    const loginData = await loginRes.json();
    if (!loginRes.ok || !loginData.token) {
      throw new Error('No fue posible autenticar el usuario semilla para la prueba de carga.');
    }

    const inicioGlobal = performance.now();
    const promesas = Array.from({ length: USUARIOS_SIMULTANEOS }, (_, idx) =>
      simularFlujoUsuario(idx, baseUrl, loginData.token)
    );

    const lotes = await Promise.all(promesas);
    const tiempoTotalMs = Number((performance.now() - inicioGlobal).toFixed(2));

    const todasLasPeticiones = lotes.flatMap((l) => l.peticiones);
    const tiempos = todasLasPeticiones.map((p) => p.duracionMs).sort((a, b) => a - b);
    const fallidas = todasLasPeticiones.filter((p) => !p.ok);

    const suma = tiempos.reduce((acc, v) => acc + v, 0);
    const promedioMs = Number((suma / tiempos.length).toFixed(2));
    const minimoMs = tiempos[0];
    const maximoMs = tiempos[tiempos.length - 1];
    const p95Indice = Math.min(tiempos.length - 1, Math.floor(tiempos.length * 0.95));
    const p95Ms = tiempos[p95Indice];

    const aprobado = fallidas.length === 0 && maximoMs < UMBRAL_MAXIMO_MS;

    const resumen = {
      fecha_ejecucion: new Date().toISOString(),
      zona_horaria: 'America/Merida',
      usuarios_simultaneos: USUARIOS_SIMULTANEOS,
      total_peticiones: todasLasPeticiones.length,
      peticiones_exitosas: todasLasPeticiones.length - fallidas.length,
      peticiones_fallidas: fallidas.length,
      tiempo_total_lote_ms: tiempoTotalMs,
      latencia_min_ms: minimoMs,
      latencia_promedio_ms: promedioMs,
      latencia_p95_ms: p95Ms,
      latencia_max_ms: maximoMs,
      umbral_maximo_permitido_ms: UMBRAL_MAXIMO_MS,
      criterio_aprobado: aprobado
    };

    const dirReportes = path.resolve(__dirname, '../../../docs/pruebas');
    fs.mkdirSync(dirReportes, { recursive: true });
    fs.writeFileSync(
      path.join(dirReportes, 'resultados_carga.json'),
      JSON.stringify(resumen, null, 2),
      'utf8'
    );

    console.log('=== RESULTADO DE PRUEBA DE CARGA (30 USUARIOS SIMULTÁNEOS) ===');
    console.table(resumen);

    if (!aprobado) {
      process.exitCode = 1;
    }
  } finally {
    await new Promise((resolve) => servidor.close(resolve));
    await cerrarPool();
  }
}

ejecutarPruebaCarga().catch((err) => {
  console.error('[carga] Error durante la prueba de carga:', err);
  process.exit(1);
});
