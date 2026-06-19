import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getDashboardData } from './_lib/kpis.js';
import { handleError, handleOptions, sendJson } from './_lib/http.js';

function firstParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function csvParam(value: string | string[] | undefined) {
  const text = firstParam(value);
  return text ? text.split(',').map((item) => item.trim()).filter(Boolean) : [];
}

function groupsParam(value: string | string[] | undefined) {
  const groups = Array.from(new Set(csvParam(value).filter((group) => /^[A-D]$/.test(group)))).sort();
  return groups.length === 4 ? [] : groups;
}

function monthsParam(value: string | string[] | undefined) {
  const months = Array.from(new Set(csvParam(value).filter((month) => /^(0[1-9]|1[0-2])$/.test(month)))).sort();
  return months.length === 12 ? [] : months;
}

export default async function handler(request: VercelRequest, response: VercelResponse) {
  if (handleOptions(request, response)) {
    return;
  }

  if (request.method !== 'GET') {
    sendJson(response, 405, { error: 'Metodo no permitido.' });
    return;
  }

  try {
    const year = firstParam(request.query.year);
    const dashboard = await getDashboardData({
      year: year && /^\d{4}$/.test(year) ? year : undefined,
      months: monthsParam(request.query.months),
      groups: groupsParam(request.query.groups),
    });
    sendJson(response, 200, dashboard);
  } catch (error) {
    handleError(response, error);
  }
}
