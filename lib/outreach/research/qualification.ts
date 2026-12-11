import type { DiscoveredOrganization } from './types';
import { validateWebsiteUrl } from './network-security';
import { verifyOrganizationIdentity } from './identity';
import {
  verifyWebsiteOwnership,
  type OfficialWebsiteEvidence
} from './ownership';
import { extractBusinessContacts } from './contact';
import { identifyBacklinkOpportunities } from './opportunities';
import { verifyResourceContent } from './resource-content';

export interface ResearchedPage {
  url: string;
  title: string;
  text: string;
  links: string[];
  mailtoLinks: string[];
}

export function assessOutreachCandidate(
  organization: DiscoveredOrganization,
  homepage: ResearchedPage,
  additionalPages: ResearchedPage[] = [],
  evidence?: OfficialWebsiteEvidence
) {
  const website = validateWebsiteUrl(homepage.url);

  const pages = [homepage, ...additionalPages]
    .filter(page => {
      try {
        return validateWebsiteUrl(page.url).origin ===
          website.origin;
      } catch {
        return false;
      }
    });

  const identity = verifyOrganizationIdentity(
    organization,
    homepage.title + ' ' + homepage.text
  );

  const ownership = verifyWebsiteOwnership(
    website.href,
    identity.identityMatch,
    evidence
  );

  const contacts = [
    ...new Map(
      pages.flatMap(page =>
        extractBusinessContacts(
          page.text,
          website.href,
          page.url,
          page.mailtoLinks
        )
      ).map(contact => [contact.email, contact])
    ).values()
  ];

  const opportunities = identifyBacklinkOpportunities(
    website.href,
    pages.flatMap(page => page.links)
  );

  const verifiedResources = opportunities.flatMap(
    opportunity => {
      const page = pages.find(page =>
        page.url === opportunity.resourcePageUrl
      );

      if (!page) return [];

      const relevance = verifyResourceContent(
        page.title,
        page.text
      );

      if (relevance.status !== 'relevant') return [];

      return [{
        ...opportunity,
        contentEvidence: relevance.evidence
      }];
    }
  );

  const reviewReasons: string[] = [];

  if (!identity.identityMatch)
    reviewReasons.push('organization_identity_unconfirmed');

  if (ownership.status !== 'verified')
    reviewReasons.push('website_ownership_unconfirmed');

  if (!contacts.length)
    reviewReasons.push('business_contact_not_found');

  if (!verifiedResources.length)
    reviewReasons.push('relevant_resource_not_verified');

  return {
    organizationName: organization.organizationName,
    organizationType: organization.organizationType,
    websiteUrl: website.href,
    domain: ownership.domain,
    identity,
    ownership,
    contacts,
    opportunities,
    verifiedResources,
    reviewReasons,
    status: reviewReasons.length === 0
      ? 'ready_for_review'
      : 'needs_review',
    requiresApproval: true,
    sendingAuthorized: false
  };
}
