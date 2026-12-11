import type { SupabaseClient } from '@supabase/supabase-js';
import type { DiscoveredOrganization } from './types';
import type { OfficialWebsiteEvidence } from './ownership';
import { validateWebsiteUrl } from './network-security';
import { researchWebsite } from './website';
import type { ResearchPermissionCheck } from './website';
import { assessOutreachCandidate } from './qualification';

export async function researchOutreachCandidate(
  db: SupabaseClient,
  organization: DiscoveredOrganization,
  websiteUrl: string,
  permittedPageUrls: string[],
  revalidatePermission: ResearchPermissionCheck,
  evidence?: OfficialWebsiteEvidence
) {
  const website = validateWebsiteUrl(websiteUrl);

  const permitted = new Set(
    permittedPageUrls.map(url =>
      validateWebsiteUrl(url).href
    )
  );

  if (!permitted.has(website.href)) {
    return {
      status: 'needs_review' as const,
      reason: 'website_permission_unconfirmed',
      requiresApproval: true as const,
      sendingAuthorized: false as const
    };
  }

  const homepage = await researchWebsite(website.href, revalidatePermission);

  if (homepage.status !== 'researched') {
    return {
      status: 'needs_review' as const,
      reason: homepage.reason,
      requiresApproval: true as const,
      sendingAuthorized: false as const
    };
  }

  const preliminary = assessOutreachCandidate(
    organization, homepage, [], evidence
  );

  const additionalPages = [];

  if (preliminary.identity.identityMatch) {
    for (const opportunity of
      preliminary.opportunities.slice(0, 3)) {

      if (!permitted.has(
        opportunity.resourcePageUrl
      )) continue;

      const page = await researchWebsite(opportunity.resourcePageUrl, revalidatePermission);

      if (page.status === 'researched') {
        additionalPages.push(page);
      }
    }
  }

  const result = assessOutreachCandidate(
    organization,
    homepage,
    additionalPages,
    evidence
  );

  const conflicts = [];

  for (const contact of result.contacts) {
    const { data, error } = await db.rpc(
      'outreach_check_recipient_conflicts',
      {
        p_domain: result.domain,
        p_email: contact.email
      }
    );

    if (error || typeof data?.blocked !== 'boolean') {
      throw new Error('Recipient conflict check failed');
    }

    conflicts.push({
      email: contact.email,
      ...data
    });
  }

  const blocked = conflicts.some(
    conflict => conflict.blocked
  );

  return {
    ...result,
    conflicts,
    reviewReasons: [
      ...result.reviewReasons,
      ...(blocked ? ['recipient_conflict'] : [])
    ],
    status: blocked ? 'needs_review' : result.status,
    requiresApproval: true,
    sendingAuthorized: false
  };
}
