# Reporte de Seguridad Aplicativa (OWASP) y Auditoría de Dependencias (`v1.0.0`)

**Fecha de verificación:** 27 de noviembre de 2026  
**Responsables:** Donovan Yoel De Icaza Cruz (Backend) / Uziel Alfonso Garcia Rios (Infraestructura)  

---

## 1. Lista de Verificación OWASP Aplicada

| Control de seguridad | Implementación en el repositorio | Verificación |
| :--- | :--- | :---: |
| **A01 — Control de acceso** | Middleware `verificarToken` (`backend/src/middlewares/auth.js`) obligatorio en `/api/clientes`, `/api/planes`, `/api/cobros`, `/api/recordatorios` y `/api/reportes`. | Aprobado |
| **A02 — Fallos criptográficos** | Contraseñas almacenadas únicamente con `bcryptjs` (factor de costo 10). Secretos fuera del código y `.env*` excluido en `.gitignore`. | Aprobado |
| **A03 — Inyección (SQL / XSS)** | 100 % de las consultas en `pg` usan parámetros posicionales (`$1, $2...`). Salidas interpoladas en el DOM pasan por `escaparHtml()` en `frontend/app.js`. | Aprobado |
| **A04 / A07 — Fuerza bruta y sesiones** | Expiración de JWT (`JWT_EXPIRES_IN=8h`), bloqueo de cuenta por 15 min tras 5 intentos fallidos (`authRoutes.js`) y `express-rate-limit` tanto en `/api/auth/login` como en `/api/*`. | Aprobado |
| **A05 — Configuración segura y CORS** | `helmet` activo con `Content-Security-Policy` (`script-src 'self'`), `cors` restringido estrictamente a `FRONTEND_URL`, límite JSON de `100kb` y ocultamiento de trazas internas en producción. | Aprobado |
| **Privacidad de datos (LFPDPPP)** | Aviso de Privacidad Simplificado integrado en `frontend/index.html` y validación obligatoria `aviso_privacidad_aceptado` en `POST /api/clientes`. | Aprobado |

---

## 2. Revisión de Secretos en el Código Fuente

Se inspeccionaron todos los archivos de `/backend`, `/frontend`, `/db`, `/docs` y `/scripts`:
- **Credenciales reales encontradas:** `0`.
- `.env` y variantes `.env.*` (salvo `.env.example`) están declarados en `.gitignore`.
- `db/seed.sql` y `.env.example` contienen exclusivamente dominios ficticios (`.local`) y datos sintéticos de demostración.

---

## 3. Resultado de `npm audit`

Durante la auditoría inicial se detectó **1 vulnerabilidad de severidad alta** en `nodemailer@6.10.0`. Se actualizó de inmediato el paquete a `nodemailer@^8.0.5` (última versión estable parcheada) y se volvió a ejecutar `npm audit --omit=dev`:

| Severidad | Inicial | Tras remediación (`v1.0.0`) | Criterio Pre-producción |
| :--- | :---: | :---: | :---: |
| **Crítica (Critical)** | 0 | **0** | `0` |
| **Alta (High)** | 1 (`nodemailer`) | **0** | **`0` (Cumple)** |
| **Moderada (Moderate)** | 3 (`uuid` transitiva) | **3** *(transitiva en `exceljs`/`node-cron` sin vector explotable desde entradas del usuario, ya que no se invoca `uuid` v3/v5/v6 con buffers externos)* | Permitido con mitigación documentada |
| **Baja (Low)** | 0 | **0** | Cumple |

**Dictamen de seguridad:** Sin vulnerabilidades críticas ni altas en `npm audit` y con todos los controles básicos OWASP verificados mediante pruebas automatizadas.
