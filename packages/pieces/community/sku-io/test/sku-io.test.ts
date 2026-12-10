import { httpClient, HttpError } from '@activepieces/pieces-common';
import { afterEach, describe, expect, test, vi } from 'vitest';
import {
  apiBaseUrl,
  describeSkuError,
  isValidTenant,
  normalizeTenant,
  SkuApiError,
} from '../src/lib/common/client';
import { toApiLines } from '../src/lib/common/props';
import { polling } from '../src/lib/triggers/new-sales-order';

const auth = { type: 'CUSTOM_AUTH', props: { tenant: 'acme', token: '1|secret' } } as never;

afterEach(() => vi.restoreAllMocks());

describe('account prefix', () => {
  test('keeps every label and strips what people paste around it', () => {
    expect(normalizeTenant('acme')).toBe('acme');
    expect(normalizeTenant('beta.acme')).toBe('beta.acme');
    expect(normalizeTenant(' https://Beta.Acme.sku.io/v2/orders ')).toBe('beta.acme');
    expect(apiBaseUrl('beta.acme.sku.io')).toBe('https://beta.acme.sku.io/api');
  });

  test('rejects anything that is not a host prefix', () => {
    expect(isValidTenant('')).toBe(false);
    expect(isValidTenant('not a tenant')).toBe(false);
    expect(isValidTenant('evil.com/x?')).toBe(true); // path is stripped: "evil.com" stays under .sku.io
    expect(apiBaseUrl('evil.com/x')).toBe('https://evil.com.sku.io/api');
    expect(() => apiBaseUrl('a b')).toThrow();
  });
});

describe('order lines', () => {
  test('prefers product_id over sku and applies the warehouse', () => {
    expect(
      toApiLines(
        [
          { product_id: 7, sku: 'IGNORED', description: 'A', quantity: '2', amount: '3.5' },
          { sku: ' B-1 ', description: 'B', quantity: 1, amount: 9 },
          { description: 'Freight', quantity: 1, amount: 20 },
        ],
        4
      )
    ).toEqual([
      { product_id: 7, description: 'A', quantity: 2, amount: 3.5, warehouse_id: 4 },
      { sku: 'B-1', description: 'B', quantity: 1, amount: 9, warehouse_id: 4 },
      { description: 'Freight', quantity: 1, amount: 20, warehouse_id: 4 },
    ]);
  });

  test('requires a description', () => {
    expect(() => toApiLines([{ sku: 'X', quantity: 1, amount: 1 }])).toThrow('Line 1');
  });
});

describe('errors', () => {
  test('names the status, the message, field errors and a missing scope', () => {
    const err = new HttpError({ a: 1 }, {
      status: 422,
      responseBody: {
        message: 'The given data was invalid.',
        errors: { 'sales_order_lines.0.quantity': [{ message: 'The quantity must be at least 0.' }] },
        required_scope: 'orders:write',
      },
    });
    const out = describeSkuError(err);
    expect(out).toBeInstanceOf(SkuApiError);
    expect((out as SkuApiError).status).toBe(422);
    expect(out.message).toContain('SKU.io returned 422: The given data was invalid.');
    expect(out.message).toContain('sales_order_lines.0.quantity: The quantity must be at least 0.');
    expect(out.message).toContain('orders:write');
  });
});

describe('New Sales Order polling', () => {
  const order = (id: number, iso: string) => ({ id, sales_order_number: `SO-${id}`, created_at: iso });

  test('reads newest first and stops paging once it passes the last poll', async () => {
    const send = vi.spyOn(httpClient, 'sendRequest').mockImplementation(async (req) => {
      const page = Number((req.queryParams as Record<string, string>)['page']);
      expect((req.queryParams as Record<string, string>)['sort']).toBe('-created_at');
      expect(req.url).toBe('https://acme.sku.io/api/sales-orders/list');
      const pages: Record<number, unknown> = {
        1: { data: [order(9, '2026-12-10T10:00:00Z'), order(8, '2026-12-10T09:00:00Z')], next_page_url: 'p2' },
        2: { data: [order(7, '2026-12-10T08:00:00Z'), order(6, '2026-12-09T08:00:00Z')], next_page_url: 'p3' },
        3: { data: [order(5, '2026-12-08T08:00:00Z')], next_page_url: null },
      };
      return { status: 200, headers: {}, body: pages[page] } as never;
    });
    const items = await polling.items({
      auth,
      propsValue: {},
      lastFetchEpochMS: Date.parse('2026-12-09T12:00:00Z'),
    } as never);
    expect(send).toHaveBeenCalledTimes(2);
    expect(items.map((i) => (i.data as { id: number }).id)).toEqual([9, 8, 7, 6]);
    expect(items[0].epochMilliSeconds).toBe(Date.parse('2026-12-10T10:00:00Z'));
    expect((items[0].data as { url: string }).url).toBe('https://acme.sku.io/v2/orders/sales-orders/9');
  });

  test('the first poll after enabling reads one page only', async () => {
    const send = vi.spyOn(httpClient, 'sendRequest').mockResolvedValue({
      status: 200,
      headers: {},
      body: { data: [order(2, '2026-12-10T10:00:00Z')], next_page_url: 'p2' },
    } as never);
    await polling.items({ auth, propsValue: {}, lastFetchEpochMS: 0 } as never);
    expect(send).toHaveBeenCalledTimes(1);
  });
});
