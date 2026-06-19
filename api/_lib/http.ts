import type { VercelRequest, VercelResponse } from '@vercel/node';

export function getRouteParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export function sendJson(response: VercelResponse, status: number, body: unknown) {
  response.setHeader('Content-Type', 'application/json');
  const json = JSON.stringify(body, (_key, value) =>
    typeof value === 'bigint' ? value.toString() : value,
  );
  response.statusCode = status;
  response.end(json);
}

export function handleOptions(request: VercelRequest, response: VercelResponse) {
  response.setHeader('Allow', 'GET,POST,PUT,DELETE,OPTIONS');

  if (request.method === 'OPTIONS') {
    response.status(204).end();
    return true;
  }

  return false;
}

export function handleError(response: VercelResponse, error: unknown) {
  const message = error instanceof Error ? error.message : 'Error inesperado.';
  sendJson(response, 500, { error: message });
}
