import type { VercelRequest, VercelResponse } from '@vercel/node';
import { queryRows } from './db.js';
import { getRouteParam, handleError, handleOptions, sendJson } from './http.js';

type ColumnType = 'text' | 'number' | 'boolean' | 'date' | 'json';

type DatasetColumn = {
  key: string;
  db: string;
  type: ColumnType;
  generated?: boolean;
};

type DatasetConfig = {
  table: string;
  idKey: string;
  orderBy: string;
  limit?: number;
  columns: DatasetColumn[];
};

const datasetConfigs = {
  residentes: {
    table: 'residentes',
    idKey: 'id',
    orderBy: 'id ASC',
    columns: [
      { key: 'id', db: 'id', type: 'text' },
      { key: 'nombre', db: 'nombre', type: 'text' },
      { key: 'edad', db: 'edad', type: 'number' },
      { key: 'grupo', db: 'grupo', type: 'text' },
      { key: 'descripcion_grupo', db: 'descripcion_grupo', type: 'text' },
      { key: 'dias_internado', db: 'dias_internado', type: 'number' },
      { key: 'obra_social', db: 'obra_social', type: 'text' },
      { key: 'apto_salida', db: 'apto_salida', type: 'boolean' },
      { key: 'fecha_ingreso', db: 'fecha_ingreso', type: 'date' },
    ],
  },
  registros_clinicos: {
    table: 'registros_clinicos',
    idKey: 'id',
    orderBy: 'fecha DESC, hora DESC, id DESC',
    limit: 120,
    columns: [
      { key: 'id', db: 'id', type: 'number', generated: true },
      { key: 'residente_id', db: 'residente_id', type: 'text' },
      { key: 'fecha', db: 'fecha', type: 'date' },
      { key: 'hora', db: 'hora', type: 'text' },
      { key: 'turno', db: 'turno', type: 'text' },
      { key: 'profesional', db: 'profesional', type: 'text' },
      { key: 'signos_vitales', db: 'signos_vitales', type: 'json' },
      { key: 'medicacion_administrada', db: 'medicacion_administrada', type: 'json' },
      { key: 'registro_completo', db: 'registro_completo', type: 'boolean' },
      { key: 'novedad_urgente', db: 'novedad_urgente', type: 'boolean' },
      { key: 'derivacion_eme', db: 'derivacion_eme', type: 'boolean' },
      { key: 'estado_animo', db: 'estado_animo', type: 'text' },
      { key: 'observaciones', db: 'observaciones', type: 'text' },
    ],
  },
  admisiones: {
    table: 'admisiones',
    idKey: 'id',
    orderBy: 'fecha_consulta DESC, id DESC',
    columns: [
      { key: 'id', db: 'id', type: 'text' },
      { key: 'fecha_consulta', db: 'fecha_consulta', type: 'date' },
      { key: 'fecha_ingreso', db: 'fecha_ingreso', type: 'date' },
      { key: 'dias_hasta_ingreso', db: 'dias_hasta_ingreso', type: 'number' },
      { key: 'resultado', db: 'resultado', type: 'text' },
      { key: 'grupo_asignado', db: 'grupo_asignado', type: 'text' },
      { key: 'vgi_completa', db: 'vgi_completa', type: 'boolean' },
      { key: 'obra_social', db: 'obra_social', type: 'text' },
    ],
  },
  actividades_bienestar: {
    table: 'actividades_bienestar',
    idKey: 'id',
    orderBy: 'fecha DESC, id DESC',
    columns: [
      { key: 'id', db: 'id', type: 'text' },
      { key: 'nombre', db: 'nombre', type: 'text' },
      { key: 'fecha', db: 'fecha', type: 'date' },
      { key: 'realizada', db: 'realizada', type: 'boolean' },
      { key: 'motivo_suspension', db: 'motivo_suspension', type: 'text' },
      { key: 'residentes_habilitados', db: 'residentes_habilitados', type: 'number' },
      { key: 'participantes', db: 'participantes', type: 'number' },
      { key: 'participacion_pct', db: 'participacion_pct', type: 'number' },
      { key: 'estados_animo', db: 'estados_animo', type: 'json' },
      { key: 'registrado_en_nexup', db: 'registrado_en_nexup', type: 'boolean' },
    ],
  },
  reportes_familiares: {
    table: 'comunicacion_reportes_diarios',
    idKey: 'fecha',
    orderBy: 'fecha DESC',
    columns: [
      { key: 'fecha', db: 'fecha', type: 'date' },
      { key: 'reportes_enviados', db: 'reportes_enviados', type: 'number' },
      { key: 'total_residentes', db: 'total_residentes', type: 'number' },
      { key: 'cobertura_pct', db: 'cobertura_pct', type: 'number' },
      { key: 'visitas_recibidas', db: 'visitas_recibidas', type: 'number' },
      { key: 'visitas_con_firma', db: 'visitas_con_firma', type: 'number' },
    ],
  },
  reuniones_familiares: {
    table: 'comunicacion_reuniones_mensuales',
    idKey: 'fecha',
    orderBy: 'fecha DESC',
    columns: [
      { key: 'fecha', db: 'fecha', type: 'date' },
      { key: 'familias_convocadas', db: 'familias_convocadas', type: 'number' },
      { key: 'familias_presentes', db: 'familias_presentes', type: 'number' },
      { key: 'asistencia_pct', db: 'asistencia_pct', type: 'number' },
    ],
  },
  indicadores_operativos: {
    table: 'indicadores_operativos',
    idKey: 'clave',
    orderBy: 'clave ASC',
    columns: [
      { key: 'clave', db: 'clave', type: 'text' },
      { key: 'valor', db: 'valor', type: 'number' },
      { key: 'descripcion', db: 'descripcion', type: 'text' },
    ],
  },
  reprocesos_informacion: {
    table: 'reprocesos_informacion',
    idKey: 'id',
    orderBy: 'fecha DESC, id DESC',
    columns: [
      { key: 'id', db: 'id', type: 'text' },
      { key: 'fecha', db: 'fecha', type: 'date' },
      { key: 'area', db: 'area', type: 'text' },
      { key: 'actividad', db: 'actividad', type: 'text' },
      { key: 'horas_invertidas', db: 'horas_invertidas', type: 'number' },
      { key: 'costo_hora', db: 'costo_hora', type: 'number' },
      { key: 'es_reproceso', db: 'es_reproceso', type: 'boolean' },
      { key: 'descripcion', db: 'descripcion', type: 'text' },
    ],
  },
} satisfies Record<string, DatasetConfig>;

export type DatasetName = keyof typeof datasetConfigs;

export const datasetNames = Object.keys(datasetConfigs) as DatasetName[];

function getConfig(name: string | undefined): DatasetConfig | null {
  if (!name || !(name in datasetConfigs)) {
    return null;
  }

  return datasetConfigs[name as DatasetName];
}

function selectList(config: DatasetConfig) {
  return config.columns
    .map((column) => {
      if (column.type === 'date') {
        return `${column.db}::text AS "${column.key}"`;
      }

      if (column.generated) {
        return `${column.db}::text AS "${column.key}"`;
      }

      return `${column.db} AS "${column.key}"`;
    })
    .join(', ');
}

function parseBody(request: VercelRequest) {
  if (typeof request.body === 'string') {
    return JSON.parse(request.body) as Record<string, unknown>;
  }

  return (request.body ?? {}) as Record<string, unknown>;
}

function serializeValue(column: DatasetColumn, value: unknown) {
  if (value === '') {
    return null;
  }

  if (column.type === 'json') {
    return typeof value === 'string' ? value : JSON.stringify(value ?? {});
  }

  return value;
}

function editableColumns(config: DatasetConfig, body: Record<string, unknown>, includeId: boolean) {
  return config.columns.filter((column) => {
    if (column.generated) {
      return false;
    }

    if (!includeId && column.key === config.idKey) {
      return false;
    }

    return Object.prototype.hasOwnProperty.call(body, column.key);
  });
}

export async function handleDatasetCollection(request: VercelRequest, response: VercelResponse) {
  if (handleOptions(request, response)) {
    return;
  }

  const name = getRouteParam(request.query.name);
  const config = getConfig(name);

  if (!config) {
    sendJson(response, 404, { error: 'Dataset no encontrado.', datasets: datasetNames });
    return;
  }

  try {
    if (request.method === 'GET') {
      const rows = await queryRows(
        `SELECT ${selectList(config)} FROM ${config.table} ORDER BY ${config.orderBy} LIMIT ${config.limit ?? 600}`,
      );
      sendJson(response, 200, { name, idKey: config.idKey, columns: config.columns, rows });
      return;
    }

    if (request.method === 'POST') {
      const body = parseBody(request);
      const columns = editableColumns(config, body, true);

      if (!columns.length) {
        sendJson(response, 400, { error: 'No hay campos validos para crear.' });
        return;
      }

      const dbColumns = columns.map((column) => column.db).join(', ');
      const placeholders = columns.map((column, index) => {
        const cast = column.type === 'json' ? '::jsonb' : '';
        return `$${index + 1}${cast}`;
      });
      const values = columns.map((column) => serializeValue(column, body[column.key]));
      const rows = await queryRows(
        `INSERT INTO ${config.table} (${dbColumns})
         VALUES (${placeholders.join(', ')})
         RETURNING ${selectList(config)}`,
        values,
      );

      sendJson(response, 201, rows[0]);
      return;
    }

    sendJson(response, 405, { error: 'Metodo no permitido.' });
  } catch (error) {
    handleError(response, error);
  }
}

export async function handleDatasetItem(request: VercelRequest, response: VercelResponse) {
  if (handleOptions(request, response)) {
    return;
  }

  const name = getRouteParam(request.query.name);
  const id = getRouteParam(request.query.id);
  const config = getConfig(name);
  const idColumn = config?.columns.find((column) => column.key === config.idKey);

  if (!config || !idColumn || !id) {
    sendJson(response, 404, { error: 'Registro no encontrado.' });
    return;
  }

  try {
    if (request.method === 'PUT') {
      const body = parseBody(request);
      const columns = editableColumns(config, body, false);

      if (!columns.length) {
        sendJson(response, 400, { error: 'No hay campos validos para actualizar.' });
        return;
      }

      const assignments = columns.map((column, index) => {
        const cast = column.type === 'json' ? '::jsonb' : '';
        return `${column.db} = $${index + 1}${cast}`;
      });
      const values = columns.map((column) => serializeValue(column, body[column.key]));
      values.push(id);

      const rows = await queryRows(
        `UPDATE ${config.table}
         SET ${assignments.join(', ')}
         WHERE ${idColumn.db} = $${values.length}
         RETURNING ${selectList(config)}`,
        values,
      );

      if (!rows[0]) {
        sendJson(response, 404, { error: 'Registro no encontrado.' });
        return;
      }

      sendJson(response, 200, rows[0]);
      return;
    }

    if (request.method === 'DELETE') {
      const rows = await queryRows(
        `DELETE FROM ${config.table}
         WHERE ${idColumn.db} = $1
         RETURNING ${selectList(config)}`,
        [id],
      );

      if (!rows[0]) {
        sendJson(response, 404, { error: 'Registro no encontrado.' });
        return;
      }

      sendJson(response, 200, rows[0]);
      return;
    }

    sendJson(response, 405, { error: 'Metodo no permitido.' });
  } catch (error) {
    handleError(response, error);
  }
}
