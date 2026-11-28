# Resumen de Gestión: Route Map, Criterios de Calidad y Matriz de Riesgos (C9)

**Proyecto:** Sistema de seguimiento de cobros recurrentes para pymes locales (`v1.0.0`)  
**Asignatura:** Formulación de Proyectos de TI — 7B IDGS — Universidad Tecnológica Metropolitana  
**Líder del Proyecto:** Andres Ernesto Ciau Chan  
**Docente / Patrocinador:** Carlos Omar Chab Lara  

---

## 1. Route Map e Hitos del Cronograma (Octubre – Diciembre 2026)

El desarrollo se organizó en **7 sprints quincenales** (13 semanas):

| Hito | Sprint | Entregable comprometido | Fecha planeada | Responsable principal |
| :---: | :---: | :--- | :---: | :--- |
| **Hito 1** | Sprint 1 | Validación con negocios locales, diseño de BD y bocetos UI | 15 de octubre de 2026 | Andres Ciau / Uziel García |
| **Hito 2** | Sprint 2 | Autenticación segura y módulo de clientes y planes de cobro | 30 de octubre de 2026 | Donovan De Icaza / Jesus Ku |
| **Hito 3** | Sprint 3 | Panel de cobros con filtros por estado, registro de pago e historial | 13 de noviembre de 2026 | Donovan De Icaza / Jesus Ku |
| **Hito 4** | Sprint 4 | Recordatorios automáticos diarios por correo SMTP y enlace `wa.me` | 30 de noviembre de 2026 | Donovan De Icaza / Jesus Ku |
| **Hito 5** | Sprint 5 | Reporte de cartera vencida y exportación a Excel y PDF | 11 de diciembre de 2026 | Donovan De Icaza / Isai De los Santos |
| **Hito 6** | Sprint 6 | Pruebas integrales, UAT en staging y demostración a interesados | 18 de diciembre de 2026 | Isai De los Santos / Todo el equipo |
| **Hito 7** | Sprint 7 | Ventana de liberación `v1.0.0` (23 dic) y cierre administrativo formal | 31 de diciembre de 2026 | Andres Ciau / Uziel García |

---

## 2. Puertas y Criterios de Calidad

Ninguna versión candidata pasa de *staging* a *producción* sin cumplir simultáneamente estos umbrales verificables:

| Dimensión | Métrica y umbral obligatorio | Medio de verificación |
| :--- | :--- | :--- |
| **Cobertura de pruebas** | >= **70 %** de cobertura de líneas y funciones sin pruebas fallidas | `npm run test:coverage` (`c8` + `node:test`) |
| **Desempeño y concurrencia** | Tiempo de respuesta **< 3 segundos** con **30 usuarios simultáneos** y 0 % de error | `npm run test:load` (`docs/pruebas/reporte_carga.md`) |
| **Aceptación funcional (UAT)** | >= **95 %** de casos aprobados; **0 defectos críticos** y **0 altos** abiertos | Ejecución de `UAT-01` a `UAT-09` (`docs/pruebas/UAT.md`) |
| **Seguridad de aplicación** | Contraseñas `bcrypt`, JWT con expiración, bloqueo por intentos, SQL parametrizado, CORS restringido y **0 vulnerabilidades altas/críticas** en `npm audit` | Pruebas de seguridad en API + `npm audit` |
| **Cumplimiento normativo** | Aviso de privacidad (LFPDPPP) visible y aceptado al registrar clientes | Validación en UI y restricción en `POST /api/clientes` |
| **Continuidad operativa** | Respaldo manual previo a liberación y prueba de restauración exitosa en staging; RTO de rollback <= 60 min | Procedimiento documentado en `DEPLOY.md` |

---

## 3. Matriz de Riesgos Principales y Plan de Respuesta

| ID | Riesgo identificado | Probabilidad | Impacto | Estrategia de mitigación / Plan B | Responsable |
| :---: | :--- | :---: | :---: | :--- | :--- |
| **R-01** | Retraso o rechazo en la verificación oficial de la API de WhatsApp Business Meta. | Alta | Alto | **Plan B activo en `v1.0.0`:** envío automático por correo SMTP y generación de enlace `wa.me` con mensaje prellenado desde plantillas editables. | Donovan De Icaza / Jesus Ku |
| **R-02** | Desfase de fechas de vencimiento por diferencia entre UTC del servidor cloud y hora local de Yucatán. | Media | Alto | Configuración explícita `TZ=America/Merida` en contenedor, PostgreSQL y `node-cron`, más utilidades de fecha local probadas unitariamente. | Uziel García / Donovan De Icaza |
| **R-03** | Envío duplicado de recordatorios de cobro en un mismo día si se reinicia el servidor. | Media | Medio | Registro transaccional en `bitacora_recordatorios` verificando `(pago_id, tipo, fecha_envio)` antes de emitir cualquier correo. | Donovan De Icaza |
| **R-04** | Exposición accidental de contraseñas de base de datos o llaves SMTP en el repositorio Git. | Baja | Crítico | Exclusión estricta de `.env` en `.gitignore`, uso exclusivo de `.env.example` con datos ficticios y revisión previa al tag `v1.0.0`. | Uziel García / Andres Ciau |
| **R-05** | Fallo durante la migración de base de datos en la salida a producción. | Baja | Alto | Respaldo manual `pg_dump` obligatorio antes de abrir la ventana y scripts `.down.sql` probados con RTO máximo de 60 minutos. | Uziel García |
| **R-06** | Sobrecarga de trabajo en el módulo de backend que retrase las pruebas finales. | Media | Medio | Al menos dos integrantes familiarizados con cada módulo y automatización temprana de pruebas de API y carga. | Andres Ciau / Isai De los Santos |
