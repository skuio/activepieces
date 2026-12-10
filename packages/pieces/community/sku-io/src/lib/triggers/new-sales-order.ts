import {
  DedupeStrategy,
  HttpMethod,
  Polling,
  pollingHelper,
} from '@activepieces/pieces-common';
import {
  AppConnectionValueForAuthProperty,
  createTrigger,
  TriggerStrategy,
} from '@activepieces/pieces-framework';
import { skuIoAuth } from '../common/auth';
import { appUrl, skuApiCall } from '../common/client';

interface SalesOrderRow {
  id: number;
  sales_order_number: string;
  created_at: string;
  [key: string]: unknown;
}

interface SalesOrderPage {
  data: SalesOrderRow[];
  next_page_url: string | null;
}

const PER_PAGE = 50;
const MAX_PAGES = 10;

export const polling: Polling<AppConnectionValueForAuthProperty<typeof skuIoAuth>, Record<string, never>> = {
  strategy: DedupeStrategy.TIMEBASED,
  items: async ({ auth, lastFetchEpochMS }) => {
    const rows: SalesOrderRow[] = [];
    // Newest first; stop paging once a page reaches orders older than the last poll.
    // The first poll after enabling (lastFetchEpochMS = 0) reads one page, which the helper
    // uses only to set the starting point.
    for (let page = 1; page <= MAX_PAGES; page++) {
      const res = await skuApiCall<SalesOrderPage>({
        auth: auth.props,
        method: HttpMethod.GET,
        path: '/sales-orders/list',
        query: { sort: '-created_at', per_page: String(PER_PAGE), page: String(page) },
      });
      rows.push(...res.data);
      const oldest = res.data[res.data.length - 1];
      if (
        !res.next_page_url ||
        !oldest ||
        lastFetchEpochMS === 0 ||
        Date.parse(oldest.created_at) <= lastFetchEpochMS
      ) {
        break;
      }
    }
    return rows.map((order) => ({
      epochMilliSeconds: Date.parse(order.created_at),
      data: { ...order, url: appUrl(auth.props.tenant, `/v2/orders/sales-orders/${order.id}`) },
    }));
  },
};

export const newSalesOrder = createTrigger({
  auth: skuIoAuth,
  name: 'new_sales_order',
  displayName: 'New Sales Order',
  description: 'Triggers when a sales order is created in SKU.io, from any sales channel or by hand.',
  aiMetadata: {
    description:
      'Polls SKU.io for sales orders created since the last check (orders from every connected sales channel, imports and manual entry) and emits one event per order with its summary: id, sales_order_number, order_status, customer, totals, fulfillment and payment status, and a link to the order. Use Get Sales Order for the line items.',
  },
  props: {},
  type: TriggerStrategy.POLLING,
  sampleData: {
    id: 3,
    sales_order_number: 'SO-1003',
    order_status: 'open',
    order_date: '2026-12-08T08:00:00.000000Z',
    created_at: '2026-12-08T11:56:13.000000Z',
    customer_name: 'Jane Doe',
    customer_email: 'jane@example.com',
    currency_code: 'USD',
    total: 129.5,
    total_quantity: 3,
    line_item_count: 2,
    fulfillment_status: 'unfulfilled',
    payment_status: 'paid',
    sales_channel_name: 'Shopify',
    url: 'https://acme.sku.io/v2/orders/sales-orders/3',
  },
  async onEnable(context) {
    await pollingHelper.onEnable(polling, {
      auth: context.auth,
      store: context.store,
      propsValue: context.propsValue,
    });
  },
  async onDisable(context) {
    await pollingHelper.onDisable(polling, {
      auth: context.auth,
      store: context.store,
      propsValue: context.propsValue,
    });
  },
  async test(context) {
    return await pollingHelper.test(polling, context);
  },
  async run(context) {
    return await pollingHelper.poll(polling, context);
  },
});
