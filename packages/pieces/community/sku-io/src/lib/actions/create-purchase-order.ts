import { HttpMethod } from '@activepieces/pieces-common';
import { createAction, Property } from '@activepieces/pieces-framework';
import { skuIoAuth } from '../common/auth';
import { appUrl, compact, skuApiCall, today } from '../common/client';
import {
  currencyDropdown,
  orderLinesProperty,
  supplierDropdown,
  toApiLines,
  warehouseDropdown,
} from '../common/props';

export const createPurchaseOrder = createAction({
  auth: skuIoAuth,
  name: 'create_purchase_order',
  displayName: 'Create Purchase Order',
  description: 'Create a purchase order with a supplier. It is not sent to the supplier.',
  audience: 'both',
  aiMetadata: {
    description:
      'Creates a purchase order in SKU.io for an existing supplier, received into a destination warehouse. Each line needs a description, quantity and unit cost (per unit, never 0 to stand in for an unknown cost) and should name the product by SKU or product_id. Every product must already be linked to the supplier as one of its supplier products; SKU.io rejects an unlinked product with a 422 naming the line. Status "draft" leaves it for review; "open" places it. The order is created only: this action never emails the supplier. Not idempotent: each call creates a new PO, so after a timeout search recent POs before retrying.',
    idempotent: false,
  },
  props: {
    supplier_id: supplierDropdown,
    destination_warehouse_id: warehouseDropdown(true, 'The warehouse that receives the goods.'),
    currency_code: currencyDropdown,
    order_status: Property.StaticDropdown({
      displayName: 'Status',
      required: true,
      defaultValue: 'draft',
      options: {
        options: [
          { label: 'Draft (for review)', value: 'draft' },
          { label: 'Open', value: 'open' },
        ],
      },
    }),
    purchase_order_date: Property.ShortText({
      displayName: 'Order Date',
      description: 'YYYY-MM-DD. Defaults to today.',
      required: false,
    }),
    estimated_delivery_date: Property.ShortText({
      displayName: 'Estimated Delivery Date',
      description: 'YYYY-MM-DD.',
      required: false,
    }),
    supplier_notes: Property.LongText({
      displayName: 'Supplier Notes',
      required: false,
    }),
    lines: orderLinesProperty('Unit Cost'),
  },
  async run({ auth, propsValue }) {
    const lines = toApiLines(propsValue.lines ?? []);
    if (lines.length === 0) {
      throw new Error('A purchase order needs at least one line item.');
    }
    const res = await skuApiCall<{ data: { id: number; po_number?: string; order_status?: string; total?: number } }>({
      auth: auth.props,
      method: HttpMethod.POST,
      path: '/purchase-orders',
      body: compact({
        purchase_order_date: propsValue.purchase_order_date || today(),
        supplier_id: propsValue.supplier_id,
        destination_warehouse_id: propsValue.destination_warehouse_id,
        currency_code: propsValue.currency_code,
        // The API creates an open PO when order_status is omitted; "draft" is the only value it takes.
        order_status: propsValue.order_status === 'draft' ? 'draft' : undefined,
        estimated_delivery_date: propsValue.estimated_delivery_date,
        supplier_notes: propsValue.supplier_notes,
        purchase_order_lines: lines,
      }),
    });
    return {
      ...res.data,
      url: appUrl(auth.props.tenant, `/v2/orders/purchase-orders/${res.data.id}`),
    };
  },
});
