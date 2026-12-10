import { HttpMethod } from '@activepieces/pieces-common';
import { createAction, Property } from '@activepieces/pieces-framework';
import { skuIoAuth } from '../common/auth';
import { SkuApiError, skuApiCall } from '../common/client';

type Product = Record<string, unknown> & { id: number; sku: string; name: string };

export const findProduct = createAction({
  auth: skuIoAuth,
  name: 'find_product',
  displayName: 'Find Product',
  description: 'Find a product by SKU, barcode, product id or a text search.',
  audience: 'both',
  aiMetadata: {
    description:
      'Looks up products in the SKU.io catalog. Use "SKU" for an exact SKU, "Barcode" for a UPC/EAN/GTIN, "Product ID" when you hold the numeric id, and "Search" for a partial name or SKU (at least 2 characters; returns up to Limit candidates, best first, which you must disambiguate rather than take the first). Returns found, count and products; found is false when nothing matches. Read-only and idempotent. Use the returned id as product_id in Adjust Inventory, Create Sales Order and Create Purchase Order.',
    idempotent: true,
  },
  props: {
    lookup_by: Property.StaticDropdown({
      displayName: 'Look Up By',
      required: true,
      defaultValue: 'sku',
      options: {
        options: [
          { label: 'SKU (exact)', value: 'sku' },
          { label: 'Barcode (UPC/EAN/GTIN)', value: 'barcode' },
          { label: 'Product ID', value: 'id' },
          { label: 'Search name or SKU', value: 'search' },
        ],
      },
    }),
    value: Property.ShortText({
      displayName: 'Value',
      description: 'The SKU, barcode, product id or search text.',
      required: true,
    }),
    limit: Property.Number({
      displayName: 'Limit',
      description: 'Search only: how many matches to return (1-50).',
      required: false,
      defaultValue: 10,
    }),
  },
  async run({ auth, propsValue }) {
    const value = propsValue.value.trim();
    const creds = auth.props;
    if (propsValue.lookup_by === 'search') {
      if (value.length < 2) {
        throw new Error('Search text must be at least 2 characters.');
      }
      const limit = Math.min(Math.max(Number(propsValue.limit ?? 10), 1), 50);
      const res = await skuApiCall<{ data: Product[] }>({
        auth: creds,
        method: HttpMethod.GET,
        path: '/products/search',
        // The parameter is q. Any other name is ignored and returns unfiltered products.
        query: { q: value, limit: String(limit) },
      });
      return { found: res.data.length > 0, count: res.data.length, products: res.data };
    }

    const requests: Record<string, { path: string; query: Record<string, string> }> = {
      sku: { path: '/products/by-sku', query: { sku: value } },
      barcode: { path: '/products/barcode-lookup', query: { code: value } },
      id: { path: `/products/${encodeURIComponent(value)}`, query: {} },
    };
    const request = requests[propsValue.lookup_by];
    if (!request) {
      throw new Error(`Unknown lookup: ${propsValue.lookup_by}`);
    }
    try {
      const res = await skuApiCall<{ data: Product | Product[] | null }>({
        auth: creds,
        method: HttpMethod.GET,
        path: request.path,
        query: request.query,
      });
      const products = res.data == null ? [] : Array.isArray(res.data) ? res.data : [res.data];
      return { found: products.length > 0, count: products.length, products };
    } catch (e) {
      if (e instanceof SkuApiError && e.status === 404) {
        return { found: false, count: 0, products: [] };
      }
      throw e;
    }
  },
});
