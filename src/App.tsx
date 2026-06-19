import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import './App.css';
import { apiRequest } from './api';
import { datasetConfigs } from './datasetConfigs';
import type { DashboardData, DatasetColumn, DatasetConfig, DatasetResponse, DatasetRow, KpiCard, LabelValue, TrendPoint } from './types';
import laFabianaLogo from '../la-fabiana-logo.png';
import pinguinosLogo from '../pinguinos-del-nordeste.png';

const IBCS = {
  actual: '#0C3549',
  comparison: '#CCCCCC',
  positive: '#44C088',
  negative: '#ED7373',
  brand: '#155A55',
  accent: '#99C259',
  highlight: '#950346',
};
const COLORS = [IBCS.actual, IBCS.comparison, IBCS.accent, IBCS.highlight, IBCS.positive];
const ALL_FILTER = 'Todos';
const RADIAN = Math.PI / 180;
const MONTHS = [
  { value: '01', label: 'ene' },
  { value: '02', label: 'feb' },
  { value: '03', label: 'mar' },
  { value: '04', label: 'abr' },
  { value: '05', label: 'may' },
  { value: '06', label: 'jun' },
  { value: '07', label: 'jul' },
  { value: '08', label: 'ago' },
  { value: '09', label: 'sep' },
  { value: '10', label: 'oct' },
  { value: '11', label: 'nov' },
  { value: '12', label: 'dic' },
];

type DashboardFilterState = {
  year: string;
  months: string[];
  groups: string[];
};

const DEFAULT_DASHBOARD_FILTERS: DashboardFilterState = {
  year: ALL_FILTER,
  months: [],
  groups: [],
};

function formatNumber(value: number, unit = '') {
  return `${new Intl.NumberFormat('es-AR', { maximumFractionDigits: 1 }).format(value)}${unit}`;
}

function periodLabel(frequency: string) {
  if (frequency === 'Semanal') return 'vs semana anterior';
  if (frequency === 'Mensual') return 'vs mes anterior';
  if (frequency === 'Trimestral') return 'vs trimestre anterior';
  if (frequency === 'Semestral') return 'vs semestre anterior';
  return 'vs período anterior';
}

function formatDateDisplay(value: unknown) {
  const text = String(value ?? '');
  const match = text.match(/^(\d{4})-(\d{2})-(\d{2})/);

  if (match) {
    return `${match[3]}-${match[2]}-${match[1]}`;
  }

  const parsed = new Date(text);

  if (Number.isNaN(parsed.getTime())) {
    return text;
  }

  return new Intl.DateTimeFormat('es-AR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(parsed).replace(/\//g, '-');
}

function buildDashboardPath(filters: DashboardFilterState) {
  const params = new URLSearchParams();

  if (filters.year !== ALL_FILTER) {
    params.set('year', filters.year);
  }

  if (filters.months.length) {
    params.set('months', filters.months.join(','));
  }

  if (filters.groups.length) {
    params.set('groups', filters.groups.join(','));
  }

  const query = params.toString();
  return query ? `/api/dashboard?${query}` : '/api/dashboard';
}

function withLinearTrend<T extends Record<string, unknown>>(rows: T[], key: keyof T, trendKey: string) {
  if (rows.length < 2) {
    return rows.map((row) => ({ ...row, [trendKey]: row[key] }));
  }

  const points = rows.map((row, index) => ({ x: index, y: Number(row[key]) })).filter((point) => Number.isFinite(point.y));
  const n = points.length;

  if (n < 2) {
    return rows.map((row) => ({ ...row, [trendKey]: row[key] }));
  }

  const sumX = points.reduce((sum, point) => sum + point.x, 0);
  const sumY = points.reduce((sum, point) => sum + point.y, 0);
  const sumXY = points.reduce((sum, point) => sum + point.x * point.y, 0);
  const sumXX = points.reduce((sum, point) => sum + point.x * point.x, 0);
  const denominator = n * sumXX - sumX * sumX;
  const slope = denominator === 0 ? 0 : (n * sumXY - sumX * sumY) / denominator;
  const intercept = (sumY - slope * sumX) / n;

  return rows.map((row, index) => ({
    ...row,
    [trendKey]: Math.round((intercept + slope * index) * 10) / 10,
  }));
}

type ChartTooltipPayload = {
  color?: string;
  dataKey?: string | number;
  name?: string | number;
  value?: unknown;
};

function CleanChartTooltip({
  active,
  label,
  payload,
}: {
  active?: boolean;
  label?: unknown;
  payload?: ChartTooltipPayload[];
}) {
  if (!active || !payload?.length) {
    return null;
  }

  const visibleItems = payload.filter((item) => !String(item.dataKey ?? '').startsWith('tendencia_'));

  if (!visibleItems.length) {
    return null;
  }

  return (
    <div className="chart-tooltip">
      <strong>{formatDateDisplay(label)}</strong>
      {visibleItems.map((item) => (
        <span key={String(item.dataKey)}>
          <i style={{ background: item.color }} />
          {item.name}: {String(item.value)}
        </span>
      ))}
    </div>
  );
}

type DependencyPieLabelProps = {
  cx?: number;
  cy?: number;
  midAngle?: number;
  innerRadius?: number;
  outerRadius?: number;
  grupo?: string;
  porcentaje?: number;
};

function DependencyPieLabel({
  cx = 0,
  cy = 0,
  midAngle = 0,
  innerRadius = 0,
  outerRadius = 0,
  grupo,
  porcentaje,
}: DependencyPieLabelProps) {
  const radius = innerRadius + (outerRadius - innerRadius) * 0.58;
  const x = cx + radius * Math.cos(-midAngle * RADIAN);
  const y = cy + radius * Math.sin(-midAngle * RADIAN);

  return (
    <text className="pie-sector-label" x={x} y={y} textAnchor="middle" dominantBaseline="central">
      <tspan x={x} dy="-0.35em">Grupo {grupo}</tspan>
      <tspan x={x} dy="1.15em">{porcentaje}%</tspan>
    </text>
  );
}

function statusClass(status: KpiCard['status']) {
  return status.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function statusHigherStrict(value: number, optimal: number, tolerable: number): KpiCard['status'] {
  if (value > optimal) return 'Óptimo';
  if (value >= tolerable) return 'Tolerable';
  return 'Deficiente';
}

function statusLowerStrict(value: number, optimal: number, tolerable: number): KpiCard['status'] {
  if (value < optimal) return 'Óptimo';
  if (value <= tolerable) return 'Tolerable';
  return 'Deficiente';
}

type CmiKpi = {
  perspective: string;
  indicator: string;
  formula: string;
  frequency: string;
  responsible: string;
  value: number;
  previousValue: number | null;
  unit: string;
  status: KpiCard['status'];
  lowerIsBetter?: boolean;
};

function buildCmiKpis(dashboard: DashboardData): CmiKpi[] {
  const completitudCard = dashboard.cards.find((card) => card.id === 'completitud_registros_pct');
  const previousWeeklyCompletion =
    completitudCard?.previousValue ?? (dashboard.trend.length >= 2 ? dashboard.trend[dashboard.trend.length - 2].completitud_registros_pct : null);

  return [
    {
      perspective: 'Aprendizaje y Crecimiento',
      indicator: 'Nivel de satisfacción del usuario interno',
      formula: '(Cantidad de empleados que califican positivamente la usabilidad de Nexup / Total de empleados evaluados) * 100',
      frequency: 'Semestral',
      responsible: 'RRHH / Psicología',
      value: dashboard.summary.satisfaccionUsuarioInternoPct,
      previousValue: dashboard.summary.satisfaccionUsuarioInternoPrevPct,
      unit: '%',
      status: statusHigherStrict(dashboard.summary.satisfaccionUsuarioInternoPct, 85, 70),
    },
    {
      perspective: 'Procesos Internos',
      indicator: 'Tasa de completitud de registros al cierre de guardia',
      formula: '(Cantidad de turnos cerrados con el 100% de signos vitales y novedades cargadas en Nexup / Total de turnos en el mes) * 100',
      frequency: 'Semanal',
      responsible: 'Encargada de Enfermería',
      value: completitudCard?.value ?? 0,
      previousValue: previousWeeklyCompletion,
      unit: '%',
      status: statusHigherStrict(completitudCard?.value ?? 0, 98, 90),
    },
    {
      perspective: 'Clientes',
      indicator: 'Nivel de satisfacción de familiares respecto a la trazabilidad y calidad de la información',
      formula: '(Cantidad de encuestas con calificación positiva sobre la claridad de la información clínica / Total de encuestas respondidas tras las reuniones mensuales) * 100',
      frequency: 'Trimestral',
      responsible: 'Trabajador Social / Encargada de equipo',
      value: dashboard.summary.satisfaccionFamiliaresPct,
      previousValue: dashboard.summary.satisfaccionFamiliaresPrevPct,
      unit: '%',
      status: statusHigherStrict(dashboard.summary.satisfaccionFamiliaresPct, 90, 75),
    },
    {
      perspective: 'Financiera',
      indicator: 'Tasa de incidencias de facturación por discrepancia Nexup-Aconpy',
      formula: '(Facturas con discrepancias o correcciones por carga manual duplicada / Total de facturas emitidas mensualmente) * 100',
      frequency: 'Mensual',
      responsible: 'Administración',
      value: dashboard.summary.discrepanciasFacturacionPct,
      previousValue: dashboard.summary.discrepanciasFacturacionPrevPct,
      unit: '%',
      status: statusLowerStrict(dashboard.summary.discrepanciasFacturacionPct, 5, 15),
      lowerIsBetter: true,
    },
  ];
}

type PdfDocument = InstanceType<typeof import('jspdf').jsPDF>;

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  return [
    Number.parseInt(clean.slice(0, 2), 16),
    Number.parseInt(clean.slice(2, 4), 16),
    Number.parseInt(clean.slice(4, 6), 16),
  ];
}

function setPdfFill(pdf: PdfDocument, hex: string) {
  pdf.setFillColor(...hexToRgb(hex));
}

function setPdfDraw(pdf: PdfDocument, hex: string) {
  pdf.setDrawColor(...hexToRgb(hex));
}

function setPdfText(pdf: PdfDocument, hex: string) {
  pdf.setTextColor(...hexToRgb(hex));
}

function addPdfPageIfNeeded(pdf: PdfDocument, y: number, neededHeight: number) {
  const pageHeight = pdf.internal.pageSize.getHeight();

  if (y + neededHeight <= pageHeight - 12) {
    return y;
  }

  pdf.addPage();
  return 14;
}

function drawPdfSectionTitle(pdf: PdfDocument, title: string, y: number) {
  y = addPdfPageIfNeeded(pdf, y, 18);
  setPdfText(pdf, IBCS.brand);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(12);
  pdf.text(title, 14, y);
  setPdfDraw(pdf, IBCS.accent);
  pdf.setLineWidth(0.8);
  pdf.line(14, y + 3, 196, y + 3);
  return y + 10;
}

function drawReportHeader(pdf: PdfDocument, dashboard: DashboardData, filters: DashboardFilterState) {
  const filterSummary = [
    `Año: ${filters.year}`,
    `Meses: ${filters.months.length ? filters.months.map((month) => MONTHS.find((item) => item.value === month)?.label ?? month).join(', ') : ALL_FILTER}`,
    `Grupos: ${filters.groups.length ? filters.groups.join(', ') : ALL_FILTER}`,
  ].join(' | ');

  setPdfFill(pdf, IBCS.brand);
  pdf.rect(0, 0, 210, 32, 'F');
  setPdfText(pdf, '#ffffff');
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(18);
  pdf.text('Informe ejecutivo de KPIs', 14, 15);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9);
  pdf.text('La Fabiana - Residencia para adultos mayores', 14, 23);
  setPdfText(pdf, '#cfe7a6');
  pdf.text(`Generado: ${formatDateDisplay(dashboard.generatedAt)} | ${filterSummary}`, 14, 29);
}

function drawKpiCards(pdf: PdfDocument, items: CmiKpi[], startY: number) {
  let y = drawPdfSectionTitle(pdf, 'Cuadro de Mando Integral', startY);
  const cardWidth = 88;
  const cardHeight = 34;
  const gap = 6;

  items.forEach((item, index) => {
    y = addPdfPageIfNeeded(pdf, y, cardHeight + 8);
    const x = 14 + (index % 2) * (cardWidth + gap);
    const cardY = y + Math.floor(index / 2) * (cardHeight + gap);
    const delta = item.previousValue === null ? null : item.value - item.previousValue;
    const isFlat = delta !== null && Math.abs(delta) < 0.1;
    const improved = delta === null || isFlat ? null : item.lowerIsBetter ? delta < 0 : delta > 0;
    const statusColor = item.status === 'Óptimo' ? IBCS.positive : item.status === 'Deficiente' ? IBCS.negative : '#F6B323';
    const deltaText = delta === null ? 'Sin histórico' : `${delta >= 0 ? '+' : ''}${formatNumber(delta, item.unit)} ${periodLabel(item.frequency)}`;

    setPdfFill(pdf, '#F8FBF3');
    setPdfDraw(pdf, '#DDEBDD');
    pdf.roundedRect(x, cardY, cardWidth, cardHeight, 3, 3, 'FD');
    setPdfText(pdf, IBCS.brand);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(7);
    pdf.text(item.perspective.toUpperCase(), x + 4, cardY + 6);
    setPdfFill(pdf, statusColor);
    pdf.roundedRect(x + cardWidth - 24, cardY + 3, 20, 6, 3, 3, 'F');
    setPdfText(pdf, '#ffffff');
    pdf.setFontSize(5.5);
    pdf.text(item.status, x + cardWidth - 22, cardY + 7.2);
    setPdfText(pdf, '#173F3A');
    pdf.setFontSize(7);
    pdf.text(pdf.splitTextToSize(item.indicator, cardWidth - 8), x + 4, cardY + 14);
    setPdfText(pdf, IBCS.brand);
    pdf.setFontSize(16);
    pdf.text(formatNumber(item.value, item.unit), x + 4, cardY + 27);
    setPdfText(pdf, improved === false ? '#9F3D3D' : improved === true ? '#18764F' : '#607872');
    pdf.setFontSize(6.5);
    pdf.text(deltaText, x + 38, cardY + 27);
  });

  return y + Math.ceil(items.length / 2) * (cardHeight + gap) + 4;
}

function trendValue(row: TrendPoint, key: keyof TrendPoint) {
  return Number(row[key]);
}

function drawLineReportChart(
  pdf: PdfDocument,
  title: string,
  rows: TrendPoint[],
  series: Array<{ key: keyof TrendPoint; label: string; color: string }>,
  startY: number,
  suffix = '',
) {
  let y = drawPdfSectionTitle(pdf, title, startY);
  const x = 18;
  const chartWidth = 174;
  const chartHeight = 48;
  const values = rows.flatMap((row) => series.map((item) => trendValue(row, item.key))).filter(Number.isFinite);
  const min = values.length ? Math.min(...values) : 0;
  const max = values.length ? Math.max(...values) : 1;
  const range = max - min || 1;

  y = addPdfPageIfNeeded(pdf, y, chartHeight + 24);
  setPdfDraw(pdf, '#DDEBDD');
  pdf.rect(x, y, chartWidth, chartHeight);
  [0.25, 0.5, 0.75].forEach((line) => {
    pdf.line(x, y + chartHeight * line, x + chartWidth, y + chartHeight * line);
  });

  series.forEach((item) => {
    setPdfDraw(pdf, item.color);
    pdf.setLineWidth(0.9);
    rows.forEach((row, index) => {
      if (index === 0) return;
      const previous = rows[index - 1];
      const px = x + ((index - 1) / Math.max(rows.length - 1, 1)) * chartWidth;
      const py = y + chartHeight - ((trendValue(previous, item.key) - min) / range) * chartHeight;
      const cx = x + (index / Math.max(rows.length - 1, 1)) * chartWidth;
      const cy = y + chartHeight - ((trendValue(row, item.key) - min) / range) * chartHeight;
      pdf.line(px, py, cx, cy);
    });
  });

  setPdfText(pdf, '#607872');
  pdf.setFontSize(6.5);
  pdf.text(`${formatNumber(min, suffix)} - ${formatNumber(max, suffix)}`, x, y + chartHeight + 6);
  if (rows.length) {
    pdf.text(`${formatDateDisplay(rows[0].semana)} / ${formatDateDisplay(rows[rows.length - 1].semana)}`, x + 100, y + chartHeight + 6);
  }

  series.forEach((item, index) => {
    setPdfFill(pdf, item.color);
    pdf.rect(x + index * 56, y + chartHeight + 11, 4, 4, 'F');
    setPdfText(pdf, '#173F3A');
    pdf.text(item.label, x + 6 + index * 56, y + chartHeight + 14.5);
  });

  return y + chartHeight + 22;
}

function drawHorizontalBars(pdf: PdfDocument, title: string, data: LabelValue[], startY: number, color: string, suffix = '') {
  let y = drawPdfSectionTitle(pdf, title, startY);
  const max = Math.max(...data.map((item) => item.value), 1);

  data.forEach((item) => {
    y = addPdfPageIfNeeded(pdf, y, 10);
    setPdfText(pdf, '#173F3A');
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(7.5);
    pdf.text(item.label, 16, y + 4);
    setPdfFill(pdf, '#F1F6EC');
    pdf.rect(58, y, 102, 6, 'F');
    setPdfFill(pdf, color);
    pdf.rect(58, y, (item.value / max) * 102, 6, 'F');
    setPdfText(pdf, '#607872');
    pdf.setFont('helvetica', 'normal');
    pdf.text(formatNumber(item.value, suffix), 164, y + 4.5);
    y += 9;
  });

  return y + 3;
}

function drawDependencyBars(pdf: PdfDocument, dashboard: DashboardData, startY: number) {
  return drawHorizontalBars(
    pdf,
    'Perfil de dependencia',
    dashboard.distribution.map((item) => ({ label: `Grupo ${item.grupo}`, value: item.porcentaje })),
    startY,
    IBCS.highlight,
    '%',
  );
}

function drawActivities(pdf: PdfDocument, dashboard: DashboardData, startY: number) {
  let y = drawPdfSectionTitle(pdf, 'Actividades recientes', startY);

  dashboard.activities.slice(0, 8).forEach((activity) => {
    y = addPdfPageIfNeeded(pdf, y, 13);
    setPdfFill(pdf, '#F8FBF3');
    setPdfDraw(pdf, '#DDEBDD');
    pdf.roundedRect(14, y, 182, 10, 2, 2, 'FD');
    setPdfText(pdf, '#173F3A');
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(7.5);
    pdf.text(activity.nombre, 18, y + 4);
    setPdfText(pdf, '#607872');
    pdf.setFont('helvetica', 'normal');
    pdf.text(`${formatDateDisplay(activity.fecha)} | ${activity.realizada ? 'Realizada' : 'Suspendida'} | ${activity.participacion_pct}%`, 18, y + 8);
    y += 12;
  });

  return y + 3;
}

function generateDashboardReportPdf(pdf: PdfDocument, dashboard: DashboardData, filters: DashboardFilterState) {
  drawReportHeader(pdf, dashboard, filters);
  let y = 42;
  y = drawKpiCards(pdf, buildCmiKpis(dashboard), y);
  y = drawLineReportChart(pdf, 'Evolución semanal', dashboard.trend, [
    { key: 'completitud_registros_pct', label: 'Registros', color: IBCS.actual },
    { key: 'participacion_actividades_pct', label: 'Participación', color: IBCS.accent },
    { key: 'cobertura_familiar_pct', label: 'Cobertura', color: IBCS.highlight },
  ], y, '%');
  y = drawLineReportChart(pdf, 'Respuesta a alertas', dashboard.trend, [
    { key: 'tiempo_respuesta_alertas_min', label: 'Minutos', color: IBCS.highlight },
  ], y, ' min');
  y = drawDependencyBars(pdf, dashboard, y);
  y = drawHorizontalBars(pdf, 'Resultado de admisiones', dashboard.admissionFunnel, y, IBCS.accent);
  y = drawHorizontalBars(pdf, 'Cobertura por obra social', dashboard.payerMix, y, IBCS.actual);
  drawActivities(pdf, dashboard, y);
}

function columnTooltip(column: DatasetColumn) {
  const base = `${column.label}: campo ${column.type}`;

  if (column.generated) {
    return `${base}. Se genera automaticamente en la base y no se edita manualmente.`;
  }

  if (column.options?.length) {
    return `${base}. Valores sugeridos: ${column.options.join(', ')}.`;
  }

  if (column.type === 'json') {
    return `${base}. Debe cargarse como JSON valido.`;
  }

  return base;
}

function valueForInput(column: DatasetColumn, value: unknown) {
  if (column.type === 'json') {
    return JSON.stringify(value ?? defaultJsonValue(column.key), null, 2);
  }

  if (column.type === 'date') {
    return String(value ?? '').slice(0, 10);
  }

  return value ?? '';
}

function defaultJsonValue(key: string) {
  if (key === 'medicacion_administrada') {
    return [];
  }

  if (key === 'signos_vitales') {
    return {
      presion_sistolica: { valor: 120, estado: 'normal' },
      temperatura: { valor: 36.6, estado: 'normal' },
      saturacion: { valor: 96, estado: 'normal' },
    };
  }

  if (key === 'estados_animo') {
    return {
      'Muy participativo': 0,
      Participativo: 0,
      Apático: 0,
      'No participó': 0,
    };
  }

  return {};
}

function defaultForm(config: DatasetConfig) {
  return Object.fromEntries(
    config.columns
      .filter((column) => !column.generated)
      .map((column) => {
        if (column.key === config.idKey && column.type === 'text') {
          return [column.key, `${config.name.slice(0, 3).toUpperCase()}${Date.now().toString().slice(-6)}`];
        }

        if (column.type === 'boolean') return [column.key, false];
        if (column.type === 'number') return [column.key, 0];
        if (column.type === 'json') return [column.key, JSON.stringify(defaultJsonValue(column.key), null, 2)];
        if (column.type === 'date') return [column.key, new Date().toISOString().slice(0, 10)];
        return [column.key, ''];
      }),
  );
}

function normalizePayload(config: DatasetConfig, form: Record<string, unknown>, editingId: string | null) {
  const payload: DatasetRow = {};

  for (const column of config.columns) {
    if (column.generated || (editingId && column.key === config.idKey)) {
      continue;
    }

    const value = form[column.key];

    if (column.type === 'number') {
      payload[column.key] = value === '' || value === null ? null : Number(value);
    } else if (column.type === 'boolean') {
      payload[column.key] = Boolean(value);
    } else if (column.type === 'json') {
      payload[column.key] = typeof value === 'string' ? JSON.parse(value) : value;
    } else {
      payload[column.key] = value === '' ? null : value;
    }
  }

  return payload;
}

type DatasetLoadResult = {
  rows: DatasetRow[];
  source: 'api' | 'seed';
};

async function fetchDatasetRows(datasetName: string): Promise<DatasetLoadResult> {
  try {
    const data = await apiRequest<DatasetResponse>(`/api/datasets/${datasetName}`);

    if (!data || !Array.isArray(data.rows)) {
      throw new Error(`La API de ${datasetName} no devolvio una lista de datos valida.`);
    }

    return { rows: data.rows, source: 'api' };
  } catch (error) {
    const fallbackRows = await getSeedRows(datasetName);

    if (fallbackRows.length) {
      return { rows: fallbackRows, source: 'seed' };
    }

    throw error;
  }
}

async function getSeedRows(datasetName: string): Promise<DatasetRow[]> {
  if (datasetName === 'residentes') {
    const residentesSeed = (await import('../Datos para el dashboard/residentes.json')).default;
    return residentesSeed as DatasetRow[];
  }

  if (datasetName === 'registros_clinicos') {
    const registrosClinicosSeed = (await import('../Datos para el dashboard/registros_clinicos_preview.json')).default;
    return (registrosClinicosSeed as DatasetRow[]).map((row, index) => ({
      id: String(index + 1),
      ...row,
    }));
  }

  if (datasetName === 'admisiones') {
    const admisionesSeed = (await import('../Datos para el dashboard/admisiones.json')).default;
    return admisionesSeed as DatasetRow[];
  }

  if (datasetName === 'actividades_bienestar') {
    const actividadesSeed = (await import('../Datos para el dashboard/actividades_bienestar.json')).default;
    return actividadesSeed as DatasetRow[];
  }

  if (datasetName === 'reportes_familiares') {
    const comunicacionSeed = (await import('../Datos para el dashboard/comunicacion_familiar.json')).default;
    return (comunicacionSeed as { reportes_diarios: DatasetRow[] }).reportes_diarios;
  }

  if (datasetName === 'reuniones_familiares') {
    const comunicacionSeed = (await import('../Datos para el dashboard/comunicacion_familiar.json')).default;
    return (comunicacionSeed as { reuniones_mensuales: DatasetRow[] }).reuniones_mensuales;
  }

  if (datasetName === 'indicadores_operativos') {
    const kpisSeed = (await import('../Datos para el dashboard/kpis.json')).default;
    const kpis = kpisSeed as {
      objetivo_1_integracion_tecnologica: Record<string, { valor: number }>;
      objetivo_3_seguridad_clinica: Record<string, { valor: number }>;
      comunicacion_familiar: Record<string, { valor: number }>;
    };

    return [
      {
        clave: 'tiempo_respuesta_alertas_min',
        valor: kpis.objetivo_1_integracion_tecnologica.tiempo_respuesta_alertas_min.valor,
        descripcion: 'Tiempo promedio de respuesta ante alertas clinicas urgentes',
      },
      {
        clave: 'satisfaccion_usuario_interno_pct',
        valor: kpis.objetivo_1_integracion_tecnologica.satisfaccion_usuario_interno_pct.valor,
        descripcion: 'Satisfaccion del equipo interno con Nexup',
      },
      {
        clave: 'discrepancias_facturacion_pct',
        valor: kpis.objetivo_1_integracion_tecnologica.discrepancias_facturacion_pct.valor,
        descripcion: 'Facturas con discrepancias Nexup-Aconpy',
      },
      {
        clave: 'satisfaccion_familiares_pct',
        valor: kpis.comunicacion_familiar.satisfaccion_familiares_pct.valor,
        descripcion: 'Encuestas familiares positivas sobre trazabilidad y claridad de informacion',
      },
      {
        clave: 'incidentes_medicacion',
        valor: kpis.objetivo_3_seguridad_clinica.incidentes_medicacion.valor,
        descripcion: 'Incidentes de medicacion registrados',
      },
    ];
  }

  return [];
}

function App() {
  const [activeTab, setActiveTab] = useState<'dashboard' | 'datos'>('dashboard');
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [dashboardFilters, setDashboardFilters] = useState<DashboardFilterState>(DEFAULT_DASHBOARD_FILTERS);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [exportingPdf, setExportingPdf] = useState(false);

  const loadDashboard = async (filters = dashboardFilters) => {
    setLoading(true);
    setError(null);

    try {
      setDashboard(await apiRequest<DashboardData>(buildDashboardPath(filters)));
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'No se pudo cargar el dashboard.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;

    apiRequest<DashboardData>(buildDashboardPath(DEFAULT_DASHBOARD_FILTERS))
      .then((data) => {
        if (!cancelled) {
          setDashboard(data);
        }
      })
      .catch((requestError: unknown) => {
        if (!cancelled) {
          setError(requestError instanceof Error ? requestError.message : 'No se pudo cargar el dashboard.');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const updateDashboardFilters = async (nextFilters: DashboardFilterState) => {
    setDashboardFilters(nextFilters);
    await loadDashboard(nextFilters);
  };

  const exportDashboardPdf = async () => {
    if (exportingPdf) {
      return;
    }

    if (!dashboard) {
      setError('No hay datos del dashboard para generar el PDF.');
      return;
    }

    setExportingPdf(true);

    try {
      const { jsPDF } = await import('jspdf');
      const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

      generateDashboardReportPdf(pdf, dashboard, dashboardFilters);
      pdf.save(`dashboard-la-fabiana-${new Date().toISOString().slice(0, 10)}.pdf`);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'No se pudo generar el PDF.');
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand-lockup">
          <img className="brand-logo" src={laFabianaLogo} alt="Logo de La Fabiana" />
          <div>
            <p className="eyebrow">La Fabiana</p>
            <h1>Dashboard ejecutivo</h1>
          </div>
        </div>

        <nav className="tabs" aria-label="Secciones">
          <button className={activeTab === 'dashboard' ? 'active' : ''} onClick={() => setActiveTab('dashboard')}>
            Dashboard
          </button>
          <button className={activeTab === 'datos' ? 'active' : ''} onClick={() => setActiveTab('datos')}>
            Datos
          </button>
        </nav>
      </header>

      {error ? (
        <section className="empty-state">
          <h2>No se pudo conectar con Neon</h2>
          <p>{error}</p>
          <p>Configurá `DATABASE_URL` o `POSTGRES_URL` en `.env` y ejecutá `npm run db:setup`.</p>
          <button onClick={() => void loadDashboard()}>Reintentar</button>
        </section>
      ) : activeTab === 'dashboard' ? (
        <DashboardView
          dashboard={dashboard}
          filters={dashboardFilters}
          loading={loading}
          onFiltersChange={updateDashboardFilters}
          exportingPdf={exportingPdf}
          onExportPdf={exportDashboardPdf}
        />
      ) : (
        <DataManager onChanged={loadDashboard} />
      )}

      <footer className="team-footer">
        <img src={pinguinosLogo} alt="Logo de Los Pingüinos del Nordeste" />
        <div>
          <span>Trabajo Final Integrador</span>
          <strong>Los Pingüinos del Nordeste</strong>
        </div>
      </footer>
    </main>
  );
}

function DashboardView({
  dashboard,
  filters,
  loading,
  onFiltersChange,
  exportingPdf,
  onExportPdf,
}: {
  dashboard: DashboardData | null;
  filters: DashboardFilterState;
  loading: boolean;
  onFiltersChange: (filters: DashboardFilterState) => Promise<void>;
  exportingPdf: boolean;
  onExportPdf: () => void;
}) {
  if (!dashboard) {
    return <DashboardSkeleton />;
  }

  const yearOptions = [ALL_FILTER, '2025', '2026'];
  const monthOptions = [ALL_FILTER, ...MONTHS.map((month) => month.label)];
  const selectedMonthLabels = filters.months
    .map((value) => MONTHS.find((month) => month.value === value)?.label)
    .filter((value): value is string => Boolean(value));
  const groupOptions = [ALL_FILTER, 'A', 'B', 'C', 'D'];
  const cmiKpis = buildCmiKpis(dashboard);

  return (
    <section className={`powerbi-dashboard ${loading ? 'is-updating' : ''}`} aria-busy={loading}>
      {loading ? <div className="updating-pill">Actualizando tablero...</div> : null}
      <div className="powerbi-main">
        <section className="powerbi-titlebar" title="Resumen ejecutivo del tablero y porcentaje de KPIs actualmente en estado óptimo.">
          <div>
            <span>Residencia para adultos mayores</span>
            <h2>Tablero ejecutivo de KPIs</h2>
          </div>
          <button className="print-button" disabled={exportingPdf} onClick={onExportPdf} type="button">
            {exportingPdf ? 'Generando PDF...' : 'Exportar PDF'}
          </button>
        </section>

        <section className="powerbi-filters" aria-label="Filtros visuales">
          <FilterGroup
            title="Año"
            options={yearOptions}
            selected={[filters.year]}
            tooltip="Filtra todo el tablero por año."
            allowMultiple={false}
            onChange={(value) => {
              void onFiltersChange({ ...filters, year: value[0] ?? ALL_FILTER });
            }}
          />
          <FilterGroup
            title="Mes"
            options={monthOptions}
            selected={selectedMonthLabels.length ? selectedMonthLabels : [ALL_FILTER]}
            tooltip="Filtra todo el tablero por uno o varios meses."
            allowMultiple
            onChange={(values) => {
              void onFiltersChange({
                ...filters,
                months: values
                  .map((label) => MONTHS.find((month) => month.label === label)?.value)
                  .filter((value): value is string => Boolean(value)),
              });
            }}
          />
          <FilterGroup
            title="Grupo"
            options={groupOptions}
            selected={filters.groups.length ? filters.groups : [ALL_FILTER]}
            tooltip="Filtra todo el tablero por uno o varios grupos de residentes."
            allowMultiple
            onChange={(values) => {
              void onFiltersChange({ ...filters, groups: values.filter((value) => value !== ALL_FILTER) });
            }}
          />
        </section>

        <CmiSection items={cmiKpis} />

        <DashboardDropdowns dashboard={dashboard} />
      </div>
    </section>
  );
}

function CmiSection({ items }: { items: CmiKpi[] }) {
  return (
    <section className="cmi-section" aria-label="KPIs del Cuadro de Mando Integral">
      <header>
        <div>
          <span>Cuadro de Mando Integral</span>
          <h2>KPIs estratégicos</h2>
        </div>
      </header>
      <div className="cmi-grid">
        {items.map((item) => {
          const delta = item.previousValue === null ? null : item.value - item.previousValue;
          const isFlat = delta !== null && Math.abs(delta) < 0.1;
          const improved = delta === null || isFlat ? null : item.lowerIsBetter ? delta < 0 : delta > 0;
          const trendClassName = improved === true ? 'improved' : improved === false ? 'worse' : isFlat ? 'stable' : 'neutral';
          const trendArrow = delta === null ? '·' : isFlat ? '→' : delta > 0 ? '↑' : '↓';
          const comparisonLabel = periodLabel(item.frequency);

          return (
            <article className="cmi-card" key={item.indicator} title={`${item.formula}. Responsable: ${item.responsible}.`}>
              <div className="cmi-card__top">
                <span>{item.perspective}</span>
                <strong className={`status-pill ${statusClass(item.status)}`}>{item.status}</strong>
              </div>
              <h3>{item.indicator}</h3>
              <strong className="cmi-value">{formatNumber(item.value, item.unit)}</strong>
              <div className={`trend-badge ${trendClassName}`} title={`Comparación ${item.frequency.toLowerCase()} contra período anterior.`}>
                <strong>{trendArrow}</strong>
                <span>{delta === null ? 'Sin histórico' : `${delta >= 0 ? '+' : ''}${formatNumber(delta, item.unit)}`}</span>
                <small>{comparisonLabel}</small>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

function DashboardDropdowns({ dashboard }: { dashboard: DashboardData }) {
  const weeklyTrend = withLinearTrend(
    withLinearTrend(
      withLinearTrend(dashboard.trend, 'completitud_registros_pct', 'tendencia_completitud_registros_pct'),
      'participacion_actividades_pct',
      'tendencia_participacion_actividades_pct',
    ),
    'cobertura_familiar_pct',
    'tendencia_cobertura_familiar_pct',
  );
  const alertTrend = withLinearTrend(dashboard.trend, 'tiempo_respuesta_alertas_min', 'tendencia_tiempo_respuesta_alertas_min');

  return (
    <section className="dashboard-dropdowns" aria-label="Gráficos desplegables">
      <div className="chart-grid dropdown-chart-grid">
        <ChartDropdown title="Evolución semanal" tooltip="Tendencia de completitud de registros, participación y cobertura familiar.">
          {dashboard.trend.length ? (
            <ResponsiveContainer width="100%" height={220}>
              <LineChart data={weeklyTrend} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis axisLine={false} dataKey="semana" height={18} interval="preserveStartEnd" tickLine={false} tickFormatter={formatDateDisplay} />
                <YAxis axisLine={false} tickLine={false} width={30} />
                <Tooltip content={<CleanChartTooltip />} />
                <Line type="monotone" dataKey="completitud_registros_pct" name="Registros %" stroke={IBCS.actual} strokeWidth={3} dot={false} />
                <Line type="linear" dataKey="tendencia_completitud_registros_pct" name="Tendencia registros %" stroke={IBCS.actual} strokeDasharray="6 6" strokeWidth={2.2} dot={false} />
                <Line type="monotone" dataKey="participacion_actividades_pct" name="Participación %" stroke={IBCS.accent} strokeWidth={3} dot={false} />
                <Line type="linear" dataKey="tendencia_participacion_actividades_pct" name="Tendencia participación %" stroke={IBCS.accent} strokeDasharray="6 6" strokeWidth={2.2} dot={false} />
                <Line type="monotone" dataKey="cobertura_familiar_pct" name="Cobertura %" stroke={IBCS.highlight} strokeWidth={3} dot={false} />
                <Line type="linear" dataKey="tendencia_cobertura_familiar_pct" name="Tendencia cobertura %" stroke={IBCS.highlight} strokeDasharray="6 6" strokeWidth={2.2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <p className="empty-inline">Sin datos para los filtros seleccionados.</p>
          )}
        </ChartDropdown>

        <ChartDropdown title="Respuesta a alertas" tooltip="Evolución del tiempo promedio de respuesta ante alertas urgentes.">
          {dashboard.trend.length ? (
            <ResponsiveContainer width="100%" height={220}>
              <AreaChart data={alertTrend} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
                <defs>
                  <linearGradient id="alertGradient" x1="0" x2="0" y1="0" y2="1">
                    <stop offset="5%" stopColor={IBCS.highlight} stopOpacity={0.62} />
                    <stop offset="95%" stopColor={IBCS.highlight} stopOpacity={0.04} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis axisLine={false} dataKey="semana" height={18} interval="preserveStartEnd" tickLine={false} tickFormatter={formatDateDisplay} />
                <YAxis axisLine={false} tickLine={false} width={30} />
                <Tooltip content={<CleanChartTooltip />} />
                <Area dataKey="tiempo_respuesta_alertas_min" name="Minutos" stroke={IBCS.highlight} strokeWidth={3} fill="url(#alertGradient)" />
                <Line type="linear" dataKey="tendencia_tiempo_respuesta_alertas_min" name="Tendencia minutos" stroke={IBCS.actual} strokeDasharray="6 6" strokeWidth={2.6} dot={false} />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <p className="empty-inline">Sin datos para los filtros seleccionados.</p>
          )}
        </ChartDropdown>

        <ChartDropdown title="Perfil de dependencia" tooltip="Distribución de residentes por grupo de dependencia.">
          <ResponsiveContainer width="100%" height={204}>
            <PieChart>
              <Pie
                data={dashboard.distribution}
                dataKey="cantidad"
                nameKey="grupo"
                innerRadius={36}
                outerRadius={94}
                paddingAngle={3}
                label={DependencyPieLabel}
                labelLine={false}
              >
                {dashboard.distribution.map((entry, index) => (
                  <Cell key={entry.grupo} fill={COLORS[index % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip formatter={(value, name) => [`${value} residentes`, `Grupo ${name}`]} />
            </PieChart>
          </ResponsiveContainer>
        </ChartDropdown>

        <ChartDropdown title="Resultado de admisiones" tooltip="Cantidad de consultas por resultado del proceso de admisión.">
          <ResponsiveContainer width="100%" height={196}>
            <BarChart data={dashboard.admissionFunnel} layout="vertical" margin={{ top: 4, right: 8, bottom: 4, left: 8 }}>
              <CartesianGrid strokeDasharray="3 3" horizontal={false} />
              <XAxis hide type="number" allowDecimals={false} />
              <YAxis axisLine={false} type="category" dataKey="label" tickLine={false} width={98} />
              <Tooltip />
              <Bar dataKey="value" fill={IBCS.accent} radius={[0, 10, 10, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartDropdown>
      </div>

      <div className="bottom-grid dropdown-bottom-grid">
        <ChartDropdown title="Cobertura por obra social" tooltip="Cantidad de residentes por obra social o cobertura declarada.">
          <ResponsiveContainer width="100%" height={196}>
            <BarChart data={dashboard.payerMix} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis axisLine={false} dataKey="label" tickLine={false} />
              <YAxis axisLine={false} allowDecimals={false} tickLine={false} width={30} />
              <Tooltip />
              <Bar dataKey="value" fill={IBCS.actual} radius={[10, 10, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartDropdown>

        <ChartDropdown title="Actividades recientes" tooltip="Últimas actividades registradas y su nivel de participación.">
          <div className="activity-list">
            {dashboard.activities.length ? dashboard.activities.map((activity) => (
              <div key={activity.id} title={`${activity.participantes} de ${activity.residentes_habilitados} residentes habilitados participaron.`}>
                <strong>{activity.nombre}</strong>
                <span>{formatDateDisplay(activity.fecha)} · {activity.realizada ? 'Realizada' : 'Suspendida'}</span>
                <progress max={100} value={activity.participacion_pct} />
                <small>{activity.participantes}/{activity.residentes_habilitados} participantes · {activity.participacion_pct}%</small>
              </div>
            )) : <p className="empty-inline">Sin actividades para los filtros seleccionados.</p>}
          </div>
        </ChartDropdown>
      </div>
    </section>
  );
}

function ChartDropdown({
  title,
  tooltip,
  children,
}: {
  title: string;
  tooltip: string;
  children: React.ReactNode;
}) {
  const [isOpen, setIsOpen] = useState(true);

  return (
    <details className="chart-dropdown" open={isOpen} onToggle={(event) => setIsOpen(event.currentTarget.open)}>
      <summary title={tooltip}>
        <span>{title}</span>
        <InfoHint text={tooltip} />
        <FontAwesomeChevronDown />
      </summary>
      <div className="chart-dropdown__content">
        {children}
      </div>
    </details>
  );
}

function FontAwesomeChevronDown() {
  return (
    <svg className="dropdown-chevron" aria-hidden="true" viewBox="0 0 512 512">
      <path d="M233.4 406.6c12.5 12.5 32.8 12.5 45.3 0l192-192c12.5-12.5 12.5-32.8 0-45.3s-32.8-12.5-45.3 0L256 338.7 86.6 169.4c-12.5-12.5-32.8-12.5-45.3 0s-12.5 32.8 0 45.3l192 192z" />
    </svg>
  );
}

function DashboardSkeleton() {
  return (
    <section className="powerbi-dashboard skeleton-dashboard" aria-busy="true" aria-label="Cargando tablero">
      <div className="powerbi-main">
        <section className="powerbi-titlebar skeleton-block skeleton-title" />
        <section className="powerbi-filters">
          <div className="filter-group skeleton-block" />
          <div className="filter-group skeleton-block" />
          <div className="filter-group skeleton-block" />
        </section>
        <section className="cmi-section">
          <div className="cmi-grid">
          {Array.from({ length: 4 }).map((_, index) => (
            <article className="cmi-card skeleton-card" key={index} />
          ))}
          </div>
        </section>
      </div>
    </section>
  );
}

function FilterGroup({
  title,
  options,
  selected,
  tooltip,
  allowMultiple,
  onChange,
}: {
  title: string;
  options: string[];
  selected: string[];
  tooltip: string;
  allowMultiple?: boolean;
  onChange: (value: string[]) => void;
}) {
  const activeValues = selected.length ? selected : [ALL_FILTER];

  return (
    <section className="filter-group" title={tooltip}>
      <h3>
        {title}
        <InfoHint text={tooltip} />
      </h3>
      <div className="filter-options">
        {options.map((option) => (
          <button
            aria-pressed={activeValues.includes(option)}
            className={activeValues.includes(option) ? 'active' : ''}
            key={option}
            onClick={() => {
              if (!allowMultiple || option === ALL_FILTER) {
                onChange([option]);
                return;
              }

              const withoutAll = activeValues.filter((value) => value !== ALL_FILTER);
              const next = withoutAll.includes(option)
                ? withoutAll.filter((value) => value !== option)
                : [...withoutAll, option];
              onChange(next.length ? next : [ALL_FILTER]);
            }}
            title={`${title}: ${option}`}
            type="button"
          >
            {option}
          </button>
        ))}
      </div>
    </section>
  );
}

function InfoHint({ text }: { text: string }) {
  return (
    <span aria-label={text} className="info-hint" title={text}>
      ?
    </span>
  );
}

function DataManager({ onChanged }: { onChanged: () => Promise<void> }) {
  const [selectedName, setSelectedName] = useState(datasetConfigs[0].name);
  const config = useMemo(
    () => datasetConfigs.find((dataset) => dataset.name === selectedName) ?? datasetConfigs[0],
    [selectedName],
  );
  const [rows, setRows] = useState<DatasetRow[]>([]);
  const [form, setForm] = useState<Record<string, unknown>>(() => defaultForm(config));
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [dataSource, setDataSource] = useState<'api' | 'seed'>('api');

  const loadRows = async () => {
    setLoading(true);
    setMessage(null);

    try {
      const result = await fetchDatasetRows(config.name);
      setRows(result.rows);
      setDataSource(result.source);
    } catch (requestError) {
      setMessage(requestError instanceof Error ? requestError.message : 'No se pudo cargar el dataset.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;

    fetchDatasetRows(config.name)
      .then((result) => {
        if (!cancelled) {
          setRows(result.rows);
          setDataSource(result.source);
        }
      })
      .catch((requestError: unknown) => {
        if (!cancelled) {
          setMessage(requestError instanceof Error ? requestError.message : 'No se pudo cargar el dataset.');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [config.name]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setMessage(null);

    try {
      const payload = normalizePayload(config, form, editingId);
      const path = editingId ? `/api/datasets/${config.name}/${encodeURIComponent(editingId)}` : `/api/datasets/${config.name}`;
      await apiRequest(path, {
        method: editingId ? 'PUT' : 'POST',
        body: JSON.stringify(payload),
      });
      setMessage(editingId ? 'Registro actualizado.' : 'Registro creado.');
      setEditingId(null);
      setForm(defaultForm(config));
      await loadRows();
      await onChanged();
    } catch (requestError) {
      setMessage(requestError instanceof Error ? requestError.message : 'No se pudo guardar.');
    }
  };

  const editRow = (row: DatasetRow) => {
    setEditingId(String(row[config.idKey]));
    setForm(
      Object.fromEntries(
        config.columns
          .filter((column) => !column.generated)
          .map((column) => [column.key, valueForInput(column, row[column.key])]),
      ),
    );
  };

  const deleteRow = async (row: DatasetRow) => {
    const id = String(row[config.idKey]);

    if (!window.confirm(`Eliminar ${config.label} ${id}?`)) {
      return;
    }

    try {
      await apiRequest(`/api/datasets/${config.name}/${encodeURIComponent(id)}`, { method: 'DELETE' });
      setMessage('Registro eliminado.');
      await loadRows();
      await onChanged();
    } catch (requestError) {
      setMessage(requestError instanceof Error ? requestError.message : 'No se pudo eliminar.');
    }
  };

  return (
    <section className="data-layout">
      <aside className="dataset-menu">
        <p className="eyebrow">Datos editables</p>
        {datasetConfigs.map((dataset) => (
          <button
            className={dataset.name === config.name ? 'active' : ''}
            key={dataset.name}
            onClick={() => {
              setLoading(true);
              setMessage(null);
              setEditingId(null);
              setForm(defaultForm(dataset));
              setSelectedName(dataset.name);
            }}
          >
            <strong>{dataset.label}</strong>
            <span>{dataset.description}</span>
          </button>
        ))}
      </aside>

      <section className="data-panel">
        <header className="data-header">
          <div>
            <h2>{config.label}</h2>
            <p>{config.description}</p>
          </div>
          {dataSource === 'seed' ? <span className="source-pill">Respaldo local</span> : null}
          <button
            className="ghost-button"
            onClick={() => {
              setEditingId(null);
              setForm(defaultForm(config));
            }}
          >
            Nuevo registro
          </button>
        </header>

        {message ? <p className="form-message">{message}</p> : null}

        <form className="editor-form" onSubmit={submit}>
          {config.columns.filter((column) => !column.generated).map((column) => {
            const tooltip = columnTooltip(column);

            return (
            <label className={column.type === 'json' || column.key === 'observaciones' ? 'wide' : ''} key={column.key} title={tooltip}>
              <span>
                {column.label}
                <InfoHint text={tooltip} />
              </span>
              <Field
                column={column}
                value={form[column.key]}
                onChange={(value) => setForm((current) => ({ ...current, [column.key]: value }))}
                disabled={Boolean(editingId && column.key === config.idKey)}
              />
            </label>
            );
          })}
          <div className="form-actions">
            <button type="submit">{editingId ? 'Guardar cambios' : 'Crear registro'}</button>
            {editingId ? <button type="button" className="ghost-button" onClick={() => { setEditingId(null); setForm(defaultForm(config)); }}>Cancelar</button> : null}
          </div>
        </form>

        <div className="table-wrap">
          {loading ? (
            <p>Cargando datos...</p>
          ) : (
            <table>
              <thead>
                <tr>
                  {config.columns.slice(0, 7).map((column) => (
                    <th key={column.key} title={columnTooltip(column)}>
                      {column.label}
                    </th>
                  ))}
                  <th title="Editar o eliminar el registro seleccionado.">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, 120).map((row) => (
                  <tr key={String(row[config.idKey])}>
                    {config.columns.slice(0, 7).map((column) => (
                      <td key={column.key} title={`${columnTooltip(column)} Valor: ${formatCell(row[column.key])}`}>
                        {formatCell(row[column.key])}
                      </td>
                    ))}
                    <td className="row-actions">
                      <button onClick={() => editRow(row)} title="Cargar este registro en el formulario para modificarlo.">Editar</button>
                      <button onClick={() => deleteRow(row)} title="Eliminar este registro de la base de datos.">Eliminar</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </section>
  );
}

function Field({
  column,
  value,
  onChange,
  disabled,
}: {
  column: DatasetColumn;
  value: unknown;
  onChange: (value: unknown) => void;
  disabled?: boolean;
}) {
  if (column.options) {
    return (
      <select value={String(value ?? '')} onChange={(event) => onChange(event.target.value)} disabled={disabled}>
        <option value="">Sin valor</option>
        {column.options.map((option) => <option key={option} value={option}>{option}</option>)}
      </select>
    );
  }

  if (column.type === 'boolean') {
    return (
      <input
        checked={Boolean(value)}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        type="checkbox"
      />
    );
  }

  if (column.type === 'json') {
    return <textarea value={String(value ?? '')} onChange={(event) => onChange(event.target.value)} rows={6} disabled={disabled} />;
  }

  return (
    <input
      disabled={disabled}
      type={column.type === 'number' ? 'number' : column.type}
      value={String(value ?? '')}
      onChange={(event) => onChange(event.target.value)}
      step={column.type === 'number' ? '0.1' : undefined}
    />
  );
}

function formatCell(value: unknown) {
  if (typeof value === 'boolean') {
    return value ? 'Sí' : 'No';
  }

  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)) {
    return formatDateDisplay(value);
  }

  if (value && typeof value === 'object') {
    return JSON.stringify(value);
  }

  return String(value ?? '').slice(0, 80);
}

export default App;
