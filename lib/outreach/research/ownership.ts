import { validateWebsiteUrl } from './network-security';

export interface OfficialWebsiteEvidence {
  websiteUrl: string;
  sourceUrl: string;
  method: 'government_directory' | 'manual_review';
}

export function verifyWebsiteOwnership(
  websiteUrl: string,
  identityMatch: boolean,
  evidence?: OfficialWebsiteEvidence,
) {
  const url = validateWebsiteUrl(websiteUrl);

  const domain = url.hostname
    .toLowerCase()
    .replace(/^www\./, '');

  if (!identityMatch) {
    return {
      domain,
      status: 'needs_review',
      reason: 'organization_identity_not_confirmed',
    };
  }

  if (!evidence) {
    return {
      domain,
      status: 'likely_official',
      reason: 'independent_confirmation_required',
    };
  }

  const reference = validateWebsiteUrl(
    evidence.websiteUrl
  );

  validateWebsiteUrl(evidence.sourceUrl);

  const normalizePath = (path: string) =>
    path.replace(/\/+$/, '') || '/';

  const referenceMatches =
    url.origin === reference.origin &&
    normalizePath(url.pathname) ===
      normalizePath(reference.pathname) &&
    url.search === reference.search;

  if (!referenceMatches) {
    return {
      domain,
      status: 'needs_review',
      reason: 'official_reference_mismatch',
    };
  }

  return {
    domain,
    status: 'verified',
    reason: 'identity_and_official_reference_match',
    evidenceSourceUrl: evidence.sourceUrl,
    evidenceMethod: evidence.method,
  };
}
