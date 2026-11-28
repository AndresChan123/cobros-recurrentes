# Sistema de Seguimiento de Cobros Recurrentes para PyMEs Locales

**Versión:** `v1.0.0`  
**Asignatura:** Formulación de Proyectos de TI — 7B IDGS (Universidad Tecnológica Metropolitana)  
**Zona horaria operativa:** `America/Merida` (UTC-6)

Aplicación web diseñada para negocios pequeños que cobran de forma periódica —gimnasios, escuelas de idiomas, purificadoras de agua y arrendadores de locales comerciales— y requieren llevar control claro de clientes, planes recurrentes, pagos, recordatorios automáticos y cartera vencida.

---

## Equipo de Desarrollo

| Integrante | Rol en el proyecto |
| :--- | :--- |
| **Andres Ernesto Ciau Chan** | Líder de proyecto y documentación de usuario |
| **De Icaza Cruz Donovan Yoel** | Desarrollo Backend, API REST y seguridad |
| **Jesus Yahir Ku Chan** | Desarrollo Frontend responsive y plantillas |
| **Isai De los Santos Corbova** | Aseguramiento de calidad (QA), pruebas de carga y UAT |
| **Uziel Alfonso Garcia Rios** | Base de datos PostgreSQL, respaldos e infraestructura Cloud |

**Patrocinador académico (Docente):** Carlos Omar Chab Lara

---

## Alcance Funcional (v1.0.0)

1. **Inicio de sesión seguro:** Autenticación para dueño o encargado con contraseñas cifradas (`bcrypt`), tokens JWT con expiración (`8h`) y bloqueo temporal tras 5 intentos fallidos.
2. **Directorio de clientes:** Alta, edición, búsqueda y baja lógica con nombre, teléfono, correo electrónico, notas operativas y constancia de aceptación del Aviso de Privacidad (LFPDPPP).
3. **Planes de cobro por cliente:** Configuración de concepto, monto en MXN, frecuencia (`semanal`, `quincenal` o `mensual`) y fecha de inicio, con cálculo automático de la siguiente fecha de cobro.
4. **Panel de cobros e historial:** Filtros por estado (`todos`, `pendiente`, `vencido`, `pagado`), tarjetas de resumen, botón para registrar pagos (`efectivo`, `transferencia`, `tarjeta`, `otro`) y generación automática del siguiente ciclo.
5. **Recordatorios automáticos y WhatsApp:** Tarea programada diaria (`node-cron`, por defecto `08:00 AM` hora de Mérida) que envía por correo (SMTP) avisos previos al vencimiento y avisos de pago vencido sin duplicar envíos el mismo día, además de enlaces prellenados `https://wa.me/...` con plantillas editables desde la interfaz.
6. **Reporte de cartera vencida:** Cálculo de días de atraso y total adeudado cuadrado con el panel, con exportación directa a **Excel (`.xlsx`)** y **PDF (`.pdf`)**.

---

## Estructura del Repositorio

```text
cobros-recurrentes/
├── backend/                  # API REST en Node.js 22 LTS + Express
│   ├── src/
│   │   ├── config/           # Variables de entorno y conexión PostgreSQL / pg-mem
│   │   ├── jobs/             # Tarea programada diaria (cron America/Merida)
│   │   ├── middlewares/      # Autenticación JWT y validación de entradas
│   │   ├── routes/           # Endpoints REST (auth, clientes, planes, cobros, recordatorios, reportes)
│   │   ├── services/         # Servicio transaccional SMTP y bitácora de avisos
│   │   └── utils/            # Cálculo de fechas locales y renderizado de plantillas
│   ├── tests/                # Pruebas unitarias, integrales de API y prueba de carga (30 usuarios)
│   └── package.json
├── frontend/                 # Aplicación web responsive (HTML5, CSS3 y JavaScript sin dependencias externas)
│   ├── index.html            # Interfaz principal del sistema
│   ├── mantenimiento.html    # Pantalla para ventana de mantenimiento / rollback
│   ├── styles.css            # Hoja de estilos adaptable a escritorio y celular
│   ├── config.js             # Configuración de URL de API y bandera de mantenimiento
│   └── app.js                # Lógica cliente, consumo REST y descargas Excel/PDF
├── db/                       # Scripts de PostgreSQL 16
│   ├── schema.sql            # Esquema relacional consolidado
│   ├── seed.sql              # Datos ficticios de demostración (solo desarrollo/staging)
│   └── migrations/           # Migraciones numeradas (.up.sql y .down.sql) + ejecutor
├── docs/                     # Documentación técnica, de usuario, pruebas y gestión
│   ├── diccionario_datos.md  # Diccionario de datos y diagrama ER
│   ├── manual_tecnico.md     # Arquitectura, operación, respaldos y DRP
│   ├── manual_usuario.md     # Guía paso a paso para el dueño o encargado
│   ├── pruebas/              # Casos UAT, reportes de cobertura, carga y seguridad
│   └── gestion/              # Route Map, Gantt, matriz de riesgos y catálogo de plantillas
├── scripts/
│   └── empaquetar_entregable.js # Genera el archivo .zip con carpetas 01_Codigo..05_Gestion
├── .env.example              # Plantilla de variables de entorno (sin credenciales reales)
├── DEPLOY.md                 # Manual de compilación, despliegue y procedimiento de rollback
└── render.yaml               # Especificación IaC de referencia para despliegue en Render
```

---

## Inicio Rápido en Entorno Local

### 1. Requisitos previos
- **Node.js 22 LTS** (o superior compatible) y `npm`.
- **PostgreSQL 16** (opcional para demostración rápida: si no se define `DATABASE_URL` real o se usa `memory://demo`, el backend levanta automáticamente una base en memoria precargada con datos ficticios).

### 2. Configurar variables de entorno
```bash
cp .env.example .env
```
Edite `.env` con sus valores locales. Para probar de inmediato sin instalar PostgreSQL, puede asignar `DATABASE_URL=memory://demo`.

### 3. Instalar dependencias e iniciar
```bash
cd backend
npm install

# Si utiliza PostgreSQL 16 local:
npm run migrate:up
npm run seed

# Iniciar servidor (sirve API REST y frontend en http://localhost:4000)
npm start
```

Abra `http://localhost:4000` en el navegador.

### Usuarios ficticios de demostración (`seed.sql`)
- **Dueño:** `admin@gimnasio-demo.local` / Contraseña: `DemoCobros2026!`
- **Encargada:** `encargada@gimnasio-demo.local` / Contraseña: `DemoCobros2026!`

> **Importante:** Estos usuarios son exclusivamente para desarrollo y *staging*. Nunca cargue `seed.sql` en producción.

---

## Ejecución de Pruebas y Empaquetado

Desde la carpeta `backend/`:

```bash
# Pruebas unitarias e integrales de API
npm test

# Reporte de cobertura de código (objetivo >= 70 %)
npm run test:coverage

# Prueba de carga con 30 usuarios simultáneos (objetivo < 3 s)
npm run test:load

# Auditoría de vulnerabilidades en dependencias
npm audit

# Generar paquete final .zip (01_Codigo a 05_Gestion)
npm run package:deliverable
```

---

## Documentación Relacionada

- [Manual de Compilación, Despliegue y Rollback (`DEPLOY.md`)](DEPLOY.md)
- [Diccionario de Datos (`docs/diccionario_datos.md`)](docs/diccionario_datos.md)
- [Manual Técnico (`docs/manual_tecnico.md`)](docs/manual_tecnico.md)
- [Manual de Usuario Final (`docs/manual_usuario.md`)](docs/manual_usuario.md)
- [Pruebas de Aceptación de Usuario (`docs/pruebas/UAT.md`)](docs/pruebas/UAT.md)
