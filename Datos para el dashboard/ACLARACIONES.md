

| Sección | Qué contiene |
| ----- | ----- |
| `residentes` | 45 residentes con nombre, edad, grupo A-D, obra social, fecha de ingreso |
| `registros_clinicos` | 500 registros de turno (muestra de 2714 generados): signos vitales, medicación, estado anímico, urgencias |
| `admisiones` | 24 consultas de los últimos 6 meses con resultado, tiempo de admisión, VGI |
| `comunicacion_familiar` | Cobertura diaria de reportes \+ asistencia a reuniones mensuales |
| `actividades_bienestar` | 12 actividades mensuales con participación y estado anímico registrado |
| `kpis` | Todos los KPIs de los 4 objetivos SMART, con valor \+ estado (Óptimo/Tolerable/Deficiente) |
| `distribucion_grupos` | Distribución A/B/C/D lista para gráfico de torta |
| `serie_temporal_kpis` | 12 semanas de evolución de KPIs con tendencia mejorante (modela la transición TO-BE) |

### **Cómo conectarlo al dashboard**

El JSON es autocontenido — el dashboard solo necesita hacer un `fetch('${Sección}$.json')` o importarlo directamente. Los KPIs ya vienen calculados con su estado, así que el frontend solo renderiza.

Para el deploy, el JSON puede ir como archivo estático junto al HTML/React, o como respuesta de un endpoint si alguien quiere montarlo en un servidor.

La semilla está fija en `random.seed(42)` → resultados reproducibles. Si quieren datos distintos en cada corrida (para mostrar variabilidad), eliminan esa línea.

