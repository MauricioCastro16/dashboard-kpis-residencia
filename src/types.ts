export type KpiStatus = 'Óptimo' | 'Tolerable' | 'Deficiente' | 'Seguimiento';

export type KpiCard = {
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

export type TrendPoint = {
  semana: string;
  completitud_registros_pct: number;
  participacion_actividades_pct: number;
  cobertura_familiar_pct: number;
  tiempo_respuesta_alertas_min: number;
};

export type LabelValue = {
  label: string;
  value: number;
};

export type DashboardData = {
  generatedAt: string;
  summary: {
    totalResidentes: number;
    edadPromedio: number;
    diasPromedioInternacion: number;
    alertasUrgentes: number;
    derivacionesEme: number;
    completitudVgiPct: number;
    asistenciaReunionesPct: number;
    costoReprocesosInformacionPct: number;
    costoReprocesosInformacionPrevPct: number;
    satisfaccionFamiliaresPct: number;
    satisfaccionFamiliaresPrevPct: number;
    satisfaccionUsuarioInternoPct: number;
    satisfaccionUsuarioInternoPrevPct: number;
    incidentesMedicacion: number;
  };
  cards: KpiCard[];
  trend: TrendPoint[];
  distribution: Array<{
    grupo: string;
    descripcion: string;
    cantidad: number;
    porcentaje: number;
  }>;
  admissionFunnel: LabelValue[];
  payerMix: LabelValue[];
  activities: Array<{
    id: string;
    nombre: string;
    fecha: string;
    realizada: boolean;
    participantes: number;
    residentes_habilitados: number;
    participacion_pct: number;
  }>;
};

export type DatasetColumn = {
  key: string;
  label: string;
  type: 'text' | 'number' | 'boolean' | 'date' | 'json';
  generated?: boolean;
  options?: string[];
};

export type DatasetConfig = {
  name: string;
  label: string;
  description: string;
  idKey: string;
  columns: DatasetColumn[];
};

export type DatasetRow = Record<string, unknown>;

export type DatasetResponse = {
  name: string;
  idKey: string;
  columns: DatasetColumn[];
  rows: DatasetRow[];
};
