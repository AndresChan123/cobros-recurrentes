# Manual Técnico — Sistema de Seguimiento de Cobros Recurrentes (v1.0.0)

**Responsables:** De Icaza Cruz Donovan Yoel (Backend) y Uziel Alfonso Garcia Rios (Base de Datos e Infraestructura)  
**Versión:** `v1.0.0`  
**Zona horaria oficial:** `America/Merida`

---

## 1. Arquitectura del Sistema

El sistema sigue una arquitectura web en tres capas desplegada bajo un modelo **Cloud PaaS**:

1. **Capa de Presentación (`/frontend`):** Aplicación web *Single-Page* ligera escrita en HTML5, CSS3 y JavaScript estándar (`ES2022`), sin dependencias externas ni hojas de cálculo locales. Se comunica exclusivamente por HTTPS mediante JSON y tokens `Bearer`.
2. **Capa Lógica y Planificación (`/backend`):** Servidor **Node.js 22 LTS** con **Express 4**. Expone una API RESTful protegida con JWT, aplica validaciones de entrada con `express-validator`, cabeceras OWASP con `helmet`, control de tasa con `express-rate-limit` y aloja el planificador interno `node-cron` para la revisión diaria de vencimientos.
3. **Capa de Persistencia (`/db`):** Motor relacional **PostgreSQL 16** en red privada. En desarrollo y pruebas automatizadas incluye un adaptador transparente en memoria (`pg-mem`) activable con `DATABASE_URL=memory://demo`.

### Diagrama de Arquitectura e Integraciones

```mermaid
flowchart LR
    U["Dueño / Encargado\n(Navegador PC o Celular)"] -- "HTTPS" --> FE["Frontend Estático\n(/frontend)"]
    FE -- "REST JSON + JWT" --> API["API Node.js 22 + Express\n(/backend)"]
    API -- "SQL Parametrizado (TLS)" --> DB[("PostgreSQL 16\nRed Privada")]
    CRON["Tarea Diaria node-cron\n08:00 America/Merida"] --> API
    API -- "STARTTLS 587" --> SMTP["Proveedor SMTP\nAvisos de cobro"]
    FE -- "Enlace prellenado" --> WA["WhatsApp\nhttps://wa.me/..."]
```

---

## 2. Organización de Módulos del Backend

| Ruta / Archivo | Responsabilidad técnica |
| :--- | :--- |
| `src/config/env.js` | Carga `.env`, fija `process.env.TZ = 'America/Merida'` y valida presencia de `JWT_SECRET` en producción. |
| `src/config/db.js` | Administra el `Pool` de conexiones `pg` (máximo 20 conexiones, SSL en producción) o instancia `pg-mem` en pruebas. |
| `src/middlewares/auth.js` | Verifica firma y vigencia del encabezado `Authorization: Bearer <token>` e inyecta `req.usuario`. |
| `src/middlewares/validacion.js` | Centraliza errores de `express-validator` devolviendo HTTP `400` estructurado. |
| `src/utils/fechas.js` | Calcula fechas locales en `America/Merida` (`+7` días semanal, `+15` días quincenal, `+1` mes calendario con ajuste de fin de mes y años bisiestos). |
| `src/utils/plantillas.js` | Sustituye variables `{{cliente}}`, `{{negocio}}`, `{{concepto}}`, `{{monto}}`, `{{fecha_vencimiento}}`, `{{dias_atraso}}` y genera enlaces `wa.me` codificados. |
| `src/services/recordatoriosService.js` | Sincroniza cobros vencidos, consulta cobros próximos a vencer, envía correos vía `nodemailer` y registra envíos en `bitacora_recordatorios` para impedir duplicados el mismo día. |
| `src/jobs/cronRecordatorios.js` | Registra la expresión `CRON_SCHEDULE` en zona `America/Merida` y expone cierre limpio en `SIGTERM`/`SIGINT`. |
| `src/routes/*.js` | Controladores REST para `auth`, `clientes`, `planes`, `cobros`, `recordatorios` y `reportes` (Excel con `exceljs` y PDF con `pdfkit`). |

---

## 3. Catálogo de Endpoints de la API REST

Todos los endpoints bajo `/api/*` (excepto `/api/health` y `/api/auth/login`) requieren cabecera `Authorization: Bearer <JWT>`.

| Método | Ruta | Descripción |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Estado del servicio, versión `1.0.0`, zona horaria y fecha local en Mérida. |
| `POST` | `/api/auth/login` | Valida credenciales con `bcrypt`, controla intentos fallidos y emite JWT. |
| `GET` | `/api/auth/perfil` | Devuelve datos del usuario autenticado. |
| `GET` | `/api/clientes?q=` | Lista clientes activos con conteo de planes vigentes y búsqueda opcional. |
| `POST` | `/api/clientes` | Registra cliente validando formato telefónico, correo y aceptación de privacidad. |
| `PUT` | `/api/clientes/:id` | Actualiza datos de contacto y notas de un cliente. |
| `DELETE` | `/api/clientes/:id` | Baja lógica del cliente (`activo = FALSE`) y desactivación de sus planes. |
| `GET` | `/api/planes?cliente_id=` | Lista planes activos ordenados por fecha de siguiente cobro. |
| `POST` | `/api/planes` | Crea un plan, calcula `siguiente_cobro` y genera el primer cargo en `pagos`. |
| `PUT` | `/api/planes/:id` | Actualiza concepto, monto, frecuencia o días de aviso previo. |
| `GET` | `/api/cobros?estado=&q=` | Sincroniza vencidos, filtra cobros (`todos`, `pendiente`, `vencido`, `pagado`) y entrega totales. |
| `GET` | `/api/cobros/historial` | Lista los pagos liquidados ordenados por fecha de recepción descendente. |
| `POST` | `/api/cobros/:id/pagar` | Marca un cobro como `pagado`, guarda método/referencia y crea el cargo del siguiente periodo. |
| `GET` | `/api/recordatorios/plantillas` | Obtiene las plantillas editables `previo_vencimiento` y `pago_vencido`. |
| `PUT` | `/api/recordatorios/plantillas/:codigo` | Actualiza asunto de correo, cuerpo de correo y plantilla de WhatsApp. |
| `POST` | `/api/recordatorios/ejecutar` | Dispara bajo demanda la revisión diaria de recordatorios. |
| `POST` | `/api/recordatorios/:pagoId/enviar` | Envía aviso individual por correo y devuelve el enlace `wa.me` del cobro. |
| `GET` | `/api/recordatorios/bitacora` | Devuelve los últimos 100 eventos de notificación registrados. |
| `GET` | `/api/reportes/cartera-vencida` | Calcula días de atraso, promedio de mora y total adeudado. |
| `GET` | `/api/reportes/cartera-vencida/excel` | Genera y descarga archivo `.xlsx` con formato contable. |
| `GET` | `/api/reportes/cartera-vencida/pdf` | Genera y descarga documento `.pdf` listo para imprimir. |

---

## 4. Controles de Seguridad Implementados (OWASP)

- **Contraseñas seguras:** Almacenadas exclusivamente como hash `bcrypt` de 10 rondas; jamás en texto plano.
- **Protección contra fuerza bruta:** Bloqueo temporal de cuenta por 15 minutos al acumular 5 intentos fallidos consecutivos (`usuarios.intentos_fallidos` y `usuarios.bloqueado_hasta`), complementado con `express-rate-limit` por IP.
- **Consultas SQL parametrizadas:** Uso estricto de marcadores `$1, $2, ...` en `pg` en el 100 % de las consultas para impedir inyección SQL.
- **Validación y saneamiento de entradas:** Reglas declarativas con `express-validator` y escape de HTML en el renderizado del DOM en el frontend para mitigar XSS.
- **Política CORS restringida:** Solo acepta peticiones desde los orígenes listados en `FRONTEND_URL`.
- **Cabeceras HTTP seguras:** `helmet` configurado con `Content-Security-Policy` (`script-src 'self'`), `X-Content-Type-Options: nosniff` y límite de cuerpo JSON a `100kb`.
- **Cumplimiento de privacidad (LFPDPPP):** Aviso de privacidad visible en el sistema y verificación obligatoria de consentimiento al registrar clientes.

---

## 5. Administración Operativa

### 5.1 Alta o restablecimiento de usuarios administradores
Para generar un nuevo hash `bcrypt` y registrar o desbloquear un usuario desde consola administrativa en PostgreSQL:

```bash
node -e "require('bcryptjs').hash('NuevaContrasenaSegura2026!', 10).then(console.log)"
```

```sql
-- Desbloquear cuenta y actualizar contraseña
UPDATE usuarios
SET password_hash = '<PEGAR_HASH_BCRYPT>',
    intentos_fallidos = 0,
    bloqueado_hasta = NULL,
    actualizado_en = CURRENT_TIMESTAMP
WHERE correo = 'admin@negocio.mx';
```

### 5.2 Pausa temporal de recordatorios automáticos
En caso de mantenimiento o revisión de cartera, defina `PAUSAR_RECORDATORIOS=true` en las variables del servicio. Mientras esté activa, el cron diario se omitirá de forma segura sin alterar estados ni enviar correos.

---

## 6. Política de Respaldos, Restauración y Recuperación ante Desastres (DRP)

### 6.1 Esquema de respaldos (3 niveles)
1. **Respaldo diario automático del proveedor:** Instantáneas diarias de PostgreSQL con retención de **7 días**.
2. **Volcado lógico semanal externo (`pg_dump`):** Ejecutado cada domingo hacia almacenamiento externo cifrado con retención de **4 semanas**:
   ```bash
   pg_dump "$DATABASE_URL" --format=custom --no-owner --file="backup_cobros_$(date +%F).dump"
   ```
3. **Respaldo manual previo a liberaciones:** Obligatorio antes de correr cualquier nueva migración en producción.

### 6.2 Procedimiento de restauración
1. Crear una base limpia en PostgreSQL 16 (o usar entorno de *staging* para el simulacro mensual).
2. Restaurar el archivo `.dump`:
   ```bash
   pg_restore --clean --if-exists --no-owner --dbname="$DATABASE_URL_DESTINO" backup_cobros_YYYY-MM-DD.dump
   ```
3. Verificar conteo de tablas (`usuarios`, `clientes`, `planes`, `pagos`) y actualizar `DATABASE_URL` en la API.

### 6.3 Matriz de Recuperación ante Desastres (DRP)

| Escenario | Acción correctiva | RTO | RPO |
| :--- | :--- | :---: | :---: |
| **Caída del servicio de API** | Reinicio automático del contenedor; si persiste, rollback al despliegue previo en Render. | 1 hora | 0 |
| **Corrupción o pérdida de datos** | Restaurar el último respaldo en una instancia nueva de PostgreSQL y apuntar `DATABASE_URL`. | 4 horas | 24 horas |
| **Falla total del proveedor Cloud** | Desplegar desde el repositorio Git (tag `v1.0.0`) en proveedor alterno y restaurar el volcado semanal externo. | 8 horas | Hasta 7 días |
| **Compromiso de credenciales** | Rotar `JWT_SECRET` (invalida todas las sesiones activas), `DATABASE_URL` y `SMTP_PASS`; auditar accesos. | 2 horas | 0 |
