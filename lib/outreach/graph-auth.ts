import { ClientAssertionCredential } from '@azure/identity';
import { getVercelOidcToken } from '@vercel/oidc';

export async function getOutreachGraphToken(): Promise<string> {
  if (process.env.VERCEL_ENV !== 'production') {
    throw new Error('Outreach authentication requires production.');
  }

  const tenantId = process.env.OUTREACH_AZURE_TENANT_ID?.trim();
  const clientId = process.env.OUTREACH_AZURE_CLIENT_ID?.trim();

  if (!tenantId || !clientId) {
    throw new Error('Outreach authentication configuration is missing.');
  }

  const credential = new ClientAssertionCredential(
    tenantId,
    clientId,
    () => getVercelOidcToken()
  );

  const accessToken = await credential.getToken(
    'https://graph.microsoft.com/.default'
  );

  if (!accessToken?.token) {
    throw new Error('Microsoft Graph authentication failed.');
  }

  return accessToken.token;
}
