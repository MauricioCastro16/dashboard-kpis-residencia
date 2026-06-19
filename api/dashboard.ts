import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getDashboardData } from './_lib/kpis.js';
import { handleError, handleOptions, sendJson } from './_lib/http.js';

export default async function handler(request: VercelRequest, response: VercelResponse) {
  if (handleOptions(request, response)) {
    return;
  }

  if (request.method !== 'GET') {
    sendJson(response, 405, { error: 'Metodo no permitido.' });
    return;
  }

  try {
    const dashboard = await getDashboardData();
    sendJson(response, 200, dashboard);
  } catch (error) {
    handleError(response, error);
  }
}
