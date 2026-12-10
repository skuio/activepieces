import { HttpError, HttpMethod, httpClient } from '@activepieces/pieces-common';
import { PieceAuth, Property } from '@activepieces/pieces-framework';
import { apiBaseUrl, isValidTenant, normalizeTenant } from './client';

const description = `
Connect with a SKU.io **Personal Access Token**.

**Account prefix**: everything before \`.sku.io\` in the URL you sign in at. For \`https://acme.sku.io\` enter **acme**; for \`https://beta.acme.sku.io\` enter **beta.acme** (keep every part, dots included).

**Token**:

1. Sign in to SKU.io and open **Settings > Developer > Personal Access Tokens** (\`https://<prefix>.sku.io/v2/settings/developer/personal-access-tokens\`).
2. Click **Create Token** and tick the scopes this connection needs: \`products:read\` to find products, \`inventory:write\` to adjust stock, \`orders:read\` and \`orders:write\` for sales orders, \`purchase-orders:write\` and \`suppliers:read\` for purchase orders, and \`warehouses:read\` and \`settings:read\` for the warehouse and currency lists.
3. Copy the token (it is shown once) and paste it below.
`;

const INVALID_TENANT_ERROR =
  'Invalid account prefix. Enter only the part before .sku.io in the URL you sign in at, for example "acme" for https://acme.sku.io.';

interface SkuMeResponse {
  tenant_id?: string;
  tenant_name?: string;
  token?: { scopes?: string[] } | null;
}

export const skuIoAuth = PieceAuth.CustomAuth({
  displayName: 'Personal Access Token',
  description,
  required: true,
  props: {
    tenant: Property.ShortText({
      displayName: 'Account Prefix',
      description: 'The part before .sku.io in your sign-in URL, e.g. "acme".',
      required: true,
    }),
    token: PieceAuth.SecretText({
      displayName: 'Personal Access Token',
      required: true,
    }),
  },
  validate: async ({ auth }) => {
    if (!isValidTenant(auth.tenant)) {
      return { valid: false, error: INVALID_TENANT_ERROR };
    }
    try {
      // /api/me needs no scope, so it works for any token, and only the right host answers 200.
      await httpClient.sendRequest<SkuMeResponse>({
        method: HttpMethod.GET,
        url: `${apiBaseUrl(auth.tenant)}/me`,
        headers: {
          Authorization: `Bearer ${auth.token}`,
          Accept: 'application/json',
        },
      });
      return { valid: true };
    } catch (e) {
      const status = (e as HttpError).response?.status;
      return {
        valid: false,
        error:
          status === 401
            ? 'SKU.io rejected the token. Check the token, and that the account prefix matches your sign-in URL exactly (a wrong prefix also returns 401).'
            : `Could not reach https://${normalizeTenant(auth.tenant)}.sku.io (${status ?? 'network error'}).`,
      };
    }
  },
  getConnectionIdentifier: async ({ auth }) => {
    const response = await httpClient.sendRequest<SkuMeResponse>({
      method: HttpMethod.GET,
      url: `${apiBaseUrl(auth.tenant)}/me`,
      headers: { Authorization: `Bearer ${auth.token}`, Accept: 'application/json' },
    });
    return response.body.tenant_name ?? response.body.tenant_id;
  },
});
