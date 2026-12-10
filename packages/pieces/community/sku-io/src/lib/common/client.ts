import { HttpError, HttpMethod, QueryParams, httpClient } from '@activepieces/pieces-common';

export interface SkuCredentials {
  tenant: string;
  token: string;
}

/**
 * Accepts what people paste: "acme", "beta.acme", "acme.sku.io" or "https://acme.sku.io/v2/...".
 * The prefix can have several labels, and *.sku.io is wildcard DNS, so a shortened prefix still
 * resolves and answers 401: keep every label the user gave.
 */
export function normalizeTenant(tenant: string): string {
  return tenant
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '')
    .replace(/\.sku\.io$/, '');
}

const TENANT_PATTERN = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*$/;

export function isValidTenant(tenant: string | undefined): boolean {
  return !!tenant && TENANT_PATTERN.test(normalizeTenant(tenant));
}

export function apiBaseUrl(tenant: string): string {
  if (!isValidTenant(tenant)) {
    throw new Error(`Invalid SKU.io account prefix: "${tenant}"`);
  }
  return `https://${normalizeTenant(tenant)}.sku.io/api`;
}

export function appUrl(tenant: string, path: string): string {
  return `https://${normalizeTenant(tenant)}.sku.io${path}`;
}

export async function skuApiCall<T>(params: {
  auth: SkuCredentials;
  method: HttpMethod;
  path: string;
  body?: unknown;
  query?: QueryParams;
}): Promise<T> {
  try {
    const response = await httpClient.sendRequest<T>({
      method: params.method,
      url: `${apiBaseUrl(params.auth.tenant)}${params.path}`,
      headers: {
        Authorization: `Bearer ${params.auth.token}`,
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: params.body,
      queryParams: params.query,
    });
    return response.body;
  } catch (e) {
    throw describeSkuError(e);
  }
}

export class SkuApiError extends Error {
  constructor(message: string, readonly status: number, readonly body: unknown) {
    super(message);
    this.name = 'SkuApiError';
  }
}

interface SkuErrorBody {
  message?: string;
  required_scope?: string;
  errors?: Record<string, Array<{ message?: string } | string>>;
}

/**
 * Turns a SKU.io error response into one readable message: the status, the API's own message,
 * each field error (line errors use dot paths such as sales_order_lines.0.quantity), and the
 * scope a 403 names. Other errors pass through unchanged.
 */
export function describeSkuError(e: unknown): Error {
  if (e instanceof SkuApiError) {
    return e;
  }
  const status = (e as HttpError).response?.status;
  const body = (e as HttpError).response?.body as SkuErrorBody | undefined;
  if (!status || !body || typeof body !== 'object') {
    return e as Error;
  }
  const parts = [`SKU.io returned ${status}: ${body.message ?? 'request failed'}`];
  for (const [field, errs] of Object.entries(body.errors ?? {})) {
    const msgs = errs.map((x) => (typeof x === 'string' ? x : x.message)).filter(Boolean);
    if (msgs.length && !(msgs.length === 1 && msgs[0] === body.message)) {
      parts.push(`${field}: ${msgs.join('; ')}`);
    }
  }
  if (body.required_scope) {
    parts.push(`The token needs the ${body.required_scope} scope; create a new token with it.`);
  }
  return new SkuApiError(parts.join('\n'), status, body);
}

/** Drops undefined, null and empty-string values so optional props are left out of the request. */
export function compact<T extends Record<string, unknown>>(obj: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(obj).filter(([, v]) => v !== undefined && v !== null && v !== '')
  ) as Partial<T>;
}

export function today(): string {
  return new Date().toISOString().slice(0, 10);
}
