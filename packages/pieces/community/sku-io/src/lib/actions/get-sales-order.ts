import { HttpMethod } from '@activepieces/pieces-common';
import { createAction, Property } from '@activepieces/pieces-framework';
import { skuIoAuth } from '../common/auth';
import { appUrl, skuApiCall } from '../common/client';

export const getSalesOrder = createAction({
  auth: skuIoAuth,
  name: 'get_sales_order',
  displayName: 'Get Sales Order',
  description: 'Get a sales order and its line items by id.',
  audience: 'both',
  aiMetadata: {
    description:
      'Fetches one SKU.io sales order by its numeric id, with its header fields and line items (in item_info). Read-only and idempotent. Use it after the New Sales Order trigger, which returns the order summary from the list, when the flow needs the lines.',
    idempotent: true,
  },
  props: {
    sales_order_id: Property.Number({
      displayName: 'Sales Order ID',
      required: true,
    }),
  },
  async run({ auth, propsValue }) {
    const res = await skuApiCall<{ data: Record<string, unknown> }>({
      auth: auth.props,
      method: HttpMethod.GET,
      path: `/sales-orders/${propsValue.sales_order_id}`,
    });
    return {
      ...res.data,
      url: appUrl(auth.props.tenant, `/v2/orders/sales-orders/${propsValue.sales_order_id}`),
    };
  },
});
