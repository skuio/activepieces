# pieces-sku-io

[SKU.io](https://www.sku.io) is inventory and order management for multichannel sellers: products,
stock across warehouses, sales orders from every channel, and purchasing.

This piece connects to a SKU.io account with a Personal Access Token.

## Connect

1. Note your account prefix: everything before `.sku.io` in the URL you sign in at
   (`acme` for `https://acme.sku.io`, `beta.acme` for `https://beta.acme.sku.io`).
2. In SKU.io open **Settings → Developer → Personal Access Tokens**
   (`https://<prefix>.sku.io/v2/settings/developer/personal-access-tokens`) and create a token with
   the scopes you need:
   - Find Product: `products:read`
   - Adjust Inventory: `inventory:write`, `warehouses:read`
   - Create Sales Order: `orders:write`, `settings:read`, `warehouses:read`
   - Create Purchase Order: `purchase-orders:write`, `suppliers:read`, `warehouses:read`, `settings:read`
   - Get Sales Order and the New Sales Order trigger: `orders:read`
3. Paste the prefix and the token into the connection.

## Actions and triggers

| Name | API call |
| --- | --- |
| Find Product | `GET /api/products/by-sku`, `/barcode-lookup`, `/search`, `/{id}` |
| Adjust Inventory | `POST /api/inventory-adjustments` |
| Create Sales Order | `POST /api/sales-orders` |
| Create Purchase Order | `POST /api/purchase-orders` (created, not sent to the supplier) |
| Get Sales Order | `GET /api/sales-orders/{id}` |
| Custom API Call | any `/api` route the token's scopes allow |
| New Sales Order (trigger, polling) | `GET /api/sales-orders/list?sort=-created_at` |

API reference: the SKU.io agent skills at https://github.com/skuio/sku-skills.

## Building

Run `turbo run build --filter=@activepieces/piece-sku-io` to build the library.
