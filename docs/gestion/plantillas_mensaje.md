# Plantillas Base de Mensajes de Recordatorio (C8)

**Responsable:** Jesus Yahir Ku Chan  
Estas plantillas se cargan inicialmente en la tabla `plantillas_mensaje` y pueden editarse en cualquier momento desde la pestaña **Recordatorios y Plantillas** de la aplicación web.

---

## Variables Dinámicas Soportadas

| Variable | Descripción | Ejemplo |
| :--- | :--- | :--- |
| `{{cliente}}` | Nombre completo del cliente o negocio | `Roberto Canul Ek` |
| `{{negocio}}` | Nombre comercial configurado en la cuenta | `Centro Deportivo Kukulcán` |
| `{{concepto}}` | Nombre del servicio o plan contratado | `Membresía Mensual Gimnasio` |
| `{{monto}}` | Importe formateado en pesos mexicanos | `650.00` |
| `{{fecha_vencimiento}}` | Fecha límite en formato `YYYY-MM-DD` (`America/Merida`) | `2026-11-29` |
| `{{dias_atraso}}` | Número entero de días transcurridos tras el vencimiento | `10` |

---

## 1. Plantilla: Recordatorio Previo al Vencimiento (`previo_vencimiento`)

- **Asunto de correo electrónico:**
  ```text
  Recordatorio de próximo pago - {{negocio}}
  ```
- **Cuerpo de correo electrónico (SMTP):**
  ```text
  Hola {{cliente}},

  Te recordamos amablemente que tu pago de "{{concepto}}" por ${{monto}} MXN en {{negocio}} vence el día {{fecha_vencimiento}}.

  Si ya realizaste tu pago, por favor haz caso omiso de este mensaje.

  Gracias por tu preferencia.
  ```
- **Mensaje prellenado para WhatsApp (`wa.me`):**
  ```text
  Hola {{cliente}}, te saludamos de *{{negocio}}*. Te recordamos que tu pago de *{{concepto}}* por *${{monto}} MXN* vence el *{{fecha_vencimiento}}*. ¡Gracias!
  ```

---

## 2. Plantilla: Aviso de Pago Vencido (`pago_vencido`)

- **Asunto de correo electrónico:**
  ```text
  Aviso importante: pago vencido de {{concepto}} - {{negocio}}
  ```
- **Cuerpo de correo electrónico (SMTP):**
  ```text
  Hola {{cliente}},

  Notamos que tu pago correspondiente a "{{concepto}}" por ${{monto}} MXN con fecha límite {{fecha_vencimiento}} presenta {{dias_atraso}} día(s) de atraso.

  Te invitamos a ponerte al corriente en {{negocio}} para conservar activo tu servicio.

  Quedamos atentos a cualquier duda.
  ```
- **Mensaje prellenado para WhatsApp (`wa.me`):**
  ```text
  Hola {{cliente}}, te escribimos de *{{negocio}}*. Tu pago de *{{concepto}}* por *${{monto}} MXN* venció el *{{fecha_vencimiento}}* ({{dias_atraso}} días de atraso). ¿Nos ayudas a confirmar cuándo pasas a liquidarlo? ¡Gracias!
  ```
