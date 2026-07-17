import { neon } from '@neondatabase/serverless';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const dataDir = path.join(rootDir, 'Datos para el dashboard');

function loadEnvFile() {
  const envPath = path.join(rootDir, '.env');

  if (!existsSync(envPath)) {
    return;
  }

  const lines = readFileSync(envPath, 'utf8').split(/\r?\n/);

  for (const line of lines) {
    const trimmed = line.trim();

    if (!trimmed || trimmed.startsWith('#') || !trimmed.includes('=')) {
      continue;
    }

    const [key, ...valueParts] = trimmed.split('=');
    const value = valueParts.join('=').trim().replace(/^["']|["']$/g, '');

    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

function normalizeText(value) {
  if (typeof value !== 'string') {
    return value;
  }

  return value
    .replaceAll('Apรกtico', 'Apático')
    .replaceAll('participรณ', 'participó')
    .replaceAll('Sesiรณn', 'Sesión')
    .replaceAll('pelรญculas', 'películas')
    .replaceAll('Cumpleaรฑos', 'Cumpleaños');
}

function normalizeDeep(value) {
  if (Array.isArray(value)) {
    return value.map(normalizeDeep);
  }

  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [normalizeText(key), normalizeDeep(entry)]),
    );
  }

  return normalizeText(value);
}

function readJson(fileName) {
  const json = JSON.parse(readFileSync(path.join(dataDir, fileName), 'utf8'));
  return normalizeDeep(json);
}

function splitSqlStatements(schema) {
  return schema
    .split(/;\s*(?:\r?\n|$)/)
    .map((statement) => statement.trim())
    .filter(Boolean);
}

async function insertRows(table, columns, rows, mapper, chunkSize = 400) {
  if (!rows.length) {
    return;
  }

  const columnNames = columns.map((column) => column.name).join(', ');

  for (let start = 0; start < rows.length; start += chunkSize) {
    const chunk = rows.slice(start, start + chunkSize);
    const values = [];
    const placeholders = chunk.map((row, rowIndex) => {
      const mapped = mapper(row);
      values.push(...mapped);

      return `(${columns
        .map((column, columnIndex) => {
          const paramIndex = rowIndex * columns.length + columnIndex + 1;
          return `$${paramIndex}${column.cast ?? ''}`;
        })
        .join(', ')})`;
    });

    await sql.query(
      `INSERT INTO ${table} (${columnNames})
       VALUES ${placeholders.join(', ')}`,
      values,
    );
  }
}

loadEnvFile();

const connectionString = process.env.DATABASE_URL || process.env.POSTGRES_URL;

if (!connectionString) {
  console.error('Falta DATABASE_URL o POSTGRES_URL en .env.');
  process.exit(1);
}

const sql = neon(connectionString);
const schema = readFileSync(path.join(rootDir, 'db', 'schema.sql'), 'utf8');

for (const statement of splitSqlStatements(schema)) {
  await sql.query(statement);
}

await sql.query(`
  TRUNCATE
    registros_clinicos,
    residentes,
    admisiones,
    actividades_bienestar,
    comunicacion_reportes_diarios,
    comunicacion_reuniones_mensuales,
    indicadores_operativos,
    serie_temporal_kpis,
    reprocesos_informacion
  RESTART IDENTITY CASCADE
`);

const residentes = readJson('residentes.json');
const registrosClinicos = readJson('registros_clinicos.json');
const admisiones = readJson('admisiones.json');
const comunicacion = readJson('comunicacion_familiar.json');
const actividades = readJson('actividades_bienestar.json');
const kpis = readJson('kpis.json');
const serieTemporal = readJson('serie_temporal_kpis.json');
const reprocesosInformacion = readJson('reprocesos_informacion.json');

await insertRows(
  'residentes',
  [
    { name: 'id' },
    { name: 'nombre' },
    { name: 'edad' },
    { name: 'grupo' },
    { name: 'descripcion_grupo' },
    { name: 'dias_internado' },
    { name: 'obra_social' },
    { name: 'apto_salida' },
    { name: 'fecha_ingreso' },
  ],
  residentes,
  (residente) => [
    residente.id,
    residente.nombre,
    residente.edad,
    residente.grupo,
    residente.descripcion_grupo,
    residente.dias_internado,
    residente.obra_social,
    residente.apto_salida,
    residente.fecha_ingreso,
  ],
);

await insertRows(
  'registros_clinicos',
  [
    { name: 'residente_id' },
    { name: 'fecha' },
    { name: 'hora' },
    { name: 'turno' },
    { name: 'profesional' },
    { name: 'signos_vitales', cast: '::jsonb' },
    { name: 'medicacion_administrada', cast: '::jsonb' },
    { name: 'registro_completo' },
    { name: 'novedad_urgente' },
    { name: 'derivacion_eme' },
    { name: 'estado_animo' },
    { name: 'observaciones' },
  ],
  registrosClinicos,
  (registro) => [
    registro.residente_id,
    registro.fecha,
    registro.hora,
    registro.turno,
    registro.profesional,
    JSON.stringify(registro.signos_vitales),
    JSON.stringify(registro.medicacion_administrada),
    registro.registro_completo,
    registro.novedad_urgente,
    registro.derivacion_eme,
    registro.estado_animo,
    registro.observaciones,
  ],
);

await insertRows(
  'admisiones',
  [
    { name: 'id' },
    { name: 'fecha_consulta' },
    { name: 'fecha_ingreso' },
    { name: 'dias_hasta_ingreso' },
    { name: 'resultado' },
    { name: 'grupo_asignado' },
    { name: 'vgi_completa' },
    { name: 'obra_social' },
  ],
  admisiones,
  (admision) => [
    admision.id,
    admision.fecha_consulta,
    admision.fecha_ingreso,
    admision.dias_hasta_ingreso,
    admision.resultado,
    admision.grupo_asignado,
    admision.vgi_completa,
    admision.obra_social,
  ],
);

await insertRows(
  'actividades_bienestar',
  [
    { name: 'id' },
    { name: 'nombre' },
    { name: 'fecha' },
    { name: 'realizada' },
    { name: 'motivo_suspension' },
    { name: 'residentes_habilitados' },
    { name: 'participantes' },
    { name: 'participacion_pct' },
    { name: 'estados_animo', cast: '::jsonb' },
    { name: 'registrado_en_nexup' },
  ],
  actividades,
  (actividad) => [
    actividad.id,
    actividad.nombre,
    actividad.fecha,
    actividad.realizada,
    actividad.motivo_suspension,
    actividad.residentes_habilitados,
    actividad.participantes,
    actividad.participacion_pct,
    JSON.stringify(actividad.estados_animo),
    actividad.registrado_en_nexup,
  ],
);

await insertRows(
  'comunicacion_reportes_diarios',
  [
    { name: 'fecha' },
    { name: 'reportes_enviados' },
    { name: 'total_residentes' },
    { name: 'cobertura_pct' },
    { name: 'visitas_recibidas' },
    { name: 'visitas_con_firma' },
  ],
  comunicacion.reportes_diarios,
  (reporte) => [
    reporte.fecha,
    reporte.reportes_enviados,
    reporte.total_residentes,
    reporte.cobertura_pct,
    reporte.visitas_recibidas,
    reporte.visitas_con_firma,
  ],
);

await insertRows(
  'comunicacion_reuniones_mensuales',
  [
    { name: 'fecha' },
    { name: 'familias_convocadas' },
    { name: 'familias_presentes' },
    { name: 'asistencia_pct' },
  ],
  comunicacion.reuniones_mensuales,
  (reunion) => [
    reunion.fecha,
    reunion.familias_convocadas,
    reunion.familias_presentes,
    reunion.asistencia_pct,
  ],
);

const indicadores = [
  [
    'tiempo_respuesta_alertas_min',
    kpis.objetivo_1_integracion_tecnologica.tiempo_respuesta_alertas_min.valor,
    'Tiempo promedio de respuesta ante alertas clinicas urgentes',
  ],
  [
    'satisfaccion_usuario_interno_pct',
    kpis.objetivo_1_integracion_tecnologica.satisfaccion_usuario_interno_pct.valor,
    'Satisfaccion del equipo interno con Nexup',
  ],
  [
    'satisfaccion_usuario_interno_previo_pct',
    kpis.objetivo_1_integracion_tecnologica.satisfaccion_usuario_interno_previo_pct.valor,
    'Satisfaccion del equipo interno con Nexup en el semestre anterior',
  ],
  [
    'costo_reprocesos_informacion_pct',
    kpis.objetivo_1_integracion_tecnologica.costo_reprocesos_informacion_pct.valor,
    'Costo de horas hombre en corregir información faltante o errónea',
  ],
  [
    'costo_reprocesos_informacion_previo_pct',
    kpis.objetivo_1_integracion_tecnologica.costo_reprocesos_informacion_previo_pct.valor,
    'Costo de horas hombre en corregir información faltante o errónea en el trimestre anterior',
  ],
  [
    'satisfaccion_familiares_pct',
    kpis.comunicacion_familiar.satisfaccion_familiares_pct.valor,
    'Encuestas familiares positivas sobre trazabilidad y claridad de informacion',
  ],
  [
    'satisfaccion_familiares_previo_pct',
    kpis.comunicacion_familiar.satisfaccion_familiares_previo_pct.valor,
    'Encuestas familiares positivas sobre trazabilidad y claridad de informacion en el trimestre anterior',
  ],
  [
    'incidentes_medicacion',
    kpis.objetivo_3_seguridad_clinica.incidentes_medicacion.valor,
    'Incidentes de medicacion registrados en el periodo',
  ],
];

await insertRows(
  'indicadores_operativos',
  [{ name: 'clave' }, { name: 'valor' }, { name: 'descripcion' }],
  indicadores,
  (indicador) => indicador,
);

await insertRows(
  'serie_temporal_kpis',
  [
    { name: 'semana' },
    { name: 'completitud_registros_pct' },
    { name: 'participacion_actividades_pct' },
    { name: 'cobertura_familiar_pct' },
    { name: 'tiempo_respuesta_alertas_min' },
  ],
  serieTemporal,
  (punto) => [
    punto.semana,
    punto.completitud_registros_pct,
    punto.participacion_actividades_pct,
    punto.cobertura_familiar_pct,
    punto.tiempo_respuesta_alertas_min,
  ],
);

await insertRows(
  'reprocesos_informacion',
  [
    { name: 'id' },
    { name: 'fecha' },
    { name: 'area' },
    { name: 'actividad' },
    { name: 'horas_invertidas' },
    { name: 'costo_hora' },
    { name: 'es_reproceso' },
    { name: 'descripcion' },
  ],
  reprocesosInformacion,
  (item) => [
    item.id,
    item.fecha,
    item.area,
    item.actividad,
    item.horas_invertidas,
    item.costo_hora,
    item.es_reproceso,
    item.descripcion,
  ],
);

console.log(`Base inicializada: ${residentes.length} residentes, ${registrosClinicos.length} registros clinicos, ${reprocesosInformacion.length} registros de reprocesos.`);
