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
import type { DashboardData, DatasetColumn, DatasetConfig, DatasetResponse, DatasetRow, KpiCard } from './types';
import laFabianaLogo from '../la-fabiana-logo.png';
import pinguinosLogo from '../pinguinos-del-nordeste.png';

const COLORS = ['#99C259', '#155A55', '#950346', '#E1B84E', '#6BAF92'];
const ALL_FILTER = 'Todos';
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

function formatNumber(value: number, unit = '') {
  return `${new Intl.NumberFormat('es-AR', { maximumFractionDigits: 1 }).format(value)}${unit}`;
}

function statusClass(status: KpiCard['status']) {
  return status.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function trendIcon(card: KpiCard) {
  if (card.changeDirection === 'up') return '↑';
  if (card.changeDirection === 'down') return '↓';
  if (card.changeDirection === 'flat') return '→';
  return '·';
}

function trendClass(card: KpiCard) {
  if (card.isImprovement === true) return 'improved';
  if (card.isImprovement === false) return 'worse';
  if (card.changeDirection === 'flat') return 'stable';
  return 'neutral';
}

function uniqueSorted(values: string[]) {
  return [...new Set(values.filter(Boolean))].sort();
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
    const registrosClinicosSeed = (await import('../Datos para el dashboard/registros_clinicos.json')).default;
    return (registrosClinicosSeed as DatasetRow[]).slice(0, 120).map((row, index) => ({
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
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const loadDashboard = async () => {
    setLoading(true);
    setError(null);

    try {
      setDashboard(await apiRequest<DashboardData>('/api/dashboard'));
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'No se pudo cargar el dashboard.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;

    apiRequest<DashboardData>('/api/dashboard')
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
          <button onClick={loadDashboard}>Reintentar</button>
        </section>
      ) : activeTab === 'dashboard' ? (
        <DashboardView dashboard={dashboard} loading={loading} />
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

function DashboardView({ dashboard, loading }: { dashboard: DashboardData | null; loading: boolean }) {
  const [selectedYear, setSelectedYear] = useState(ALL_FILTER);
  const [selectedMonth, setSelectedMonth] = useState(ALL_FILTER);
  const [selectedGroup, setSelectedGroup] = useState(ALL_FILTER);

  if (loading || !dashboard) {
    return <section className="empty-state">Cargando indicadores...</section>;
  }

  const yearOptions = [ALL_FILTER, ...uniqueSorted(dashboard.trend.map((point) => point.semana.slice(0, 4)))];
  const monthOptions = [
    ALL_FILTER,
    ...MONTHS.filter((month) =>
      dashboard.trend.some((point) =>
        (selectedYear === ALL_FILTER || point.semana.startsWith(selectedYear)) && point.semana.slice(5, 7) === month.value,
      ),
    ).map((month) => month.label),
  ];
  const selectedMonthValue = MONTHS.find((month) => month.label === selectedMonth)?.value;
  const filteredTrend = dashboard.trend.filter((point) => {
    const matchesYear = selectedYear === ALL_FILTER || point.semana.startsWith(selectedYear);
    const matchesMonth = selectedMonth === ALL_FILTER || point.semana.slice(5, 7) === selectedMonthValue;
    return matchesYear && matchesMonth;
  });
  const filteredDistribution =
    selectedGroup === ALL_FILTER
      ? dashboard.distribution
      : dashboard.distribution.filter((item) => item.grupo === selectedGroup);
  const filteredActivities = dashboard.activities.filter((activity) => {
    const matchesYear = selectedYear === ALL_FILTER || activity.fecha.startsWith(selectedYear);
    const matchesMonth = selectedMonth === ALL_FILTER || activity.fecha.slice(5, 7) === selectedMonthValue;
    return matchesYear && matchesMonth;
  });
  const groupOptions = [ALL_FILTER, ...dashboard.distribution.map((item) => item.grupo)];
  const priorityCards = dashboard.cards
    .filter((card) => card.status !== 'Óptimo' || card.isImprovement === false)
    .slice(0, 3);
  const optimalCount = dashboard.cards.filter((card) => card.status === 'Óptimo').length;
  const healthScore = Math.round((optimalCount / dashboard.cards.length) * 100);
  const filterSummary = `Filtros activos: año ${selectedYear}, mes ${selectedMonth}, grupo ${selectedGroup}.`;

  return (
    <section className="powerbi-dashboard">
      <div className="powerbi-main">
        <section className="powerbi-titlebar" title="Resumen ejecutivo del tablero y porcentaje de KPIs actualmente en estado óptimo.">
          <div>
            <span>Residencia para adultos mayores</span>
            <h2>Tablero ejecutivo de KPIs</h2>
          </div>
          <div className="titlebar-meta">
            <strong>{healthScore}% saludable</strong>
            <small>{new Date(dashboard.generatedAt).toLocaleDateString('es-AR')}</small>
          </div>
        </section>

        <section className="powerbi-filters" aria-label="Filtros visuales">
          <FilterGroup
            title="Año"
            options={yearOptions}
            checked={selectedYear}
            tooltip="Filtra la evolución semanal y las actividades por año."
            onChange={(value) => {
              setSelectedYear(value);
              setSelectedMonth(ALL_FILTER);
            }}
          />
          <FilterGroup
            title="Mes"
            options={monthOptions}
            checked={monthOptions.includes(selectedMonth) ? selectedMonth : ALL_FILTER}
            tooltip="Filtra la evolución semanal y actividades por mes dentro del año elegido."
            onChange={setSelectedMonth}
          />
          <FilterGroup
            title="Grupo"
            options={groupOptions}
            checked={selectedGroup}
            tooltip="Filtra el perfil de dependencia por grupo de residentes."
            onChange={setSelectedGroup}
          />
        </section>

        <section className="executive-strip">
          <SummaryTile label="Residentes" value={dashboard.summary.totalResidentes} detail={`${dashboard.summary.edadPromedio} años prom.`} tooltip="Cantidad total de residentes activos y edad promedio." />
          <SummaryTile label="Alertas" value={dashboard.summary.alertasUrgentes} detail={`${dashboard.summary.derivacionesEme} derivaciones`} tooltip="Novedades clínicas urgentes y derivaciones EME registradas." />
          <SummaryTile label="VGI" value={`${dashboard.summary.completitudVgiPct}%`} detail="Admisiones" tooltip="Porcentaje de admisiones aceptadas con valoración geriátrica integral completa." />
          <SummaryTile label="Satisfacción" value={`${dashboard.summary.satisfaccionUsuarioInternoPct}%`} detail="Equipo interno" tooltip="Satisfacción operativa del equipo interno con el sistema." />
        </section>

        <section className="insight-strip" aria-label="Prioridades ejecutivas" title={filterSummary}>
          <strong>Prioridades</strong>
          {priorityCards.length ? (
            priorityCards.map((card) => (
              <span className={trendClass(card)} key={card.id}>
                {trendIcon(card)} {card.title}
              </span>
            ))
          ) : (
            <span className="improved">Indicadores bajo control</span>
          )}
          <em>Actual: 30 días · Admisiones: 90 días</em>
        </section>

        <section className="kpi-grid">
          {dashboard.cards.slice(0, 7).map((card) => (
            <article className="kpi-card" key={card.id} title={card.description}>
              <div className="kpi-card__head">
                <span>{card.section}</span>
                <strong className={`status-pill ${statusClass(card.status)}`} title={`Estado actual del KPI: ${card.status}`}>
                  {card.status}
                </strong>
              </div>
              <h2>{card.title}</h2>
              <div className="kpi-value">
                {formatNumber(card.value, card.unit)}
              </div>
              <div className={`trend-badge ${trendClass(card)}`} title={`Valor previo: ${card.previousValue ?? 'sin dato'}. ${card.description}`}>
                <strong>{trendIcon(card)}</strong>
                <span>
                  {card.delta !== null ? `${card.delta >= 0 ? '+' : ''}${formatNumber(card.delta, card.unit)}` : 'Sin histórico'}
                </span>
                <small>{card.comparisonLabel}</small>
              </div>
              <p>{card.targetLabel.replace('Meta ', '')}</p>
              <div className="target-line">
                {card.target ? <progress max={Math.max(card.target, card.value)} value={Math.min(card.value, card.target)} /> : null}
              </div>
            </article>
          ))}
        </section>

        <section className="chart-grid">
          <Panel title="Evolución semanal" tooltip="Muestra la tendencia de completitud de registros, participación y comunicación familiar según los filtros de año y mes.">
            {filteredTrend.length ? (
              <ResponsiveContainer width="100%" height={220}>
                <LineChart data={filteredTrend} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis axisLine={false} dataKey="semana" height={18} interval="preserveStartEnd" tickLine={false} tickFormatter={(value) => String(value).slice(5)} />
                  <YAxis axisLine={false} tickLine={false} width={30} />
                  <Tooltip />
                  <Line type="monotone" dataKey="completitud_registros_pct" name="Registros %" stroke="#155A55" strokeWidth={3} dot={false} />
                  <Line type="monotone" dataKey="participacion_actividades_pct" name="Participación %" stroke="#99C259" strokeWidth={3} dot={false} />
                  <Line type="monotone" dataKey="cobertura_familiar_pct" name="Cobertura %" stroke="#950346" strokeWidth={3} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <p className="empty-inline">Sin datos para los filtros seleccionados.</p>
            )}
          </Panel>

          <Panel title="Respuesta a alertas" tooltip="Evolución del tiempo promedio de respuesta ante alertas urgentes; menor valor es mejor.">
            {filteredTrend.length ? (
              <ResponsiveContainer width="100%" height={220}>
                <AreaChart data={filteredTrend} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
                  <defs>
                    <linearGradient id="alertGradient" x1="0" x2="0" y1="0" y2="1">
                      <stop offset="5%" stopColor="#950346" stopOpacity={0.62} />
                      <stop offset="95%" stopColor="#950346" stopOpacity={0.04} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis axisLine={false} dataKey="semana" height={18} interval="preserveStartEnd" tickLine={false} tickFormatter={(value) => String(value).slice(5)} />
                  <YAxis axisLine={false} tickLine={false} width={30} />
                  <Tooltip />
                  <Area dataKey="tiempo_respuesta_alertas_min" name="Minutos" stroke="#950346" strokeWidth={3} fill="url(#alertGradient)" />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <p className="empty-inline">Sin datos para los filtros seleccionados.</p>
            )}
          </Panel>

          <Panel title="Perfil de dependencia" tooltip="Distribución de residentes por grupo de dependencia. El filtro de grupo permite aislar un segmento.">
            <ResponsiveContainer width="100%" height={184}>
              <PieChart>
                <Pie data={filteredDistribution} dataKey="cantidad" nameKey="grupo" innerRadius={58} outerRadius={88} paddingAngle={3}>
                  {filteredDistribution.map((entry, index) => (
                    <Cell key={entry.grupo} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(value, name) => [`${value} residentes`, `Grupo ${name}`]} />
              </PieChart>
            </ResponsiveContainer>
            <div className="legend-list">
              {filteredDistribution.map((item, index) => (
                <span key={item.grupo} title={item.descripcion}>
                  <i style={{ background: COLORS[index % COLORS.length] }} />
                  Grupo {item.grupo}: {item.porcentaje}%
                </span>
              ))}
            </div>
          </Panel>

          <Panel title="Resultado de admisiones" tooltip="Cantidad de consultas por resultado del proceso de admisión.">
            <ResponsiveContainer width="100%" height={196}>
              <BarChart data={dashboard.admissionFunnel} layout="vertical" margin={{ top: 4, right: 8, bottom: 4, left: 8 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                <XAxis hide type="number" allowDecimals={false} />
                <YAxis axisLine={false} type="category" dataKey="label" tickLine={false} width={98} />
                <Tooltip />
                <Bar dataKey="value" fill="#99C259" radius={[0, 10, 10, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </Panel>
        </section>

        <section className="bottom-grid">
          <Panel title="Cobertura por obra social" tooltip="Cantidad de residentes por obra social o cobertura declarada.">
            <ResponsiveContainer width="100%" height={196}>
              <BarChart data={dashboard.payerMix} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis axisLine={false} dataKey="label" tickLine={false} />
                <YAxis axisLine={false} allowDecimals={false} tickLine={false} width={30} />
                <Tooltip />
                <Bar dataKey="value" fill="#155A55" radius={[10, 10, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </Panel>

          <Panel title="Actividades recientes" tooltip="Últimas actividades registradas y su nivel de participación; responde a los filtros de año y mes.">
            <div className="activity-list">
              {filteredActivities.length ? filteredActivities.map((activity) => (
                <div key={activity.id} title={`${activity.participantes} de ${activity.residentes_habilitados} residentes habilitados participaron.`}>
                  <strong>{activity.nombre}</strong>
                  <span>{activity.fecha} · {activity.realizada ? 'Realizada' : 'Suspendida'}</span>
                  <progress max={100} value={activity.participacion_pct} />
                  <small>{activity.participantes}/{activity.residentes_habilitados} participantes · {activity.participacion_pct}%</small>
                </div>
              )) : <p className="empty-inline">Sin actividades para los filtros seleccionados.</p>}
            </div>
          </Panel>
        </section>
      </div>
    </section>
  );
}

function FilterGroup({
  title,
  options,
  checked,
  tooltip,
  onChange,
}: {
  title: string;
  options: string[];
  checked: string;
  tooltip: string;
  onChange: (value: string) => void;
}) {
  return (
    <section className="filter-group" title={tooltip}>
      <h3>
        {title}
        <InfoHint text={tooltip} />
      </h3>
      <div className="filter-options">
        {options.map((option) => (
          <button
            aria-pressed={option === checked}
            className={option === checked ? 'active' : ''}
            key={option}
            onClick={() => onChange(option)}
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

function SummaryTile({
  label,
  value,
  detail,
  tooltip,
}: {
  label: string;
  value: number | string;
  detail: string;
  tooltip: string;
}) {
  return (
    <article className="summary-tile" title={tooltip}>
      <span>
        {label}
        <InfoHint text={tooltip} />
      </span>
      <strong>{value}</strong>
      <small>{detail}</small>
    </article>
  );
}

function Panel({ title, tooltip, children }: { title: string; tooltip: string; children: React.ReactNode }) {
  return (
    <section className="panel" title={tooltip}>
      <header>
        <div>
          <h2>
            {title}
            <InfoHint text={tooltip} />
          </h2>
        </div>
      </header>
      {children}
    </section>
  );
}

function InfoHint({ text }: { text: string }) {
  return (
    <span aria-label={text} className="info-hint" role="img" title={text}>
      i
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

  if (value && typeof value === 'object') {
    return JSON.stringify(value);
  }

  return String(value ?? '').slice(0, 80);
}

export default App;
