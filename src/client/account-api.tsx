import { useEffect, useState, type ReactNode } from 'react';

export class RequestError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

export async function api<T>(path: string, options: { method?: string; data?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  const response = await fetch('/api/v1' + path, {
    method: options.method,
    headers: options.data === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: options.data === undefined ? undefined : JSON.stringify(options.data),
    signal: options.signal,
  });
  if (!response.ok) {
    const result = await response.json().catch(() => null) as { error?: string } | null;
    throw new RequestError(result?.error ?? 'Permintaan gagal diproses.', response.status);
  }
  return response.status === 204 ? undefined as T : await response.json() as T;
}

export function errorText(error: unknown) {
  return error instanceof RequestError ? error.message : 'Permintaan gagal. Coba lagi.';
}

export function useApi<T>(path: string) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    api<T>(path, { signal: controller.signal }).then(setData).catch((failure) => {
      if (!controller.signal.aborted) setError(errorText(failure));
    });
    return () => controller.abort();
  }, [path]);
  return { data, setData, error };
}

export function Alert({ children }: { children: ReactNode }) {
  return children ? <p className="account-error" role="alert">{children}</p> : null;
}
