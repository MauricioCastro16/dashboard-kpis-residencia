CREATE TABLE IF NOT EXISTS residentes (
  id TEXT PRIMARY KEY,
  nombre TEXT NOT NULL,
  edad INTEGER NOT NULL CHECK (edad >= 0),
  grupo TEXT NOT NULL CHECK (grupo IN ('A', 'B', 'C', 'D')),
  descripcion_grupo TEXT NOT NULL,
  dias_internado INTEGER NOT NULL DEFAULT 0,
  obra_social TEXT NOT NULL,
  apto_salida BOOLEAN NOT NULL DEFAULT false,
  fecha_ingreso DATE NOT NULL
);

CREATE TABLE IF NOT EXISTS registros_clinicos (
  id BIGSERIAL PRIMARY KEY,
  residente_id TEXT NOT NULL REFERENCES residentes(id) ON DELETE CASCADE,
  fecha DATE NOT NULL,
  hora TEXT NOT NULL,
  turno TEXT NOT NULL,
  profesional TEXT NOT NULL,
  signos_vitales JSONB NOT NULL DEFAULT '{}'::jsonb,
  medicacion_administrada JSONB NOT NULL DEFAULT '[]'::jsonb,
  registro_completo BOOLEAN NOT NULL DEFAULT false,
  novedad_urgente BOOLEAN NOT NULL DEFAULT false,
  derivacion_eme BOOLEAN NOT NULL DEFAULT false,
  estado_animo TEXT NOT NULL,
  observaciones TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS admisiones (
  id TEXT PRIMARY KEY,
  fecha_consulta DATE NOT NULL,
  fecha_ingreso DATE,
  dias_hasta_ingreso INTEGER,
  resultado TEXT NOT NULL,
  grupo_asignado TEXT,
  vgi_completa BOOLEAN NOT NULL DEFAULT false,
  obra_social TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS actividades_bienestar (
  id TEXT PRIMARY KEY,
  nombre TEXT NOT NULL,
  fecha DATE NOT NULL,
  realizada BOOLEAN NOT NULL DEFAULT true,
  motivo_suspension TEXT,
  residentes_habilitados INTEGER NOT NULL DEFAULT 0,
  participantes INTEGER NOT NULL DEFAULT 0,
  participacion_pct NUMERIC(5, 2) NOT NULL DEFAULT 0,
  estados_animo JSONB NOT NULL DEFAULT '{}'::jsonb,
  registrado_en_nexup BOOLEAN NOT NULL DEFAULT false
);

CREATE TABLE IF NOT EXISTS comunicacion_reportes_diarios (
  fecha DATE PRIMARY KEY,
  reportes_enviados INTEGER NOT NULL DEFAULT 0,
  total_residentes INTEGER NOT NULL DEFAULT 0,
  cobertura_pct NUMERIC(5, 2) NOT NULL DEFAULT 0,
  visitas_recibidas INTEGER NOT NULL DEFAULT 0,
  visitas_con_firma INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS comunicacion_reuniones_mensuales (
  fecha DATE PRIMARY KEY,
  familias_convocadas INTEGER NOT NULL DEFAULT 0,
  familias_presentes INTEGER NOT NULL DEFAULT 0,
  asistencia_pct NUMERIC(5, 2) NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS indicadores_operativos (
  clave TEXT PRIMARY KEY,
  valor NUMERIC(10, 2) NOT NULL,
  descripcion TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS serie_temporal_kpis (
  semana DATE PRIMARY KEY,
  completitud_registros_pct NUMERIC(5, 2) NOT NULL DEFAULT 0,
  participacion_actividades_pct NUMERIC(5, 2) NOT NULL DEFAULT 0,
  cobertura_familiar_pct NUMERIC(5, 2) NOT NULL DEFAULT 0,
  tiempo_respuesta_alertas_min NUMERIC(5, 2) NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_registros_clinicos_fecha ON registros_clinicos(fecha);
CREATE INDEX IF NOT EXISTS idx_registros_clinicos_residente ON registros_clinicos(residente_id);
CREATE INDEX IF NOT EXISTS idx_admisiones_fecha_consulta ON admisiones(fecha_consulta);
CREATE INDEX IF NOT EXISTS idx_actividades_fecha ON actividades_bienestar(fecha);

CREATE TABLE IF NOT EXISTS reprocesos_informacion (
  id TEXT PRIMARY KEY,
  fecha DATE NOT NULL,
  area TEXT NOT NULL CHECK (area IN ('Administración', 'Enfermería', 'Médica', 'Otros')),
  actividad TEXT NOT NULL,
  horas_invertidas NUMERIC(5, 2) NOT NULL CHECK (horas_invertidas > 0),
  costo_hora NUMERIC(10, 2) NOT NULL CHECK (costo_hora > 0),
  es_reproceso BOOLEAN NOT NULL DEFAULT false,
  descripcion TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_reprocesos_fecha ON reprocesos_informacion(fecha);

