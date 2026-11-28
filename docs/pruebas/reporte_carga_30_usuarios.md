# Reporte de Prueba de Carga Concurrente — 30 Usuarios Simultáneos (`v1.0.0`)

**Script ejecutado:** `backend/tests/load/prueba_carga_30_usuarios.js` (`npm run test:load`)  
**Evidencia cruda JSON:** `docs/pruebas/resultados_carga.json`  
**Responsable de QA:** Isai De los Santos Corbova  

---

## 1. Escenario Evaluado

Se levantó la aplicación Express completa con autenticación JWT activa y se lanzaron **30 usuarios virtuales en paralelo** (`Promise.all`), donde cada usuario ejecutó de manera consecutiva las 6 consultas principales de operación diaria (180 peticiones HTTP concurrentes en ráfaga):

1. `GET /api/health`
2. `GET /api/cobros?estado=todos`
3. `GET /api/cobros?estado=vencido`
4. `GET /api/clientes`
5. `GET /api/planes`
6. `GET /api/reportes/cartera-vencida`

---

## 2. Resultados Medidos

| Métrica | Valor obtenido | Criterio de aceptación | Dictamen |
| :--- | :---: | :---: | :---: |
| **Usuarios simultáneos** | `30` | `30 usuarios` | Cumple |
| **Total de peticiones procesadas** | `180` | `180` | Cumple |
| **Peticiones exitosas (HTTP 200)** | `180` (`100 %`) | `100 %` | Cumple |
| **Errores HTTP 4xx / 5xx** | `0` (`0 %`) | `0 %` | Cumple |
| **Latencia mínima** | `55.70 ms` | `< 3,000 ms` | Cumple |
| **Latencia promedio** | **`119.77 ms`** | `< 3,000 ms` | **Cumple** |
| **Latencia percentil 95 (p95)** | **`262.20 ms`** | `< 3,000 ms` | **Cumple** |
| **Latencia máxima registrada** | **`270.73 ms`** | **`< 3,000 ms` (3 s)** | **Cumple holgadamente** |
| **Tiempo total de la ráfaga completa** | `725.18 ms` | — | Cumple |

---

## 3. Conclusión

El tiempo máximo de respuesta observado bajo concurrencia de 30 usuarios simultáneos fue de **`0.27 segundos` (`270.73 ms`)**, más de diez veces por debajo del umbral máximo de **3 segundos (`3,000 ms`)** establecido en el checklist de pre-producción. Se aprueba el criterio de desempeño para liberación de la versión `v1.0.0`.
