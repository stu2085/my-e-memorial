import { US_STATE_NAMES } from './states';
import type { DiscoveredOrganization } from './types';

function normalize(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['\u2019]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function containsPhrase(text: string, phrase: string): boolean {
  const normalized = normalize(phrase);

  return normalized.length > 0 &&
    (' ' + text + ' ').includes(' ' + normalized + ' ');
}

export function verifyOrganizationIdentity(
  organization: DiscoveredOrganization,
  pageText: string,
) {
  const text = normalize(pageText);

  const nameMatch = containsPhrase(
    text,
    organization.organizationName
  );

  const state = organization.state.trim().toUpperCase();

  const stateName = US_STATE_NAMES[state];

  const locationMatch = Boolean(
    stateName &&
    organization.city &&
    (
      containsPhrase(text, organization.city + ' ' + state) ||
      containsPhrase(text, organization.city + ' ' + stateName)
    )
  );

  const expectedPhone = (organization.phone || '')
    .replace(/\D/g, '')
    .slice(-10);

  const phones = pageText.match(
    /(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/g
  ) || [];

  const phoneMatch = expectedPhone.length === 10 &&
    phones.some(phone =>
      phone.replace(/\D/g, '').slice(-10) === expectedPhone
    );

  const addressMatch = Boolean(
    organization.street &&
    containsPhrase(text, organization.street)
  );

  const identityMatch =
    nameMatch &&
    locationMatch &&
    (phoneMatch || addressMatch);

  return {
    nameMatch,
    locationMatch,
    phoneMatch,
    addressMatch,
    identityMatch,
    status: identityMatch ? 'matched' : 'needs_review',
  };
}
