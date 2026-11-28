# Manual de Compilación, Despliegue y Rollback (`DEPLOY.md`)

**Proyecto:** Sistema de seguimiento de cobros recurrentes para pymes locales  
**Versión de liberación:** `v1.0.0`  
**Responsable de Infraestructura y Base de Datos:** Uziel Alfonso Garcia Rios  
**Modelo de despliegue:** Cloud PaaS (Render o equivalente) con Frontend estático, API Node.js 22 LTS y PostgreSQL 16 administrado en red privada.

---

## 1. Requisitos del Entorno

| Componente | Especificación |
| :--- | :--- |
| **Motor de ejecución** | Node.js `>= 22.0.0` LTS (`npm >= 10`) |
| **Base de datos** | PostgreSQL 16 administrado (conexión interna con TLS en producción) |
| **Frontend** | Archivos estáticos (`HTML5`, `CSS3`, `JS` vanilla en `/frontend`) servidos por CDN con HTTPS |
| **Zona horaria** | `TZ=America/Merida` configurada en el contenedor de la API |
| **Correo saliente** | Cuenta SMTP transaccional (puerto `587` STARTTLS o `465` TLS) |

---

## 2. Instalación y Compilación Paso a Paso

### 2.1 Obtener la versión etiquetada
```bash
git clone https://github.com/AndresChan123/cobros-recurrentes.git
cd cobros-recurrentes
git checkout tags/v1.0.0
```

### 2.2 Instalar dependencias del backend
En producción se instalan únicamente dependencias de ejecución (`--omit=dev`):
```bash
cd backend
npm ci --omit=dev
```
*(En entorno local o de pruebas use `npm install` para incluir `supertest`, `c8` y `pg-mem`).*

### 2.3 Preparación (Build) del frontend estático
El frontend está construido en HTML, CSS y JavaScript estándar sin transpiladores pesados para reducir superficie de fallos. Antes de publicarlo en un servicio de hosting estático separado:

1. Edite `frontend/config.js` en el entorno destino (o inyéctelo en el paso de publicación) apuntando `API_BASE_URL` al dominio HTTPS de la API:
   ```javascript
   window.APP_CONFIG = {
     API_BASE_URL: 'https://cobros-recurrentes-api.onrender.com',
     ZONA_HORARIA: 'America/Merida',
     VERSION: '1.0.0',
     MODO_MANTENIMIENTO: false
   };
   ```
2. Si el frontend se sirve integrado desde el mismo servicio Express, deje `API_BASE_URL: ''`.

---

## 3. Configuración de Variables de Entorno

Configure las siguientes variables en el panel del proveedor Cloud (**nunca en el código ni en Git**). Consulte `.env.example` como referencia:

| Variable | Ejemplo (ficticio) | Obligatoria | Uso |
| :--- | :--- | :---: | :--- |
| `NODE_ENV` | `production` (o `staging`) | Sí | Activa políticas estrictas de seguridad y SSL a BD |
| `PORT` | `4000` | Sí | Puerto HTTP interno del contenedor Express |
| `TZ` | `America/Merida` | Sí | Cálculo exacto de vencimientos y ejecución del cron |
| `DATABASE_URL` | `postgresql://user:pass@dpg-xxx-a/cobros_prod` | Sí | Cadena de conexión interna a PostgreSQL 16 |
| `JWT_SECRET` | Cadena aleatoria criptográfica `>= 32` caracteres | Sí | Firma y verificación de sesiones JWT |
| `JWT_EXPIRES_IN` | `8h` | No | Vigencia de cada sesión iniciada |
| `FRONTEND_URL` | `https://cobros-pymes.onrender.com` | Sí | Dominio autorizado en la política CORS |
| `SMTP_HOST` | `smtp.proveedor-correo.com` | Sí | Servidor de correo transaccional |
| `SMTP_PORT` | `587` | Sí | Puerto SMTP (`587` o `465`) |
| `SMTP_USER` | `avisos@dominio-negocio.mx` | Sí | Usuario autenticado en el servidor SMTP |
| `SMTP_PASS` | Clave de aplicación SMTP | Sí | Contraseña SMTP |
| `SMTP_FROM` | `"Mi Negocio <avisos@dominio-negocio.mx>"` | No | Remitente visible en los avisos de cobro |
| `CRON_SCHEDULE` | `0 8 * * *` | No | Expresión cron diaria (08:00 AM Mérida) |
| `DIAS_AVISO_PREVIO` | `3` | No | Días de anticipación por defecto para recordatorio |
| `PAUSAR_RECORDATORIOS` | `false` | No | Cambie a `true` para detener envíos durante mantenimiento |
| `LOGIN_MAX_ATTEMPTS` | `5` | No | Intentos fallidos antes de bloqueo temporal |
| `LOGIN_LOCK_MINUTES` | `15` | No | Minutos de bloqueo tras exceder intentos |

Para generar un `JWT_SECRET` seguro en terminal:
```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

---

## 4. Ejecución de Migraciones de Base de Datos

El proyecto incluye migraciones numeradas reversibles en `db/migrations/`:
- `001_crear_usuarios_y_clientes.up.sql` / `.down.sql`
- `002_crear_planes_y_pagos.up.sql` / `.down.sql`
- `003_crear_plantillas_y_bitacora.up.sql` / `.down.sql`

### Aplicar migraciones
```bash
cd backend
npm run migrate:up
```
El script registra cada versión aplicada en la tabla de control `schema_migrations` para no reejecutar migraciones previas.

### Cargar datos de demostración (SOLO en Desarrollo / Staging)
```bash
cd backend
npm run seed
```
> **Regla de producción:** En producción **no ejecute `npm run seed`**. En su lugar, cree únicamente las plantillas iniciales y el usuario administrador real del negocio piloto.

---

## 5. Despliegue en Staging y Producción (Render)

El repositorio incluye un archivo `render.yaml` listo para usarse como *Blueprint*, o bien puede configurarse manualmente siguiendo estos pasos:

### 5.1 Entorno de Staging (Validación previa)
1. Crear una instancia **Render PostgreSQL 16** llamada `cobros-db-staging` en la región `Oregon` o `Ohio` (sin acceso externo innecesario).
2. Crear un **Web Service** llamado `cobros-api-staging` conectado a la rama candidata / tag `v1.0.0`:
   - **Root Directory:** `backend`
   - **Runtime:** `Node` (Node 22 LTS)
   - **Build Command:** `npm ci --omit=dev && npm run migrate:up`
   - **Start Command:** `npm start`
   - **Health Check Path:** `/api/health`
3. Cargar variables de entorno de *staging* y ejecutar una sola vez `npm run seed` desde la consola del servicio para las pruebas UAT con datos ficticios.
4. Crear un **Static Site** llamado `cobros-web-staging`:
   - **Root Directory:** `frontend`
   - **Publish Directory:** `.`
   - Configurar `FRONTEND_URL` en la API con la URL HTTPS asignada al sitio estático.
5. Ejecutar la lista de pre-producción y los casos `UAT-01` a `UAT-09` antes de autorizar el *Go/No-Go*.

### 5.2 Liberación a Producción (Ventana de mantenimiento)
1. **Congelamiento y respaldo previo:** Verificar el tag `v1.0.0` y generar un respaldo manual (`pg_dump`) si la base de datos ya contiene información:
   ```bash
   pg_dump "$DATABASE_URL" --format=custom --file="respaldo_previo_v1.0.0_$(date +%F).dump"
   ```
2. **Base de datos productiva:** Crear la instancia PostgreSQL 16 administrada `cobros-db-prod` con respaldos diarios automáticos activados.
3. **API productiva (`cobros-api-prod`):**
   - Apuntar exactamente al tag `v1.0.0`.
   - Configurar `NODE_ENV=production`, `TZ=America/Merida` y las credenciales definitivas.
   - Ejecutar `npm run migrate:up`.
   - Insertar las dos plantillas base (`previo_vencimiento` y `pago_vencido`) y dar de alta al usuario dueño del negocio con hash `bcrypt`:
     ```bash
     node -e "require('bcryptjs').hash('CambiarClaveSegura!', 10).then(console.log)"
     ```
4. **Frontend productivo (`cobros-web-prod`):**
   - Apuntar `API_BASE_URL` en `frontend/config.js` a la URL productiva de la API.
   - Publicar el sitio estático, vincular dominio personalizado (si aplica) y confirmar certificado TLS activo.

---

## 6. Verificación Post-Despliegue (Pruebas de Humo)

Inmediatamente después de desplegar y antes de anunciar el *Go-Live*, verifique:

1. **Salud de la API y zona horaria:**
   ```bash
   curl -s https://cobros-recurrentes-api.onrender.com/api/health
   ```
   Debe responder `{"estado":"ok","version":"1.0.0","zona_horaria":"America/Merida","fecha_local":"YYYY-MM-DD"}`.
2. **Cabeceras de seguridad y CORS:** Confirmar presencia de `Content-Security-Policy`, `X-Content-Type-Options: nosniff` y que peticiones desde dominios ajenos reciban HTTP `403`.
3. **Flujo crítico de negocio:**
   - Iniciar sesión con el usuario administrador.
   - Registrar un cliente de prueba aceptando el aviso de privacidad, asignarle un plan y verificar la fecha de siguiente cobro.
   - Enviar un recordatorio de prueba y confirmar recepción del correo SMTP y apertura del enlace `wa.me`.
   - Eliminar/dar de baja el registro de humo y confirmar 0 errores `5xx` en bitácora.

---

## 7. Procedimiento de Contingencia y Rollback

### 7.1 Criterios de activación de Rollback
Se ejecuta reversa inmediata durante la ventana de salida o dentro de las primeras 24 horas si ocurre cualquiera de estos eventos:
- Falla una migración de base de datos o existen inconsistencias en montos/estados.
- No funciona el inicio de sesión o el registro de clientes/pagos.
- Los estados (`pendiente`, `pagado`, `vencido`) se calculan erróneamente.
- Los recordatorios se envían a destinatarios equivocados o de forma duplicada.
- Más del **5 %** de las peticiones devuelven errores HTTP `5xx` durante 10 minutos continuos.

### 7.2 Pasos de ejecución (RTO máximo: 60 minutos)

| Paso | Acción operativa | Comando / Mecanismo | Tiempo máx. |
| :---: | :--- | :--- | :---: |
| **1** | Confirmar fallo crítico entre QA y Líder de proyecto | Revisión de logs en Render y pruebas de humo | 5 min |
| **2** | **Pausar la tarea diaria de recordatorios** para impedir envíos mientras se revierte | Cambiar `PAUSAR_RECORDATORIOS=true` en las variables de la API y reiniciar contenedor | 5 min |
| **3** | **Activar pantalla de mantenimiento en el frontend** | En `frontend/config.js` cambiar `MODO_MANTENIMIENTO: true` (redirige a `mantenimiento.html`) y redesplegar estático | 5 min |
| **4** | **Revertir API y frontend** al último despliegue estable | En Render → *Deploys* → seleccionar el release estable anterior → clic en **Rollback to this deploy** | 10 min |
| **5** | **Revertir base de datos:** aplicar script `.down.sql` o restaurar volcado previo | Si solo requiere revertir la última migración:<br>`cd backend && npm run migrate:down`<br>Si hubo alteración de datos, exportar registros nuevos en CSV y restaurar el respaldo previo:<br>`pg_restore --clean --no-owner -d "$DATABASE_URL" respaldo_previo_v1.0.0.dump` | 20 min |
| **6** | **Pruebas de humo** sobre la versión restaurada | Verificar `/api/health`, login, consulta de panel y cartera vencida | 10 min |
| **7** | **Reabrir servicio y comunicar** a interesados | Volver `MODO_MANTENIMIENTO: false` y `PAUSAR_RECORDATORIOS=false`; enviar aviso oficial con causa y nueva fecha | 5 min |

### 7.3 Objetivos de recuperación
- **RTO (Tiempo máximo de recuperación):** `60 minutos`.
- **RPO durante la ventana de liberación:** `0` (el sistema permanece cerrado al usuario final hasta aprobar pruebas de humo y existe respaldo manual previo).
- **RPO posterior al Go-Live:** Hasta `24 horas` cubiertas por el respaldo diario automático (exportando antes cualquier pago capturado en el día para evitar pérdida operativa).
