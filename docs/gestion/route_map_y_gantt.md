# Route Map y Cronograma Gantt del Proyecto (v1.0.0)

**Proyecto:** Sistema de seguimiento de cobros recurrentes para pymes locales  
**Asignatura:** Formulación de Proyectos de TI — 7B IDGS (UTM)  
**Periodo planeado:** 1 de octubre al 31 de diciembre de 2026 (13 semanas / 7 sprints)  
**Líder del proyecto:** Andres Ernesto Ciau Chan

---

## 1. Hitos del Route Map

| Hito | Entregable comprometido | Sprint | Fecha compromiso | Responsable principal |
| :---: | :--- | :---: | :---: | :--- |
| **Hito 1** | Validación con negocios locales, diseño de BD y bocetos UI | Sprint 1 | 15 oct 2026 | Andres Ciau / Uziel García |
| **Hito 2** | Módulo de autenticación, clientes y planes de cobro | Sprint 2 | 30 oct 2026 | Donovan De Icaza / Jesus Ku |
| **Hito 3** | Panel de cobros con filtros por estado y registro de pagos | Sprint 3 | 13 nov 2026 | Donovan De Icaza / Jesus Ku |
| **Hito 4** | Recordatorios automáticos por correo (SMTP) y enlace `wa.me` | Sprint 4 | 30 nov 2026 | Donovan De Icaza / Jesus Ku |
| **Hito 5** | Reporte de cartera vencida y exportación a Excel y PDF | Sprint 5 | 11 dic 2026 | Donovan De Icaza / Isai De los Santos |
| **Hito 6** | Entrega candidata, pruebas de carga/UAT y demostración | Sprint 6 | 18 dic 2026 | Isai De los Santos / Todo el equipo |
| **Hito 7** | Liberación `v1.0.0` (23 dic), documentación y cierre formal | Sprint 7 | 31 dic 2026 | Andres Ciau / Uziel García |

---

## 2. Diagrama de Flujo del Cronograma por Sprints

```mermaid
flowchart LR
    S1["Sprint 1\n01-15 oct\nAnálisis y Diseño BD"] --> S2["Sprint 2\n16-30 oct\nLogin, Clientes y Planes"]
    S2 --> S3["Sprint 3\n02-13 nov\nPanel de Cobros y Pagos"]
    S3 --> S4["Sprint 4\n17-30 nov\nCron SMTP y WhatsApp wa.me"]
    S4 --> S5["Sprint 5\n01-11 dic\nCartera Vencida + Excel/PDF"]
    S5 --> S6["Sprint 6\n12-18 dic\nQA, Carga 30 usuarios y UAT"]
    S6 --> S7["Sprint 7\n19-31 dic\nSalida a Producción v1.0.0 y Cierre"]
```

---

## 3. Desglose de Actividades (Gantt Tabular)

| ID | Actividad | Responsable | Inicio | Fin | Días inhábiles considerados |
| :--- | :--- | :--- | :---: | :---: | :--- |
| 1.1 | Entrevistas exploratorias con 3 pymes locales | Andres Ciau | 01 oct | 07 oct | — |
| 1.2 | Modelo entidad-relación y scripts `schema.sql` | Uziel García | 08 oct | 15 oct | — |
| 2.1 | API de inicio de sesión (`bcrypt`, JWT, bloqueo) | Donovan De Icaza | 16 oct | 22 oct | — |
| 2.2 | CRUD de clientes (con aviso LFPDPPP) y planes | Donovan / Jesus | 23 oct | 30 oct | — |
| 3.1 | Panel de cobros por estado e historial de pagos | Donovan / Jesus | 02 nov | 13 nov | — |
| 4.1 | Motor de plantillas editables y tarea diaria `node-cron` | Donovan De Icaza | 17 nov | 25 nov | 16 nov (inhábil) |
| 4.2 | Generador de enlaces `wa.me` (Plan B independiente de Meta API) | Jesus Ku | 26 nov | 30 nov | — |
| 5.1 | Cálculo de mora y exportadores `.xlsx` / `.pdf` | Donovan / Uziel | 01 dic | 11 dic | — |
| 6.1 | Pruebas unitarias (`>=70%`), carga (30 usuarios) y UAT | Isai De los Santos | 12 dic | 18 dic | — |
| 7.1 | Ventana de liberación a producción (`tag v1.0.0`) | Todo el equipo | 23 dic | 23 dic | Antes del 24 y 25 dic |
| 7.2 | Manuales finales, empaquetado `.zip` y Acta de Cierre | Andres Ciau | 26 dic | 31 dic | 24 y 25 dic (inhábiles) |
