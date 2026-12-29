import type { HttpRequestOptions, HttpTransport } from '../../adapters/http/httpTransport.ts';
import { AppError } from '../../domain/errors.ts';

export class FetchHttpTransport implements HttpTransport {
  private readonly baseUrl: string;

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl.replace(/\/$/, '');
  }

  async request<T>(path: string, options?: HttpRequestOptions): Promise<T> {
    let res: Response;
    try {
      const headers: Record<string, string> = {};
      let serializedBody: string | undefined;
      if (options?.body !== undefined) {
        headers['Content-Type'] = 'application/json';
        serializedBody = JSON.stringify(options.body);
      }

      res = await fetch(`${this.baseUrl}${path}`, {
        method: options?.method ?? 'GET',
        credentials: 'include',
        body: serializedBody,
        headers: {
          ...headers,
          ...(options?.headers ?? {}),
        },
      });
    } catch {
      throw new AppError(0, '서버에 연결할 수 없습니다. 네트워크 상태를 확인해주세요.', path);
    }

    if (!res.ok) {
      let detail = `서버 응답 오류 (HTTP ${res.status})`;
      try {
        const data = await res.json();
        detail = data.detail || data.message || JSON.stringify(data);
      } catch {
        const text = await res.text().catch(() => '');
        const trimmed = text.trim();
        if (trimmed && !trimmed.startsWith('<')) {
          detail = trimmed;
        }
      }
      throw new AppError(res.status, detail, path);
    }

    if (res.status === 204) {
      return undefined as T;
    }

    return res.json() as Promise<T>;
  }
}
