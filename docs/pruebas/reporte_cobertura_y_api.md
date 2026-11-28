# Reporte de Pruebas Unitarias, Integrales de API y Cobertura (`v1.0.0`)

**Fecha de ejecución:** 27 de noviembre de 2026 (`TZ=America/Merida`)  
**Herramientas:** `node:test`, `supertest`, `pg-mem`, `c8`  
**Responsable:** Donovan Yoel De Icaza Cruz / Isai De los Santos Corbova  

---

## 1. Resumen Ejecutivo

| Indicador | Resultado obtenido | Umbral exigido | Estado |
| :--- | :---: | :---: | :---: |
| **Total de pruebas automatizadas** | `21` | — | Aprobado |
| **Pruebas aprobadas** | `21 / 21` (`100 %`) | `100 %` | Aprobado |
| **Pruebas fallidas** | `0` | `0` | Aprobado |
| **Cobertura global de sentencias / líneas** | **`93.40 %`** | `>= 70.00 %` | **Aprobado (+23.4 pts)** |
| **Cobertura global de funciones** | **`94.44 %`** | `>= 70.00 %` | **Aprobado** |

---

## 2. Cobertura Detallada por Módulo (`c8`)

```text
--------------------------|---------|----------|---------|---------|
File                      | % Stmts | % Branch | % Funcs | % Lines |
--------------------------|---------|----------|---------|---------|
All files                 |   93.40 |    68.40 |   94.44 |   93.40 |
 src                      |   99.13 |    64.28 |  100.00 |   99.13 |
  app.js                  |   99.13 |    64.28 |  100.00 |   99.13 |
 src/config               |   85.77 |    53.84 |   85.71 |   85.77 |
  db.js                   |   84.40 |    75.00 |   85.71 |   84.40 |
  env.js                  |   90.56 |    20.00 |  100.00 |   90.56 |
 src/jobs                 |   83.33 |    88.88 |   66.66 |   83.33 |
  cronRecordatorios.js    |   83.33 |    88.88 |   66.66 |   83.33 |
 src/middlewares          |  100.00 |   100.00 |  100.00 |  100.00 |
  auth.js                 |  100.00 |   100.00 |  100.00 |  100.00 |
  validacion.js           |  100.00 |   100.00 |  100.00 |  100.00 |
 src/routes               |   94.78 |    52.38 |  100.00 |   94.78 |
  authRoutes.js           |   91.13 |    68.42 |  100.00 |   91.13 |
  clientesRoutes.js       |   93.90 |    47.05 |  100.00 |   93.90 |
  cobrosRoutes.js         |   96.35 |    56.52 |  100.00 |   96.35 |
  planesRoutes.js         |   95.34 |    45.45 |  100.00 |   95.34 |
  recordatoriosRoutes.js  |   92.34 |    41.17 |  100.00 |   92.34 |
  reportesRoutes.js       |   97.32 |    50.00 |  100.00 |   97.32 |
 src/services             |   88.50 |    80.95 |  100.00 |   88.50 |
  recordatoriosService.js |   88.50 |    80.95 |  100.00 |   88.50 |
 src/utils                |   97.87 |    85.24 |  100.00 |   97.87 |
  fechas.js               |   96.92 |    93.93 |  100.00 |   96.92 |
  plantillas.js           |  100.00 |    75.00 |  100.00 |  100.00 |
--------------------------|---------|----------|---------|---------|
```

---

## 3. Casos Verificados en la Suite Automatizada

### 3.1 Pruebas Unitarias (`tests/unit/`)
1. Cálculo exacto de siguiente fecha de cobro en frecuencias `semanal` (+7d), `quincenal` (+15d) y `mensual` (+1m).
2. Ajuste automático de fin de mes (ej. `31 de enero` a `28/29 de febrero` en años normales y bisiestos).
3. Validación de entradas de fecha malformadas y preservación de fechas `DATE` provenientes de SQL sin desfase UTC-6.
4. Cálculo de días de atraso y transición de estado `pendiente` -> `vencido`.
5. Interpolación de plantillas editables y generación de enlaces `https://wa.me/52...` codificados.
6. Verificación de pares reversibles `.up.sql` / `.down.sql`, modo `PAUSAR_RECORDATORIOS` para *rollback* y saneamiento de expresiones `CRON_SCHEDULE` inválidas.

### 3.2 Pruebas Integrales de API (`tests/api/api_integral.test.js`)
1. `GET /api/health` y cabeceras HTTP seguras (`X-Content-Type-Options`, CSP).
2. Rechazo HTTP `403` para orígenes no autorizados por política CORS y `404` para rutas inexistentes.
3. Inicio de sesión válido (`POST /api/auth/login`), consulta de perfil (`GET /api/auth/perfil`) y bloqueo temporal HTTP `429` al quinto intento fallido consecutivo.
4. Rechazo HTTP `401` ante ausencia o invalidez del token JWT.
5. Alta, edición, búsqueda y baja lógica de clientes (`CRUD /api/clientes`) exigiendo aceptación del aviso de privacidad LFPDPPP.
6. Creación y edición de planes recurrentes (`/api/planes`) con generación automática del primer cargo.
7. Filtrado de cobros por estado (`GET /api/cobros`), registro de pago (`POST /api/cobros/:id/pagar`), bloqueo de pago duplicado, consulta de historial y creación automática del siguiente periodo.
8. Edición de plantillas, ejecución diaria idempotente de recordatorios (`POST /api/recordatorios/ejecutar`), envío individual y consulta de bitácora.
9. Cuadre exacto del reporte de cartera vencida (`GET /api/reportes/cartera-vencida`) contra el panel y validación binaria de exportaciones `.xlsx` y `.pdf` (`%PDF`).
