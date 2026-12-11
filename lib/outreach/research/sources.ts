import type {
  DiscoveredOrganization,
  DiscoveryBatch,
} from './types';

const PA_SENIOR_LIVING_API =
  'https://data.pa.gov/resource/pqf4-d4xn.json';

const PA_SENIOR_LIVING_SOURCE =
  'https://data.pa.gov/d/pqf4-d4xn';

function clean(value: unknown): string | null {
  if (typeof value !== 'string' &&
      typeof value !== 'number') return null;

  const result = String(value).trim();
  return result || null;
}

export async function discoverPennsylvaniaSeniorLiving(
  offset = 0,
  limit = 25,
): Promise<DiscoveryBatch> {
  if (!Number.isSafeInteger(offset) || offset < 0) {
    throw new Error('Invalid research offset');
  }

  if (!Number.isInteger(limit) || limit < 1 || limit > 25) {
    throw new Error('Invalid research batch limit');
  }

  const url = new URL(PA_SENIOR_LIVING_API);

  url.searchParams.set('$limit', String(limit));
  url.searchParams.set('$offset', String(offset));
  url.searchParams.set('$order', 'objectid ASC');

  const response = await fetch(url, {
    cache: 'no-store',
    signal: AbortSignal.timeout(15000),
    headers: {
      Accept: 'application/json',
    },
  });

  if (!response.ok) {
    throw new Error(
      `Pennsylvania directory returned HTTP ${response.status}`,
    );
  }

  const rows: unknown = await response.json();

  if (!Array.isArray(rows)) {
    throw new Error('Unexpected directory response');
  }

  const organizations: DiscoveredOrganization[] = [];

  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;

    const name = clean(row.facname);
    const sourceId = clean(row.objectid);
    const state = clean(row.state)?.toUpperCase();

    if (!name || !sourceId || state !== 'PA') continue;

    organizations.push({
      sourceId,
      organizationName: name,
      organizationType: 'senior_living',
      street: clean(row.street),
      city: clean(row.city),
      state: 'PA',
      zip: clean(row.zip),
      phone: clean(row.facphone),
      country: 'US',
      discoverySourceUrl: PA_SENIOR_LIVING_SOURCE,
      discoveryMethod: 'government_directory',
    });
  }

  return {
    organizations,
    recordsExamined: rows.length,
    recordsRejected: rows.length - organizations.length,
    nextOffset:
      rows.length === limit ? offset + rows.length : null,
  };
}
