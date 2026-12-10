import { HttpMethod } from '@activepieces/pieces-common';
import { createAction, Property } from '@activepieces/pieces-framework';
import { skuIoAuth } from '../common/auth';
import { appUrl, compact, skuApiCall, today } from '../common/client';
import { currencyDropdown, orderLinesProperty, toApiLines, warehouseDropdown } from '../common/props';

export const createSalesOrder = createAction({
  auth: skuIoAuth,
  name: 'create_sales_order',
  displayName: 'Create Sales Order',
  description: 'Create a sales order with one or more line items.',
  audience: 'both',
  aiMetadata: {
    description:
      'Creates a sales order in SKU.io. Each line needs a description, quantity and unit price (amount is per unit, not the line total) and should name the product by SKU or product_id. Status "draft" may be created and edited later; "open" and "reserved" need at least one line. Currency must be one of the account\'s enabled currency codes. Setting Warehouse routes every line to it; without it lines take a default warehouse that may hold no stock. Not idempotent: each call creates a new order, so after a timeout check for it by customer PO number before retrying.',
    idempotent: false,
  },
  props: {
    order_status: Property.StaticDropdown({
      displayName: 'Status',
      required: true,
      defaultValue: 'draft',
      options: {
        options: [
          { label: 'Draft', value: 'draft' },
          { label: 'Open', value: 'open' },
          { label: 'Reserved', value: 'reserved' },
        ],
      },
    }),
    order_date: Property.ShortText({
      displayName: 'Order Date',
      description: 'YYYY-MM-DD. Defaults to today.',
      required: false,
    }),
    currency_code: currencyDropdown,
    warehouse_id: warehouseDropdown(false, 'Ship every line from this warehouse.'),
    customer_id: Property.Number({
      displayName: 'Customer ID',
      description: 'An existing SKU.io customer id. Optional.',
      required: false,
    }),
    customer_po_number: Property.ShortText({
      displayName: 'Customer PO Number',
      required: false,
    }),
    ship_by_date: Property.ShortText({
      displayName: 'Ship By Date',
      description: 'YYYY-MM-DD.',
      required: false,
    }),
    memo_for_customer: Property.LongText({
      displayName: 'Memo for Customer',
      required: false,
    }),
    lines: orderLinesProperty('Unit Price'),
  },
  async run({ auth, propsValue }) {
    const lines = toApiLines(propsValue.lines ?? [], propsValue.warehouse_id);
    if (lines.length === 0 && propsValue.order_status !== 'draft') {
      throw new Error('A sales order that is not a draft needs at least one line item.');
    }
    const res = await skuApiCall<{ data: { id: number; sales_order_number?: string; order_status?: string } }>({
      auth: auth.props,
      method: HttpMethod.POST,
      path: '/sales-orders',
      body: compact({
        order_status: propsValue.order_status,
        order_date: propsValue.order_date || today(),
        currency_code: propsValue.currency_code,
        customer_id: propsValue.customer_id,
        customer_po_number: propsValue.customer_po_number,
        ship_by_date: propsValue.ship_by_date,
        memo_for_customer: propsValue.memo_for_customer,
        sales_order_lines: lines,
      }),
    });
    return {
      ...res.data,
      url: appUrl(auth.props.tenant, `/v2/orders/sales-orders/${res.data.id}`),
    };
  },
});
