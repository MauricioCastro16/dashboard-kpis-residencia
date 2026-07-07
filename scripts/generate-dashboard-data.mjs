import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const dataDir = path.join(rootDir, 'Datos para el dashboard');

const START = new Date('2025-01-01T00:00:00Z');
const END = new Date('2026-12-31T00:00:00Z');
const DAY_MS = 24 * 60 * 60 * 1000;
const TOTAL_DAYS = Math.round((END.getTime() - START.getTime()) / DAY_MS) + 1;

let seed = 20260619;

function random() {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
}

function int(min, max) {
  return Math.floor(random() * (max - min + 1)) + min;
}

function pick(items) {
  return items[Math.floor(random() * items.length)];
}

function weightedPick(items) {
  const total = items.reduce((sum, item) => sum + item.weight, 0);
  let threshold = random() * total;

  for (const item of items) {
    threshold -= item.weight;

    if (threshold <= 0) {
      return item.value;
    }
  }

  return items[items.length - 1].value;
}

function round(value, decimals = 1) {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function isoDate(date) {
  return date.toISOString().slice(0, 10);
}

function addDays(date, days) {
  return new Date(date.getTime() + days * DAY_MS);
}

function progressFor(date) {
  return clamp((date.getTime() - START.getTime()) / ((END.getTime() - START.getTime()) || 1), 0, 1);
}

function seasonal(date) {
  const month = date.getUTCMonth();
  return Math.sin(((month + 1) / 12) * Math.PI * 2);
}

function distributionCounts(total) {
  const a = clamp(Math.round(total * 0.12) + int(-1, 1), 4, 8);
  const b = clamp(Math.round(total * 0.18) + int(-1, 1), a + 1, 12);
  const c = clamp(Math.round(total * 0.27) + int(-1, 2), b + 1, 17);
  const d = total - a - b - c;

  return {
    A: a,
    B: b,
    C: c,
    D: d,
  };
}

const names = [
  'Rosa Medina', 'Alberto Gomez', 'Carmen Villalba', 'Ernesto Paez', 'Luisa Fernandez',
  'Hugo Riquelme', 'Marta Acosta', 'Nestor Sosa', 'Elena Cabrera', 'Raul Benitez',
  'Norma Duarte', 'Miguel Romero', 'Alicia Peralta', 'Jorge Quiroga', 'Beatriz Vera',
  'Oscar Silva', 'Susana Aguirre', 'Ramon Molina', 'Teresa Lopez', 'Carlos Barrios',
  'Irma Godoy', 'Julio Medina', 'Ana Ojeda', 'Jose Ledesma', 'Mirta Alegre',
  'Francisco Ruiz', 'Nilda Torres', 'Mario Castro', 'Olga Salinas', 'Victor Coronel',
  'Clara Morel', 'Pedro Gimenez', 'Graciela Arce', 'Luis Cardozo', 'Estela Maidana',
  'Roberto Franco', 'Lidia Avalos', 'Antonio Meza', 'Maria Ponce', 'Juan Vera',
  'Elsa Rojas', 'Domingo Ortiz', 'Angela Rivero', 'Hector Nuñez', 'Sara Lezcano',
  'Alfredo Cano', 'Dora Caceres', 'Ricardo Ibarra', 'Mabel Villagra', 'Eusebio Acuña',
  'Lilian Solis', 'Gregorio Ayala',
];
const groupDescriptions = {
  A: 'Alta dependencia',
  B: 'Dependencia moderada',
  C: 'Dependencia leve',
  D: 'Autovalidos',
};
const obrasSociales = ['PAMI', 'INSSSEP', 'Particular', 'OSDE', 'Swiss Medical'];
const obraSocialWeights = [
  { value: 'INSSSEP', weight: 68 },
  { value: 'Particular', weight: 17 },
  { value: 'PAMI', weight: 8 },
  { value: 'OSDE', weight: 4 },
  { value: 'Swiss Medical', weight: 3 },
];
const profesionales = ['Enf. Roberto Chavez', 'Enf. Luciana Paz', 'Enf. Marcela Prieto', 'Enf. Diego Aquino', 'Dra. Paula Moreno'];
const estadosAnimo = ['Tranquilo', 'Colaborador', 'Somnoliento', 'Ansioso', 'Irritable'];
const medicaciones = ['Losartan 50mg', 'Metformina 500mg', 'Atorvastatina 20mg', 'Sertralina 50mg', 'Quetiapina 25mg', 'Omeprazol 20mg'];
const actividadesCatalogo = [
  'Taller de coro',
  'Sesion de pintura',
  'Radio en vivo',
  'Salida al parque',
  'Misa',
  'Gimnasia suave',
  'Juegos de memoria',
  'Cine debate',
  'Huerta terapeutica',
  'Cumpleaños del mes',
];

function buildResidents() {
  const counts = distributionCounts(52);
  const residents = [];
  let index = 1;

  for (const group of ['A', 'B', 'C', 'D']) {
    for (let i = 0; i < counts[group]; i += 1) {
      const daysInternado = int(45, 1800);
      const ingreso = addDays(END, -daysInternado);
      const edadBase = group === 'A' ? 82 : group === 'B' ? 79 : group === 'C' ? 76 : 73;
      residents.push({
        id: `R${String(index).padStart(3, '0')}`,
        nombre: names[(index - 1) % names.length],
        edad: clamp(edadBase + int(-8, 12), 65, 96),
        grupo: group,
        descripcion_grupo: groupDescriptions[group],
        dias_internado: daysInternado,
        obra_social: weightedPick(obraSocialWeights),
        apto_salida: group === 'D' ? random() > 0.12 : group === 'C' ? random() > 0.35 : random() > 0.78,
        fecha_ingreso: isoDate(ingreso),
      });
      index += 1;
    }
  }

  return residents;
}

function buildClinicalRecords(residents) {
  const records = [];
  const residentsByRisk = [...residents].sort((a, b) => a.grupo.localeCompare(b.grupo));

  for (let day = 0; day < TOTAL_DAYS; day += 1) {
    const date = addDays(START, day);
    const progress = progressFor(date);
    const targetCount = int(13, 19);
    const selected = residentsByRisk
      .filter((resident) => resident.fecha_ingreso <= isoDate(date))
      .sort(() => random() - 0.5)
      .slice(0, targetCount);

    for (const resident of selected) {
      const risk = resident.grupo === 'A' ? 0.11 : resident.grupo === 'B' ? 0.07 : resident.grupo === 'C' ? 0.04 : 0.02;
      const urgent = random() < risk * (1 - progress * 0.22);
      const derivation = urgent && random() < 0.18;
      const temp = urgent && random() < 0.35 ? round(37.8 + random() * 1.8, 1) : round(36 + random() * 0.8, 1);
      const systolic = urgent && random() < 0.45 ? int(150, 180) : int(105, 142);
      const saturation = urgent && random() < 0.25 ? int(88, 92) : int(94, 99);
      const completeRate = clamp(0.9 + progress * 0.085 - (urgent ? 0.025 : 0), 0.86, 0.995);

      records.push({
        residente_id: resident.id,
        fecha: isoDate(date),
        hora: `${String(int(0, 23)).padStart(2, '0')}:${String(int(0, 59)).padStart(2, '0')}`,
        turno: pick(['Mañana', 'Tarde', 'Noche']),
        profesional: pick(profesionales),
        signos_vitales: {
          presion_sistolica: { valor: systolic, estado: systolic >= 150 ? 'elevada' : 'normal' },
          temperatura: { valor: temp, estado: temp >= 38 ? 'critica' : 'normal' },
          saturacion: { valor: saturation, estado: saturation < 93 ? 'baja' : 'normal' },
        },
        medicacion_administrada: Array.from({ length: int(1, 3) }, () => pick(medicaciones)),
        registro_completo: random() < completeRate,
        novedad_urgente: urgent,
        derivacion_eme: derivation,
        estado_animo: pick(estadosAnimo),
        observaciones: urgent ? 'Parametro fuera de rango. Alerta enviada al medico.' : 'Sin novedades relevantes.',
      });
    }
  }

  return records;
}

function buildAdmissions() {
  const rows = [];
  let id = 1;

  for (let month = 0; month < 24; month += 1) {
    const current = new Date(Date.UTC(2025 + Math.floor(month / 12), month % 12, 1));
    const demand = int(5, 9);
    const progress = progressFor(current);

    for (let i = 0; i < demand; i += 1) {
      const consulta = addDays(current, int(0, 26));
      const accepted = random() < clamp(0.47 + progress * 0.16, 0.45, 0.64);
      const daysToAdmission = accepted ? int(2, progress > 0.55 ? 7 : 10) : null;
      const ingreso = accepted ? addDays(consulta, daysToAdmission) : null;
      const result = accepted
        ? 'Aceptado'
        : pick(['No acepto presupuesto', 'No aceptó presupuesto', 'Sin vacante', 'Rechazado clinico']);
      rows.push({
        id: `ADM${String(id).padStart(4, '0')}`,
        fecha_consulta: isoDate(consulta),
        fecha_ingreso: ingreso ? isoDate(ingreso) : null,
        dias_hasta_ingreso: daysToAdmission,
        resultado: result === 'Rechazado clinico' ? 'Rechazado clínico' : result,
        grupo_asignado: accepted ? pick(['A', 'B', 'C', 'D']) : null,
        vgi_completa: accepted ? random() < 0.96 + progress * 0.03 : false,
        obra_social: weightedPick(obraSocialWeights),
      });
      id += 1;
    }
  }

  return rows;
}

function buildActivities() {
  const rows = [];
  let id = 1;

  for (let day = 0; day < TOTAL_DAYS; day += 3) {
    const date = addDays(START, day);
    const progress = progressFor(date);
    const enabled = int(38, 50);
    const suspended = random() < 0.06;
    const participationPct = suspended ? 0 : clamp(58 + progress * 16 + seasonal(date) * 4 + int(-7, 7), 45, 88);
    const participants = suspended ? 0 : Math.round(enabled * participationPct / 100);
    const positive = Math.round(participants * clamp(0.64 + progress * 0.13 + random() * 0.08, 0.58, 0.86));
    const veryPositive = Math.round(positive * clamp(0.45 + random() * 0.25, 0.4, 0.7));
    const apathetic = Math.max(0, participants - positive - int(0, 3));
    const noParticipated = Math.max(0, enabled - participants);

    rows.push({
      id: `ACT${String(id).padStart(4, '0')}`,
      nombre: pick(actividadesCatalogo),
      fecha: isoDate(date),
      realizada: !suspended,
      motivo_suspension: suspended ? pick(['Lluvia intensa', 'Reorganizacion de agenda', 'Mantenimiento del salon']) : null,
      residentes_habilitados: enabled,
      participantes: participants,
      participacion_pct: round(participationPct),
      estados_animo: {
        'Muy participativo': veryPositive,
        Participativo: Math.max(0, positive - veryPositive),
        Apático: apathetic,
        'No participó': noParticipated,
      },
      registrado_en_nexup: !suspended && random() < 0.92 + progress * 0.06,
    });
    id += 1;
  }

  return rows;
}

function buildCommunication() {
  const reportes_diarios = [];
  const reuniones_mensuales = [];

  for (let day = 0; day < TOTAL_DAYS; day += 1) {
    const date = addDays(START, day);
    const progress = progressFor(date);
    const total = 52;
    const coverage = clamp(89 + progress * 9 + int(-2, 3), 84, 100);
    const sent = Math.round(total * coverage / 100);
    reportes_diarios.push({
      fecha: isoDate(date),
      reportes_enviados: sent,
      total_residentes: total,
      cobertura_pct: round((sent / total) * 100),
      visitas_recibidas: int(6, 24),
      visitas_con_firma: int(5, 22),
    });
  }

  for (let month = 0; month < 24; month += 1) {
    const date = new Date(Date.UTC(2025 + Math.floor(month / 12), month % 12, 15));
    const progress = progressFor(date);
    const convocadas = int(36, 48);
    const asistencia = clamp(74 + progress * 14 + int(-5, 5), 65, 94);
    const presentes = Math.round(convocadas * asistencia / 100);
    reuniones_mensuales.push({
      fecha: isoDate(date),
      familias_convocadas: convocadas,
      familias_presentes: presentes,
      asistencia_pct: round((presentes / convocadas) * 100),
    });
  }

  return { reportes_diarios, reuniones_mensuales };
}

function buildWeeklySeries(clinical, activities, communication) {
  const rows = [];

  for (let date = new Date(START); date <= END; date = addDays(date, 7)) {
    const end = addDays(date, 6);
    const inWeek = (value) => value >= isoDate(date) && value <= isoDate(end);
    const clinicalWeek = clinical.filter((row) => inWeek(row.fecha));
    const activityWeek = activities.filter((row) => row.realizada && inWeek(row.fecha));
    const reportWeek = communication.reportes_diarios.filter((row) => inWeek(row.fecha));
    const urgent = clinicalWeek.filter((row) => row.novedad_urgente).length;
    const progress = progressFor(date);

    rows.push({
      semana: isoDate(date),
      completitud_registros_pct: round((clinicalWeek.filter((row) => row.registro_completo).length / Math.max(1, clinicalWeek.length)) * 100),
      participacion_actividades_pct: round(activityWeek.reduce((sum, row) => sum + row.participacion_pct, 0) / Math.max(1, activityWeek.length)),
      cobertura_familiar_pct: round(reportWeek.reduce((sum, row) => sum + row.cobertura_pct, 0) / Math.max(1, reportWeek.length)),
      tiempo_respuesta_alertas_min: round(clamp(24 - progress * 9 + urgent * 0.08 + int(-2, 2), 11, 28)),
    });
  }

  return rows;
}

function buildKpis(series) {
  const latest = series[series.length - 1];
  return {
    objetivo_1_integracion_tecnologica: {
      tasa_completitud_registros_pct: { valor: latest.completitud_registros_pct, estado: 'Tolerable', meta_optimo: 98 },
      tiempo_respuesta_alertas_min: { valor: latest.tiempo_respuesta_alertas_min, estado: 'Tolerable', meta_optimo: 15 },
      satisfaccion_usuario_interno_pct: { valor: 91.4, estado: 'Óptimo', meta_optimo: 85 },
      satisfaccion_usuario_interno_previo_pct: { valor: 87.6, estado: 'Óptimo', meta_optimo: 85 },
      costo_reprocesos_informacion_pct: { valor: 7.2, estado: 'Tolerable', meta_optimo: 5 },
      costo_reprocesos_informacion_previo_pct: { valor: 10.4, estado: 'Deficiente', meta_optimo: 5 },
    },
    objetivo_2_diversificacion_financiera: {
      tasa_conversion_admisiones_pct: { valor: 57.8, estado: 'Tolerable', meta_optimo: 60 },
      tiempo_promedio_admision_dias: { valor: 5.4, estado: 'Tolerable', meta_optimo: 5 },
      completitud_vgi_pct: { valor: 98.5, estado: 'Óptimo', meta_optimo: 100 },
    },
    objetivo_3_seguridad_clinica: {
      derivaciones_eme_promedio_diario: { valor: 0.9, estado: 'Seguimiento', meta_optimo: null },
      incidentes_medicacion: { valor: 0, estado: 'Óptimo', meta_optimo: 0 },
    },
    objetivo_4_bienestar_socializacion: {
      tasa_cumplimiento_actividades_pct: { valor: 94.1, estado: 'Óptimo', meta_optimo: 90 },
      participacion_promedio_pct: { valor: latest.participacion_actividades_pct, estado: 'Óptimo', meta_optimo: 70 },
      estado_animico_positivo_pct: { valor: 78.4, estado: 'Óptimo', meta_optimo: 60 },
    },
    comunicacion_familiar: {
      cobertura_reporte_diario_pct: { valor: latest.cobertura_familiar_pct, estado: 'Tolerable', meta_optimo: 100 },
      asistencia_reuniones_mensuales_pct: { valor: 87.3, estado: 'Óptimo', meta_optimo: 80 },
      satisfaccion_familiares_pct: { valor: 91.2, estado: 'Óptimo', meta_optimo: 90 },
      satisfaccion_familiares_previo_pct: { valor: 86.9, estado: 'Tolerable', meta_optimo: 90 },
    },
  };
}

function writeJson(name, value) {
  writeFileSync(path.join(dataDir, name), `${JSON.stringify(value, null, 2)}\n`);
}

mkdirSync(dataDir, { recursive: true });

const residentes = buildResidents();
const registrosClinicos = buildClinicalRecords(residentes);
const admisiones = buildAdmissions();
const actividades = buildActivities();
const comunicacion = buildCommunication();
const serieTemporal = buildWeeklySeries(registrosClinicos, actividades, comunicacion);
const kpis = buildKpis(serieTemporal);

writeJson('residentes.json', residentes);
writeJson('registros_clinicos.json', registrosClinicos);
writeJson('registros_clinicos_preview.json', registrosClinicos.slice(-120).reverse());
writeJson('admisiones.json', admisiones);
writeJson('actividades_bienestar.json', actividades);
writeJson('comunicacion_familiar.json', comunicacion);
writeJson('serie_temporal_kpis.json', serieTemporal);
writeJson('kpis.json', kpis);

console.log(`Datos generados: ${residentes.length} residentes, ${registrosClinicos.length} registros clinicos, ${admisiones.length} admisiones, ${actividades.length} actividades, ${serieTemporal.length} semanas.`);
