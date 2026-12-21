export interface HttpRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  headers?: Record<string, string>;
}

export interface HttpTransport {
  request<T>(path: string, options?: HttpRequestOptions): Promise<T>;
}
