# Plan y Casos de Prueba de Aceptación de Usuario (UAT)

**Proyecto:** Sistema de seguimiento de cobros recurrentes para pymes locales (`v1.0.0`)  
**Responsable de QA:** Isai De los Santos Corbova  
**Entorno de ejecución:** Staging (mismo stack que producción con datos ficticios de demostración)  
**Criterio global de aceptación:** Al menos **95 %** de los casos aprobados y **0 defectos críticos o altos** abiertos.

---

## 1. Precondiciones Generales para la Sesión UAT

1. API REST activa con `TZ=America/Merida` y base de datos inicializada con migraciones (`npm run migrate:up`) y semilla de demostración (`npm run seed`).
2. Navegador web actualizado ( escritorio y vista móvil).
3. Credenciales ficticias disponibles para el evaluador:
   - **Dueño:** `admin@gimnasio-demo.local` / `DemoCobros2026!`
   - **Encargada:** `encargada@gimnasio-demo.local` / `DemoCobros2026!`

---

## 2. Matriz Detallada de Casos de Prueba (UAT-01 a UAT-09)

### UAT-01 — Iniciar sesión como dueño o encargado
- **Prioridad:** Crítica
- **Objetivo:** Comprobar que el sistema permite el ingreso con credenciales válidas, rechaza contraseñas incorrectas e impone límite de intentos fallidos.
- **Pasos de prueba:**
  1. Abrir la pantalla principal e intentar entrar con `admin@gimnasio-demo.local` y contraseña errónea `ClaveMal123`.
  2. Verificar que se muestre mensaje de error indicando intentos restantes sin abrir el panel.
  3. Ingresar con `admin@gimnasio-demo.local` y `DemoCobros2026!`.
  4. Cerrar sesión y repetir 5 intentos fallidos sobre `encargada@gimnasio-demo.local`.
- **Resultado esperado:** El usuario válido accede al panel viendo el nombre del negocio y su rol; las credenciales inválidas se rechazan con HTTP `401` y al quinto intento consecutivo la cuenta queda bloqueada temporalmente (`429`).
- **Estado:** `[X] Aprobado`

---

### UAT-02 — Registrar un cliente con nombre, teléfono, correo y notas
- **Prioridad:** Crítica
- **Objetivo:** Verificar el alta de clientes, validación de datos y aceptación obligatoria del aviso de privacidad (LFPDPPP).
- **Pasos de prueba:**
  1. Ir a la pestaña **Clientes**.
  2. Abrir el enlace **Aviso de Privacidad (LFPDPPP)** y revisar su contenido.
  3. Intentar guardar un cliente desmarcando la casilla de privacidad (debe impedir el guardado).
  4. Capturar: Nombre `Escuela Idiomas Montejo`, Teléfono `9993456789`, Correo `contacto@idiomas-ficticio.local`, Notas `Grupo sabatino B2`, marcar privacidad y presionar **Guardar cliente**.
- **Resultado esperado:** El cliente aparece de inmediato en el listado activo con sus datos normalizados (`529993456789`) y puede filtrarse desde el buscador.
- **Estado:** `[X] Aprobado`

---

### UAT-03 — Asignar un plan (monto, frecuencia semanal, quincenal o mensual, fecha de inicio)
- **Prioridad:** Crítica
- **Objetivo:** Confirmar el cálculo automático de la siguiente fecha de cobro en las tres frecuencias soportadas.
- **Pasos de prueba:**
  1. Ir a **Planes de Cobro** y seleccionar a `Escuela Idiomas Montejo`.
  2. Crear un plan con concepto `Colegiatura Quincenal B2`, monto `750.00`, frecuencia `Quincenal`, fecha de inicio `2026-12-01`.
  3. Crear un segundo plan de prueba semanal con inicio `2026-12-01` y otro mensual con inicio `2026-01-31`.
- **Resultado esperado:** El sistema calcula exactamente `2026-12-16` (+15 días), `2026-12-08` (+7 días) y `2026-02-28` (+1 mes calendario ajustado a fin de mes), creando el cargo inicial correspondiente.
- **Estado:** `[X] Aprobado`

---

### UAT-04 — Ver el panel y filtrar por pendiente, pagado y vencido
- **Prioridad:** Crítica
- **Objetivo:** Validar que cada cobro se clasifique según la fecha local `America/Merida` y que los filtros funcionen sin mezclar estados.
- **Pasos de prueba:**
  1. Ir a **Panel de Cobros**.
  2. Hacer clic sucesivamente en los filtros **Pendientes**, **Vencidos**, **Pagados** y **Todos**.
  3. Escribir el nombre de un cliente en el buscador del panel.
- **Resultado esperado:** Cada filtro muestra únicamente los cobros de ese estado; los vencidos exhiben sus días de atraso en rojo y las tarjetas superiores conservan el resumen financiero del negocio.
- **Estado:** `[X] Aprobado`

---

### UAT-05 — Registrar un pago
- **Prioridad:** Crítica
- **Objetivo:** Comprobar que al cobrar un adeudo pasa a `pagado`, queda en el historial y se programa automáticamente el siguiente ciclo.
- **Pasos de prueba:**
  1. En **Panel de Cobros**, localizar el cargo pendiente de `Escuela Idiomas Montejo` y pulsar **Registrar pago**.
  2. Seleccionar método `Transferencia SPEI`, referencia `SPEI-UAT-005` y nota `Pago completo validado`.
  3. Confirmar el pago.
- **Resultado esperado:** El cargo cambia a estado **PAGADO**, aparece en la tabla **Historial reciente de pagos** con su referencia `SPEI-UAT-005`, y el sistema genera automáticamente el nuevo cobro pendiente para la quincena siguiente.
- **Estado:** `[X] Aprobado`

---

### UAT-06 — Recordatorio previo al vencimiento
- **Prioridad:** Alta
- **Objetivo:** Verificar el envío de correo preventivo para cobros próximos a vencer y la generación del enlace `wa.me` con plantilla editable.
- **Pasos de prueba:**
  1. En **Recordatorios y Plantillas**, revisar o personalizar la plantilla *Recordatorio previo al vencimiento* y guardar.
  2. En el **Panel de Cobros**, ubicar a `Roberto Canul Ek` (cobro pendiente que vence en 2 días).
  3. Pulsar **Correo** y revisar también el botón **WhatsApp**.
- **Resultado esperado:** Se registra el envío del correo con asunto y cuerpo interpolados (`Nombre`, `Concepto`, `$650.00`, `Fecha`), y el botón **WhatsApp** apunta a `https://wa.me/529991000101?text=...` con el mensaje listo para enviar.
- **Estado:** `[X] Aprobado`

---

### UAT-07 — Aviso de pago vencido
- **Prioridad:** Alta
- **Objetivo:** Confirmar que el aviso de mora utiliza la plantilla de pago vencido (incluyendo días de atraso), solo notifica cobros vencidos y no duplica correos el mismo día.
- **Pasos de prueba:**
  1. Ir a **Recordatorios y Plantillas** y presionar **Ejecutar revisión diaria ahora**.
  2. Revisar la tabla **Bitácora de recordatorios enviados** verificando qué clientes recibieron `Pago vencido`.
  3. Volver a presionar **Ejecutar revisión diaria ahora** el mismo día.
- **Resultado esperado:** Los avisos de pago vencido se emiten únicamente para clientes con cobro en estado `vencido` (incluyendo los días exactos de atraso), excluyendo cobros pagados o con vencimiento lejano; la segunda ejecución en el mismo día envía `0` duplicados.
- **Estado:** `[X] Aprobado`

---

### UAT-08 — Reporte de cartera vencida
- **Prioridad:** Crítica
- **Objetivo:** Validar que el reporte muestre días de atraso por deudor y que la suma total coincida exactamente con el panel de cobros.
- **Pasos de prueba:**
  1. Anotar el importe de la tarjeta **Cobros vencidos** en el **Panel de Cobros**.
  2. Abrir la pestaña **Cartera Vencida** y revisar cada fila y el indicador **Total adeudado**.
- **Resultado esperado:** Se enlistan únicamente los cobros vencidos de clientes activos con sus días de atraso calculados a la fecha de corte, y el **Total adeudado** cuadra peso por peso con el monto vencido del panel (`$6,125.00 MXN` en la semilla base).
- **Estado:** `[X] Aprobado`

---

### UAT-09 — Exportar o imprimir la lista de deudores
- **Prioridad:** Alta
- **Objetivo:** Confirmar que la exportación a Excel y PDF descargue archivos íntegros con los mismos importes del reporte en pantalla.
- **Pasos de prueba:**
  1. En la pestaña **Cartera Vencida**, presionar **Exportar a Excel (.xlsx)** y abrir el archivo descargado.
  2. Presionar **Exportar a PDF (.pdf)** y abrir el documento generado.
- **Resultado esperado:** Se descargan ambos archivos (`cartera_vencida_YYYY-MM-DD.xlsx` y `cartera_vencida_YYYY-MM-DD.pdf`) sin errores de formato y mostrando exactamente los mismos clientes, días de atraso y total adeudado que aparecen en pantalla.
- **Estado:** `[X] Aprobado`

---

## 3. Resumen de Ejecución y Conformidad

| Métrica UAT | Valor | Cumple criterio |
| :--- | :---: | :---: |
| Casos planeados | 9 | Sí |
| Casos ejecutados y aprobados | 9 (100 %) | Sí (`>= 95 %`) |
| Defectos críticos o altos abiertos | 0 | Sí (`0 permitidos`) |

### Firmas de Aceptación de Pruebas

- **Representante del negocio piloto (Cliente):** ___________________________ Fecha: ___/___/2026
- **Responsable de QA (Isai De los Santos Corbova):** ______________________ Fecha: ___/___/2026
- **Líder del proyecto (Andres Ernesto Ciau Chan):** ________________________ Fecha: ___/___/2026
