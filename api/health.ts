import type { VercelRequest, VercelResponse } from '@vercel/node';

export default function handler(_request: VercelRequest, response: VercelResponse) {
  response.status(200).json({
    ok: true,
    service: 'dashboard-api',
    environment: process.env.VERCEL_ENV ?? process.env.NODE_ENV ?? 'local',
    timestamp: new Date().toISOString(),
  });
}
