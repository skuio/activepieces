import { HttpMethod } from '@activepieces/pieces-common';
import { createAction, Property } from '@activepieces/pieces-framework';
import { skuIoAuth } from '../common/auth';
import { appUrl, compact, skuApiCall, today } from '../common/client';
import { warehouseDropdown } from '../common/props';

export const adjustInventory = createAction({
  auth: skuIoAuth,
  name: 'adjust_inventory',
  displayName: 'Adjust Inventory',
  description: 'Increase, decrease or set the on-hand quantity of a product at a warehouse.',
  audience: 'both',
  aiMetadata: {
    description:
      'Records an inventory adjustment in SKU.io for one product at one warehouse. Type "increase" adds Quantity, "decrease" removes it, and "set" makes Quantity the new on-hand total (use it for a stock count). An increase for a product with no average cost yet needs Unit Cost. Notes are stored on the audited adjustment. Not idempotent: each call moves stock again (except "set" to the same total), so on an unclear failure check on-hand before retrying. Get product_id from Find Product.',
    idempotent: false,
  },
  props: {
    product_id: Property.Number({
      displayName: 'Product ID',
      description: 'The SKU.io product id. Use Find Product to get it from a SKU or barcode.',
      required: true,
    }),
    warehouse_id: warehouseDropdown(true, 'Where the stock is.'),
    adjustment_type: Property.StaticDropdown({
      displayName: 'Adjustment Type',
      required: true,
      defaultValue: 'set',
      options: {
        options: [
          { label: 'Set on-hand to (stock count)', value: 'set' },
          { label: 'Increase by', value: 'increase' },
          { label: 'Decrease by', value: 'decrease' },
        ],
      },
    }),
    quantity: Property.Number({
      displayName: 'Quantity',
      description: 'For "set", the new on-hand total. Otherwise how many to add or remove. Cannot be 0.',
      required: true,
    }),
    unit_cost: Property.Number({
      displayName: 'Unit Cost',
      description: 'Needed when increasing stock of a product that has no average cost yet.',
      required: false,
    }),
    adjustment_date: Property.ShortText({
      displayName: 'Adjustment Date',
      description: 'YYYY-MM-DD. Defaults to today.',
      required: false,
    }),
    notes: Property.LongText({
      displayName: 'Notes',
      description: 'Why the stock changed, e.g. "Cycle count shelf A2" or "Damaged in transit".',
      required: true,
    }),
  },
  async run({ auth, propsValue }) {
    const res = await skuApiCall<{ data?: { id?: number }; message?: string; warning?: string }>({
      auth: auth.props,
      method: HttpMethod.POST,
      path: '/inventory-adjustments',
      body: compact({
        adjustment_date: propsValue.adjustment_date || today(),
        product_id: propsValue.product_id,
        warehouse_id: propsValue.warehouse_id,
        adjustment_type: propsValue.adjustment_type,
        quantity: propsValue.quantity,
        unit_cost: propsValue.unit_cost,
        notes: propsValue.notes,
      }),
    });
    const id = res.data?.id;
    return {
      ...res,
      // A "set" that equals the current on-hand records nothing and returns no id.
      recorded: id !== undefined,
      url: id !== undefined ? appUrl(auth.props.tenant, `/v2/inventory/inventory-adjustments/${id}`) : null,
    };
  },
});
