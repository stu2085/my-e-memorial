const businessRoles = new Set([
  'info',
  'contact',
  'office',
  'general',
  'partnerships',
  'communityrelations',
  'community-relations',
  'community.relations',
  'community_relations'
]);

export interface BusinessContactCandidate {
  email: string;
  sourceUrl: string;
  status: 'needs_review';
}

export function extractBusinessContacts(
  pageText: string,
  websiteUrl: string,
  sourceUrl: string,
  mailtoLinks: string[] = [],
): BusinessContactCandidate[] {
  const website = new URL(websiteUrl);
  const source = new URL(sourceUrl);

  if (
    website.protocol !== 'https:' ||
    source.protocol !== 'https:' ||
    website.origin !== source.origin ||
    website.username || website.password ||
    source.username || source.password
  ) {
    throw new Error('Invalid contact source');
  }

  const domain = website.hostname
    .toLowerCase()
    .replace(/^www\./, '');

  const addresses: string[] = pageText.match(
    /[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9.-]+\.[a-z]{2,63}/gi
  ) || [];

  for (const link of mailtoLinks) {
    if (!/^mailto:/i.test(link)) continue;

    try {
      const address = decodeURIComponent(
        link.slice(7).split('?')[0]
      );

      addresses.push(address);
    } catch {
      // Ignore malformed mailto links.
    }
  }

  const results = new Map<
    string, BusinessContactCandidate
  >();

  for (const raw of addresses) {
    const email = raw.trim().toLowerCase();

    if (!/^[a-z0-9._-]+@[a-z0-9.-]+\.[a-z]{2,63}$/.test(email))
      continue;

    const [local, host] = email.split('@');

    if (host !== domain) continue;
    if (!businessRoles.has(local)) continue;

    results.set(email, {
      email,
      sourceUrl: source.href,
      status: 'needs_review',
    });
  }

  return [...results.values()];
}
