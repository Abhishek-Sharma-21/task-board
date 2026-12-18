const DEFAULT_API_BASE_URL = 'https://task-board-732m.onrender.com/api';

function resolveDefaultApiBase(): string {
  const configured = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (configured) {
    return configured.replace(/\/+$/, '');
  }
  return DEFAULT_API_BASE_URL;
}

export const API_BASE_URL = resolveDefaultApiBase();

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

type TokenProvider = {
  getAccessToken: () => string | null;
  refreshSession: () => Promise<string | null>;
  onAuthFailure: () => Promise<void>;
};

let tokenProvider: TokenProvider | null = null;

export function registerTokenProvider(provider: TokenProvider) {
  tokenProvider = provider;
}

async function parseErrorMessage(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as { message?: string | string[]; error?: string };
    if (Array.isArray(body.message)) return body.message.join(', ');
    if (body.message) return body.message;
    if (body.error) return body.error;
  } catch {
    // ignore non-json body
  }
  return `Request failed (${res.status})`;
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  retryOn401 = true,
): Promise<T> {
  const token = tokenProvider?.getAccessToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    // Opts this client into the backend's body-based refresh-token flow:
    // RN's cookie jar does not survive app restarts, so the mobile app
    // persists the rotating refresh token in SecureStore instead.
    'X-Mobile-Client': '1',
    ...(options.headers as Record<string, string> | undefined),
  };

  if (token && !headers.Authorization) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
    credentials: 'include',
  });

  if (res.status === 401 && retryOn401 && tokenProvider && !path.startsWith('/auth/')) {
    const nextToken = await tokenProvider.refreshSession();
    if (nextToken) {
      return request<T>(
        path,
        {
          ...options,
          headers: {
            ...headers,
            Authorization: `Bearer ${nextToken}`,
          },
        },
        false,
      );
    }
    await tokenProvider.onAuthFailure();
  }

  if (!res.ok) {
    throw new ApiError(res.status, await parseErrorMessage(res));
  }

  if (res.status === 204) {
    return undefined as T;
  }

  return (await res.json()) as T;
}

export const apiClient = {
  get: <T>(path: string) => request<T>(path, { method: 'GET' }),
  post: <T>(path: string, body?: unknown) =>
    request<T>(path, {
      method: 'POST',
      body: body !== undefined ? JSON.stringify(body) : undefined,
    }),
  patch: <T>(path: string, body?: unknown) =>
    request<T>(path, {
      method: 'PATCH',
      body: body !== undefined ? JSON.stringify(body) : undefined,
    }),
  put: <T>(path: string, body?: unknown) =>
    request<T>(path, {
      method: 'PUT',
      body: body !== undefined ? JSON.stringify(body) : undefined,
    }),
  delete: <T>(path: string) => request<T>(path, { method: 'DELETE' }),
};
