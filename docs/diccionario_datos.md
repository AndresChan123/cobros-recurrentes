# Diccionario de Datos — Sistema de Seguimiento de Cobros Recurrentes (v1.0.0)

**Motor de Base de Datos:** PostgreSQL 16  
**Codificación:** UTF-8  
**Zona horaria operativa:** `America/Merida` (UTC-6)  
**Responsable de Base de Datos e Infraestructura:** Uziel Alfonso Garcia Rios  

---

## 1. Diagrama Entidad-Relación

```mermaid
erDiagram
    USUARIOS ||--o{ CLIENTES : "registra"
    USUARIOS ||--o{ PAGOS : "cobra"
    CLIENTES ||--o{ PLANES : "contrata"
    CLIENTES ||--o{ PAGOS : "adeuda / liquida"
    PLANES ||--o{ PAGOS : "genera"
    PAGOS ||--o{ BITACORA_RECORDATORIOS : "notifica"

    USUARIOS {
        serial id PK
        varchar nombre
        varchar correo UK
        varchar password_hash
        varchar rol
        varchar nombre_negocio
        integer intentos_fallidos
        timestamptz bloqueado_hasta
        boolean activo
        timestamptz creado_en
        timestamptz actualizado_en
    }

    CLIENTES {
        serial id PK
        integer usuario_id FK
        varchar nombre
        varchar telefono
        varchar correo
        text notas
        boolean aviso_privacidad_aceptado
        timestamptz fecha_aceptacion_privacidad
        boolean activo
        timestamptz creado_en
        timestamptz actualizado_en
    }

    PLANES {
        serial id PK
        integer cliente_id FK
        varchar concepto
        numeric monto
        varchar frecuencia
        date fecha_inicio
        date siguiente_cobro
        integer dias_recordatorio_previo
        boolean activo
        timestamptz creado_en
        timestamptz actualizado_en
    }

    PAGOS {
        serial id PK
        integer plan_id FK
        integer cliente_id FK
        varchar periodo_etiqueta
        numeric monto
        date fecha_vencimiento
        varchar estado
        timestamptz fecha_pago
        varchar metodo_pago
        varchar referencia
        text notas_pago
        integer registrado_por FK
        timestamptz creado_en
        timestamptz actualizado_en
    }

    PLANTILLAS_MENSAJE {
        serial id PK
        varchar codigo UK
        varchar nombre
        varchar asunto_correo
        text cuerpo_correo
        text mensaje_whatsapp
        timestamptz actualizado_en
    }

    BITACORA_RECORDATORIOS {
        serial id PK
        integer pago_id FK
        varchar tipo
        varchar canal
        varchar destinatario
        varchar estado_envio
        text detalle
        date fecha_envio
        timestamptz creado_en
    }
```

---

## 2. Tablas Principales del Negocio

### 2.1 Tabla `usuarios`
Almacena las credenciales y el perfil del dueño o encargado que administra los cobros del negocio local.

| Columna | Tipo de dato | Nulo | Llave / Restricción | Valor por defecto | Descripción |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `id` | `SERIAL` (`INTEGER`) | No | `PK` | Secuencia autoincremental | Identificador único del usuario del sistema. |
| `nombre` | `VARCHAR(120)` | No | — | — | Nombre completo del dueño o encargado. |
| `correo` | `VARCHAR(150)` | No | `UNIQUE` | — | Correo electrónico de acceso al sistema. |
| `password_hash` | `VARCHAR(255)` | No | — | — | Contraseña cifrada mediante algoritmo `bcrypt` (10 rondas de sal). |
| `rol` | `VARCHAR(30)` | No | `CHECK (rol IN ('dueno', 'encargado'))` | `'dueno'` | Rol operativo dentro del establecimiento. |
| `nombre_negocio` | `VARCHAR(150)` | No | — | `'Negocio Local'` | Nombre comercial que aparece en reportes y recordatorios. |
| `intentos_fallidos` | `INTEGER` | No | `CHECK (>= 0)` | `0` | Contador de intentos consecutivos fallidos de inicio de sesión. |
| `bloqueado_hasta` | `TIMESTAMPTZ` | Sí | — | `NULL` | Fecha y hora hasta la que permanece bloqueada temporalmente la cuenta. |
| `activo` | `BOOLEAN` | No | — | `TRUE` | Indica si el usuario puede iniciar sesión. |
| `creado_en` | `TIMESTAMPTZ` | No | — | `CURRENT_TIMESTAMP` | Fecha y hora de alta del registro. |
| `actualizado_en` | `TIMESTAMPTZ` | No | — | `CURRENT_TIMESTAMP` | Última modificación del registro. |

---

### 2.2 Tabla `clientes`
Registra los datos de contacto de los clientes finales del establecimiento y la aceptación del aviso de privacidad conforme a la LFPDPPP.

| Columna | Tipo de dato | Nulo | Llave / Restricción | Valor por defecto | Descripción |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `id` | `SERIAL` (`INTEGER`) | No | `PK` | Secuencia autoincremental | Identificador único del cliente. |
| `usuario_id` | `INTEGER` | No | `FK -> usuarios(id) ON DELETE CASCADE` | — | Usuario propietario de la cartera al que pertenece el cliente. |
| `nombre` | `VARCHAR(150)` | No | — | — | Nombre completo del cliente o razón social corta. |
| `telefono` | `VARCHAR(20)` | No | — | — | Número telefónico con lada para generar enlaces `wa.me`. |
| `correo` | `VARCHAR(150)` | Sí | — | `NULL` | Correo electrónico para el envío automático de recordatorios SMTP. |
| `notas` | `TEXT` | No | — | `''` | Observaciones internas (horario, grupo, número de local, etc.). |
| `aviso_privacidad_aceptado` | `BOOLEAN` | No | — | `TRUE` | Constancia de aceptación del aviso de privacidad al dar de alta al cliente. |
| `fecha_aceptacion_privacidad` | `TIMESTAMPTZ` | No | — | `CURRENT_TIMESTAMP` | Marca de tiempo de aceptación del aviso de privacidad. |
| `activo` | `BOOLEAN` | No | — | `TRUE` | Indica si el cliente continúa activo en el padrón del negocio. |
| `creado_en` | `TIMESTAMPTZ` | No | — | `CURRENT_TIMESTAMP` | Fecha de alta del cliente. |
| `actualizado_en` | `TIMESTAMPTZ` | No | — | `CURRENT_TIMESTAMP` | Última actualización de datos del cliente. |

---

### 2.3 Tabla `planes`
Define las condiciones económicas y la periodicidad de cobro contratada por cada cliente.

| Columna | Tipo de dato | Nulo | Llave / Restricción | Valor por defecto | Descripción |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `id` | `SERIAL` (`INTEGER`) | No | `PK` | Secuencia autoincremental | Identificador único del plan de cobro. |
| `cliente_id` | `INTEGER` | No | `FK -> clientes(id) ON DELETE CASCADE` | — | Cliente titular al que pertenece el plan. |
| `concepto` | `VARCHAR(150)` | No | — | — | Descripción del servicio (ej. Membresía gimnasio, Renta Local #3). |
| `monto` | `NUMERIC(10,2)` | No | `CHECK (monto > 0)` | — | Importe a cobrar en pesos mexicanos (MXN) en cada periodo. |
| `frecuencia` | `VARCHAR(20)` | No | `CHECK ('semanal','quincenal','mensual')` | — | Periodicidad con la que se renueva el cobro (+7 días, +15 días o +1 mes). |
| `fecha_inicio` | `DATE` | No | — | — | Fecha de arranque del acuerdo con el cliente. |
| `siguiente_cobro` | `DATE` | No | — | — | Próxima fecha programada de vencimiento calculada automáticamente. |
| `dias_recordatorio_previo` | `INTEGER` | No | `CHECK (0..15)` | `3` | Días de anticipación antes del vencimiento para enviar recordatorio preventivo. |
| `activo` | `BOOLEAN` | No | — | `TRUE` | Indica si el plan sigue generando cobros periódicos. |
| `creado_en` | `TIMESTAMPTZ` | No | — | `CURRENT_TIMESTAMP` | Fecha de registro del plan. |
| `actualizado_en` | `TIMESTAMPTZ` | No | — | `CURRENT_TIMESTAMP` | Última actualización del plan. |

---

### 2.4 Tabla `pagos`
Concentra tanto los cargos periódicos activos (`pendiente` y `vencido`) como el historial de cobros liquidados (`pagado`).

| Columna | Tipo de dato | Nulo | Llave / Restricción | Valor por defecto | Descripción |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `id` | `SERIAL` (`INTEGER`) | No | `PK` | Secuencia autoincremental | Identificador único del cobro o pago. |
| `plan_id` | `INTEGER` | No | `FK -> planes(id) ON DELETE CASCADE` | — | Plan recurrente que dio origen a este cobro. |
| `cliente_id` | `INTEGER` | No | `FK -> clientes(id) ON DELETE CASCADE` | — | Referencia directa al cliente para agilizar consultas y reportes. |
| `periodo_etiqueta` | `VARCHAR(80)` | No | — | `''` | Etiqueta descriptiva del ciclo cobrado. |
| `monto` | `NUMERIC(10,2)` | No | `CHECK (monto > 0)` | — | Monto exigible o pagado en pesos mexicanos (MXN). |
| `fecha_vencimiento` | `DATE` | No | — | — | Fecha límite de pago en zona horaria `America/Merida`. |
| `estado` | `VARCHAR(20)` | No | `CHECK ('pendiente','pagado','vencido')` | `'pendiente'` | Estado actual del cobro dentro del ciclo de cartera. |
| `fecha_pago` | `TIMESTAMPTZ` | Sí | — | `NULL` | Fecha y hora exacta en que se registró el pago (`NULL` si sigue sin pagar). |
| `metodo_pago` | `VARCHAR(30)` | Sí | `CHECK ('efectivo','transferencia','tarjeta','otro')` | `NULL` | Medio utilizado por el cliente al liquidar el adeudo. |
| `referencia` | `VARCHAR(120)` | Sí | — | `NULL` | Folio de recibo, clave de rastreo SPEI o comprobante. |
| `notas_pago` | `TEXT` | No | — | `''` | Comentarios capturados al momento de cobrar. |
| `registrado_por` | `INTEGER` | Sí | `FK -> usuarios(id) ON DELETE SET NULL` | `NULL` | Usuario que aplicó el pago en el panel. |
| `creado_en` | `TIMESTAMPTZ` | No | — | `CURRENT_TIMESTAMP` | Fecha de generación del cargo. |
| `actualizado_en` | `TIMESTAMPTZ` | No | — | `CURRENT_TIMESTAMP` | Último cambio de estado del registro. |

---

## 3. Tablas de Soporte Operativo

### 3.1 Tabla `plantillas_mensaje`
Permite editar desde la interfaz el texto de los recordatorios de correo y WhatsApp sin modificar código fuente.

| Columna | Tipo de dato | Nulo | Llave / Restricción | Descripción |
| :--- | :--- | :---: | :--- | :--- |
| `id` | `SERIAL` | No | `PK` | Identificador interno de la plantilla. |
| `codigo` | `VARCHAR(40)` | No | `UNIQUE`, `CHECK ('previo_vencimiento','pago_vencido')` | Clave funcional utilizada por la tarea programada diaria. |
| `nombre` | `VARCHAR(100)` | No | — | Nombre legible mostrado en el panel de configuración. |
| `asunto_correo` | `VARCHAR(200)` | No | — | Asunto del correo electrónico con marcadores dinámicos `{{variable}}`. |
| `cuerpo_correo` | `TEXT` | No | — | Cuerpo del correo transaccional. |
| `mensaje_whatsapp` | `TEXT` | No | — | Texto base codificado en el enlace `https://wa.me/...`. |
| `actualizado_en` | `TIMESTAMPTZ` | No | — | Última edición realizada por el dueño o encargado. |

### 3.2 Tabla `bitacora_recordatorios`
Evita el envío repetido de correos el mismo día y deja trazabilidad de cada aviso emitido.

| Columna | Tipo de dato | Nulo | Llave / Restricción | Descripción |
| :--- | :--- | :---: | :--- | :--- |
| `id` | `SERIAL` | No | `PK` | Identificador único del evento de notificación. |
| `pago_id` | `INTEGER` | No | `FK -> pagos(id) ON DELETE CASCADE` | Cobro al que corresponde el recordatorio. |
| `tipo` | `VARCHAR(30)` | No | `CHECK ('previo_vencimiento','pago_vencido')` | Tipo de aviso emitido. |
| `canal` | `VARCHAR(20)` | No | `CHECK ('correo','whatsapp')` | Canal empleado para el aviso. |
| `destinatario` | `VARCHAR(150)` | No | — | Correo o teléfono destino. |
| `estado_envio` | `VARCHAR(20)` | No | `CHECK ('enviado','simulado','error')` | Resultado de la operación SMTP o generación de enlace. |
| `detalle` | `TEXT` | No | — | Respuesta del servidor SMTP o mensaje de diagnóstico. |
| `fecha_envio` | `DATE` | No | — | Fecha local en que se procesó el recordatorio. |
| `creado_en` | `TIMESTAMPTZ` | No | — | Marca de tiempo exacta del registro. |

---

## 4. Índices Definidos

| Índice | Tabla | Columnas | Propósito |
| :--- | :--- | :--- | :--- |
| `idx_clientes_usuario` | `clientes` | `(usuario_id)` | Filtrar rápidamente el padrón de clientes del negocio activo. |
| `idx_planes_cliente` | `planes` | `(cliente_id)` | Consultar los planes vigentes asociados a cada cliente. |
| `idx_planes_siguiente_cobro` | `planes` | `(siguiente_cobro)` | Acelerar la revisión diaria de renovaciones programadas. |
| `idx_pagos_estado_vencimiento` | `pagos` | `(estado, fecha_vencimiento)` | Optimizar los filtros del panel de cobros y el cálculo de cartera vencida. |
| `idx_pagos_cliente` | `pagos` | `(cliente_id)` | Consultar el historial de pagos por cliente. |
| `idx_pagos_plan` | `pagos` | `(plan_id)` | Relacionar cargos periódicos con su plan de origen. |
| `idx_bitacora_pago_tipo_fecha` | `bitacora_recordatorios` | `(pago_id, tipo, fecha_envio)` | Evitar envíos duplicados en la ejecución diaria del cron. |
