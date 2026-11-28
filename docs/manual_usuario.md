# Manual de Usuario Final — Sistema de Cobros Recurrentes (v1.0.0)

Bienvenido al **Sistema de seguimiento de cobros recurrentes para pymes locales**. Esta guía está pensada para el dueño o encargado del negocio (gimnasio, escuela de idiomas, purificadora de agua o renta de locales) y explica paso a paso cómo usar cada pantalla sin tecnicismos.

---

## 1. Cómo entrar al sistema

1. Abra el navegador de su computadora o celular (Chrome, Edge, Safari o Firefox) e ingrese a la dirección web de su sistema.
2. Escriba su **correo electrónico** y su **contraseña**.
3. Haga clic en **Iniciar sesión**.

> **Nota de seguridad:** Si escribe mal la contraseña **5 veces seguidas**, su cuenta se protegerá bloqueándose durante **15 minutos**. Al finalizar su turno en una computadora compartida, use siempre el botón **Cerrar sesión** arriba a la derecha.

---

## 2. Registrar a un cliente nuevo

Antes de programar cobros, registre los datos básicos de su cliente:

1. En la barra superior haga clic en la pestaña **Clientes**.
2. En el formulario **Nuevo cliente** (a la izquierda) llene:
   - **Nombre completo o negocio:** por ejemplo, *Ana María López* o *Local #4 Papelería*.
   - **Teléfono celular (WhatsApp):** escriba los 10 dígitos del celular (ejemplo: `9991234567`). El sistema agrega automáticamente el código de México (`52`) para los enlaces de WhatsApp.
   - **Correo electrónico:** opcional pero recomendado para que reciba los avisos automáticos por correo.
   - **Notas:** cualquier dato útil, como horario de clase, cantidad de garrafones o número de local.
3. Verifique que esté marcada la casilla del **Aviso de Privacidad (LFPDPPP)** (puede abrirlo con un clic para mostrárselo al cliente).
4. Presione **Guardar cliente**.

En la tabla de la derecha podrá **buscar** clientes por nombre, teléfono o correo, **editar** sus datos si cambian de número, o darlos de **Baja** cuando dejen el servicio.

---

## 3. Asignar un plan de cobro recurrente

Una vez dado de alta el cliente, indíquele al sistema cuánto y cada cuándo le cobra:

1. Abra la pestaña **Planes de Cobro**.
2. Seleccione al **Cliente** de la lista desplegable.
3. Escriba el **Concepto del servicio** (ejemplo: *Membresía Mensual Gimnasio* o *Dotación Semanal Garrafones*).
4. Indique el **Monto por periodo (MXN)**, por ejemplo `650.00`.
5. Elija la **Frecuencia de cobro**:
   - **Semanal:** suma 7 días automáticamente.
   - **Quincenal:** suma 15 días automáticamente.
   - **Mensual:** suma 1 mes calendario respetando fines de mes.
6. Seleccione la **Fecha de inicio** del acuerdo y cuántos **días antes del vencimiento** desea que se envíe el recordatorio preventivo (por defecto `3` días).
7. Haga clic en **Crear plan y programar cobro**.

El sistema calculará sola la **siguiente fecha de cobro** y creará el primer cargo en su panel.

---

## 4. Usar el Panel de Cobros y registrar un pago

La pestaña **Panel de Cobros** es su pantalla de trabajo diario:

- **Tarjetas superiores:** muestran de un vistazo cuánto dinero está **vencido**, cuánto está **pendiente** en fecha y cuánto ya fue **pagado**.
- **Filtros rápidos:** use los botones **Todos**, **Pendientes**, **Vencidos** o **Pagados**, o el cuadro de búsqueda para localizar a una persona en segundos.

### ¿Cómo registrar cuando un cliente paga?
1. Ubique el cobro del cliente en la tabla y presione el botón verde **Registrar pago**.
2. En la ventana que se abre, elija el **Método de pago** (*Efectivo*, *Transferencia SPEI*, *Tarjeta* u *Otro*).
3. Si desea, anote el folio de recibo o clave de rastreo en **Referencia** y alguna nota.
4. Haga clic en **Confirmar pago y programar siguiente**.

Al confirmar pasan tres cosas de inmediato:
1. Ese cobro cambia a estado **PAGADO**.
2. Queda guardado en la tabla inferior de **Historial reciente de pagos**.
3. El sistema **crea automáticamente el cobro del siguiente periodo** (siguiente semana, quincena o mes) para que nunca se le olvide cobrar la renovación.

---

## 5. Enviar recordatorios por Correo y WhatsApp

El sistema trabaja de dos maneras para ayudarle a cobrar a tiempo:

### A) Por correo electrónico (automático y manual)
- **Automático:** Todos los días a las **08:00 AM** (hora de Mérida), el sistema revisa los cobros próximos a vencer y los cobros ya vencidos, y envía un correo amable a cada cliente que tenga correo registrado (sin repetir el mismo correo dos veces en el mismo día).
- **Manual:** Desde el **Panel de Cobros**, puede presionar el botón **Correo** junto a cualquier cobro pendiente o vencido, o ir a **Recordatorios y Plantillas** y pulsar **Ejecutar revisión diaria ahora**.

### B) Por WhatsApp (con un clic)
- En el **Panel de Cobros**, presione el botón **WhatsApp** del cliente.
- Se abrirá WhatsApp en su celular o WhatsApp Web con el número del cliente y el mensaje **ya escrito** con su nombre, concepto, monto y fecha de vencimiento. Solo presione *Enviar*.

### C) Personalizar el texto de los mensajes
En la pestaña **Recordatorios y Plantillas** puede cambiar la redacción tanto del **Recordatorio previo al vencimiento** como del **Aviso de pago vencido**. Puede usar estas etiquetas para que el sistema rellene los datos de cada cliente automáticamente:
- `{{cliente}}` — Nombre del cliente
- `{{negocio}}` — Nombre de su negocio
- `{{concepto}}` — Servicio contratado
- `{{monto}}` — Cantidad en pesos
- `{{fecha_vencimiento}}` — Fecha límite de pago
- `{{dias_atraso}}` — Días transcurridos después de vencer

Al terminar de editar, haga clic en **Guardar plantilla**.

---

## 6. Consultar e imprimir el Reporte de Cartera Vencida

Para saber exactamente quién presenta atraso y cuánto suman los adeudos:

1. Abra la pestaña **Cartera Vencida**.
2. Verá el **Total adeudado**, la cantidad de clientes con atraso, el promedio de días de mora y la lista ordenada desde el adeudo más antiguo.
3. Si necesita compartir el corte con su socio, contador o llevarlo impreso:
   - Haga clic en **Exportar a Excel (.xlsx)** para descargar una hoja de cálculo lista para abrir en Excel.
   - Haga clic en **Exportar a PDF (.pdf)** para descargar un documento limpio listo para imprimir o enviar.

---

## 7. Preguntas frecuentes

- **¿Qué pasa si un cliente no tiene correo electrónico?**  
  Puede dejar el campo de correo vacío al registrarlo y cobrarle normalmente usando el botón de **WhatsApp**.
- **¿Por qué un cobro pasó solo de "Pendiente" a "Vencido"?**  
  Porque la fecha límite de pago ya quedó atrás respecto a la fecha actual en Mérida y aún no se ha registrado su pago.
- **¿Puedo corregir el teléfono de un cliente si cambió de chip?**  
  Sí: entre a **Clientes**, presione **Editar** en su fila, escriba el número nuevo y guarde los cambios. Los enlaces de WhatsApp usarán el número nuevo de inmediato.
