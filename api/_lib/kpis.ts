import { queryRows } from './db.js';

type KpiStatus = 'Óptimo' | 'Tolerable' | 'Deficiente' | 'Seguimiento';

type KpiCard = {
  id: string;
  title: string;
  value: number;
  unit: string;
  status: KpiStatus;
  target: number | null;
  targetLabel: string;
  section: string;
  delta: number | null;
  previousValue: number | null;
  changeDirection: 'up' | 'down' | 'flat' | 'none';
  isImprovement: boolean | null;
  comparisonLabel: string;
  description: string;
};

type ChangeDirection = KpiCard['changeDirection'];

type ActivityRow = {
  id: unknown;
  nombre: unknown;
  fecha: unknown;
  realizada: boolean;
  participantes: unknown;
  residentes_habilitados: unknown;
  participacion_pct: unknown;
  estados_animo: Record<string, unknown>;
};

type DashboardFilters = {
  year?: string;
  months?: string[];
  groups?: string[];
};

type SqlFilter = {
  clause: string;
  params: unknown[];
};

function toNumber(value: unknown, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function round(value: number, decimals = 1) {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function percent(part: number, total: number) {
  return total ? round((part / total) * 100) : 0;
}

function statusHigher(value: number, optimal: number, tolerable: number): KpiStatus {
  if (value >= optimal) return 'Óptimo';
  if (value >= tolerable) return 'Tolerable';
  return 'Deficiente';
}

function statusLower(value: number, optimal: number, tolerable: number): KpiStatus {
  if (value <= optimal) return 'Óptimo';
  if (value <= tolerable) return 'Tolerable';
  return 'Deficiente';
}

function getIndicator(indicators: Map<string, number>, key: string) {
  return indicators.get(key) ?? 0;
}

function toDateLabel(value: unknown) {
  if (value instanceof Date) {
    return value.toISOString().slice(0, 10);
  }

  const text = String(value ?? '');

  if (/^\d{4}-\d{2}-\d{2}/.test(text)) {
    return text.slice(0, 10);
  }

  const parsed = new Date(text);
  return Number.isNaN(parsed.getTime()) ? text.slice(0, 10) : parsed.toISOString().slice(0, 10);
}

function dateFilter(column: string, filters: DashboardFilters, startIndex = 1): SqlFilter {
  const clauses: string[] = [];
  const params: unknown[] = [];

  if (filters.year) {
    params.push(Number(filters.year));
    clauses.push(`EXTRACT(YEAR FROM ${column}) = $${startIndex + params.length - 1}`);
  }

  if (filters.months?.length) {
    params.push(filters.months.map((month) => Number(month)));
    clauses.push(`EXTRACT(MONTH FROM ${column}) = ANY($${startIndex + params.length - 1}::int[])`);
  }

  return { clause: clauses.length ? `WHERE ${clauses.join(' AND ')}` : '', params };
}

function groupFilter(column: string, filters: DashboardFilters, startIndex = 1): SqlFilter {
  if (!filters.groups?.length) {
    return { clause: '', params: [] };
  }

  return { clause: `WHERE ${column} = ANY($${startIndex}::text[])`, params: [filters.groups] };
}

function andFilter(filters: SqlFilter[]) {
  const clauses: string[] = [];
  const params: unknown[] = [];

  for (const filter of filters) {
    if (!filter.clause) {
      params.push(...filter.params);
      continue;
    }

    clauses.push(filter.clause.replace(/^WHERE\s+/i, ''));
    params.push(...filter.params);
  }

  return { clause: clauses.length ? `WHERE ${clauses.join(' AND ')}` : '', params };
}

function normalizeFilters(filters: DashboardFilters): DashboardFilters {
  const groups = Array.from(new Set((filters.groups ?? []).filter((group) => /^[A-D]$/.test(group)))).sort();
  const months = Array.from(new Set((filters.months ?? []).filter((month) => /^(0[1-9]|1[0-2])$/.test(month)))).sort();

  return {
    ...filters,
    months: months.length === 12 ? [] : months,
    groups: groups.length === 4 ? [] : groups,
  };
}

function buildCard(
  card: Omit<KpiCard, 'delta' | 'previousValue' | 'changeDirection' | 'isImprovement' | 'comparisonLabel'>,
  previousValue?: number,
  lowerIsBetter = false,
): KpiCard {
  const delta = previousValue === undefined ? null : round(card.value - previousValue);
  let changeDirection: ChangeDirection = 'none';

  if (delta !== null) {
    changeDirection = Math.abs(delta) < 0.1 ? 'flat' : delta > 0 ? 'up' : 'down';
  }

  const isImprovement =
    changeDirection === 'none' || changeDirection === 'flat'
      ? null
      : lowerIsBetter
        ? (delta ?? 0) < 0
        : (delta ?? 0) > 0;

  return {
    ...card,
    delta,
    previousValue: previousValue ?? null,
    changeDirection,
    isImprovement,
    comparisonLabel: previousValue === undefined ? 'Sin histórico' : 'vs previo',
  };
}

export async function getDashboardData(filters: DashboardFilters = {}) {
  filters = normalizeFilters(filters);
  const residentFilter = groupFilter('grupo', filters);
  const clinicalFilter = andFilter([
    dateFilter('rc.fecha', filters),
    groupFilter('r.grupo', filters, 1 + dateFilter('rc.fecha', filters).params.length),
  ]);
  const admissionFilter = andFilter([
    dateFilter('fecha_consulta', filters),
    groupFilter('grupo_asignado', filters, 1 + dateFilter('fecha_consulta', filters).params.length),
  ]);
  const activityFilter = dateFilter('fecha', filters);
  const reportFilter = dateFilter('fecha', filters);
  const meetingFilter = dateFilter('fecha', filters);
  const seriesFilter = dateFilter('semana', filters);

  const [
    residentRows,
    groupRows,
    clinicalRows,
    admissionRows,
    reportRows,
    meetingRows,
    indicatorRows,
    activityRows,
    seriesRows,
    admissionFunnelRows,
    payerRows,
    clinicalPeriodRows,
    admissionPeriodRows,
    reportPeriodRows,
    reprocesoPeriodRows,
    filteredReprocesoRows,
  ] = await Promise.all([
    queryRows(`SELECT COUNT(*) AS total, AVG(edad) AS edad_promedio, AVG(dias_internado) AS dias_promedio FROM residentes ${residentFilter.clause}`, residentFilter.params),
    queryRows(`SELECT grupo, descripcion_grupo, COUNT(*) AS cantidad FROM residentes ${residentFilter.clause} GROUP BY grupo, descripcion_grupo ORDER BY grupo`, residentFilter.params),
    queryRows(`
      SELECT
        COUNT(*) AS total,
        COUNT(*) FILTER (WHERE registro_completo) AS completos,
        COUNT(*) FILTER (WHERE novedad_urgente) AS alertas,
        COUNT(*) FILTER (WHERE derivacion_eme) AS derivaciones
      FROM registros_clinicos rc
      JOIN residentes r ON r.id = rc.residente_id
      ${clinicalFilter.clause}
    `, clinicalFilter.params),
    queryRows(`
      SELECT
        COUNT(*) AS total,
        COUNT(*) FILTER (WHERE resultado = 'Aceptado') AS aceptadas,
        AVG(dias_hasta_ingreso) FILTER (WHERE resultado = 'Aceptado' AND dias_hasta_ingreso IS NOT NULL) AS dias_promedio,
        COUNT(*) FILTER (WHERE resultado = 'Aceptado' AND vgi_completa) AS vgi_completas
      FROM admisiones
      ${admissionFilter.clause}
    `, admissionFilter.params),
    queryRows(`SELECT AVG(cobertura_pct) AS cobertura_promedio FROM comunicacion_reportes_diarios ${reportFilter.clause}`, reportFilter.params),
    queryRows(`SELECT AVG(asistencia_pct) AS asistencia_promedio FROM comunicacion_reuniones_mensuales ${meetingFilter.clause}`, meetingFilter.params),
    queryRows(`SELECT clave, valor FROM indicadores_operativos`),
    queryRows(`
      SELECT id, nombre, fecha::text AS fecha, realizada, participantes, residentes_habilitados, participacion_pct, estados_animo
      FROM actividades_bienestar
      ${activityFilter.clause}
      ORDER BY fecha DESC
    `, activityFilter.params),
    queryRows(`
      SELECT
        semana::text AS semana,
        completitud_registros_pct,
        participacion_actividades_pct,
        cobertura_familiar_pct,
        tiempo_respuesta_alertas_min
      FROM serie_temporal_kpis
      ${seriesFilter.clause}
      ORDER BY semana ASC
    `, seriesFilter.params),
    queryRows(`SELECT resultado AS label, COUNT(*) AS value FROM admisiones ${admissionFilter.clause} GROUP BY resultado ORDER BY value DESC`, admissionFilter.params),
    queryRows(`SELECT obra_social AS label, COUNT(*) AS value FROM residentes ${residentFilter.clause} GROUP BY obra_social ORDER BY value DESC`, residentFilter.params),
    queryRows(`
      WITH bounds AS (
        SELECT MAX(fecha)::date AS max_fecha FROM registros_clinicos
      )
      SELECT
        CASE
          WHEN fecha >= bounds.max_fecha - INTERVAL '29 days' THEN 'actual'
          WHEN fecha >= bounds.max_fecha - INTERVAL '59 days' THEN 'previo'
        END AS periodo,
        COUNT(*) AS total,
        COUNT(*) FILTER (WHERE registro_completo) AS completos,
        COUNT(*) FILTER (WHERE novedad_urgente) AS alertas,
        COUNT(*) FILTER (WHERE derivacion_eme) AS derivaciones
      FROM registros_clinicos, bounds
      WHERE fecha >= bounds.max_fecha - INTERVAL '59 days'
      GROUP BY periodo
    `),
    queryRows(`
      WITH bounds AS (
        SELECT MAX(fecha_consulta)::date AS max_fecha FROM admisiones
      )
      SELECT
        CASE
          WHEN fecha_consulta >= bounds.max_fecha - INTERVAL '89 days' THEN 'actual'
          WHEN fecha_consulta >= bounds.max_fecha - INTERVAL '179 days' THEN 'previo'
        END AS periodo,
        COUNT(*) AS total,
        COUNT(*) FILTER (WHERE resultado = 'Aceptado') AS aceptadas,
        AVG(dias_hasta_ingreso) FILTER (WHERE resultado = 'Aceptado' AND dias_hasta_ingreso IS NOT NULL) AS dias_promedio,
        COUNT(*) FILTER (WHERE resultado = 'Aceptado' AND vgi_completa) AS vgi_completas
      FROM admisiones, bounds
      WHERE fecha_consulta >= bounds.max_fecha - INTERVAL '179 days'
      GROUP BY periodo
    `),
    queryRows(`
      WITH bounds AS (
        SELECT MAX(fecha)::date AS max_fecha FROM comunicacion_reportes_diarios
      )
      SELECT
        CASE
          WHEN fecha >= bounds.max_fecha - INTERVAL '29 days' THEN 'actual'
          WHEN fecha >= bounds.max_fecha - INTERVAL '59 days' THEN 'previo'
        END AS periodo,
        AVG(cobertura_pct) AS cobertura_promedio
      FROM comunicacion_reportes_diarios, bounds
      WHERE fecha >= bounds.max_fecha - INTERVAL '59 days'
      GROUP BY periodo
    `),
    queryRows(`
      WITH bounds AS (
        SELECT COALESCE(MAX(fecha), CURRENT_DATE)::date AS max_fecha FROM reprocesos_informacion
      )
      SELECT
        CASE
          WHEN fecha >= bounds.max_fecha - INTERVAL '89 days' THEN 'actual'
          WHEN fecha >= bounds.max_fecha - INTERVAL '179 days' AND fecha < bounds.max_fecha - INTERVAL '89 days' THEN 'previo'
        END AS periodo,
        COALESCE(SUM(CASE WHEN es_reproceso THEN horas_invertidas * costo_hora ELSE 0 END), 0) AS costo_errores,
        COALESCE(SUM(horas_invertidas * costo_hora), 0) AS costo_total
      FROM reprocesos_informacion, bounds
      WHERE fecha >= bounds.max_fecha - INTERVAL '179 days'
      GROUP BY periodo
    `),
    queryRows(`
      SELECT 
        COALESCE(SUM(CASE WHEN es_reproceso THEN horas_invertidas * costo_hora ELSE 0 END), 0) AS costo_errores,
        COALESCE(SUM(horas_invertidas * costo_hora), 0) AS costo_total
      FROM reprocesos_informacion
      ${dateFilter('fecha', filters).clause}
    `, dateFilter('fecha', filters).params),
  ]);

  const residentSummary = residentRows[0] ?? {};
  const clinical = clinicalRows[0] ?? {};
  const admissions = admissionRows[0] ?? {};
  const reports = reportRows[0] ?? {};
  const meetings = meetingRows[0] ?? {};
  const indicators = new Map(
    indicatorRows.map((row) => [String(row.clave), toNumber(row.valor)]),
  );
  const activities = activityRows as ActivityRow[];
  const periodClinical = new Map(clinicalPeriodRows.map((row) => [String(row.periodo), row]));
  const periodAdmissions = new Map(admissionPeriodRows.map((row) => [String(row.periodo), row]));
  const periodReports = new Map(reportPeriodRows.map((row) => [String(row.periodo), row]));

  const totalRecords = toNumber(clinical.total);
  const completedRecords = toNumber(clinical.completos);
  const totalAdmissions = toNumber(admissions.total);
  const acceptedAdmissions = toNumber(admissions.aceptadas);
  const completedVgi = toNumber(admissions.vgi_completas);
  const completedActivities = activities.filter((activity) => activity.realizada);
  const averageParticipation = completedActivities.length
    ? round(
        completedActivities.reduce((sum, activity) => sum + toNumber(activity.participacion_pct), 0) /
          completedActivities.length,
      )
    : 0;

  const moodTotals = completedActivities.reduce<{ positive: number; total: number }>(
    (totals, activity) => {
      const moods = (activity.estados_animo ?? {}) as Record<string, unknown>;
      totals.positive += toNumber(moods['Muy participativo']) + toNumber(moods.Participativo);
      totals.total += Object.values(moods).reduce<number>((sum, value) => sum + toNumber(value), 0);
      return totals;
    },
    { positive: 0, total: 0 },
  );

  const current = {
    completitud_registros_pct: percent(completedRecords, totalRecords),
    participacion_actividades_pct: averageParticipation,
    cobertura_familiar_pct: round(toNumber(reports.cobertura_promedio)),
    tiempo_respuesta_alertas_min: getIndicator(indicators, 'tiempo_respuesta_alertas_min'),
  };

  const trend = seriesRows.map((row) => ({
    semana: toDateLabel(row.semana),
    completitud_registros_pct: toNumber(row.completitud_registros_pct),
    participacion_actividades_pct: toNumber(row.participacion_actividades_pct),
    cobertura_familiar_pct: toNumber(row.cobertura_familiar_pct),
    tiempo_respuesta_alertas_min: toNumber(row.tiempo_respuesta_alertas_min),
  }));

  const actualClinical = periodClinical.get('actual') ?? {};
  const previousClinical = periodClinical.get('previo') ?? {};
  const actualAdmissions = periodAdmissions.get('actual') ?? {};
  const previousAdmissions = periodAdmissions.get('previo') ?? {};
  const actualReports = periodReports.get('actual') ?? {};
  const previousReports = periodReports.get('previo') ?? {};
  const seriesPrevious = trend.length >= 5 ? trend[trend.length - 5] : trend.length >= 2 ? trend[trend.length - 2] : undefined;
  const hasActiveFilters = Boolean(filters.year || filters.months?.length || filters.groups?.length);

  const activityDates = activities
    .map((activity) => new Date(toDateLabel(activity.fecha)).getTime())
    .filter((time) => Number.isFinite(time));
  const maxActivityTime = activityDates.length ? Math.max(...activityDates) : 0;
  const dayMs = 24 * 60 * 60 * 1000;
  const activityInRange = (startOffset: number, endOffset: number) =>
    activities.filter((activity) => {
      const time = new Date(toDateLabel(activity.fecha)).getTime();
      return maxActivityTime && time >= maxActivityTime - startOffset * dayMs && time <= maxActivityTime - endOffset * dayMs;
    });
  const actualActivities = activityInRange(29, 0).filter((activity) => activity.realizada);
  const previousActivities = activityInRange(59, 30).filter((activity) => activity.realizada);
  const averageActivityParticipation = (items: ActivityRow[]) =>
    items.length ? round(items.reduce((sum, activity) => sum + toNumber(activity.participacion_pct), 0) / items.length) : undefined;
  const positiveMoodPct = (items: ActivityRow[]) => {
    const totals = items.reduce(
      (acc, activity) => {
        const moods = activity.estados_animo ?? {};
        acc.positive += toNumber(moods['Muy participativo']) + toNumber(moods.Participativo);
        acc.total += Object.values(moods).reduce<number>((sum, value) => sum + toNumber(value), 0);
        return acc;
      },
      { positive: 0, total: 0 },
    );
    return totals.total ? percent(totals.positive, totals.total) : undefined;
  };

  const periodReprocesos = new Map((reprocesoPeriodRows ?? []).map((row) => [String(row.periodo), row]));
  const actualReproceso = periodReprocesos.get('actual') ?? {};
  const previousReproceso = periodReprocesos.get('previo') ?? {};

  const actualReprocesoCost = toNumber(actualReproceso.costo_total);
  const actualReprocesoErrors = toNumber(actualReproceso.costo_errores);
  const calculatedCostoReprocesosPct = actualReprocesoCost > 0
    ? round((actualReprocesoErrors / actualReprocesoCost) * 100, 1)
    : getIndicator(indicators, 'costo_reprocesos_informacion_pct');

  const previousReprocesoCost = toNumber(previousReproceso.costo_total);
  const previousReprocesoErrors = toNumber(previousReproceso.costo_errores);
  const calculatedCostoReprocesosPrevPct = previousReprocesoCost > 0
    ? round((previousReprocesoErrors / previousReprocesoCost) * 100, 1)
    : getIndicator(indicators, 'costo_reprocesos_informacion_previo_pct');

  const filteredReprocesoResult = filteredReprocesoRows[0] ?? {};
  const filteredReprocesoCost = toNumber(filteredReprocesoResult.costo_total);
  const filteredReprocesoErrors = toNumber(filteredReprocesoResult.costo_errores);
  const currentFilteredPct = filteredReprocesoCost > 0
    ? round((filteredReprocesoErrors / filteredReprocesoCost) * 100, 1)
    : getIndicator(indicators, 'costo_reprocesos_informacion_pct');

  const finalCostoReprocesosPct = hasActiveFilters ? currentFilteredPct : calculatedCostoReprocesosPct;
  const finalCostoReprocesosPrevPct = calculatedCostoReprocesosPrevPct;

  const previousValues = {
    completitud_registros_pct: hasActiveFilters
      ? seriesPrevious?.completitud_registros_pct
      : percent(toNumber(previousClinical.completos), toNumber(previousClinical.total)) || seriesPrevious?.completitud_registros_pct,
    tiempo_respuesta_alertas_min: seriesPrevious?.tiempo_respuesta_alertas_min,
    conversion_admisiones_pct: hasActiveFilters ? undefined : percent(toNumber(previousAdmissions.aceptadas), toNumber(previousAdmissions.total)),
    tiempo_promedio_admision_dias: hasActiveFilters ? undefined : round(toNumber(previousAdmissions.dias_promedio)),
    participacion_actividades_pct: averageActivityParticipation(previousActivities) ?? seriesPrevious?.participacion_actividades_pct,
    cobertura_familiar_pct: hasActiveFilters
      ? seriesPrevious?.cobertura_familiar_pct
      : round(toNumber(previousReports.cobertura_promedio)) || seriesPrevious?.cobertura_familiar_pct,
    estado_animico_positivo_pct: positiveMoodPct(previousActivities),
  };

  if (!hasActiveFilters) {
    current.completitud_registros_pct = percent(toNumber(actualClinical.completos), toNumber(actualClinical.total)) || current.completitud_registros_pct;
    current.participacion_actividades_pct =
      averageActivityParticipation(actualActivities) ?? current.participacion_actividades_pct;
    current.cobertura_familiar_pct = round(toNumber(actualReports.cobertura_promedio)) || current.cobertura_familiar_pct;
  }

  const currentAdmissionConversion = hasActiveFilters
    ? percent(acceptedAdmissions, totalAdmissions)
    : percent(toNumber(actualAdmissions.aceptadas), toNumber(actualAdmissions.total)) || percent(acceptedAdmissions, totalAdmissions);
  const currentAdmissionDays = hasActiveFilters
    ? round(toNumber(admissions.dias_promedio))
    : round(toNumber(actualAdmissions.dias_promedio)) || round(toNumber(admissions.dias_promedio));
  const currentPositiveMood = hasActiveFilters
    ? percent(moodTotals.positive, moodTotals.total)
    : positiveMoodPct(actualActivities) ?? percent(moodTotals.positive, moodTotals.total);

  if (trend.length) {
    trend[trend.length - 1] = {
      ...trend[trend.length - 1],
      ...current,
    };
  }

  const cards: KpiCard[] = [
    buildCard(
      {
        id: 'completitud_registros_pct',
        title: 'Completitud de registros',
        value: current.completitud_registros_pct,
        unit: '%',
        status: statusHigher(current.completitud_registros_pct, 98, 90),
        target: 98,
        targetLabel: 'Meta > 98%',
        section: 'Integración tecnológica',
        description: 'Turnos cerrados con signos vitales y novedades cargadas en Nexup.',
      },
      previousValues.completitud_registros_pct,
    ),
    buildCard(
      {
        id: 'tiempo_respuesta_alertas_min',
        title: 'Respuesta a alertas',
        value: current.tiempo_respuesta_alertas_min,
        unit: 'min',
        status: statusLower(current.tiempo_respuesta_alertas_min, 15, 25),
        target: 15,
        targetLabel: 'Meta <= 15 min',
        section: 'Seguridad clínica',
        description: 'Tiempo promedio ante novedades urgentes.',
      },
      previousValues.tiempo_respuesta_alertas_min,
      true,
    ),
    buildCard({
      id: 'conversion_admisiones_pct',
      title: 'Conversión de admisiones',
      value: currentAdmissionConversion,
      unit: '%',
      status: statusHigher(currentAdmissionConversion, 60, 45),
      target: 60,
      targetLabel: 'Meta >= 60%',
      section: 'Convenios e ingresos',
      description: 'Consultas que terminan en ingreso efectivo.',
    }, previousValues.conversion_admisiones_pct),
    buildCard(
      {
        id: 'tiempo_promedio_admision_dias',
        title: 'Tiempo de admisión',
        value: currentAdmissionDays,
        unit: 'dias',
        status: statusLower(currentAdmissionDays, 5, 8),
        target: 5,
        targetLabel: 'Meta <= 5 dias',
        section: 'Convenios e ingresos',
        description: 'Días promedio desde consulta hasta ingreso.',
      },
      previousValues.tiempo_promedio_admision_dias,
      true,
    ),
    buildCard(
      {
        id: 'participacion_actividades_pct',
        title: 'Participación en actividades',
        value: current.participacion_actividades_pct,
        unit: '%',
        status: statusHigher(current.participacion_actividades_pct, 70, 55),
        target: 70,
        targetLabel: 'Meta >= 70%',
        section: 'Bienestar',
        description: 'Participación promedio en actividades realizadas.',
      },
      previousValues.participacion_actividades_pct,
    ),
    buildCard(
      {
        id: 'cobertura_familiar_pct',
        title: 'Cobertura familiar diaria',
        value: current.cobertura_familiar_pct,
        unit: '%',
        status: current.cobertura_familiar_pct === 100
          ? 'Óptimo'
          : statusHigher(current.cobertura_familiar_pct, 95, 90),
        target: 100,
        targetLabel: 'Meta 100%',
        section: 'Comunicación familiar',
        description: 'Promedio de reportes diarios enviados a familias.',
      },
      previousValues.cobertura_familiar_pct,
    ),
    buildCard({
      id: 'estado_animico_positivo_pct',
      title: 'Ánimo positivo',
      value: currentPositiveMood,
      unit: '%',
      status: statusHigher(currentPositiveMood, 60, 45),
      target: 60,
      targetLabel: 'Meta >= 60%',
      section: 'Bienestar',
      description: 'Estados muy participativos o participativos en actividades.',
    }, previousValues.estado_animico_positivo_pct),
  ];

  return {
    generatedAt: new Date().toISOString(),
    summary: {
      totalResidentes: toNumber(residentSummary.total),
      edadPromedio: round(toNumber(residentSummary.edad_promedio)),
      diasPromedioInternacion: round(toNumber(residentSummary.dias_promedio), 0),
      alertasUrgentes: toNumber(clinical.alertas),
      derivacionesEme: toNumber(clinical.derivaciones),
      completitudVgiPct: percent(completedVgi, acceptedAdmissions),
      asistenciaReunionesPct: round(toNumber(meetings.asistencia_promedio)),
      costoReprocesosInformacionPct: finalCostoReprocesosPct,
      costoReprocesosInformacionPrevPct: finalCostoReprocesosPrevPct,
      satisfaccionFamiliaresPct: getIndicator(indicators, 'satisfaccion_familiares_pct'),
      satisfaccionFamiliaresPrevPct: getIndicator(indicators, 'satisfaccion_familiares_previo_pct'),
      satisfaccionUsuarioInternoPct: getIndicator(indicators, 'satisfaccion_usuario_interno_pct'),
      satisfaccionUsuarioInternoPrevPct: getIndicator(indicators, 'satisfaccion_usuario_interno_previo_pct'),
      incidentesMedicacion: getIndicator(indicators, 'incidentes_medicacion'),
    },
    cards,
    trend,
    distribution: groupRows.map((row) => ({
      grupo: String(row.grupo),
      descripcion: String(row.descripcion_grupo),
      cantidad: toNumber(row.cantidad),
      porcentaje: percent(toNumber(row.cantidad), toNumber(residentSummary.total)),
    })),
    admissionFunnel: admissionFunnelRows.map((row) => ({
      label: String(row.label),
      value: toNumber(row.value),
    })),
    payerMix: payerRows.map((row) => ({
      label: String(row.label),
      value: toNumber(row.value),
    })),
    activities: activities.slice(0, 8).map((activity) => ({
      id: String(activity.id),
      nombre: String(activity.nombre),
      fecha: toDateLabel(activity.fecha),
      realizada: activity.realizada,
      participantes: toNumber(activity.participantes),
      residentes_habilitados: toNumber(activity.residentes_habilitados),
      participacion_pct: toNumber(activity.participacion_pct),
    })),
  };
}
