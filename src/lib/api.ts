export class ApiError extends Error {
  status: number;
  data: Record<string, unknown>;

  constructor(message: string, status: number, data: Record<string, unknown> = {}) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

function fallbackMessageForStatus(status: number): string {
  if (status === 400) return 'Requête invalide. Vérifiez les champs saisis.';
  if (status === 401) return 'Authentification requise ou identifiants incorrects.';
  if (status === 403) return 'Compte non vérifié ou accès refusé.';
  if (status === 404) return 'Ressource introuvable.';
  if (status >= 500) return 'Erreur serveur temporaire. Veuillez réessayer.';
  return 'Une erreur est survenue.';
}

export async function apiFetch<T>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    token?: string | null;
    signal?: AbortSignal;
  } = {}
): Promise<T> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.token) {
    headers['Authorization'] = `Bearer ${options.token}`;
  }

  const response = await fetch(path, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    signal: options.signal,
  });

  const rawText = await response.text();
  let data: Record<string, unknown> = {};

  if (rawText) {
    try {
      const parsed = JSON.parse(rawText);
      if (parsed && typeof parsed === 'object') {
        data = parsed as Record<string, unknown>;
      }
    } catch {
      const trimmed = rawText.trim();
      const looksLikeHtml = trimmed.startsWith('<') || /<\/?[a-z][\s\S]*>/i.test(trimmed);
      data = {
        error: looksLikeHtml ? fallbackMessageForStatus(response.status) : trimmed,
      };
    }
  }

  if (!response.ok) {
    const errorMessage =
      typeof data.error === 'string' && data.error.trim()
        ? data.error
        : fallbackMessageForStatus(response.status);
    throw new ApiError(errorMessage, response.status, data);
  }

  return data as T;
}
