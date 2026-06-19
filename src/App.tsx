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
  if (loading || !dashboard) {
    return <section className="empty-state">Cargando indicadores...</section>;
  }

  const priorityCards = dashboard.cards
    .filter((card) => card.status !== 'Óptimo' || card.isImprovement === false)
    .slice(0, 3);
  const optimalCount = dashboard.cards.filter((card) => card.status === 'Óptimo').length;
  const healthScore = Math.round((optimalCount / dashboard.cards.length) * 100);

  return (
    <section className="powerbi-dashboard">
      <div className="powerbi-main">
        <section className="powerbi-titlebar">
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
          <FilterGroup title="Año" options={['2026', '2025']} checked="2026" />
          <FilterGroup title="Mes" options={['ene', 'feb', 'mar', 'abr', 'may', 'jun']} checked="jun" />
          <FilterGroup title="Grupo" options={['A', 'B', 'C', 'D']} checked="Todas" />
        </section>

        <section className="executive-strip">
          <SummaryTile label="Residentes" value={dashboard.summary.totalResidentes} detail={`${dashboard.summary.edadPromedio} años prom.`} />
          <SummaryTile label="Alertas" value={dashboard.summary.alertasUrgentes} detail={`${dashboard.summary.derivacionesEme} derivaciones`} />
          <SummaryTile label="VGI" value={`${dashboard.summary.completitudVgiPct}%`} detail="Admisiones" />
          <SummaryTile label="Satisfacción" value={`${dashboard.summary.satisfaccionUsuarioInternoPct}%`} detail="Equipo interno" />
        </section>

        <section className="insight-strip" aria-label="Prioridades ejecutivas">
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
            <article className="kpi-card" key={card.id}>
              <div className="kpi-card__head">
                <span>{card.section}</span>
                <strong className={`status-pill ${statusClass(card.status)}`}>{card.status}</strong>
              </div>
              <h2>{card.title}</h2>
              <div className="kpi-value">
                {formatNumber(card.value, card.unit)}
              </div>
              <div className={`trend-badge ${trendClass(card)}`}>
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
          <Panel title="Evolución semanal">
            <ResponsiveContainer width="100%" height={220}>
              <LineChart data={dashboard.trend} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis axisLine={false} dataKey="semana" height={18} interval="preserveStartEnd" tickLine={false} tickFormatter={(value) => String(value).slice(5)} />
                <YAxis axisLine={false} tickLine={false} width={30} />
                <Tooltip />
                <Line type="monotone" dataKey="completitud_registros_pct" name="Registros %" stroke="#155A55" strokeWidth={3} dot={false} />
                <Line type="monotone" dataKey="participacion_actividades_pct" name="Participación %" stroke="#99C259" strokeWidth={3} dot={false} />
                <Line type="monotone" dataKey="cobertura_familiar_pct" name="Cobertura %" stroke="#950346" strokeWidth={3} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </Panel>

          <Panel title="Respuesta a alertas">
            <ResponsiveContainer width="100%" height={220}>
              <AreaChart data={dashboard.trend} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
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
          </Panel>

          <Panel title="Perfil de dependencia">
            <ResponsiveContainer width="100%" height={184}>
              <PieChart>
                <Pie data={dashboard.distribution} dataKey="cantidad" nameKey="grupo" innerRadius={58} outerRadius={88} paddingAngle={3}>
                  {dashboard.distribution.map((entry, index) => (
                    <Cell key={entry.grupo} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(value, name) => [`${value} residentes`, `Grupo ${name}`]} />
              </PieChart>
            </ResponsiveContainer>
            <div className="legend-list">
              {dashboard.distribution.map((item, index) => (
                <span key={item.grupo}>
                  <i style={{ background: COLORS[index % COLORS.length] }} />
                  Grupo {item.grupo}: {item.porcentaje}%
                </span>
              ))}
            </div>
          </Panel>

          <Panel title="Resultado de admisiones">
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
          <Panel title="Cobertura por obra social">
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

          <Panel title="Actividades recientes">
            <div className="activity-list">
              {dashboard.activities.map((activity) => (
                <div key={activity.id}>
                  <strong>{activity.nombre}</strong>
                  <span>{activity.fecha} · {activity.realizada ? 'Realizada' : 'Suspendida'}</span>
                  <progress max={100} value={activity.participacion_pct} />
                  <small>{activity.participantes}/{activity.residentes_habilitados} participantes · {activity.participacion_pct}%</small>
                </div>
              ))}
            </div>
          </Panel>
        </section>
      </div>
    </section>
  );
}

function FilterGroup({ title, options, checked }: { title: string; options: string[]; checked: string }) {
  return (
    <section className="filter-group">
      <h3>{title}</h3>
      <div className="filter-options">
        {options.map((option) => (
          <button className={option === checked || checked === 'Todas' ? 'active' : ''} key={option} type="button">
            {option}
          </button>
        ))}
      </div>
    </section>
  );
}

function SummaryTile({ label, value, detail }: { label: string; value: number | string; detail: string }) {
  return (
    <article className="summary-tile">
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{detail}</small>
    </article>
  );
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="panel">
      <header>
        <div>
          <h2>{title}</h2>
        </div>
      </header>
      {children}
    </section>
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
          {config.columns.filter((column) => !column.generated).map((column) => (
            <label className={column.type === 'json' || column.key === 'observaciones' ? 'wide' : ''} key={column.key}>
              <span>{column.label}</span>
              <Field
                column={column}
                value={form[column.key]}
                onChange={(value) => setForm((current) => ({ ...current, [column.key]: value }))}
                disabled={Boolean(editingId && column.key === config.idKey)}
              />
            </label>
          ))}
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
                  {config.columns.slice(0, 7).map((column) => <th key={column.key}>{column.label}</th>)}
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, 120).map((row) => (
                  <tr key={String(row[config.idKey])}>
                    {config.columns.slice(0, 7).map((column) => (
                      <td key={column.key}>{formatCell(row[column.key])}</td>
                    ))}
                    <td className="row-actions">
                      <button onClick={() => editRow(row)}>Editar</button>
                      <button onClick={() => deleteRow(row)}>Eliminar</button>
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
