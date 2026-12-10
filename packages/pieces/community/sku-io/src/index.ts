import { createCustomApiCallAction } from '@activepieces/pieces-common';
import { createPiece, PieceCategory } from '@activepieces/pieces-framework';
import { adjustInventory } from './lib/actions/adjust-inventory';
import { createPurchaseOrder } from './lib/actions/create-purchase-order';
import { createSalesOrder } from './lib/actions/create-sales-order';
import { findProduct } from './lib/actions/find-product';
import { getSalesOrder } from './lib/actions/get-sales-order';
import { skuIoAuth } from './lib/common/auth';
import { apiBaseUrl } from './lib/common/client';
import { newSalesOrder } from './lib/triggers/new-sales-order';

export { skuIoAuth };

export const skuIo = createPiece({
  displayName: 'SKU.io',
  description:
    'Inventory and order management for multichannel sellers: products, stock across warehouses, sales orders from every channel, and purchasing.',
  auth: skuIoAuth,
  minimumSupportedRelease: '0.36.1',
  logoUrl: 'https://cdn.activepieces.com/pieces/sku-io.png',
  categories: [PieceCategory.COMMERCE],
  authors: ['kmizzi'],
  actions: [
    findProduct,
    adjustInventory,
    createSalesOrder,
    createPurchaseOrder,
    getSalesOrder,
    createCustomApiCallAction({
      auth: skuIoAuth,
      baseUrl: (auth) => (auth ? apiBaseUrl(auth.props.tenant) : ''),
      authMapping: async (auth) => ({
        Authorization: `Bearer ${auth.props.token}`,
        Accept: 'application/json',
      }),
    }),
  ],
  triggers: [newSalesOrder],
});
