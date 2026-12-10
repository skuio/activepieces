import { HttpMethod } from '@activepieces/pieces-common';
import { Property } from '@activepieces/pieces-framework';
import { skuIoAuth } from './auth';
import { skuApiCall } from './client';

interface Paginated<T> {
  data: T[];
  next_page_url?: string | null;
}

interface Warehouse {
  id: number;
  name: string;
  code?: string | null;
}

interface Supplier {
  id: number;
  name: string;
}

interface Currency {
  id: number;
  code: string;
  is_default?: boolean;
}

const notConnected = {
  disabled: true,
  placeholder: 'Connect your SKU.io account first',
  options: [],
};

export const warehouseDropdown = (required: boolean, description: string) =>
  Property.Dropdown({
    auth: skuIoAuth,
    displayName: 'Warehouse',
    description,
    required,
    refreshers: [],
    options: async ({ auth }) => {
      if (!auth) return notConnected;
      try {
        const res = await skuApiCall<Paginated<Warehouse>>({
          auth: auth.props,
          method: HttpMethod.GET,
          path: '/v2/warehouses',
          query: { per_page: '100' },
        });
        return {
          disabled: false,
          options: res.data.map((w) => ({
            label: w.code ? `${w.name} (${w.code})` : w.name,
            value: w.id,
          })),
        };
      } catch {
        return {
          disabled: true,
          placeholder: 'Could not load warehouses. Does the token have warehouses:read?',
          options: [],
        };
      }
    },
  });

export const supplierDropdown = Property.Dropdown({
  auth: skuIoAuth,
  displayName: 'Supplier',
  description: 'Type to search suppliers by name.',
  required: true,
  refreshers: [],
  refreshOnSearch: true,
  options: async ({ auth }, { searchValue }) => {
    if (!auth) return notConnected;
    try {
      const res = await skuApiCall<Paginated<Supplier>>({
        auth: auth.props,
        method: HttpMethod.GET,
        path: '/v2/suppliers',
        query: searchValue ? { per_page: '50', search: searchValue } : { per_page: '50' },
      });
      return {
        disabled: false,
        options: res.data.map((s) => ({ label: s.name, value: s.id })),
      };
    } catch {
      return {
        disabled: true,
        placeholder: 'Could not load suppliers. Does the token have suppliers:read?',
        options: [],
      };
    }
  },
});

export const currencyDropdown = Property.Dropdown({
  auth: skuIoAuth,
  displayName: 'Currency',
  description: "One of the account's enabled currencies.",
  required: true,
  refreshers: [],
  options: async ({ auth }) => {
    if (!auth) return notConnected;
    try {
      const res = await skuApiCall<{ data: Currency[] }>({
        auth: auth.props,
        method: HttpMethod.GET,
        path: '/currencies',
      });
      const currencies = [...res.data].sort(
        (a, b) => Number(!!b.is_default) - Number(!!a.is_default)
      );
      return {
        disabled: false,
        options: currencies.map((c) => ({
          label: c.is_default ? `${c.code} (default)` : c.code,
          value: c.code,
        })),
      };
    } catch {
      return {
        disabled: true,
        placeholder: 'Could not load currencies. Does the token have settings:read?',
        options: [],
      };
    }
  },
});

/** Line items shared by sales and purchase orders: a product by SKU or id, quantity and unit price. */
export const orderLinesProperty = (priceLabel: string) =>
  Property.Array({
    displayName: 'Line Items',
    required: true,
    properties: {
      sku: Property.ShortText({
        displayName: 'SKU',
        description: 'The product SKU. Leave empty if you give a Product ID.',
        required: false,
      }),
      product_id: Property.Number({
        displayName: 'Product ID',
        description: 'The SKU.io product id (from Find Product). Takes precedence over SKU.',
        required: false,
      }),
      description: Property.ShortText({
        displayName: 'Description',
        required: true,
      }),
      quantity: Property.Number({
        displayName: 'Quantity',
        required: true,
      }),
      amount: Property.Number({
        displayName: priceLabel,
        description: 'Per unit, not the line total.',
        required: true,
      }),
    },
  });

export interface OrderLineInput {
  sku?: string;
  product_id?: number;
  description: string;
  quantity: number;
  amount: number;
}

export function toApiLines(lines: unknown[], warehouseId?: number) {
  return (lines as OrderLineInput[]).map((line, i) => {
    const productId = line.product_id ? Number(line.product_id) : undefined;
    const sku = line.sku?.trim() || undefined;
    if (!line.description) {
      throw new Error(`Line ${i + 1}: description is required.`);
    }
    return {
      ...(productId ? { product_id: productId } : sku ? { sku } : {}),
      description: line.description,
      quantity: Number(line.quantity),
      amount: Number(line.amount),
      ...(warehouseId ? { warehouse_id: warehouseId } : {}),
    };
  });
}
