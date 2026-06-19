export async function apiRequest<T>(path: string, options?: RequestInit) {
  const response = await fetch(path, {
    headers: {
      'Content-Type': 'application/json',
      ...options?.headers,
    },
    ...options,
  });

  const rawBody = await response.text();
  let payload: T | { error?: string } | null = null;

  if (rawBody) {
    try {
      payload = JSON.parse(rawBody) as T | { error?: string };
    } catch {
      payload = { error: rawBody };
    }
  }

  if (!response.ok) {
    const errorMessage =
      payload && typeof payload === 'object' && 'error' in payload ? payload.error : null;
    throw new Error(errorMessage || rawBody || `HTTP ${response.status}`);
  }

  if (payload === null) {
    throw new Error(`Respuesta vacia desde ${path}.`);
  }

  return payload as T;
}
