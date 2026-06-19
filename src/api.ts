export async function apiRequest<T>(path: string, options?: RequestInit) {
  const response = await fetch(path, {
    headers: {
      'Content-Type': 'application/json',
      ...options?.headers,
    },
    ...options,
  });

  const payload = await response.json().catch(() => null) as T | { error?: string } | null;

  if (!response.ok) {
    const errorMessage =
      payload && typeof payload === 'object' && 'error' in payload ? payload.error : null;
    throw new Error(errorMessage || `HTTP ${response.status}`);
  }

  if (payload === null) {
    throw new Error(`Respuesta vacia desde ${path}.`);
  }

  return payload as T;
}
