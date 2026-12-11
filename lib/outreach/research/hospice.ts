import type {
  DiscoveredOrganization,
  DiscoveryBatch,
} from './types';

const CMS_SOURCE =
  'https://data.cms.gov/provider-data/dataset/yc9t-dgbk';

function clean(value: unknown): string | null {
  if (typeof value !== 'string') return null;

  const result = value.trim();

  return result && result !== '-' ? result : null;
}

export function discoverHospiceByState(
  rows: Record<string, unknown>[],
  targetState: string,
  offset = 0,
  limit = 25,
): DiscoveryBatch {
  if (!Number.isSafeInteger(offset) || offset < 0) {
    throw new Error('Invalid research offset');
  }

  if (!Number.isInteger(limit) || limit < 1 || limit > 25) {
    throw new Error('Invalid research batch limit');
  }

  const state = targetState.trim().toUpperCase();

  const validStates = new Set(
    'AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC'.split(' ')
  );

  if (!validStates.has(state)) {
    throw new Error('Invalid target state');
  }

  const stateRecords = rows
    .filter(row => clean(row.State)?.toUpperCase() === state)
    .sort((a, b) =>
      String(a['CMS Certification Number (CCN)'])
        .localeCompare(
          String(b['CMS Certification Number (CCN)'])
        )
    );

  const batch = stateRecords.slice(
    offset, offset + limit
  );

  const organizations: DiscoveredOrganization[] = [];

  for (const row of batch) {
    const sourceId = clean(
      row['CMS Certification Number (CCN)']
    );

    const name = clean(row['Facility Name']);

    if (!sourceId || !/^[A-Z0-9]{6}$/i.test(sourceId) || !name)
      continue;

    const street = [
      clean(row['Address Line 1']),
      clean(row['Address Line 2']),
    ].filter(Boolean).join(' ') || null;

    const phone = clean(row['Telephone Number'])
      ?.replace(/\D/g, '') || null;

    organizations.push({
      sourceId,
      organizationName: name,
      organizationType: 'hospice',
      street,
      city: clean(row['City/Town']),
      state,
      zip: clean(row['ZIP Code']),
      phone,
      country: 'US',
      discoverySourceUrl: CMS_SOURCE,
      discoveryMethod: 'government_directory',
    });
  }

  return {
    organizations,
    recordsExamined: batch.length,
    recordsRejected: batch.length - organizations.length,
    nextOffset:
      batch.length === limit
        ? offset + batch.length
        : null,
  };
}

export function discoverPennsylvaniaHospice(
  rows: Record<string, unknown>[],
  offset = 0,
  limit = 25,
): DiscoveryBatch {
  return discoverHospiceByState(
    rows, 'PA', offset, limit
  );
}
