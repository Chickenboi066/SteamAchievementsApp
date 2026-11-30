export type ApiRequest = {
  method?: string;
  url?: string;
  query: Record<string, string | string[] | undefined>;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
};

export type ApiResponse = {
  status(code: number): ApiResponse;
  setHeader(name: string, value: string): void;
  json(value: unknown): void;
  send(value: string): void;
  end(): void;
  redirect(url: string): void;
};

export function first(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? '' : value ?? '';
}

export function setPublicCors(res: ApiResponse): void {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Cache-Control', 'no-store');
}

export function jsonError(res: ApiResponse, status: number, message: string): void {
  res.status(status).json({ error: message });
}

export function getBackendUrl(req: ApiRequest): string {
  const configured = process.env.BACKEND_URL?.trim();
  if (configured) return configured.replace(/\/$/, '');
  const forwardedProto = first(req.headers['x-forwarded-proto']) || 'https';
  const host = first(req.headers['x-forwarded-host']) || first(req.headers.host);
  if (!host) throw new Error('BACKEND_URL doit être configurée.');
  return `${forwardedProto}://${host}`;
}
