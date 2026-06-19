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
    serie_temporal_kpis
  RESTART IDENTITY CASCADE
`);

const residentes = readJson('residentes.json');
const registrosClinicos = readJson('registros_clinicos.json');
const admisiones = readJson('admisiones.json');
const comunicacion = readJson('comunicacion_familiar.json');
const actividades = readJson('actividades_bienestar.json');
const kpis = readJson('kpis.json');
const serieTemporal = readJson('serie_temporal_kpis.json');

for (const residente of residentes) {
  await sql.query(
    `INSERT INTO residentes
      (id, nombre, edad, grupo, descripcion_grupo, dias_internado, obra_social, apto_salida, fecha_ingreso)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [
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
}

for (const registro of registrosClinicos) {
  await sql.query(
    `INSERT INTO registros_clinicos
      (residente_id, fecha, hora, turno, profesional, signos_vitales, medicacion_administrada,
       registro_completo, novedad_urgente, derivacion_eme, estado_animo, observaciones)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8, $9, $10, $11, $12)`,
    [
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
}

for (const admision of admisiones) {
  await sql.query(
    `INSERT INTO admisiones
      (id, fecha_consulta, fecha_ingreso, dias_hasta_ingreso, resultado, grupo_asignado, vgi_completa, obra_social)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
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
}

for (const actividad of actividades) {
  await sql.query(
    `INSERT INTO actividades_bienestar
      (id, nombre, fecha, realizada, motivo_suspension, residentes_habilitados, participantes,
       participacion_pct, estados_animo, registrado_en_nexup)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10)`,
    [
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
}

for (const reporte of comunicacion.reportes_diarios) {
  await sql.query(
    `INSERT INTO comunicacion_reportes_diarios
      (fecha, reportes_enviados, total_residentes, cobertura_pct, visitas_recibidas, visitas_con_firma)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [
      reporte.fecha,
      reporte.reportes_enviados,
      reporte.total_residentes,
      reporte.cobertura_pct,
      reporte.visitas_recibidas,
      reporte.visitas_con_firma,
    ],
  );
}

for (const reunion of comunicacion.reuniones_mensuales) {
  await sql.query(
    `INSERT INTO comunicacion_reuniones_mensuales
      (fecha, familias_convocadas, familias_presentes, asistencia_pct)
     VALUES ($1, $2, $3, $4)`,
    [
      reunion.fecha,
      reunion.familias_convocadas,
      reunion.familias_presentes,
      reunion.asistencia_pct,
    ],
  );
}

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
    'discrepancias_facturacion_pct',
    kpis.objetivo_1_integracion_tecnologica.discrepancias_facturacion_pct.valor,
    'Facturas con discrepancias Nexup-Aconpy',
  ],
  [
    'incidentes_medicacion',
    kpis.objetivo_3_seguridad_clinica.incidentes_medicacion.valor,
    'Incidentes de medicacion registrados en el periodo',
  ],
];

for (const indicador of indicadores) {
  await sql.query(
    `INSERT INTO indicadores_operativos (clave, valor, descripcion)
     VALUES ($1, $2, $3)`,
    indicador,
  );
}

for (const punto of serieTemporal) {
  await sql.query(
    `INSERT INTO serie_temporal_kpis
      (semana, completitud_registros_pct, participacion_actividades_pct, cobertura_familiar_pct, tiempo_respuesta_alertas_min)
     VALUES ($1, $2, $3, $4, $5)`,
    [
      punto.semana,
      punto.completitud_registros_pct,
      punto.participacion_actividades_pct,
      punto.cobertura_familiar_pct,
      punto.tiempo_respuesta_alertas_min,
    ],
  );
}

console.log(`Base inicializada: ${residentes.length} residentes, ${registrosClinicos.length} registros clinicos.`);
