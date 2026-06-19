import { useEffect, useState } from 'react';
import './App.css';

type HealthResponse = {
  ok: boolean;
  service: string;
  environment: string;
  timestamp: string;
};

function App() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/health')
      .then((response) => {
        if (!response.ok) {
          throw new Error(`API respondió con HTTP ${response.status}`);
        }

        return response.json() as Promise<HealthResponse>;
      })
      .then(setHealth)
      .catch((requestError: unknown) => {
        setError(requestError instanceof Error ? requestError.message : 'No se pudo consultar la API.');
      });
  }, []);

  return (
    <main className="app-shell">
      <section className="hero">
        <p className="eyebrow">React + Node.ts en Vercel</p>
        <h1>Dashboard listo para serverless deploy</h1>
        <p>
          El frontend corre con Vite y el backend vive en <code>/api</code> como funciones
          serverless de Vercel.
        </p>
      </section>

      <section className="status-card" aria-live="polite">
        <h2>Estado de la API</h2>
        {health ? (
          <dl>
            <div>
              <dt>Servicio</dt>
              <dd>{health.service}</dd>
            </div>
            <div>
              <dt>Entorno</dt>
              <dd>{health.environment}</dd>
            </div>
            <div>
              <dt>Timestamp</dt>
              <dd>{health.timestamp}</dd>
            </div>
          </dl>
        ) : (
          <p>{error ?? 'Consultando /api/health...'}</p>
        )}
      </section>
    </main>
  );
}

export default App;
