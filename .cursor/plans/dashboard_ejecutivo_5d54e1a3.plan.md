---
name: Dashboard Ejecutivo
overview: Construir un dashboard ejecutivo para La Fabiana con React/Vite, Vercel serverless y Neon Postgres, calculando KPIs desde datos editables y mostrando su evolución histórica con una UI simple, elegante y orientada a gerencia.
todos:
  - id: deps
    content: Agregar dependencias de gráficos y Neon Postgres
    status: completed
  - id: db-schema
    content: Crear esquema SQL y script de seed desde los JSON existentes
    status: completed
  - id: api
    content: Implementar endpoints serverless para dashboard y CRUD de datasets
    status: completed
  - id: kpi-calc
    content: Portar fórmulas de KPIs a TypeScript recalculadas desde Postgres
    status: completed
  - id: ui-dashboard
    content: Diseñar la pestaña Dashboard con cards, tendencias y gráficos ejecutivos
    status: completed
  - id: ui-data
    content: Diseñar la pestaña Datos con tablas/formularios CRUD para datasets clave
    status: completed
  - id: verify
    content: Probar seed, CRUD, recálculo, lint y build
    status: completed
isProject: false
---

# Dashboard Ejecutivo La Fabiana

## Enfoque
- Usar la estructura existente React + Vite + Vercel Serverless en [package.json](C:/Users/castr/Desktop/git/dashboard/package.json), sumando Neon Postgres con `@neondatabase/serverless` y gráficos con una librería React liviana.
- Tomar los KPIs definidos en [TFI.md](C:/Users/castr/Desktop/git/dashboard/TFI.md) y las fórmulas ya presentes en [generate_data.py](C:/Users/castr/Desktop/git/dashboard/Datos%20para%20el%20dashboard/generate_data.py) como fuente de verdad.
- Migrar los JSON de [Datos para el dashboard](C:/Users/castr/Desktop/git/dashboard/Datos%20para%20el%20dashboard) a tablas Postgres y recalcular KPIs desde base, no desde valores fijos de `kpis.json`.

## Arquitectura Propuesta
```mermaid
flowchart LR
  user[Gerencia] --> app[React Dashboard]
  app --> api[Vercel Serverless API]
  api --> db[Neon Postgres]
  seed[JSON Seed Data] --> api
  api --> calc[KPI Calculator]
  calc --> app
```

## Dashboard
- Crear dos pestañas principales: `Dashboard` y `Datos`.
- En `Dashboard`, aplicar patrón ejecutivo: 5-7 KPI cards arriba con valor actual, estado, meta y variación; tendencias históricas al medio; detalles de composición abajo.
- Visualizaciones sugeridas por buenas prácticas de dashboards ejecutivos:
  - Cards con semáforo para KPIs críticos.
  - Líneas para evolución semanal: completitud de registros, participación, cobertura familiar y tiempo de respuesta.
  - Barras horizontales para comparación de objetivos y brechas contra meta.
  - Donut o barra apilada corta para distribución de residentes A/B/C/D.
  - Ranking o tabla compacta para actividades y admisiones con mayor impacto.
- Paleta visual prioritaria: `#99C259` para éxito/crecimiento, `#155A55` como color institucional base, `#950346` para alertas o énfasis. Mantener fondo claro o verde muy oscuro con tarjetas limpias, tipografía moderna y mucho espacio.

## Datos Editables
- Crear CRUD real vía API serverless para datasets clave:
  - Residentes.
  - Registros clínicos.
  - Admisiones.
  - Comunicación familiar.
  - Actividades de bienestar.
- La pestaña `Datos` tendrá formularios/tablas editables con agregar, editar y eliminar registros. Para datasets secundarios o metadata, dejar vista compacta de solo lectura o JSON según convenga.
- Después de cada cambio, refrescar KPIs y gráficos desde el backend para mostrar inmediatamente el impacto.

## Backend y Base
- Agregar conexión Neon usando `DATABASE_URL`/`POSTGRES_URL` desde [.env.example](C:/Users/castr/Desktop/git/dashboard/.env.example).
- Crear endpoints serverless:
  - `GET /api/dashboard` para datos agregados, KPIs calculados y series listas para graficar.
  - `GET /api/datasets/:name` para listar datos editables.
  - `POST /api/datasets/:name` para crear.
  - `PUT /api/datasets/:name/:id` para editar.
  - `DELETE /api/datasets/:name/:id` para eliminar.
  - `POST /api/seed` o script CLI para inicializar Neon desde los JSON locales.
- Definir migraciones SQL o script `npm run db:setup` con tablas equivalentes a los JSON. Evitar guardar secretos en frontend.

## Cálculo de KPIs
- Portar las fórmulas de [generate_data.py](C:/Users/castr/Desktop/git/dashboard/Datos%20para%20el%20dashboard/generate_data.py) a TypeScript:
  - Completitud de registros.
  - Tiempo de respuesta de alertas.
  - Conversión de admisiones.
  - Tiempo promedio de admisión.
  - Completitud VGI.
  - Derivaciones EME promedio diario.
  - Cumplimiento y participación en actividades.
  - Estado anímico positivo.
  - Cobertura de reportes diarios y asistencia a reuniones.
- Para datos faltantes o aleatorios del generador, crear campos persistidos con valores iniciales razonables en seed para que el dashboard sea estable.

## Verificación
- Ejecutar seed local contra Neon usando `.env`.
- Probar CRUD desde la UI y confirmar que los KPIs cambian.
- Validar `npm run lint` y `npm run build`.
- Probar `npm run dev:vercel` para asegurar que Vercel Functions, React y Neon trabajen juntos.